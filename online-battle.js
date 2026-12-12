(() => {
  "use strict";

  const client = window.arenaSupabase;
  if (!client) {
    console.error("[Arena Wars] Supabase indisponível para sincronização de batalha.");
    return;
  }

  let socket = null;
  let room = null;
  let serverPlayers = new Set();
  // O endereço é configurado no index.html para facilitar a troca do túnel local.
  // Para voltar ao Render, altere window.ARENA_GAME_SERVER_URL no index.html.
  const GAME_SERVER_URL = String(window.ARENA_GAME_SERVER_URL || "wss://arena-wars-game-server.onrender.com/ws").trim();

  function sendServerMessage(type, payload = {}) {
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      throw new Error("Servidor dedicado desconectado. Aguarde a reconexão.");
    }
    socket.send(JSON.stringify({ type, payload }));
  }
  let handlers = {};
  let lastEventId = 0;
  let heartbeatTimer = null;

  const emit = (name, value) => {
    try { if (typeof handlers[name] === "function") handlers[name](value); }
    catch (error) { console.error("[Arena Wars] Erro no callback de batalha:", error); }
  };

  async function connect(roomData, callbacks = {}) {
    if (!roomData?.id) throw new Error("Sala online inválida.");
    await disconnect();
    room = roomData;
    handlers = callbacks;
    lastEventId = 0;

    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) throw new Error("Sessão Supabase ausente. Entre novamente na sua conta.");

    await new Promise((resolve, reject) => {
      const url = new URL(GAME_SERVER_URL);
      url.searchParams.set("roomId", room.id);
      url.searchParams.set("token", accessToken);
      socket = new WebSocket(url.toString());
      const timeout = setTimeout(() => reject(new Error("Tempo esgotado ao conectar ao servidor dedicado. O Render pode estar iniciando após período sem uso.")), 65000);
      socket.addEventListener("open", () => { clearTimeout(timeout); resolve(); }, { once: true });
      socket.addEventListener("error", () => { clearTimeout(timeout); reject(new Error("Não foi possível conectar ao servidor dedicado.")); }, { once: true });
      socket.addEventListener("message", event => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type === "connected") {
          serverPlayers = new Set(message.payload?.players || []);
          if (message.payload?.userId) serverPlayers.add(message.payload.userId);
        } else if (message.type === "player_connected") {
          serverPlayers = new Set(message.payload?.players || []);
        } else if (message.type === "player_disconnected") {
          serverPlayers.delete(message.payload?.userId);
        } else if (message.type === "state") {
          emit("state", message.payload);
        } else if (message.type === "authoritative_started") {
          emit("authoritativeStarted", message.payload);
        } else if (message.type === "authoritative_state") {
          emit("authoritativeState", message.payload);
        } else if (message.type === "authoritative_result") {
          emit("authoritativeResult", message.payload);
        } else if (message.type === "player_input") {
          const packet = message.payload || {};
          emit("input", { room_id: room.id, user_id: packet.userId, payload: packet.payload || {} });
        } else if (message.type === "player_action") {
          const packet = message.payload || {};
          emit("event", { ...(packet.payload || {}), room_id: room.id, user_id: packet.userId });
        } else if (message.type === "error") {
          const detail = message.payload?.message || "Erro no servidor dedicado.";
          console.warn("[Arena Wars] Servidor dedicado:", detail);
          emit("serverError", detail);
        }
      });
      socket.addEventListener("close", () => emit("status", "SERVER_DISCONNECTED"));
    });

    // O WebSocket do Render é o canal único da partida. Não aguardamos
    // Supabase Realtime aqui: isso duplicava a conexão e podia prender a fila.
    emit("status", "SERVER_CONNECTED");
    clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (socket?.readyState === WebSocket.OPEN) {
        try { sendServerMessage("ping", { clientTime: Date.now() }); } catch {}
      }
    }, 15000);

    return { room, isHost: false, authoritative: true };
  }

  async function broadcastState(state, revision) {
    if (!room || !socket || socket.readyState !== WebSocket.OPEN) throw new Error("Sincronização não conectada ao servidor da partida.");
    const user = window.arenaOnlineUser;
    if (!user || room.host_id !== user.id) throw new Error("Somente o anfitrião pode transmitir o estado oficial.");
    const packet = { room_id: room.id, host_id: user.id, revision: Number.isSafeInteger(revision) ? revision : Date.now(), state, sent_at: Date.now() };
    sendServerMessage("state", packet);
    return packet;
  }

  async function sendInput(payload = {}) {
    if (!room || !socket || socket.readyState !== WebSocket.OPEN) throw new Error("Sincronização não conectada ao servidor da partida.");
    const user = window.arenaOnlineUser;
    if (!user) throw new Error("Entre na sua conta para enviar comandos.");
    const packet = { room_id: room.id, user_id: user.id, payload, sent_at: Date.now() };
    sendServerMessage("input", payload);
    return packet;
  }

  async function broadcastAction(action = {}) {
    if (!room || !socket || socket.readyState !== WebSocket.OPEN) throw new Error("Sincronização não conectada ao servidor da partida.");
    const packet = { room_id: room.id, user_id: window.arenaOnlineUser?.id || null, ...action, sent_at: Date.now() };
    sendServerMessage("action", packet);
    return packet;
  }

  async function publishState(state, revision) {
    if (!room) throw new Error("Sincronização não conectada a uma sala.");
    const user = window.arenaOnlineUser;
    if (!user || room.host_id !== user.id) throw new Error("Somente o anfitrião pode publicar o estado oficial.");
    const row = {
      room_id: room.id,
      host_id: user.id,
      revision: Number.isSafeInteger(revision) ? revision : Date.now(),
      state,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await client.from("arena_battle_state")
      .upsert(row, { onConflict: "room_id" })
      .select("room_id,host_id,revision,state,updated_at")
      .single();
    if (error) throw error;
    return data;
  }

  async function sendEvent(eventType, payload = {}) {
    if (!room) throw new Error("Sincronização não conectada a uma sala.");
    const user = window.arenaOnlineUser;
    if (!user) throw new Error("Entre na sua conta para enviar comandos.");
    if (!["input", "action", "ready"].includes(eventType)) throw new Error("Tipo de evento inválido.");
    const { data, error } = await client.from("arena_battle_events")
      .insert({ room_id: room.id, user_id: user.id, event_type: eventType, payload })
      .select("id,room_id,user_id,event_type,payload,created_at")
      .single();
    if (error) throw error;
    return data;
  }

  async function disconnect() {
    if (socket) {
      try { socket.close(1000, "Saindo da batalha"); } catch {}
    }
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    socket = null;
    room = null;
    handlers = {};
    lastEventId = 0;
    serverPlayers.clear();
  }

  window.arenaBattleSync = {
    connect,
    disconnect,
    publishState,
    broadcastState,
    broadcastAction,
    sendInput,
    sendEvent,
    getRoom: () => room,
    getConnected: () => !!socket && socket.readyState === WebSocket.OPEN,
    getConnectedUsers: () => [...serverPlayers]
  };
})();
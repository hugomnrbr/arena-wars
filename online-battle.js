(() => {
  "use strict";

  const client = window.arenaSupabase;
  if (!client) {
    console.error("[Arena Wars] Supabase indisponível para sincronização de batalha.");
    return;
  }

  let channel = null;
  let room = null;
  let handlers = {};
  let lastEventId = 0;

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

    const { data: stateRow, error: stateError } = await client
      .from("arena_battle_state")
      .select("room_id,host_id,revision,state,updated_at")
      .eq("room_id", room.id)
      .maybeSingle();
    if (stateError) throw stateError;
    if (stateRow) emit("state", stateRow);

    const { data: latestEvents, error: eventError } = await client
      .from("arena_battle_events")
      .select("id")
      .eq("room_id", room.id)
      .order("id", { ascending: false })
      .limit(1);
    if (eventError) throw eventError;
    lastEventId = latestEvents?.[0]?.id || 0;

    channel = client.channel("arena-battle-" + room.id, { config: { broadcast: { self: false }, presence: { key: window.arenaOnlineUser?.id || "guest" } } })
      .on("broadcast", { event: "state" }, message => {
        if (message.payload) emit("state", message.payload);
      })
      .on("broadcast", { event: "input" }, message => {
        if (message.payload) emit("input", message.payload);
      })
      .on("broadcast", { event: "action" }, message => {
        if (message.payload) emit("event", message.payload);
      })
      .on("postgres_changes", {
        event: "*", schema: "public", table: "arena_battle_state",
        filter: "room_id=eq." + room.id
      }, payload => {
        if (payload.new) emit("state", payload.new);
      })
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "arena_battle_events",
        filter: "room_id=eq." + room.id
      }, payload => {
        const event = payload.new;
        if (!event || event.id <= lastEventId) return;
        lastEventId = event.id;
        emit("event", event);
      });

    await new Promise((resolve, reject) => {
      channel.subscribe(status => {
        emit("status", status);
        if (status === "SUBSCRIBED") resolve();
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") reject(new Error("Canal online não conectou: " + status));
      });
    });

    return { room, isHost: room.host_id === window.arenaOnlineUser?.id };
  }

  async function broadcastState(state, revision) {
    if (!room || !channel) throw new Error("Sincronização não conectada a uma sala.");
    const user = window.arenaOnlineUser;
    if (!user || room.host_id !== user.id) throw new Error("Somente o anfitrião pode transmitir o estado oficial.");
    const packet = { room_id: room.id, host_id: user.id, revision: Number.isSafeInteger(revision) ? revision : Date.now(), state, sent_at: Date.now() };
    const result = await channel.send({ type: "broadcast", event: "state", payload: packet });
    if (result !== "ok") throw new Error("Não foi possível transmitir o estado da batalha: " + result);
    return packet;
  }

  async function sendInput(payload = {}) {
    if (!room || !channel) throw new Error("Sincronização não conectada a uma sala.");
    const user = window.arenaOnlineUser;
    if (!user) throw new Error("Entre na sua conta para enviar comandos.");
    const packet = { room_id: room.id, user_id: user.id, payload, sent_at: Date.now() };
    const result = await channel.send({ type: "broadcast", event: "input", payload: packet });
    if (result !== "ok") throw new Error("Não foi possível enviar os controles: " + result);
    return packet;
  }

  async function broadcastAction(action = {}) {
    if (!room || !channel) throw new Error("Sincronização não conectada a uma sala.");
    const packet = { room_id: room.id, user_id: window.arenaOnlineUser?.id || null, ...action, sent_at: Date.now() };
    const result = await channel.send({ type: "broadcast", event: "action", payload: packet });
    if (result !== "ok") throw new Error("Não foi possível transmitir a ação online.");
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
    if (channel) await client.removeChannel(channel);
    channel = null;
    room = null;
    handlers = {};
    lastEventId = 0;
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
    getConnected: () => !!channel
  };
})();
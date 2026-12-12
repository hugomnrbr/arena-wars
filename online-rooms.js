(() => {
  "use strict";

  const client = window.arenaSupabase;
  if (!client) {
    console.error("[Arena Wars] Supabase indisponível para o matchmaking.");
    return;
  }

  const $ = id => document.getElementById(id);
  let currentMatch = null;
  let battleRoomId = null;
  let battleConnectPromise = null;
  let quickMatchToken = 0;

  const status = message => {
    const target = $("arena-online-status");
    if (target) target.textContent = message;
  };

  async function getUser() {
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    return data.user;
  }

  function getClassId() {
    const value = window.arenaOnlineClassId;
    if (["assassin", "fighter", "tank", "mage"].includes(value)) return value;
    const label = (document.querySelector("#top-class-badge")?.textContent || "").toLowerCase();
    if (label.includes("guerreiro")) return "fighter";
    if (label.includes("tank")) return "tank";
    if (label.includes("mago")) return "mage";
    return "assassin";
  }

  async function connectBattleRoom() {
    if (!currentMatch || !window.arenaBattleSync) {
      throw new Error("O sistema de conexão com o servidor não foi carregado.");
    }
    if (battleRoomId === currentMatch.id && window.arenaBattleSync.getConnected()) return;
    if (battleConnectPromise) return battleConnectPromise;

    battleConnectPromise = (async () => {
      const matchAtConnect = currentMatch;
      const user = await getUser();
      if (!user) throw new Error("Faça login para conectar à partida.");
      window.arenaOnlineUser = user;
      await window.arenaBattleSync.connect(matchAtConnect, {
        state: packet => window.arenaGame?.applyOnlineState(packet),
        input: packet => window.arenaGame?.receiveOnlineInput(packet),
        event: packet => window.arenaGame?.receiveOnlineAction(packet),
        authoritativeStarted: packet => window.arenaGame?.activateAuthoritative(packet),
        authoritativeState: packet => window.arenaGame?.applyAuthoritativeState(packet),
        authoritativeResult: packet => window.arenaGame?.applyAuthoritativeResult(packet),
        serverError: message => status("Erro no servidor: " + message)
      });
      battleRoomId = matchAtConnect.id;
    })();

    try {
      await battleConnectPromise;
    } finally {
      battleConnectPromise = null;
    }
  }

  async function quickMatch(options = {}) {
    const token = ++quickMatchToken;
    const mode = options.mode || "1v1";
    if (mode !== "1v1") {
      throw new Error("O matchmaking real 2x2, 3x3 e 4x4 será liberado depois que a fila e a conexão 1x1 estiverem estáveis.");
    }

    const user = await getUser();
    if (!user) throw new Error("Entre na sua conta para procurar jogadores.");
    if (currentMatch && window.arenaGame?.isOnline?.()) {
      throw new Error("Você já está conectado a uma partida online.");
    }

    if (window.arenaBattleSync?.getConnected()) {
      await window.arenaBattleSync.disconnect();
    }
    currentMatch = null;
    battleRoomId = null;

    const matchType = options.matchType || "normal";
    const balanceMode = options.balanceMode || "standard";
    const mapType = options.mapType || "classic";
    const { data: joined, error: joinError } = await client.rpc("join_arena_matchmaking", {
      p_match_type: matchType,
      p_balance_mode: balanceMode,
      p_map_type: mapType,
      p_class_id: getClassId()
    });
    if (joinError) throw new Error("Não foi possível entrar na fila de jogadores: " + joinError.message);

    window.arenaOnlineUser = user;
    const startedAt = Date.now();
    const searchDuration = 30000;
    let lastTick = -1;
    let match = joined?.match || null;

    try {
      while (!match && Date.now() - startedAt < searchDuration) {
        if (token !== quickMatchToken) return false;
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        if (elapsed !== lastTick) {
          lastTick = elapsed;
          options.onTick?.(elapsed);
        }

        const { data, error } = await client.rpc("get_arena_match_status");
        if (error) throw new Error("Erro consultando a fila: " + error.message);
        if (data?.status === "matched") match = data.match;
        else if (data?.status === "not_found") {
          throw new Error("Sua busca saiu da fila. Inicie uma nova busca.");
        }
        if (!match) await new Promise(resolve => setTimeout(resolve, 700));
      }

      if (token !== quickMatchToken) return false;
      if (!match?.id) {
        await client.rpc("leave_arena_matchmaking");
        return false;
      }

      // Sessões de matchmaking são privadas: não criam game_rooms nem aparecem
      // em listas públicas. O servidor dedicado inicia a partida quando os dois conectam.
      currentMatch = match;
      await connectBattleRoom();

      const connectDeadline = Date.now() + 20000;
      while (Date.now() < connectDeadline) {
        if (token !== quickMatchToken) return false;
        if (window.arenaGame?.isOnline?.()) return true;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      throw new Error("Pareamento encontrado, mas o servidor ainda não iniciou a partida. Tente novamente.");
    } catch (error) {
      if (token === quickMatchToken) {
        try { await client.rpc("leave_arena_matchmaking"); } catch (_) {}
        if (!window.arenaGame?.isOnline?.() && window.arenaBattleSync?.getConnected()) {
          await window.arenaBattleSync.disconnect();
          currentMatch = null;
          battleRoomId = null;
        }
      }
      throw error;
    }
  }

  async function resetAfterMatch() {
    // Libera o estado local da sessão encerrada para permitir uma nova busca sem recarregar a página.
    quickMatchToken++;
    currentMatch = null;
    battleRoomId = null;
    const disconnectTask = window.arenaBattleSync?.getConnected()
      ? window.arenaBattleSync.disconnect()
      : Promise.resolve();
    const queueTask = client.rpc("leave_arena_matchmaking").catch(error => {
      console.warn("[Arena Wars] Não foi possível limpar a fila após a partida:", error);
    });
    await Promise.all([disconnectTask, queueTask]);
    battleConnectPromise = null;
    status("Partida encerrada. Pronto para procurar novamente.");
  }

  async function cancelQuickMatch() {
    quickMatchToken++;
    try {
      await client.rpc("leave_arena_matchmaking");
    } catch (error) {
      console.warn("[Arena Wars] Não foi possível sair da fila:", error);
    }
    if (!window.arenaGame?.isOnline?.()) {
      if (window.arenaBattleSync?.getConnected()) await window.arenaBattleSync.disconnect();
      currentMatch = null;
      battleRoomId = null;
    }
    status("Busca cancelada.");
  }

  // Criação manual, salas públicas e entrada por código ficam bloqueadas.
  // O único caminho online exposto ao jogador é a busca automática.
  function disableManualRooms() {
    ["modal-create-room", "modal-join-room"].forEach(id => {
      const modal = $(id);
      if (modal) {
        modal.classList.add("hidden");
        modal.style.display = "none";
      }
    });
    const form = $("create-room-form");
    if (form) form.style.display = "none";
    const activePanel = $("active-room-panel");
    if (activePanel) activePanel.style.display = "none";
    const createButton = $("btn-create-room");
    if (createButton) {
      createButton.disabled = true;
      createButton.onclick = event => {
        event?.preventDefault?.();
        status("Criação manual de salas está desativada. Use Batalha Rápida para procurar jogadores.");
      };
    }
    const joinButton = $("btn-join-code");
    if (joinButton) {
      joinButton.disabled = true;
      joinButton.onclick = event => {
        event?.preventDefault?.();
        status("Entrada por código está desativada. Use Batalha Rápida para procurar jogadores.");
      };
    }
    const list = $("custom-room-list");
    if (list) {
      list.innerHTML = '<div style="padding:12px;color:#c5dcff;font-size:12px">Salas manuais e lista pública desativadas. Para jogar online, use <b>Batalha Rápida → Procurar jogadores</b>.<div id="arena-online-status" style="margin-top:8px;color:#ffd43b">Aguardando busca por jogadores.</div></div>';
    }
  }

  window.arenaOnlineRooms = {
    getCurrentRoom: () => currentMatch,
    quickMatch,
    cancelQuickMatch,
    resetAfterMatch,
    createRoom: async () => { throw new Error("A criação manual de salas está desativada."); },
    joinRoom: async () => { throw new Error("A entrada em salas por código está desativada."); },
    getCurrentRoomMembers: async () => currentMatch?.players || []
  };

  disableManualRooms();
  status("Salas manuais desativadas. Use a busca automática para encontrar jogadores.");

  client.auth.onAuthStateChange((_event, session) => {
    if (!session?.user && !window.arenaGame?.isOnline?.()) {
      currentMatch = null;
      battleRoomId = null;
      if (window.arenaBattleSync?.getConnected()) window.arenaBattleSync.disconnect();
      status("Entre na sua conta para procurar jogadores.");
    } else if (session?.user) {
      status("Conta conectada. Pronto para procurar jogadores.");
    }
  });
})();
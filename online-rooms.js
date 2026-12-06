(() => {
  "use strict";
  const client = window.arenaSupabase;
  if (!client) {
    console.error("[Arena Wars] Cliente Supabase indisponível para as salas.");
    return;
  }

  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  let currentRoom = null;
  let roomChannel = null;
  let battleRoomId = null;
  let battleConnectPromise = null;
  let refreshTimer = null;
  let roomsRealtimeChannel = null;
  let quickMatchToken = 0;

  async function connectBattleRoom() {
    if (!currentRoom || !window.arenaBattleSync) return;
    if (battleRoomId === currentRoom.id && window.arenaBattleSync.getConnected()) return;
    if (battleConnectPromise) return battleConnectPromise;
    battleConnectPromise = (async () => {
      const roomAtConnect = currentRoom;
      const user = await getUser();
      if (!user) throw new Error("Faça login para conectar à batalha.");
      window.arenaOnlineUser = user;
      await window.arenaBattleSync.connect(roomAtConnect, {
        state: packet => window.arenaGame?.applyOnlineState(packet),
        input: packet => window.arenaGame?.receiveOnlineInput(packet),
        event: packet => window.arenaGame?.receiveOnlineAction(packet),
        authoritativeStarted: packet => window.arenaGame?.activateAuthoritative(packet),
        authoritativeState: packet => window.arenaGame?.applyAuthoritativeState(packet),
        authoritativeResult: packet => window.arenaGame?.applyAuthoritativeResult(packet),
        serverError: message => status("Servidor da partida: " + message)
      });
      battleRoomId = roomAtConnect.id;
    })();
    try { await battleConnectPromise; }
    finally { battleConnectPromise = null; }
  }

  async function startOnlineBattle() {
    try {
      if (!currentRoom) throw new Error("Entre em uma sala primeiro.");
      if (currentRoom.mode !== "1v1") throw new Error("Nesta etapa, o combate online está liberado somente para salas 1v1.");
      const user = await getUser();
      if (!user || user.id !== currentRoom.host_id) throw new Error("Somente o anfitrião pode iniciar a partida.");
      const members = await window.arenaOnlineRooms.getCurrentRoomMembers();
      if (members.length !== 2) throw new Error("A sala precisa ter exatamente 2 jogadores.");
      const ids = members.map(m => m.user_id);
      const { data: profiles, error } = await client.from("profiles").select("id,username").in("id", ids);
      if (error) throw error;
      const profileMap = new Map((profiles || []).map(p => [p.id, p]));
      const hostMember = members.find(m => m.user_id === user.id);
      const guestMember = members.find(m => m.user_id !== user.id);
      if (!hostMember || !guestMember) throw new Error("Não foi possível identificar os dois jogadores.");
      const players = [
        { userId: hostMember.user_id, team: 0, classId: hostMember.class_id || "assassin", name: profileMap.get(hostMember.user_id)?.username || "Anfitrião" },
        { userId: guestMember.user_id, team: 1, classId: guestMember.class_id || "assassin", name: profileMap.get(guestMember.user_id)?.username || "Desafiante" }
      ];
      const config = {
        roomId: currentRoom.id, hostId: currentRoom.host_id,
        roomName: currentRoom.name || "ARENA ONLINE 1v1",
        mode: "1v1", matchType: currentRoom.match_type || "normal",
        balanceMode: currentRoom.balance_mode || "standard",
        mapType: currentRoom.map_type || "classic", players
      };
      await connectBattleRoom();
      const presenceDeadline = Date.now() + 8000;
      let connectedIds = window.arenaBattleSync.getConnectedUsers();
      while (Date.now() < presenceDeadline && !ids.every(id => connectedIds.includes(id))) {
        await new Promise(resolve => setTimeout(resolve, 250));
        connectedIds = window.arenaBattleSync.getConnectedUsers();
      }
      if (!ids.every(id => connectedIds.includes(id))) {
        throw new Error("Os dois jogadores estão na sala, mas não conectaram ao canal de batalha. Peça ao desafiante para aguardar a conexão e tente novamente.");
      }
      window.arenaGame.startOnlineMatch(config, user.id);
      await window.arenaBattleSync.broadcastAction({ type: "start", room_id: currentRoom.id, config });
      status("Partida 1v1 iniciada! Sincronizando os comandos dos jogadores.");
      renderCurrentRoom();
      return true;
    } catch (error) {
      status("Não foi possível iniciar a batalha: " + error.message);
      return false;
    }
  }

  async function quickMatch(options = {}) {
    const token = ++quickMatchToken;
    const user = await getUser();
    if (!user) throw new Error("Entre na sua conta para procurar jogadores.");
    if (currentRoom) throw new Error("Saia da sala atual antes de procurar uma partida rápida.");
    const mode = options.mode || "1v1";
    if (mode !== "1v1") throw new Error("A busca por jogadores reais está disponível primeiro no modo 1v1.");
    const matchType = options.matchType || "normal";
    const mapType = options.mapType || "classic";
    let isHost = false;

    // A busca automática consulta as salas diretamente no banco, sem depender
    // da lista visual do lobby. Só considera filas 1v1 compatíveis e vagas.
    const findOpenRoom = async () => {
      // Consulta as salas diretamente. A RPC list_arena_rooms não existe
      // no schema-base e respostas diferentes da RPC antiga escondiam filas.
      const { data: rooms, error } = await client.from("game_rooms")
        .select("id,code,name,host_id,mode,match_type,balance_mode,map_type,max_players,status,created_at")
        .eq("status", "waiting")
        .eq("mode", mode)
        .eq("match_type", matchType)
        .eq("name", "Matchmaking 1v1")
        .neq("host_id", user.id)
        .order("created_at", { ascending: true })
        .limit(30);
      if (error) throw error;
      if (!rooms?.length) return null;

      // Conta participantes reais para não tentar entrar em uma fila já cheia.
      const ids = rooms.map(room => room.id);
      const membersResult = await client.from("room_players")
        .select("room_id")
        .in("room_id", ids);
      if (membersResult.error) throw membersResult.error;
      const counts = new Map();
      (membersResult.data || []).forEach(member =>
        counts.set(member.room_id, (counts.get(member.room_id) || 0) + 1)
      );
      return rooms.find(room =>
        (counts.get(room.id) || 0) < Number(room.max_players || 2)
      ) || null;
    };

    const candidate = await findOpenRoom();
    if (candidate) {
      try {
        const joined = await joinRoom(candidate.code, { throwOnError: true });
        if (!joined) throw new Error("Não foi possível entrar na fila encontrada.");
      } catch (error) {
        console.warn("[Arena Wars] A sala encontrada já foi ocupada; criando/aguardando outra fila:", error);
      }
    }

    if (!currentRoom) {
      const params = {
        p_name: "Matchmaking 1v1",
        p_mode: mode, p_match_type: matchType,
        p_balance_mode: options.balanceMode || "standard",
        p_map_type: mapType, p_class_id: getClassId()
      };
      const { data, error } = await client.rpc("create_arena_room", params);
      if (error) throw error;
      currentRoom = Array.isArray(data) ? data[0] : data;
      if (!currentRoom?.id) throw new Error("O matchmaking não recebeu os dados da sala.");
      isHost = true;
      window.arenaOnlineUser = user;
      subscribeRoom();
      await renderCurrentRoom();
      await connectBattleRoom();
    } else {
      isHost = currentRoom.host_id === user.id;
    }

    const startedAt = Date.now();
    const searchDuration = 30000;
    let lastTick = -1;
    while (Date.now() - startedAt < searchDuration) {
      if (token !== quickMatchToken) return false;
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      if (elapsed !== lastTick) {
        lastTick = elapsed;
        options.onTick?.(elapsed);
      }
      if (window.arenaGame?.isOnline?.()) return true;

      // Se dois jogadores criaram a fila ao mesmo tempo, o ID maior migra
      // para a sala do ID menor. Assim os dois não ficam presos em salas vazias.
      if (isHost && currentRoom) {
        const otherQueue = await findOpenRoom();
        if (otherQueue && user.id.localeCompare(otherQueue.host_id) > 0) {
          await leaveRoom();
          const joined = await joinRoom(otherQueue.code, { throwOnError: true });
          if (!joined) throw new Error("Não foi possível concluir o pareamento 1v1.");
          isHost = false;
        }
      }

      if (isHost && currentRoom) {
        const members = await window.arenaOnlineRooms.getCurrentRoomMembers();
        if (members.length === 2) {
          const started = await startOnlineBattle();
          if (started) return true;
        }
      }
      await new Promise(resolve => setTimeout(resolve, 600));
    }

    if (token !== quickMatchToken) return false;
    // Tanto anfitrião quanto desafiante precisam sair da fila quando expira.
    if (currentRoom?.name === "Matchmaking 1v1") await leaveRoom();
    return !!window.arenaGame?.isOnline?.();
  }

  async function cancelQuickMatch() {
    quickMatchToken++;
    // Não deixa uma fila órfã no banco quando o jogador cancela ou entra no bot.
    if (currentRoom?.name === "Matchmaking 1v1" && !window.arenaGame?.isOnline?.()) {
      await leaveRoom();
    }
  }

  window.arenaOnlineRooms = {
    getCurrentRoom: () => currentRoom,
    quickMatch,
    cancelQuickMatch,
    getCurrentRoomMembers: async () => {
      if (!currentRoom) return [];
      const { data, error } = await client.from("room_players")
        .select("user_id,team,class_id,is_ready,joined_at")
        .eq("room_id", currentRoom.id).order("joined_at");
      if (error) throw error;
      return data || [];
    }
  };

  // O HTML atual usa #custom-room-list dentro do modal "Salas".
  // O seletor antigo #room-lobby-card não existe e encerrava este script antes
  // de registrar os eventos online, deixando apenas a lista local de bots.
  const card = $("custom-room-list");
  const form = $("create-room-form");
  const originalPanel = $("active-room-panel");
  if (!card || !form) {
    console.error("[Arena Wars] Não encontrei #custom-room-list ou #create-room-form. A interface online não foi montada.");
    return;
  }

  const ui = document.createElement("section");
  ui.id = "arena-online-rooms";
  ui.style.cssText = "margin:12px 0;padding:12px;border:2px solid #18315c;border-radius:12px;background:rgba(5,17,43,.92);color:#fff";
  ui.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <strong style="color:#ffd43b">🌐 SALAS ONLINE</strong>
      <button type="button" id="arena-refresh-rooms" class="cartoon-btn small-btn blue-btn">↻ Atualizar</button>
    </div>
    <div id="arena-online-status" style="font-size:12px;color:#c5dcff;margin:8px 0">Entre na sua conta para criar ou entrar em salas online.</div>
    <div id="arena-online-current" style="display:none;margin:8px 0;padding:10px;background:#102754;border-radius:9px"></div>
    <div id="arena-online-list" style="display:grid;gap:7px;margin-top:8px"></div>
    <div style="font-size:10px;color:#a5b9da;margin-top:9px">As salas são públicas nesta versão. Os participantes entram em salas online; o combate 1v1 já pode ser iniciado pelo anfitrião.</div>
  `;
  // Monta a lista online dentro do modal aberto pelo botão "Salas".
  card.replaceChildren(ui);
  const passField = $("create-room-pass");
  if (passField) { passField.disabled = true; passField.placeholder = "Senha ainda não disponível em salas online"; }
  if (originalPanel) originalPanel.style.display = "none";

  const status = message => { $("arena-online-status").textContent = message; };
  const notify = message => {
    if (typeof window.showToast === "function") window.showToast(message);
    else status(message);
  };
  const getUser = async () => {
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    return data.user;
  };
  const getClassId = () => {
    const value = window.arenaOnlineClassId;
    if (["assassin","fighter","tank","mage"].includes(value)) return value;
    const label = (document.querySelector("#top-class-badge")?.textContent || "").toLowerCase();
    if (label.includes("guerreiro")) return "fighter";
    if (label.includes("tank")) return "tank";
    if (label.includes("mago")) return "mage";
    return "assassin";
  };

  async function loadRooms() {
    const list = $("arena-online-list");
    try {
      let data = null;
      let queryError = null;
      const rpcResult = await client.rpc("list_arena_rooms");
      if (!rpcResult.error) {
        data = rpcResult.data || [];
      } else {
        console.warn("[Arena Wars] RPC de salas indisponível; tentando leitura pública direta:", rpcResult.error);
        const direct = await client.from("game_rooms")
          .select("id,code,name,host_id,mode,match_type,balance_mode,map_type,max_players,status,created_at")
          .eq("status", "waiting").order("created_at", { ascending: false }).limit(25);
        queryError = direct.error;
        data = direct.data || null;
      }
      if (queryError) throw queryError;
      if (!data?.length) {
        list.innerHTML = '<div style="font-size:12px;color:#a5b9da;padding:8px">Nenhuma sala online aguardando jogadores. Crie uma sala em outro dispositivo e toque em Atualizar.</div>';
        return;
      }
      // RPC retorna player_count; a consulta direta calcula a contagem separadamente.
      if (data.length && data[0].player_count === undefined) {
        const ids = data.map(room => room.id);
        const membersResult = await client.from("room_players").select("room_id").in("room_id", ids);
        if (membersResult.error) throw membersResult.error;
        const countMap = new Map();
        (membersResult.data || []).forEach(member => countMap.set(member.room_id, (countMap.get(member.room_id) || 0) + 1));
        data = data.map(room => ({ ...room, player_count: countMap.get(room.id) || 0 }));
      }
      list.innerHTML = data.map(room => {
        const count = Number(room.player_count) || 0;
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:9px;background:#102754;border:1px solid #35558a;border-radius:9px">
          <div style="min-width:140px;flex:1">
            <b>${escapeHtml(room.name)}</b> <span style="color:#ffd43b;font-size:11px">${escapeHtml(room.code)}</span>
            <div style="font-size:11px;color:#c5dcff">${escapeHtml(room.mode)} · ${room.match_type === "ranked" ? "RANKED" : "NORMAL"} · ${count}/${room.max_players} jogadores</div>
          </div>
          <button type="button" class="cartoon-btn small-btn green-btn" data-join-room="${escapeHtml(room.code)}" ${count >= room.max_players ? "disabled" : ""}>Entrar</button>
        </div>`;
      }).join("");
      list.querySelectorAll("[data-join-room]").forEach(button => {
        button.addEventListener("click", () => joinRoom(button.dataset.joinRoom));
      });
    } catch (error) {
      console.error("[Arena Wars] Falha ao listar salas públicas:", error);
      list.innerHTML = '<div style="font-size:12px;color:#ffb4a2;padding:8px">Erro ao buscar salas. Confira se a atualização SQL de descoberta foi executada.</div>';
      status("Não consegui carregar as salas: " + error.message);
    }
  }

  async function renderCurrentRoom() {
    const target = $("active-room-panel");
    const form = $("create-room-form");
    if (!currentRoom) {
      target.classList.add("hidden"); target.style.display = "none";
      if (form) form.classList.remove("hidden"); return;
    }
    target.classList.remove("hidden"); if (form) form.classList.add("hidden");
    const { data: members, error } = await client.from("room_players")
      .select("user_id,team,class_id,is_ready,joined_at")
      .eq("room_id", currentRoom.id).order("joined_at");
    if (error) { status("Erro ao atualizar participantes: " + error.message); return; }
    const userIds = [...new Set((members || []).map(m => m.user_id))];
    let profiles = [];
    if (userIds.length) {
      const result = await client.from("profiles").select("id,username,account_level").in("id", userIds);
      if (!result.error) profiles = result.data || [];
    }
    const profileMap = new Map(profiles.map(p => [p.id, p]));
    const host = currentRoom.host_id === (await getUser())?.id;
    target.style.display = "block";
    target.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
        <div><b>${escapeHtml(currentRoom.name)}</b><div style="font-size:11px;color:#c5dcff">Código: <strong style="color:#ffd43b">${escapeHtml(currentRoom.code)}</strong> · ${escapeHtml(currentRoom.mode)}</div></div>
        <button type="button" id="arena-copy-code" class="cartoon-btn small-btn blue-btn">Copiar código</button>
      </div>
      <div style="margin-top:9px;font-size:12px;font-weight:900">PARTICIPANTES (${members?.length || 0}/${currentRoom.max_players})</div>
      <div style="display:grid;gap:5px;margin-top:6px">
        ${(members || []).map(m => {
          const p = profileMap.get(m.user_id);
          return `<div style="padding:7px;background:#0b1b3a;border-radius:7px;font-size:12px">${m.team === 0 ? "🔵" : "🔴"} ${escapeHtml(p?.username || "Guerreiro")} ${m.user_id === currentRoom.host_id ? "👑 HOST" : ""} ${m.user_id === (window.arenaOnlineUser?.id) ? "· VOCÊ" : ""} <span style="color:#a5b9da">Nv. ${p?.account_level || 1}</span></div>`;
        }).join("")}
      </div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:9px">
        ${host ? '<button type="button" id="arena-start-battle" class="cartoon-btn small-btn green-btn" ' + ((members?.length === 2 && currentRoom.mode === "1v1") ? '' : 'disabled') + '>⚔️ Iniciar batalha online 1v1</button>' : ''}
        <button type="button" id="arena-leave-room" class="cartoon-btn small-btn danger-btn">${host ? "Encerrar sala" : "Sair da sala"}</button>
      </div>
      <div style="font-size:10px;color:#ffd43b;margin-top:8px">${currentRoom.mode === "1v1" ? "A batalha online 1v1 está disponível quando houver dois jogadores." : "O modo de combate online será liberado em uma próxima etapa. Por enquanto, selecione 1v1."}</div>
    `;
    $("arena-copy-code").onclick = async () => {
      try { await navigator.clipboard.writeText(currentRoom.code); notify("Código copiado: " + currentRoom.code); }
      catch (_) { status("Código da sala: " + currentRoom.code); }
    };
    $("arena-leave-room").onclick = leaveRoom;
    if ($("arena-start-battle")) $("arena-start-battle").onclick = startOnlineBattle;
  }

  function subscribeRoom() {
    if (roomChannel) client.removeChannel(roomChannel);
    roomChannel = client.channel("arena-room-" + currentRoom.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "room_players", filter: "room_id=eq." + currentRoom.id }, () => {
        renderCurrentRoom();
        loadRooms();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "game_rooms", filter: "id=eq." + currentRoom.id }, payload => {
        if (payload.eventType === "DELETE" || payload.new?.status !== "waiting") {
          currentRoom = null;
          status("A sala foi encerrada ou a partida foi iniciada.");
          renderCurrentRoom();
        } else if (payload.new) {
          currentRoom = payload.new;
          renderCurrentRoom();
        }
        loadRooms();
      })
      .subscribe();
  }

  async function createRoom() {
    try {
      const user = await getUser();
      if (!user) return status("Faça login em Conta online antes de criar uma sala.");
      const params = {
        p_name: $("create-room-name").value.trim() || "Arena dos Campeões",
        p_mode: $("create-room-mode").value,
        p_match_type: $("create-room-type")?.value || "normal",
        p_balance_mode: $("create-room-balance")?.value || "standard",
        p_map_type: $("create-room-map").value,
        p_class_id: getClassId()
      };
      status("Criando sala online...");
      const { data, error } = await client.rpc("create_arena_room", params);
      if (error) throw error;
      currentRoom = Array.isArray(data) ? data[0] : data;
      if (!currentRoom?.id) throw new Error("O Supabase não retornou os dados da sala criada.");
      window.arenaOnlineUser = user;
      subscribeRoom();
      await renderCurrentRoom();
      await loadRooms();
      status("Sala criada! Você está na sala como anfitrião. Compartilhe o código.");
      await connectBattleRoom();
    } catch (error) {
      status("Não foi possível criar a sala: " + error.message);
    }
  }

  async function joinRoom(code, options = {}) {
    try {
      const user = await getUser();
      if (!user) throw new Error("Faça login em Conta online antes de entrar em uma sala.");
      status("Entrando na sala " + code + "...");
      const { data, error } = await client.rpc("join_arena_room", {
        p_code: code,
        p_class_id: getClassId()
      });
      if (error) throw error;
      currentRoom = Array.isArray(data) ? data[0] : data;
      if (!currentRoom?.id) throw new Error("A entrada foi processada, mas os dados da sala não foram retornados.");
      window.arenaOnlineUser = user;
      subscribeRoom();
      await renderCurrentRoom();
      await loadRooms();
      status("Você entrou na sala online! Aguardando o anfitrião.");
      await connectBattleRoom();
      return true;
    } catch (error) {
      status("Não foi possível entrar: " + error.message);
      if (options.throwOnError) throw error;
      return false;
    }
  }

  async function leaveRoom() {
    if (!currentRoom) return;
    try {
      const user = await getUser();
      if (currentRoom.host_id === user?.id) {
        const { error } = await client.from("game_rooms").delete().eq("id", currentRoom.id);
        if (error) throw error;
      } else {
        const { error } = await client.from("room_players").delete()
          .eq("room_id", currentRoom.id).eq("user_id", user.id);
        if (error) throw error;
      }
      if (roomChannel) client.removeChannel(roomChannel);
      roomChannel = null;
      if (window.arenaBattleSync?.getConnected()) await window.arenaBattleSync.disconnect();
      battleRoomId = null;
      currentRoom = null;
      status("Você saiu da sala.");
      await renderCurrentRoom();
      await loadRooms();
    } catch (error) {
      status("Não foi possível sair da sala: " + error.message);
    }
  }

  $("btn-create-room").addEventListener("click", event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    createRoom();
  }, true);
  $("btn-join-code").addEventListener("click", event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    joinRoom($("join-room-code").value.trim().toUpperCase());
  }, true);
  $("arena-refresh-rooms").addEventListener("click", loadRooms);
  document.querySelectorAll('[data-open-modal="modal-join-room"]').forEach(button => {
    button.addEventListener("click", () => setTimeout(loadRooms, 0));
  });

  function startRoomDiscovery() {
    if (roomsRealtimeChannel) client.removeChannel(roomsRealtimeChannel);
    roomsRealtimeChannel = client.channel("arena-public-room-discovery")
      .on("postgres_changes", { event: "*", schema: "public", table: "game_rooms" }, () => loadRooms())
      .on("postgres_changes", { event: "*", schema: "public", table: "room_players" }, () => loadRooms())
      .subscribe();
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(() => {
      if (document.visibilityState === "visible") loadRooms();
    }, 3000);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") loadRooms();
  });
  startRoomDiscovery();

  client.auth.onAuthStateChange((_event, session) => {
    if (!session?.user) {
      currentRoom = null;
      if (roomChannel) client.removeChannel(roomChannel);
      roomChannel = null;
      if (window.arenaBattleSync?.getConnected()) window.arenaBattleSync.disconnect();
      battleRoomId = null;
      renderCurrentRoom();
      status("Entre na sua conta para criar ou entrar em salas online.");
    } else {
      status("Conta conectada. Carregando salas online...");
      loadRooms();
    }
  });
  client.auth.getSession().then(({ data }) => {
    if (data.session?.user) {
      status("Conta conectada. Carregando salas online...");
      loadRooms();
    }
  });
  loadRooms();
})();
"use strict";

require("dotenv").config();

const http = require("node:http");
const { URL } = require("node:url");
const { createClient } = require("@supabase/supabase-js");
const { WebSocketServer, WebSocket } = require("ws");
const { makeBattle, configurePlayer, applyInput, stepBattle } = require("./battle-engine");

const PORT = Number(process.env.PORT || 3001);
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error("[Arena Server] Configure SUPABASE_URL e SUPABASE_ANON_KEY.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  realtime: { transport: WebSocket },
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
});

const rooms = new Map();
const clients = new Map();

function send(socket, type, payload = {}) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type, payload, serverTime: Date.now() }));
  }
}

function broadcast(room, type, payload = {}, except = null) {
  // Serializa uma única vez por quadro e reutiliza o pacote para os dois clientes.
  const packet = JSON.stringify({ type, payload, serverTime: Date.now() });
  for (const peer of room.peers.values()) {
    if (peer === except || peer.readyState !== WebSocket.OPEN) continue;
    // Estados antigos não devem formar uma fila atrás de uma conexão lenta.
    // O próximo snapshot contém a posição mais recente e substitui o que foi descartado.
    if (type === "authoritative_state" && peer.bufferedAmount > 48 * 1024) continue;
    peer.send(packet);
  }
}

async function authenticate(token) {
  if (!token) throw new Error("Token de sessão ausente.");
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) throw new Error("Sessão inválida ou expirada.");
  return data.user;
}

async function authorizeRoom(roomId, userId, accessToken) {
  // Matchmaking usa sessões privadas, fora das tabelas de salas públicas.
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    realtime: { transport: WebSocket },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const { data, error } = await userClient.rpc("get_arena_match_session", { p_session_id: roomId });
  if (!error && data && Array.isArray(data.players) && data.players.length === 2 &&
      data.players.some(player => player.userId === userId)) {
    return data;
  }

  // Mantém compatibilidade com salas privadas por código criadas manualmente.
  const [{ data: room, error: roomError }, { data: member, error: memberError }] = await Promise.all([
    userClient.from("game_rooms").select("id,host_id,status,mode,match_type,balance_mode,map_type,name,max_players").eq("id", roomId).maybeSingle(),
    userClient.from("room_players").select("room_id,user_id").eq("room_id", roomId).eq("user_id", userId).maybeSingle()
  ]);
  if (roomError) throw roomError;
  if (memberError) throw memberError;
  if (!room || !member) throw error || new Error("Você não participa desta sala.");
  return room;
}

function getRoom(roomId, roomInfo) {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      hostId: roomInfo.host_id,
      mode: roomInfo.mode || "1v1",
      matchType: roomInfo.match_type || "normal",
      balanceMode: roomInfo.balance_mode || "standard",
      mapType: roomInfo.map_type || "classic",
      name: roomInfo.name || "Arena 1v1",
      isPrivateMatch: Array.isArray(roomInfo.players) && roomInfo.players.length === 2,
      players: Array.isArray(roomInfo.players) ? roomInfo.players : [],
      peers: new Map(),
      battle: null,
      playerSetups: new Map(),
      createdAt: Date.now(),
      lastActivityAt: Date.now()
    };
    rooms.set(roomId, room);
  }
  return room;
}

function removePeer(socket) {
  const identity = clients.get(socket);
  if (!identity) return;
  clients.delete(socket);

  const room = rooms.get(identity.roomId);
  if (!room) return;
  if (room.peers.get(identity.userId) === socket) room.peers.delete(identity.userId);
  room.lastActivityAt = Date.now();

  broadcast(room, "player_disconnected", {
    userId: identity.userId,
    remainingPlayers: room.peers.size
  });
  // A sessão fica viva por 60 segundos para permitir reconexão.
  // A saída do criador da sala não encerra a sessão do adversário.
  if (room.peers.size === 0) {
    setTimeout(() => {
      const current = rooms.get(identity.roomId);
      if (current && current.peers.size === 0 && Date.now() - current.lastActivityAt >= 60000) {
        rooms.delete(identity.roomId);
      }
    }, 61000);
  }
}

const server = http.createServer((req, res) => {
  if (req.url === "/health" || req.url === "/") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({
      service: "arena-wars-game-server",
      status: "online",
      activeSessions: rooms.size,
      connectedPlayers: clients.size
    }));
    return;
  }
  res.writeHead(404);
  res.end("Not found");
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

server.on("upgrade", async (req, socket, head) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname !== "/ws") throw new Error("Rota WebSocket inválida.");
    const accessToken = url.searchParams.get("token");
    const user = await authenticate(accessToken);
    const roomId = url.searchParams.get("roomId");
    if (!roomId) throw new Error("roomId obrigatório.");
    const roomInfo = await authorizeRoom(roomId, user.id, accessToken);

    wss.handleUpgrade(req, socket, head, ws => {
      const room = getRoom(roomId, roomInfo);
      const previous = room.peers.get(user.id);
      if (previous && previous !== ws) previous.close(4001, "Sessão substituída por uma reconexão.");

      room.peers.set(user.id, ws);
      room.lastActivityAt = Date.now();
      clients.set(ws, { userId: user.id, roomId, accessToken });
      ws.isAlive = true;

      send(ws, "connected", {
        roomId,
        userId: user.id,
        hostId: room.hostId,
        isHost: user.id === room.hostId,
        players: [...room.peers.keys()]
      });
      broadcast(room, "player_connected", { userId: user.id, players: [...room.peers.keys()] }, ws);

      // O servidor cria e inicia a sessão assim que os dois participantes entram.
      if (room.isPrivateMatch && room.peers.size === 2 && !room.battle) {
        const ordered = room.players;
        const battlePlayers = ordered.map((player, index) => ({
          id: index === 0 ? "human_p1" : "enemy_0",
          userId: player.userId,
          name: String(player.name || (index === 0 ? "Jogador 1" : "Jogador 2")).slice(0, 32),
          stats: {}, activeBar: []
        }));
        const config = {
          roomId: room.id, hostId: room.hostId, roomName: room.name,
          mode: "1v1", matchType: room.matchType,
          balanceMode: room.balanceMode, mapType: room.mapType,
          players: ordered
        };
        room.battle = makeBattle({ roomId: room.id, mapType: room.mapType, players: battlePlayers });
        for (const [playerId, setup] of room.playerSetups) configurePlayer(room.battle, playerId, setup);
        broadcast(room, "player_action", {
          userId: room.hostId,
          payload: { type: "start", room_id: room.id, config },
          receivedAt: Date.now()
        });
        broadcast(room, "authoritative_started", {
          roomId: room.id, hostId: room.hostId,
          players: battlePlayers.map(player => ({ userId: player.userId, id: player.id }))
        });
        // Publica o primeiro quadro imediatamente: os dois clientes não precisam
        // esperar o próximo intervalo do loop para receber o estado inicial.
        const initialState = stepBattle(room.battle, 0, Date.now());
        broadcast(room, "authoritative_state", initialState);
        console.log(`[Arena Server] Sessão privada ${room.id} iniciada com dois jogadores.`);
      }

      ws.on("pong", () => { ws.isAlive = true; });
      ws.on("message", raw => {
        let message;
        try { message = JSON.parse(raw.toString()); }
        catch { return send(ws, "error", { message: "Mensagem JSON inválida." }); }

        const identity = clients.get(ws);
        const activeRoom = identity && rooms.get(identity.roomId);
        if (!identity || !activeRoom || activeRoom.peers.get(identity.userId) !== ws) return;

        activeRoom.lastActivityAt = Date.now();
        if (message.type === "ping") return send(ws, "pong", { clientTime: message.clientTime || null });

        // Estados oficiais só podem ser publicados pelo anfitrião autenticado.
        // A transmissão passa pelo WebSocket dedicado, evitando o caminho extra
        // do Supabase Realtime para cada snapshot da partida.
        if (message.type === "input") {
          const payload = message.payload && typeof message.payload === "object" ? message.payload : {};
          if (!activeRoom.battle) {
            return send(ws, "error", { message: "A batalha ainda não foi iniciada pelo servidor." });
          }
          if (!applyInput(activeRoom.battle, identity.userId, payload)) {
            return send(ws, "error", { message: "Jogador não pertence à batalha ativa." });
          }
          // Os comandos são consumidos somente pelo motor autoritativo.
          // Não retransmitimos inputs crus ao adversário: ele recebe snapshots
          // oficiais, evitando tráfego duplicado e simulações concorrentes.
          return;
        }

        if (message.type === "action") {
          const payload = message.payload && typeof message.payload === "object" ? message.payload : {};
          if (payload.type === "player_setup") {
            const setup = {
              activeBar: Array.isArray(payload.activeBar) ? payload.activeBar : [],
              stats: payload.stats && typeof payload.stats === "object" ? payload.stats : {}
            };
            activeRoom.playerSetups.set(identity.userId, setup);
            if (activeRoom.battle) configurePlayer(activeRoom.battle, identity.userId, setup);
            return;
          }
          if (payload.type === "start") {
            if (identity.userId !== activeRoom.hostId) return send(ws, "error", { message: "Somente o anfitrião pode iniciar a batalha." });
            if (activeRoom.battle) return send(ws, "error", { message: "Esta sala já possui uma batalha ativa." });
            const config = payload.config && typeof payload.config === "object" ? payload.config : {};
            const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
              realtime: { transport: WebSocket },
              global: { headers: { Authorization: "Bearer " + identity.accessToken } },
              auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
            });
            userClient.from("room_players").select("user_id,class_id").eq("room_id", activeRoom.id)
              .then(({ data, error }) => {
                if (error) throw error;
                const members = (data || []).filter(m => m.user_id);
                const ids = new Set(members.map(m => m.user_id));
                const requested = Array.isArray(config.players) ? config.players : [];
                if (members.length !== 2 || requested.length !== 2 || !ids.has(activeRoom.hostId) ||
                    requested.some(p => !ids.has(p.userId)) || new Set(requested.map(p => p.userId)).size !== 2) {
                  throw new Error("A lista de jogadores não corresponde aos dois membros da sala.");
                }
                const ordered = [requested.find(p => p.userId === activeRoom.hostId), requested.find(p => p.userId !== activeRoom.hostId)];
                const battlePlayers = ordered.map((p, i) => ({
                  id: i === 0 ? "human_p1" : "enemy_0", userId: p.userId,
                  name: String(p.name || "Jogador").slice(0, 32), stats: {}, activeBar: []
                }));
                activeRoom.battle = makeBattle({ roomId: activeRoom.id, mapType: activeRoom.mapType || "classic", players: battlePlayers });
                for (const [userId, setup] of activeRoom.playerSetups) configurePlayer(activeRoom.battle, userId, setup);
                // Primeiro informa o adversário para criar a tela local da partida; em seguida,
                // o evento autoritativo troca os dois clientes para os snapshots do servidor.
                broadcast(activeRoom, "player_action", {
                  userId: identity.userId,
                  payload: { type: "start", room_id: activeRoom.id, config },
                  receivedAt: Date.now()
                }, ws);
                broadcast(activeRoom, "authoritative_started", { roomId: activeRoom.id, hostId: activeRoom.hostId, players: battlePlayers.map(p => ({ userId: p.userId, id: p.id })) });
              })
              .catch(error => {
                console.warn("[Arena Server] Não foi possível iniciar motor autoritativo:", error.message);
                send(ws, "error", { message: error.message || "Falha ao preparar batalha no servidor." });
              });
            return;
          }
          broadcast(activeRoom, "player_action", { userId: identity.userId, payload, receivedAt: Date.now() }, ws);
          return;
        }

        // Compatibilidade temporária com snapshots antigos até a troca do cliente.
        if (message.type === "state") {
          if (activeRoom.battle) {
            return send(ws, "error", { message: "A simulação desta sala já pertence ao servidor dedicado." });
          }
          if (identity.userId !== activeRoom.hostId) {
            return send(ws, "error", { message: "Somente o anfitrião pode enviar o estado da partida." });
          }
          const statePacket = message.payload && typeof message.payload === "object" ? message.payload : {};
          broadcast(activeRoom, "state", {
            ...statePacket,
            room_id: activeRoom.id,
            host_id: activeRoom.hostId,
            sent_at: Date.now()
          }, ws);
          return;
        }

        send(ws, "error", { message: "Tipo de mensagem não permitido." });
      });

      ws.on("close", () => removePeer(ws));
      ws.on("error", () => removePeer(ws));
    });
  } catch (error) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
    socket.destroy();
  }
});

const TICK_MS = 1000 / 30;
const simulationLoop = setInterval(() => {
  const now = Date.now();
  for (const activeRoom of rooms.values()) {
    if (!activeRoom.battle || activeRoom.battle.gameOver) continue;
    const state = stepBattle(activeRoom.battle, TICK_MS / 1000, now);
    broadcast(activeRoom, "authoritative_state", state);
    if (state.gameOver) broadcast(activeRoom, "authoritative_result", { winner: state.winner, roomId: activeRoom.id, revision: state.revision });
  }
}, TICK_MS);

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[Arena Server] Escutando na porta ${PORT}`);
});

function shutdown() {
  clearInterval(heartbeat);
  clearInterval(simulationLoop);
  for (const ws of wss.clients) ws.close(1001, "Servidor reiniciando.");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

import { createServer } from "http";
import { Server } from "socket.io";

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: { origin: "*" }
});

const rooms = new Map();

/* ---------- HELPERS ---------- */

function emitRoomState(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;

  io.to(roomId).emit("ROOM_STATE", {
    roomId: room.roomId,
    adminId: room.adminId,
    state: room.state,
    round: room.round,
    players: Array.from(room.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      latency: Math.round(p.latency)
    }))
  });
}

function finishRound(room) {
  room.state = "FINISHED";

  if (room.timeoutId) {
    clearTimeout(room.timeoutId);
    room.timeoutId = null;
  }

  const leaderboard = [...room.players.values()]
    .filter(p => p.reactionTime !== null && p.reactionTime !== Infinity)
    .sort((a, b) => a.reactionTime - b.reactionTime)
    .map(p => ({
      name: p.name,
      reactionTime: Math.round(p.reactionTime)
    }));

  io.to(room.roomId).emit("LEADERBOARD", leaderboard);
  emitRoomState(room.roomId);
}

function startGoPhase(room) {
  room.state = "GO";
  room.goTime = Date.now();

  room.players.forEach(p => {
    p.reacted = false;
    p.reactionTime = null;
    p.goOffset = null;
  });

  // 🔥 authoritative GO
  io.to(room.roomId).emit("GO", {
    serverGoTime: room.goTime
  });

  emitRoomState(room.roomId);

  room.timeoutId = setTimeout(() => {
    finishRound(room);
  }, 3000);
}

/* ---------- SOCKETS ---------- */

io.on("connection", (socket) => {
  console.log("Connected:", socket.id);

  socket.on("JOIN_ROOM", ({ roomId, name }) => {
    if (!roomId || !name) return;

    socket.join(roomId);

    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        roomId,
        adminId: socket.id,
        state: "LOBBY",
        round: 1,
        goTime: null,
        timeoutId: null,
        players: new Map()
      });
    }

    const room = rooms.get(roomId);

    room.players.set(socket.id, {
      id: socket.id,
      name,
      reacted: false,
      reactionTime: null,
      latency: 0,
      pings: [],
      goOffset: null
    });

    emitRoomState(roomId);

    // latency measurement
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        socket.emit("PING", Date.now());
      }, i * 200);
    }
  });

  socket.on("PONG", (sentAt) => {
    const rtt = Date.now() - sentAt;

    const room = [...rooms.values()].find(r => r.players.has(socket.id));
    if (!room) return;

    const player = room.players.get(socket.id);
    if (!player) return;

    player.pings.push(rtt);
    if (player.pings.length > 5) player.pings.shift();

    if (player.pings.length === 5) {
      const sorted = [...player.pings].sort((a, b) => a - b);
      player.latency = sorted[2] / 2;
    }
  });

  socket.on("GO_ACK", ({ clientGoTime }) => {
    const room = [...rooms.values()].find(r => r.players.has(socket.id));
    if (!room) return;

    const player = room.players.get(socket.id);
    if (!player) return;

    // offset between client clock and server GO
    player.goOffset = clientGoTime - room.goTime;
  });

  socket.on("START_ROUND", () => {
    const room = [...rooms.values()].find(r => r.adminId === socket.id);
    if (!room) return;

    if (room.state !== "LOBBY" && room.state !== "FINISHED") return;

    room.state = "ARMED";
    room.round += 1;
    emitRoomState(room.roomId);

    const delay = 1000 + Math.random() * 2000;
    setTimeout(() => startGoPhase(room), delay);
  });

  socket.on("PLAYER_CLICK", ({ clientClickTime }) => {
    const room = [...rooms.values()].find(r => r.players.has(socket.id));
    if (!room) return;

    const player = room.players.get(socket.id);

    if (room.state !== "GO") {
      player.reacted = true;
      player.reactionTime = Infinity;
      return;
    }

    if (player.reacted || player.goOffset === null) return;

    player.reacted = true;

    const corrected =
      clientClickTime -
      player.goOffset -
      player.latency -
      room.goTime;

    player.reactionTime = Math.max(0, corrected);

    const allDone = [...room.players.values()].every(p => p.reacted);
    if (allDone) finishRound(room);
  });

  socket.on("disconnect", () => {
    for (const room of rooms.values()) {
      if (room.players.has(socket.id)) {
        room.players.delete(socket.id);

        if (room.adminId === socket.id) {
          const next = room.players.values().next().value;
          room.adminId = next ? next.id : null;
        }

        emitRoomState(room.roomId);
      }
    }
  });
});

/* ---------- SERVER ---------- */

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log("Server running on port", PORT);
});

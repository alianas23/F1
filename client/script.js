const socket = io("f1-production-91a9.up.railway.app");

let myId = null;
let localGoTime = null;

const joinBtn = document.getElementById("join");
const playersEl = document.getElementById("players");
const stateEl = document.getElementById("state");
const startBtn = document.getElementById("startRound");
const reactBtn = document.getElementById("react");
const leaderboardEl = document.getElementById("leaderboard");

socket.on("connect", () => {
  myId = socket.id;
});

joinBtn.onclick = () => {
  const name = document.getElementById("name").value;
  const roomId = document.getElementById("room").value;
  socket.emit("JOIN_ROOM", { roomId, name });
};

startBtn.onclick = () => {
  socket.emit("START_ROUND");
};

reactBtn.onclick = () => {
  socket.emit("PLAYER_CLICK", {
    clientClickTime: performance.now()
  });
  reactBtn.disabled = true;
};

socket.on("PING", (sentAt) => {
  socket.emit("PONG", sentAt);
});

socket.on("GO", () => {
  localGoTime = performance.now();
  socket.emit("GO_ACK", { clientGoTime: localGoTime });
});

socket.on("ROOM_STATE", ({ players, adminId, state, round }) => {
  playersEl.innerHTML = "";
  players.forEach(p => {
    const li = document.createElement("li");
    li.textContent =
      p.name +
      (p.id === adminId ? " (admin)" : "") +
      ` — ${p.latency}ms`;
    playersEl.appendChild(li);
  });

  stateEl.textContent = `Round ${round} — ${state}`;
  reactBtn.disabled = state !== "GO";

  if (state === "ARMED") leaderboardEl.innerHTML = "";

  if (myId === adminId && (state === "LOBBY" || state === "FINISHED")) {
    startBtn.style.display = "inline-block";
  } else {
    startBtn.style.display = "none";
  }
});

socket.on("LEADERBOARD", (players) => {
  leaderboardEl.innerHTML = "";
  players.forEach(p => {
    const li = document.createElement("li");
    li.textContent = `${p.name} — ${p.reactionTime} ms`;
    leaderboardEl.appendChild(li);
  });
});

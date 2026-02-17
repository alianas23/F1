const socket = io("f1-production-91a9.up.railway.app"); // <-- real URL

let myId = null;
let canClick = false;
let localGoTime = null;
let lightsOff = 0;

const joinBtn = document.getElementById("join");
const startBtn = document.getElementById("startRound");
const statusEl = document.getElementById("status");
const leaderboardEl = document.getElementById("leaderboard");
const lightEls = document.querySelectorAll(".light");

/* ---------- SOCKET ---------- */

socket.on("connect", () => {
  myId = socket.id;
});

/* ---------- JOIN ---------- */

joinBtn.onclick = () => {
  const name = document.getElementById("name").value;
  const roomId = document.getElementById("room").value;
  socket.emit("JOIN_ROOM", { roomId, name });
};

startBtn.onclick = () => {
  socket.emit("START_ROUND");
};

/* ---------- GLOBAL CLICK ---------- */

document.addEventListener("pointerdown", () => {
  if (!canClick) {
    statusEl.textContent = "FALSE START";
    socket.emit("PLAYER_CLICK", { clientClickTime: Infinity });
    return;
  }

  canClick = false;

  socket.emit("PLAYER_CLICK", {
    clientClickTime: performance.now()
  });
});

/* ---------- SERVER EVENTS ---------- */

socket.on("PING", (sentAt) => {
  socket.emit("PONG", sentAt);
});

socket.on("ROOM_STATE", ({ players, adminId, state }) => {
  statusEl.textContent =
    state === "GO" ? "WAIT…" :
    state === "FINISHED" ? "RESULTS" :
    "READY";

  if (myId === adminId && (state === "LOBBY" || state === "FINISHED")) {
    startBtn.style.display = "inline-block";
  } else {
    startBtn.style.display = "none";
  }

  if (state === "ARMED") {
    resetLights();
    canClick = false;
  }
});

/* ---------- GO → LIGHTS OUT ---------- */

socket.on("GO", () => {
  startLightsOut();
});

function startLightsOut() {
  lightsOff = 0;
  canClick = false;
  statusEl.textContent = "";

  const interval = setInterval(() => {
    if (lightsOff < 5) {
      lightEls[lightsOff].classList.remove("on");
      lightsOff++;
    }

    if (lightsOff === 5) {
      clearInterval(interval);
      localGoTime = performance.now();
      canClick = true;
    }
  }, 120); // tune if needed
}

/* ---------- LEADERBOARD ---------- */

socket.on("LEADERBOARD", (players) => {
  leaderboardEl.innerHTML = "";
  players.forEach(p => {
    const li = document.createElement("li");
    li.textContent = `${p.name} — ${p.reactionTime} ms`;
    leaderboardEl.appendChild(li);
  });
});

/* ---------- UTIL ---------- */

function resetLights() {
  lightEls.forEach(l => l.classList.add("on"));
}

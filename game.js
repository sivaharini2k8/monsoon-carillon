const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

// Game states
const GAME_STATES = Object.freeze({
  MENU: "Menu",
  PLAYING: "Playing",
  PAUSED: "Paused",
  WIN: "Win",
  LOSE: "Lose",
});

let gameState = GAME_STATES.MENU;
let selectedBellIndex = 0;

// Required harmonic chord in zigzag order across the paddy terraces
const REQUIRED_COMBINATION = [0, 1, 2, 3, 4, 5]; // C5 -> D5 -> E5 -> G5 -> A5 -> C6
let combinationProgress = 0;
let comboFeedbackTimer = 0;
let comboFeedbackText = "";
let winDelayTimer = 0;

function resetPuzzle() {
  combinationProgress = 0;
  comboFeedbackTimer = 0;
  comboFeedbackText = "";
  winDelayTimer = 0;
  for (const t of terraces) {
    t.gateUnlocked = false;
    t.gateOpen = 0;
  }
}

function setState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) return;
  if (gameState === nextState) return;
  if (
    nextState === GAME_STATES.PLAYING &&
    (gameState === GAME_STATES.MENU ||
      gameState === GAME_STATES.WIN ||
      gameState === GAME_STATES.LOSE)
  ) {
    resetPuzzle();
  }
  gameState = nextState;
}

// Keyboard state-switching & bell controls
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();

  if (gameState === GAME_STATES.MENU && (key === "enter" || key === " ")) {
    e.preventDefault();
    setState(GAME_STATES.PLAYING);
  } else if (gameState === GAME_STATES.PLAYING) {
    if (key === "p" || key === "escape") {
      setState(GAME_STATES.PAUSED);
    } else if (key === "w") {
      setState(GAME_STATES.WIN);
    } else if (key === "l") {
      setState(GAME_STATES.LOSE);
    } else if (key >= "1" && key <= "6") {
      const idx = Number(key) - 1;
      if (bells[idx]) {
        selectedBellIndex = idx;
        ringBell(bells[idx]);
      }
    } else if (key === "arrowleft" || key === "arrowup" || key === "a") {
      e.preventDefault();
      selectedBellIndex = (selectedBellIndex - 1 + bells.length) % bells.length;
    } else if (key === "arrowright" || key === "arrowdown" || key === "d") {
      e.preventDefault();
      selectedBellIndex = (selectedBellIndex + 1) % bells.length;
    } else if (key === " " || key === "enter") {
      e.preventDefault();
      if (bells[selectedBellIndex]) {
        ringBell(bells[selectedBellIndex]);
      }
    }
  } else if (gameState === GAME_STATES.PAUSED) {
    if (key === "p" || key === "escape" || key === "enter" || key === " ") {
      e.preventDefault();
      setState(GAME_STATES.PLAYING);
    }
  } else if (gameState === GAME_STATES.WIN || gameState === GAME_STATES.LOSE) {
    if (key === "enter" || key === " " || key === "r") {
      e.preventDefault();
      setState(GAME_STATES.MENU);
    }
  }
});

// Interactive tuned carillon bells mounted across the paddy terraces
const bells = [
  { id: 0, note: "1", freq: 523.25, terraceIndex: 0, x: 74,  color: "#e6b85c", glow: "rgba(246, 208, 120, 0.7)" },
  { id: 1, note: "2", freq: 587.33, terraceIndex: 0, x: 268, color: "#dfb052", glow: "rgba(240, 200, 112, 0.7)" },
  { id: 2, note: "3", freq: 659.25, terraceIndex: 1, x: 86,  color: "#d9a94c", glow: "rgba(235, 196, 108, 0.7)" },
  { id: 3, note: "4", freq: 783.99, terraceIndex: 2, x: 274, color: "#e8c26d", glow: "rgba(248, 214, 130, 0.7)" },
  { id: 4, note: "5", freq: 880.0,  terraceIndex: 3, x: 96,  color: "#e0b558", glow: "rgba(242, 204, 118, 0.7)" },
  { id: 5, note: "6", freq: 1046.5, terraceIndex: 4, x: 268, color: "#f0cb78", glow: "rgba(255, 226, 146, 0.75)" },
].map((b) => ({
  ...b,
  y: 0, // computed from terrace position below
  radius: 17,
  ring: 0, // 0..1 animation intensity
  swing: 0,
  hovered: false,
}));

// Simple Web Audio API chime synthesizer for tuned bells
let audioCtx = null;

function playBellTone(freq) {
  try {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const overtoneGain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2.0, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.4);

    overtoneGain.gain.setValueAtTime(0.001, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.45);
    overtone.stop(now + 0.7);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * WIDTH,
    y: ((e.clientY - rect.top) / rect.height) * HEIGHT,
  };
}

function getBellAt(x, y) {
  for (const bell of bells) {
    const dx = x - bell.x;
    const dy = y - bell.y;
    if (Math.hypot(dx, dy) <= bell.radius + 8) {
      return bell;
    }
  }
  return null;
}

function ringBell(bell) {
  bell.ring = 1;
  bell.swing = 1;
  playBellTone(bell.freq);

  if (gameState !== GAME_STATES.PLAYING) return;

  const expectedId = REQUIRED_COMBINATION[combinationProgress];
  if (bell.id === expectedId) {
    combinationProgress++;
    const gateIndex = Math.min(terraces.length - 1, bell.terraceIndex);
    if (terraces[gateIndex]) {
      terraces[gateIndex].gateUnlocked = true;
    }
    comboFeedbackText = `${bell.note} matched! (${combinationProgress}/${REQUIRED_COMBINATION.length})`;
    comboFeedbackTimer = 1.6;

    if (combinationProgress >= REQUIRED_COMBINATION.length) {
      for (const t of terraces) t.gateUnlocked = true;
      comboFeedbackText = "Harmonic Chord Unlocked!";
      comboFeedbackTimer = 2.0;
      winDelayTimer = 0.85;
    }
  } else {
    // Allow starting over immediately if player hits the first bell
    resetPuzzle();
    if (bell.id === REQUIRED_COMBINATION[0]) {
      combinationProgress = 1;
      if (terraces[0]) terraces[0].gateUnlocked = true;
      comboFeedbackText = `${bell.note} matched! (1/${REQUIRED_COMBINATION.length})`;
      comboFeedbackTimer = 1.6;
    } else {
      comboFeedbackText = `Wrong bell — start with ${bells[REQUIRED_COMBINATION[0]].note}`;
      comboFeedbackTimer = 1.8;
    }
  }
}

canvas.addEventListener("mousemove", (e) => {
  if (gameState !== GAME_STATES.PLAYING) {
    bells.forEach((b) => (b.hovered = false));
    canvas.style.cursor = "pointer";
    return;
  }
  const { x, y } = getCanvasCoords(e);
  const hit = getBellAt(x, y);
  bells.forEach((b) => (b.hovered = b === hit));
  if (hit) {
    selectedBellIndex = hit.id;
  }
  canvas.style.cursor = hit ? "pointer" : "default";
});

// Basic click/tap state-switching & bell interaction
canvas.addEventListener("click", (e) => {
  if (gameState === GAME_STATES.MENU || gameState === GAME_STATES.PAUSED) {
    setState(GAME_STATES.PLAYING);
  } else if (gameState === GAME_STATES.WIN || gameState === GAME_STATES.LOSE) {
    setState(GAME_STATES.MENU);
  } else if (gameState === GAME_STATES.PLAYING) {
    const { x, y } = getCanvasCoords(e);
    const bell = getBellAt(x, y);
    if (bell) {
      selectedBellIndex = bell.id;
      ringBell(bell);
    }
  }
});

// Animated raindrops
const raindrops = Array.from({ length: 90 }, () => ({
  x: Math.random() * WIDTH,
  y: Math.random() * HEIGHT,
  len: 10 + Math.random() * 14,
  speed: 260 + Math.random() * 160,
  alpha: 0.18 + Math.random() * 0.25,
}));

// Splash ripples on flooded terraces
const ripples = Array.from({ length: 14 }, () => ({
  x: 30 + Math.random() * (WIDTH - 60),
  y: 230 + Math.random() * (HEIGHT - 250),
  radius: Math.random() * 10,
  maxRadius: 8 + Math.random() * 8,
  speed: 14 + Math.random() * 10,
}));

// Drifting monsoon clouds
const clouds = [
  { x: 40, y: 42, scale: 1.0, speed: 6, color: "rgba(44, 58, 71, 0.75)" },
  { x: 220, y: 60, scale: 1.25, speed: 4.5, color: "rgba(37, 49, 61, 0.8)" },
  { x: 130, y: 26, scale: 0.85, speed: 7.5, color: "rgba(58, 74, 88, 0.7)" },
  { x: 300, y: 34, scale: 0.9, speed: 5.5, color: "rgba(49, 64, 78, 0.75)" },
];

// Paddy terrace definitions (top to bottom)
const terraces = [
  {
    y: 215,
    h: 58,
    curve: -14,
    waterTop: "#4d7f7a",
    waterBot: "#3a6964",
    bundTop: "#5c8c42",
    bundSide: "#3d6129",
    sluiceX: 118,
    sluiceW: 26,
  },
  {
    y: 278,
    h: 68,
    curve: 16,
    waterTop: "#457870",
    waterBot: "#325e57",
    bundTop: "#538239",
    bundSide: "#365724",
    sluiceX: 222,
    sluiceW: 30,
  },
  {
    y: 352,
    h: 76,
    curve: -18,
    waterTop: "#3e7066",
    waterBot: "#2c544d",
    bundTop: "#4b7832",
    bundSide: "#2f4d1f",
    sluiceX: 146,
    sluiceW: 32,
  },
  {
    y: 434,
    h: 84,
    curve: 18,
    waterTop: "#38685d",
    waterBot: "#264b43",
    bundTop: "#436e2c",
    bundSide: "#29451b",
    sluiceX: 204,
    sluiceW: 36,
  },
  {
    y: 524,
    h: 76,
    curve: -12,
    waterTop: "#315e54",
    waterBot: "#204039",
    bundTop: "#3b6326",
    bundSide: "#223b16",
    sluiceX: 165,
    sluiceW: 38,
  },
];

// Assign bell vertical positions based on their paddy terrace
for (const bell of bells) {
  const t = terraces[bell.terraceIndex];
  if (t) {
    bell.y = t.y + t.h * 0.42;
  }
}

// Rice sprout tufts positioned across each terrace
const sprouts = terraces.flatMap((t, idx) => {
  const list = [];
  const count = 12 + idx * 3;
  for (let i = 0; i < count; i++) {
    const x = 18 + (i / (count - 1)) * (WIDTH - 36) + (Math.sin(i * 7 + idx) * 6);
    if (Math.abs(x - (t.sluiceX + t.sluiceW / 2)) < t.sluiceW * 0.9) continue;
    const rowOffset = (i % 2 === 0 ? 0.34 : 0.66) * t.h;
    list.push({
      x,
      y: t.y + rowOffset + Math.sin(i * 3 + idx) * 4,
      h: 7 + (idx * 1.1) + (i % 3) * 1.5,
      phase: i * 0.7 + idx * 1.3,
    });
  }
  return list;
});

function drawSkyAndClouds(time) {
  const sky = ctx.createLinearGradient(0, 0, 0, 240);
  sky.addColorStop(0, "#1f2b38");
  sky.addColorStop(0.55, "#334756");
  sky.addColorStop(1, "#5c757e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, 250);

  // Soft monsoon mist glow near the horizon
  const mist = ctx.createLinearGradient(0, 145, 0, 235);
  mist.addColorStop(0, "rgba(180, 205, 205, 0)");
  mist.addColorStop(1, "rgba(180, 205, 205, 0.28)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, 145, WIDTH, 95);

  // Drifting clouds
  for (const c of clouds) {
    const cx = ((c.x + time * c.speed) % (WIDTH + 160)) - 80;
    ctx.save();
    ctx.translate(cx, c.y);
    ctx.scale(c.scale, c.scale);
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.arc(24, -8, 30, 0, Math.PI * 2);
    ctx.arc(54, 0, 24, 0, Math.PI * 2);
    ctx.arc(28, 8, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawDistantHills() {
  // Far misty hill
  ctx.fillStyle = "#3f5856";
  ctx.beginPath();
  ctx.moveTo(0, 195);
  ctx.quadraticCurveTo(95, 118, 195, 165);
  ctx.quadraticCurveTo(285, 125, WIDTH, 178);
  ctx.lineTo(WIDTH, 240);
  ctx.lineTo(0, 240);
  ctx.closePath();
  ctx.fill();

  // Mid hill
  ctx.fillStyle = "#355342";
  ctx.beginPath();
  ctx.moveTo(0, 210);
  ctx.quadraticCurveTo(120, 152, 235, 192);
  ctx.quadraticCurveTo(310, 164, WIDTH, 198);
  ctx.lineTo(WIDTH, 245);
  ctx.lineTo(0, 245);
  ctx.closePath();
  ctx.fill();

  // Near green hillside base
  ctx.fillStyle = "#2f572e";
  ctx.beginPath();
  ctx.moveTo(0, 218);
  ctx.quadraticCurveTo(180, 195, WIDTH, 214);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();
}

function drawTerrace(t, time) {
  const { y, h, curve, waterTop, waterBot, bundTop, bundSide } = t;

  // Bund outer drop (grassy embankment wall)
  ctx.fillStyle = bundSide;
  ctx.beginPath();
  ctx.moveTo(0, y + h);
  ctx.quadraticCurveTo(WIDTH / 2, y + h + curve, WIDTH, y + h);
  ctx.lineTo(WIDTH, y + h + 18);
  ctx.lineTo(0, y + h + 18);
  ctx.closePath();
  ctx.fill();

  // Flooded paddy water surface
  const wGrad = ctx.createLinearGradient(0, y, 0, y + h);
  wGrad.addColorStop(0, waterTop);
  wGrad.addColorStop(1, waterBot);
  ctx.fillStyle = wGrad;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.quadraticCurveTo(WIDTH / 2, y + curve * 0.6, WIDTH, y);
  ctx.lineTo(WIDTH, y + h);
  ctx.quadraticCurveTo(WIDTH / 2, y + h + curve, 0, y + h);
  ctx.closePath();
  ctx.fill();

  // Subtle flowing water sheen lines
  ctx.save();
  ctx.strokeStyle = "rgba(195, 232, 224, 0.16)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const lineY = y + 14 + i * (h * 0.28);
    const offset = ((time * (18 + i * 6) + i * 47) % (WIDTH + 60)) - 30;
    ctx.beginPath();
    ctx.moveTo(offset, lineY);
    ctx.lineTo(offset + 34, lineY + 1);
    ctx.stroke();
  }
  ctx.restore();

  // Top grass bund rim
  ctx.strokeStyle = bundTop;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, y);
  ctx.quadraticCurveTo(WIDTH / 2, y + curve * 0.6, WIDTH + 4, y);
  ctx.stroke();

  // Highlight along bund rim
  ctx.strokeStyle = "rgba(164, 214, 118, 0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, y - 2);
  ctx.quadraticCurveTo(WIDTH / 2, y + curve * 0.6 - 2, WIDTH + 4, y - 2);
  ctx.stroke();
}

function drawSluiceChannel(t, nextT, time) {
  const sx = t.sluiceX;
  const sw = t.sluiceW;
  const sy = t.y + 4;
  const sh = t.h - 4;

  // Channel walls (wet stone)
  ctx.fillStyle = "#3a4442";
  ctx.fillRect(sx - 5, sy, sw + 10, sh + 12);

  // Flowing water inside the channel
  const chGrad = ctx.createLinearGradient(sx, sy, sx, sy + sh + 12);
  chGrad.addColorStop(0, "#62a6a0");
  chGrad.addColorStop(1, "#3f7d78");
  ctx.fillStyle = chGrad;
  ctx.fillRect(sx, sy, sw, sh + 12);

  // Animated flow streaks inside sluice channel
  ctx.strokeStyle = "rgba(218, 247, 242, 0.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const lx = sx + 5 + i * ((sw - 10) / 2);
    const shift = (time * 48 + i * 19) % (sh + 6);
    ctx.beginPath();
    ctx.moveTo(lx, sy + shift);
    ctx.lineTo(lx, Math.min(sy + sh + 10, sy + shift + 12));
    ctx.stroke();
  }

  // Animated acoustic sluice gate (slides open & glows when unlocked)
  const openAmt = t.gateOpen || 0;
  const halfW = sw / 2 + 2;
  const slide = openAmt * (sw * 0.55);

  // Left gate leaf
  ctx.fillStyle = "#5c4028";
  ctx.fillRect(sx - 4 - slide, sy - 3, halfW + 2, 7);
  ctx.fillStyle = "#7a5838";
  ctx.fillRect(sx - 3 - slide, sy - 3, halfW + 1, 2);

  // Right gate leaf
  ctx.fillStyle = "#5c4028";
  ctx.fillRect(sx + sw / 2 + slide, sy - 3, halfW + 2, 7);
  ctx.fillStyle = "#7a5838";
  ctx.fillRect(sx + sw / 2 + slide, sy - 3, halfW + 1, 2);

  // Glowing acoustic wave along the opening gap
  if (openAmt > 0.05) {
    ctx.strokeStyle = `rgba(170, 255, 240, ${(0.25 + openAmt * 0.65).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + sw / 2 - slide + 2, sy);
    ctx.lineTo(sx + sw / 2 + slide - 2, sy);
    ctx.stroke();

    ctx.fillStyle = `rgba(130, 240, 224, ${(openAmt * 0.45).toFixed(3)})`;
    ctx.fillRect(sx - 6, sy - 5, 3, 12);
    ctx.fillRect(sx + sw + 3, sy - 5, 3, 12);
  }

  // Spillway cascade into the next terrace
  if (nextT) {
    const fallY = t.y + t.h;
    const fallH = nextT.y - fallY + 12;
    const fallGrad = ctx.createLinearGradient(sx, fallY, sx, fallY + fallH);
    fallGrad.addColorStop(0, "rgba(170, 230, 224, 0.8)");
    fallGrad.addColorStop(1, "rgba(110, 190, 184, 0.25)");
    ctx.fillStyle = fallGrad;
    ctx.fillRect(sx + 2, fallY, sw - 4, fallH);

    // Animated foam streaks at the cascade bottom
    ctx.fillStyle = "rgba(230, 250, 248, 0.55)";
    const foamPulse = Math.sin(time * 8 + sx) * 2;
    ctx.beginPath();
    ctx.ellipse(sx + sw / 2, nextT.y + 8, sw * 0.65 + foamPulse, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawZigzagPath() {
  if (gameState !== GAME_STATES.PLAYING) return;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  for (let i = 0; i < REQUIRED_COMBINATION.length - 1; i++) {
    const a = bells[REQUIRED_COMBINATION[i]];
    const b = bells[REQUIRED_COMBINATION[i + 1]];
    if (!a || !b) continue;
    ctx.strokeStyle =
      i < combinationProgress - 1
        ? "rgba(154, 240, 210, 0.85)"
        : "rgba(255, 229, 143, 0.35)";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawBells(dt, time) {
  for (const bell of bells) {
    if (bell.ring > 0) {
      bell.ring = Math.max(0, bell.ring - dt * 1.15);
    }
    if (bell.swing > 0) {
      bell.swing = Math.max(0, bell.swing - dt * 1.6);
    }

    const angle = Math.sin(time * 22 + bell.id) * 0.22 * bell.swing;

    ctx.save();
    // Bamboo/timber post & crossbeam behind the bell
    ctx.strokeStyle = "#4d3622";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bell.x - 18, bell.y + 24);
    ctx.lineTo(bell.x - 18, bell.y - 24);
    ctx.lineTo(bell.x + 18, bell.y - 24);
    ctx.lineTo(bell.x + 18, bell.y + 24);
    ctx.stroke();

    const isSelected = gameState === GAME_STATES.PLAYING && bell.id === selectedBellIndex;

    // Expanding sound wave ring when rung
    if (bell.ring > 0) {
      const waveR = bell.radius + (1 - bell.ring) * 34;
      ctx.strokeStyle = `rgba(255, 224, 130, ${(bell.ring * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, waveR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle hover/selected/active halo
    if (bell.hovered || isSelected || bell.ring > 0.1) {
      const haloGrad = ctx.createRadialGradient(bell.x, bell.y, 4, bell.x, bell.y, 32);
      haloGrad.addColorStop(0, bell.glow);
      haloGrad.addColorStop(1, "rgba(255, 220, 130, 0)");
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, 32, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp selection ring around the active bell
    if (isSelected) {
      ctx.strokeStyle = "#ffe58f";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(bell.x, bell.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Pivot around the top hanger
    ctx.translate(bell.x, bell.y - 20);
    ctx.rotate(angle);

    // Hanging cord
    ctx.strokeStyle = "#cbb594";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 6);
    ctx.stroke();

    // Bell body
    const bodyGrad = ctx.createLinearGradient(-14, 6, 14, 28);
    bodyGrad.addColorStop(0, "#f5dc93");
    bodyGrad.addColorStop(0.5, bell.color);
    bodyGrad.addColorStop(1, "#9a6f28");
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = bell.hovered ? "#fff3c4" : "#6e4e18";
    ctx.lineWidth = bell.hovered ? 2 : 1.5;

    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.quadraticCurveTo(-13, 18, -16, 28);
    ctx.lineTo(16, 28);
    ctx.quadraticCurveTo(13, 18, 7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bell rim highlight
    ctx.fillStyle = "#fce7a2";
    ctx.beginPath();
    ctx.ellipse(0, 28, 16, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Clapper ball
    ctx.fillStyle = "#6e4e18";
    ctx.beginPath();
    ctx.arc(0, 31, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Bell number label (1-6 only)
    ctx.fillStyle = "#3b280b";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(bell.note, 0, 19);

    ctx.restore();
  }
}

function drawRiceSprouts(time) {
  ctx.strokeStyle = "#76b852";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  for (const s of sprouts) {
    const sway = Math.sin(time * 2.2 + s.phase) * 2.4;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(s.x + sway * 0.5, s.y - s.h * 0.6, s.x - 3 + sway, s.y - s.h);
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(s.x + sway * 0.5, s.y - s.h * 0.6, s.x + 3 + sway, s.y - s.h + 1);
    ctx.stroke();
  }
}

function drawRipples(dt) {
  ctx.lineWidth = 1;
  for (const r of ripples) {
    r.radius += r.speed * dt;
    if (r.radius > r.maxRadius) {
      r.radius = 0.5;
      r.x = 24 + Math.random() * (WIDTH - 48);
      r.y = 228 + Math.random() * (HEIGHT - 245);
    }
    const alpha = Math.max(0, 1 - r.radius / r.maxRadius) * 0.35;
    ctx.strokeStyle = `rgba(210, 240, 236, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRain(dt) {
  ctx.lineWidth = 1;
  for (const d of raindrops) {
    d.x -= d.speed * 0.16 * dt;
    d.y += d.speed * dt;
    if (d.y > HEIGHT) {
      d.y = -d.len;
      d.x = Math.random() * (WIDTH + 60);
    }
    ctx.strokeStyle = `rgba(205, 228, 235, ${d.alpha})`;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * 0.16, d.y + d.len);
    ctx.stroke();
  }
}

function drawOverlayCard(title, subtitle, accentColor) {
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 32, 0.62)";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "rgba(22, 34, 46, 0.88)";
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(42, 215, WIDTH - 84, 150, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e8f3ef";
  ctx.font = "bold 26px system-ui, sans-serif";
  ctx.fillText(title, WIDTH / 2, 268);

  ctx.fillStyle = "#b7cec8";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText(subtitle, WIDTH / 2, 314);
  ctx.restore();
}

function drawStateOverlay() {
  if (gameState === GAME_STATES.MENU) {
    drawOverlayCard("Monsoon Carillon", "Click or press Enter to Play", "#76b852");
  } else if (gameState === GAME_STATES.PLAYING) {
    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 32, 0.58)";
    ctx.beginPath();
    ctx.roundRect(10, 10, 262, 26, 6);
    ctx.fill();
    ctx.fillStyle = "#d9ede7";
    ctx.font = "11px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("1-6 / Arrows+Space / Click  |  P: Pause", 18, 23);

    // Compact chord progress bar
    ctx.fillStyle = "rgba(15, 23, 32, 0.58)";
    ctx.beginPath();
    ctx.roundRect(10, 42, 168, 24, 6);
    ctx.fill();
    ctx.fillStyle = "#ffe58f";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.fillText(
      `Chord: ${combinationProgress}/${REQUIRED_COMBINATION.length} (Zigzag)`,
      18,
      54
    );

    if (comboFeedbackTimer > 0 && comboFeedbackText) {
      ctx.fillStyle = "rgba(15, 23, 32, 0.72)";
      ctx.beginPath();
      ctx.roundRect(10, 72, 240, 24, 6);
      ctx.fill();
      ctx.fillStyle = "#aef5dc";
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillText(comboFeedbackText, 18, 84);
    }
    ctx.restore();
  } else if (gameState === GAME_STATES.PAUSED) {
    drawOverlayCard("Paused", "Click or press P to Resume", "#62a6a0");
  } else if (gameState === GAME_STATES.WIN) {
    drawOverlayCard("Harvest Saved!", "Click or press Enter for Menu", "#9ad970");
  } else if (gameState === GAME_STATES.LOSE) {
    drawOverlayCard("Terrace Flooded", "Click or press Enter for Menu", "#e07a5f");
  }
}

let lastTime = performance.now();

function render(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const activeDt = gameState === GAME_STATES.PAUSED ? 0 : dt;
  const time = now / 1000;

  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  drawSkyAndClouds(time);
  drawDistantHills();

  for (let i = 0; i < terraces.length; i++) {
    const t = terraces[i];
    const targetOpen = t.gateUnlocked ? 1 : 0;
    t.gateOpen = (t.gateOpen || 0) + (targetOpen - (t.gateOpen || 0)) * Math.min(1, activeDt * 5);
    drawTerrace(t, time);
    drawSluiceChannel(t, terraces[i + 1], time);
  }

  if (comboFeedbackTimer > 0) {
    comboFeedbackTimer = Math.max(0, comboFeedbackTimer - activeDt);
  }
  if (winDelayTimer > 0) {
    winDelayTimer = Math.max(0, winDelayTimer - activeDt);
    if (winDelayTimer === 0 && gameState === GAME_STATES.PLAYING) {
      setState(GAME_STATES.WIN);
    }
  }

  drawRiceSprouts(time);
  drawZigzagPath();
  drawBells(activeDt, time);
  drawRipples(activeDt);
  drawRain(activeDt);
  drawStateOverlay();

  requestAnimationFrame(render);
}

requestAnimationFrame(render);

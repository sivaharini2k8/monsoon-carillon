const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

const W = canvas.width;  // 360
const H = canvas.height; // 600

// 6 stepped hillside paddy terraces (top -> bottom)
const TERRACES = [
  { y: 165, h: 48, padX: 52, bundH: 11, waterColor: "#2d5a4c", grassTop: "#4f8c4a", grassWall: "#2e542f", sluiceX: 195 },
  { y: 224, h: 52, padX: 38, bundH: 12, waterColor: "#275447", grassTop: "#488443", grassWall: "#2a4e2c", sluiceX: 118 },
  { y: 288, h: 56, padX: 26, bundH: 13, waterColor: "#234d42", grassTop: "#417a3d", grassWall: "#264728", sluiceX: 245 },
  { y: 357, h: 60, padX: 16, bundH: 14, waterColor: "#1f473e", grassTop: "#3b7037", grassWall: "#224024", sluiceX: 148 },
  { y: 431, h: 64, padX: 8,  bundH: 15, waterColor: "#1c4039", grassTop: "#356632", grassWall: "#1e3920", sluiceX: 220 },
  { y: 510, h: 72, padX: 2,  bundH: 18, waterColor: "#183933", grassTop: "#2f5c2d", grassWall: "#1a321c", sluiceX: 180 },
];

// Clouds
const clouds = [
  { x: 40,  y: 42,  r: 34, speed: 6  },
  { x: 165, y: 30,  r: 42, speed: 4.5 },
  { x: 290, y: 52,  r: 36, speed: 5.5 },
  { x: 105, y: 78,  r: 28, speed: 7  },
  { x: 240, y: 82,  r: 30, speed: 6.2 },
];

// Raindrops
const raindrops = Array.from({ length: 95 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  len: 10 + Math.random() * 14,
  speed: 260 + Math.random() * 140,
  alpha: 0.18 + Math.random() * 0.25,
}));

// Ripples on terrace water
const ripples = [];
for (let i = 0; i < TERRACES.length; i++) {
  const t = TERRACES[i];
  for (let r = 0; r < 3; r++) {
    ripples.push({
      terrace: i,
      x: t.padX + 20 + Math.random() * (W - t.padX * 2 - 40),
      y: t.y + 8 + Math.random() * (t.h - 16),
      phase: Math.random() * Math.PI * 2,
      speed: 1.4 + Math.random() * 0.8,
      maxR: 6 + Math.random() * 6,
    });
  }
}

// Rice stalks per terrace
const riceClusters = TERRACES.map((t) => {
  const clusters = [];
  const left = t.padX + 12;
  const right = W - t.padX - 12;
  const rows = 2;
  for (let row = 0; row < rows; row++) {
    const count = Math.floor((right - left) / 22);
    for (let c = 0; c < count; c++) {
      const cx = left + c * 22 + (row % 2) * 10 + (Math.random() * 6 - 3);
      // Avoid placing stalks right inside the sluice channel
      if (Math.abs(cx - t.sluiceX) < 16) continue;
      const cy = t.y + 12 + row * (t.h * 0.42) + (Math.random() * 4 - 2);
      clusters.push({
        x: cx,
        y: cy,
        h: 10 + Math.random() * 7,
        swayOffset: Math.random() * Math.PI * 2,
      });
    }
  }
  return clusters;
});

const GAME_STATES = {
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  WIN: "win",
  LOSE: "lose",
};

let currentState = GAME_STATES.MENU;

// Level definitions: Level 1 (beginner 5 bells) & Level 2 (active 6 bells)
const LEVELS = [
  {
    name: "Level 1",
    bellCount: 5,
    flowSpeed: 42,
    alignTol: 1.35,
    hint: "Level 1: Click bells or press 1–5 to match the chord",
    gates: [
      { name: "Gate 1", chord: ["1", "3"], terraces: [0, 1] },
      { name: "Gate 2", chord: ["2", "4"], terraces: [2, 3] },
      { name: "Gate 3", chord: ["3", "5"], terraces: [4, 5] },
    ],
  },
  {
    name: "Level 2",
    bellCount: 6,
    flowSpeed: 98,
    alignTol: 0.85,
    hint: "Level 2: Click bells or press 1–6 • Active monsoon runoff!",
    gates: [
      { name: "Gate 1", chord: ["1", "3", "5"], terraces: [0, 1] },
      { name: "Gate 2", chord: ["2", "4", "6"], terraces: [2, 3] },
      { name: "Gate 3", chord: ["1", "4", "6"], terraces: [4, 5] },
    ],
  },
];

let currentLevelIndex = 0;
let level2Unlocked = false;
let levelTransitionTimer = 0;
let pendingLevelIndex = -1;
let ACTIVE_BELL_COUNT = LEVELS[0].bellCount;
let ACOUSTIC_GATES = LEVELS[0].gates;

function loadLevel(index) {
  currentLevelIndex = index;
  const lvl = LEVELS[currentLevelIndex];
  ACTIVE_BELL_COUNT = lvl.bellCount;
  ACOUSTIC_GATES = lvl.gates;
  if (selectedBellIndex >= ACTIVE_BELL_COUNT) {
    selectedBellIndex = 0;
  }
  resetGates();
}

let currentGateIndex = 0;
let matchedNotes = new Set();
let wrongFlash = 0;
let gateUnlockFlash = 0;
let feedbackText = "";
let feedbackColor = "#e8fff3";
let feedbackTimer = 0;
let score = 0;
let waterLevel = 0; // Rising floodwater height in px (0 = bottom, H = top)
let isHeavyRain = false;
const gateOpenProgress = TERRACES.map(() => 0); // 0 = closed, 1 = open

const RETRY_BTN = { x: W / 2 - 60, y: H / 2 + 52, w: 120, h: 36 };
const NEXT_BTN = { x: W / 2 - 70, y: H / 2 + 44, w: 140, h: 36 };
const WIN_RETRY_BTN = { x: W / 2 - 54, y: H / 2 + 88, w: 108, h: 28 };

// Rotating puzzle rings connected to the 3 acoustic gates
const ringAngles = [0.8, -1.3, 2.1];
const ringTargetAngles = [0.8, -1.3, 2.1];
const ringVel = [0, 0, 0];

function resetGates() {
  currentGateIndex = 0;
  matchedNotes.clear();
  wrongFlash = 0;
  gateUnlockFlash = 0;
  for (let i = 0; i < gateOpenProgress.length; i++) {
    gateOpenProgress[i] = 0;
  }
  ringAngles[0] = 0.8;
  ringAngles[1] = -1.3;
  ringAngles[2] = 2.1;
  ringTargetAngles[0] = 0.8;
  ringTargetAngles[1] = -1.3;
  ringTargetAngles[2] = 2.1;
  ringVel[0] = 0;
  ringVel[1] = 0;
  ringVel[2] = 0;
  feedbackText = "";
  feedbackTimer = 0;
  waterLevel = 0;
}

function normalizeAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function isRingAligned(gateIdx) {
  return Math.abs(normalizeAngle(ringAngles[gateIdx])) < LEVELS[currentLevelIndex].alignTol;
}

function showFeedback(text, color, duration = 1.2) {
  feedbackText = text;
  feedbackColor = color;
  feedbackTimer = duration;
}

function applyRingMomentum(bellIndex) {
  const src = Math.min(2, Math.floor(bellIndex / 2));
  const impulse = (bellIndex % 2 === 0 ? 1 : -1) * 5.2;
  ringVel[src] += impulse;

  // Transfer momentum to neighbouring connected rings in opposite direction
  if (src === 0) {
    ringVel[1] -= impulse * 0.55;
    ringVel[2] += impulse * 0.22;
  } else if (src === 1) {
    ringVel[0] -= impulse * 0.5;
    ringVel[2] -= impulse * 0.5;
  } else {
    ringVel[1] -= impulse * 0.55;
    ringVel[0] += impulse * 0.22;
  }
}

function isTerraceGateLocked(terraceIndex) {
  for (let g = currentGateIndex; g < ACOUSTIC_GATES.length; g++) {
    if (ACOUSTIC_GATES[g].terraces.includes(terraceIndex)) {
      return true;
    }
  }
  return false;
}

function checkChordHit(note) {
  if (currentState !== GAME_STATES.PLAYING) return;
  if (currentGateIndex >= ACOUSTIC_GATES.length) return;

  const gate = ACOUSTIC_GATES[currentGateIndex];
  if (gate.chord.includes(note)) {
    matchedNotes.add(note);
    // Nudge the active puzzle ring toward alignment
    ringTargetAngles[currentGateIndex] *= 0.35;
    // Check if the full harmonic chord is struck
    if (matchedNotes.size === gate.chord.length) {
      if (isRingAligned(currentGateIndex)) {
        ringTargetAngles[currentGateIndex] = 0;
        gateUnlockFlash = 1.0;
        score += 50;
        waterLevel = Math.max(0, waterLevel - 55); // Lower floodwater on gate unlock
        showFeedback(`${gate.name} Unlocked! (+50)`, "#9bf5cd", 1.45);
        matchedNotes.clear();
        currentGateIndex += 1;
        if (currentGateIndex >= ACOUSTIC_GATES.length) {
          score += 150;
          if (currentLevelIndex + 1 < LEVELS.length) {
            level2Unlocked = true;
          }
          setTimeout(() => {
            if (currentState === GAME_STATES.PLAYING) {
              setState(GAME_STATES.WIN);
            }
          }, 550);
        }
      } else {
        // Combination matched, gently pull ring into alignment for next strike
        ringTargetAngles[currentGateIndex] = 0;
        showFeedback("Ring Not Aligned — Strike Again!", "#ffe082", 1.35);
      }
    } else {
      score += 10;
      showFeedback(`Bell ${note} Matched (+10)`, "#ffe8a3", 0.85);
    }
  } else {
    wrongFlash = 0.85;
    matchedNotes.clear();
    showFeedback("Wrong Bell — Try Again", "#ffb3b3", 1.1);
  }
}

function setState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) return;
  if (currentState === nextState) return;
  if (
    nextState === GAME_STATES.PLAYING &&
    (currentState === GAME_STATES.MENU ||
      currentState === GAME_STATES.WIN ||
      currentState === GAME_STATES.LOSE)
  ) {
    score = 0;
    loadLevel(0);
  }
  currentState = nextState;
}

// 6 tuned carillon bells mounted on the paddy terraces (pentatonic scale)
const BELL_NOTES = [
  { note: "1", freq: 523.25 },
  { note: "2", freq: 587.33 },
  { note: "3", freq: 659.25 },
  { note: "4", freq: 783.99 },
  { note: "5", freq: 880.00 },
  { note: "6", freq: 1046.50 },
];

const bells = TERRACES.map((tr, i) => {
  // Place each bell clearly on the wider side away from the sluice channel
  // Keep C6 (index 5) explicitly on the right side
  const leftClear = tr.sluiceX - tr.padX;
  const rightClear = (W - tr.padX) - tr.sluiceX;
  const placeRight = i === 5 || rightClear > leftClear;
  const x = placeRight
    ? tr.sluiceX + Math.max(38, rightClear * 0.55)
    : tr.padX + Math.max(38, leftClear * 0.45);
  const y = tr.y + tr.h * 0.48;
  return {
    index: i,
    x,
    y,
    r: 13,
    note: BELL_NOTES[i].note,
    freq: BELL_NOTES[i].freq,
    swing: 0,
    swingVel: 0,
    glow: 0,
    ringTime: -10,
  };
});

let selectedBellIndex = 0;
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

    // Fundamental tone
    const osc1 = audioCtx.createOscillator();
    const gain1 = audioCtx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.18, now + 0.015);
    gain1.gain.exponentialRampToValueAtTime(0.0008, now + 1.6);
    osc1.connect(gain1).connect(audioCtx.destination);
    osc1.start(now);
    osc1.stop(now + 1.65);

    // Subtle bell overtone
    const osc2 = audioCtx.createOscillator();
    const gain2 = audioCtx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2.0, now);
    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.exponentialRampToValueAtTime(0.06, now + 0.01);
    gain2.gain.exponentialRampToValueAtTime(0.0005, now + 0.75);
    osc2.connect(gain2).connect(audioCtx.destination);
    osc2.start(now);
    osc2.stop(now + 0.8);
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

function ringBell(bell) {
  bell.swingVel = 9.5;
  bell.glow = 1;
  bell.ringTime = elapsed;
  playBellTone(bell.freq);
  applyRingMomentum(bell.index);
  checkChordHit(bell.note);
}

let lastTime = 0;
let elapsed = 0;

function drawSky(t) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, 195);
  skyGrad.addColorStop(0, "#1d2f3c");
  skyGrad.addColorStop(0.5, "#324c58");
  skyGrad.addColorStop(1, "#6b8888");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, 200);

  // Subtle distant monsoon mist/lightning shimmer
  const flash = Math.pow(Math.max(0, Math.sin(t * 0.37) * Math.sin(t * 1.13)), 18);
  if (flash > 0.01) {
    ctx.fillStyle = `rgba(210, 232, 240, ${flash * 0.25})`;
    ctx.fillRect(0, 0, W, 190);
  }

  // Drifting clouds
  for (const c of clouds) {
    const x = ((c.x + t * c.speed) % (W + 120)) - 60;
    ctx.fillStyle = "rgba(42, 62, 74, 0.7)";
    ctx.beginPath();
    ctx.arc(x, c.y, c.r, 0, Math.PI * 2);
    ctx.arc(x + c.r * 0.75, c.y + 4, c.r * 0.72, 0, Math.PI * 2);
    ctx.arc(x - c.r * 0.7, c.y + 6, c.r * 0.65, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDistantHills() {
  // Far misty ridge
  ctx.fillStyle = "#3a5756";
  ctx.beginPath();
  ctx.moveTo(0, 175);
  ctx.quadraticCurveTo(85, 110, 180, 138);
  ctx.quadraticCurveTo(275, 162, 360, 108);
  ctx.lineTo(360, 220);
  ctx.lineTo(0, 220);
  ctx.closePath();
  ctx.fill();

  // Nearer hillside backdrop
  ctx.fillStyle = "#2b4a3e";
  ctx.beginPath();
  ctx.moveTo(0, 185);
  ctx.quadraticCurveTo(95, 142, 190, 152);
  ctx.quadraticCurveTo(290, 160, 360, 135);
  ctx.lineTo(360, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
}

function drawTerraces(t) {
  for (let i = 0; i < ACTIVE_BELL_COUNT; i++) {
    const tr = TERRACES[i];
    const left = tr.padX;
    const width = W - tr.padX * 2;
    const curve = 10;

    // 1. Water bed of the terrace
    const wGrad = ctx.createLinearGradient(0, tr.y, 0, tr.y + tr.h);
    wGrad.addColorStop(0, "#4f7d78");
    wGrad.addColorStop(0.35, tr.waterColor);
    wGrad.addColorStop(1, "#16332c");

    ctx.fillStyle = wGrad;
    ctx.beginPath();
    ctx.moveTo(left, tr.y + curve);
    ctx.quadraticCurveTo(W / 2, tr.y - curve * 0.5, left + width, tr.y + curve);
    ctx.lineTo(left + width, tr.y + tr.h);
    ctx.quadraticCurveTo(W / 2, tr.y + tr.h + curve, left, tr.y + tr.h);
    ctx.closePath();
    ctx.fill();

    // Subtle shimmer band on water
    const shimmerAlpha = 0.08 + 0.04 * Math.sin(t * 1.8 + i);
    ctx.fillStyle = `rgba(180, 220, 215, ${shimmerAlpha})`;
    ctx.fillRect(left + 14, tr.y + 8, width - 28, 3);

    // 2. Rain ripples on this terrace
    for (const rp of ripples) {
      if (rp.terrace !== i) continue;
      const p = ((t * rp.speed + rp.phase) % 1);
      const radius = 1.5 + p * rp.maxR;
      const alpha = (1 - p) * 0.35;
      ctx.strokeStyle = `rgba(200, 235, 230, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, radius * 1.6, radius * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 3. Swaying rice stalks
    ctx.strokeStyle = "#68b058";
    ctx.lineWidth = 1.3;
    for (const s of riceClusters[i]) {
      const sway = Math.sin(t * 2.2 + s.swayOffset) * 2.5 + 1.2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.quadraticCurveTo(s.x + sway * 0.5, s.y - s.h * 0.6, s.x + sway, s.y - s.h);
      ctx.stroke();

      ctx.strokeStyle = "#87cc6c";
      ctx.beginPath();
      ctx.moveTo(s.x + 2, s.y);
      ctx.quadraticCurveTo(s.x + 2 + sway * 0.6, s.y - s.h * 0.5, s.x + 4 + sway, s.y - s.h * 0.85);
      ctx.stroke();
      ctx.strokeStyle = "#68b058";
    }

    // 4. Retaining bund / grass wall along the front edge
    ctx.fillStyle = tr.grassWall;
    ctx.beginPath();
    ctx.moveTo(left, tr.y + tr.h - 2);
    ctx.quadraticCurveTo(W / 2, tr.y + tr.h + curve - 2, left + width, tr.y + tr.h - 2);
    ctx.lineTo(left + width, tr.y + tr.h + tr.bundH);
    ctx.quadraticCurveTo(W / 2, tr.y + tr.h + tr.bundH + curve, left, tr.y + tr.h + tr.bundH);
    ctx.closePath();
    ctx.fill();

    // Lush moss/grass lip on top of the bund
    ctx.strokeStyle = tr.grassTop;
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(left + 2, tr.y + tr.h);
    ctx.quadraticCurveTo(W / 2, tr.y + tr.h + curve, left + width - 2, tr.y + tr.h);
    ctx.stroke();

    // 5. Sluice channel carved through the bund with flowing water
    drawSluice(tr, i, t);

    // 6. Interactive tuned bell on this terrace (Level 1 shows 5 bells: 1–5)
    if (i < ACTIVE_BELL_COUNT) {
      drawBell(bells[i], t);
    }
  }
}

function drawBell(bell, t) {
  const bx = bell.x;
  const by = bell.y;
  const isSelected = currentState === GAME_STATES.PLAYING && bell.index === selectedBellIndex;

  // Selection highlight ring
  if (isSelected) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    ctx.strokeStyle = `rgba(170, 245, 240, ${0.65 + pulse * 0.35})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(bx, by + 1, 22 + pulse * 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Expanding soundwave ring when rung
  const age = t - bell.ringTime;
  if (age >= 0 && age < 1.1) {
    const p = age / 1.1;
    const rad = 14 + p * 34;
    ctx.strokeStyle = `rgba(255, 226, 138, ${(1 - p) * 0.75})`;
    ctx.lineWidth = 2 * (1 - p) + 0.6;
    ctx.beginPath();
    ctx.arc(bx, by, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Bamboo/wooden bell frame stand
  ctx.strokeStyle = "#5c422c";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(bx - 16, by + 18);
  ctx.lineTo(bx - 13, by - 16);
  ctx.lineTo(bx + 13, by - 16);
  ctx.lineTo(bx + 16, by + 18);
  ctx.stroke();

  // Warm glow behind the bell
  const glowRadius = 18 + bell.glow * 12;
  const gGrad = ctx.createRadialGradient(bx, by - 2, 2, bx, by - 2, glowRadius);
  gGrad.addColorStop(0, `rgba(255, 214, 112, ${0.28 + bell.glow * 0.55})`);
  gGrad.addColorStop(1, "rgba(255, 214, 112, 0)");
  ctx.fillStyle = gGrad;
  ctx.beginPath();
  ctx.arc(bx, by - 2, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  // Swinging brass bell body
  ctx.save();
  ctx.translate(bx, by - 14);
  ctx.rotate(bell.swing);

  // Bell dome
  const bGrad = ctx.createLinearGradient(-10, 0, 10, 0);
  bGrad.addColorStop(0, "#9e6f2b");
  bGrad.addColorStop(0.4, bell.glow > 0.15 ? "#ffe38e" : "#e3b857");
  bGrad.addColorStop(1, "#7d531d");
  ctx.fillStyle = bGrad;
  ctx.beginPath();
  ctx.moveTo(-5, 3);
  ctx.quadraticCurveTo(-8, 12, -11, 18);
  ctx.lineTo(11, 18);
  ctx.quadraticCurveTo(8, 12, 5, 3);
  ctx.closePath();
  ctx.fill();

  // Bell rim
  ctx.fillStyle = "#c9973b";
  ctx.beginPath();
  ctx.ellipse(0, 18, 11.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clapper bead
  ctx.fillStyle = "#f7df94";
  ctx.beginPath();
  ctx.arc(0, 20, 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Clear note badge below frame
  ctx.fillStyle = isSelected ? "rgba(32, 82, 80, 0.92)" : "rgba(18, 34, 34, 0.78)";
  ctx.beginPath();
  ctx.roundRect(bx - 13, by + 13, 26, 13, 4);
  ctx.fill();
  if (isSelected) {
    ctx.strokeStyle = "#b5f2ec";
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.fillStyle = (bell.glow > 0.2 || isSelected) ? "#ffe8a3" : "#dcefe9";
  ctx.font = "600 9px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(bell.note, bx, by + 19.5);
}

function drawSluice(tr, index, t) {
  const sx = tr.sluiceX;
  const sw = 18;
  const topY = tr.y + tr.h - 4;
  const nextY = index < ACTIVE_BELL_COUNT - 1 ? TERRACES[index + 1].y + 12 : H;
  const dropH = nextY - topY;

  // Stone/bamboo channel walls
  ctx.fillStyle = "#3f4a44";
  ctx.fillRect(sx - sw / 2 - 4, topY, 4, tr.bundH + 8);
  ctx.fillRect(sx + sw / 2, topY, 4, tr.bundH + 8);

  // Flowing water base
  const flowGrad = ctx.createLinearGradient(0, topY, 0, nextY);
  flowGrad.addColorStop(0, "rgba(120, 195, 195, 0.85)");
  flowGrad.addColorStop(0.5, "rgba(95, 175, 180, 0.72)");
  flowGrad.addColorStop(1, "rgba(190, 235, 235, 0.88)");

  ctx.fillStyle = flowGrad;
  ctx.fillRect(sx - sw / 2, topY, sw, dropH);

  // Animated flowing water streaks
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx - sw / 2, topY, sw, dropH);
  ctx.clip();

  ctx.strokeStyle = "rgba(225, 248, 250, 0.65)";
  ctx.lineWidth = 2;
  const streakCount = 4;
  for (let k = 0; k < streakCount; k++) {
    const ox = sx - sw / 2 + 3 + k * 4;
    const flowSpeed = LEVELS[currentLevelIndex].flowSpeed;
    const offset = ((t * flowSpeed + k * 19 + index * 11) % (dropH + 14)) - 14;
    ctx.beginPath();
    ctx.moveTo(ox, topY + offset);
    ctx.lineTo(ox, topY + offset + 12);
    ctx.stroke();
  }
  ctx.restore();

  // Splash foam where the sluice enters the next terrace
  if (index < TERRACES.length - 1) {
    const foamR = 8 + Math.sin(t * 7 + index) * 2;
    ctx.fillStyle = "rgba(215, 242, 242, 0.45)";
    ctx.beginPath();
    ctx.ellipse(sx, nextY + 2, foamR * 1.4, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Acoustic gate seal with smooth sliding-open animation
  const open = gateOpenProgress[index];
  if (open < 1) {
    const gateY = topY + tr.bundH * 0.55;
    const locked = isTerraceGateLocked(index);
    const pulse = locked ? 0.65 + 0.35 * Math.sin(t * 4 + index) : 1;
    const alpha = (1 - open) * pulse;
    const halfW = sw / 2 + 2;
    const slideOffset = open * (sw * 0.9);

    // Glow flash while parting open
    if (!locked && open > 0 && open < 0.7) {
      const burstAlpha = (1 - open / 0.7) * 0.6;
      ctx.fillStyle = `rgba(180, 255, 225, ${burstAlpha})`;
      ctx.beginPath();
      ctx.ellipse(sx, gateY, 8 + open * 18, 6 + open * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left gate leaf
    ctx.fillStyle = `rgba(255, 200, 95, ${0.32 * alpha})`;
    ctx.fillRect(sx - halfW - slideOffset, gateY - 6, halfW, 12);
    // Right gate leaf
    ctx.fillRect(sx + slideOffset, gateY - 6, halfW, 12);

    ctx.strokeStyle = `rgba(255, 224, 130, ${0.9 * alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Left bars
    ctx.moveTo(sx - halfW - 1 - slideOffset, gateY - 2);
    ctx.lineTo(sx - slideOffset, gateY - 2);
    ctx.moveTo(sx - halfW - 1 - slideOffset, gateY + 3);
    ctx.lineTo(sx - slideOffset, gateY + 3);
    // Right bars
    ctx.moveTo(sx + slideOffset, gateY - 2);
    ctx.lineTo(sx + halfW + 1 + slideOffset, gateY - 2);
    ctx.moveTo(sx + slideOffset, gateY + 3);
    ctx.lineTo(sx + halfW + 1 + slideOffset, gateY + 3);
    ctx.stroke();
  }
}

function drawRain() {
  ctx.strokeStyle = "rgba(205, 228, 238, 0.45)";
  ctx.lineWidth = 1;
  for (const r of raindrops) {
    ctx.globalAlpha = r.alpha;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x - r.len * 0.22, r.y + r.len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawTitleOverlay() {
  // Clean compact top HUD: Level, Score, Gate Progress, Water % + Chord pills
  const panelW = W - 20;
  const panelH = 48;
  const px = 10;
  const py = 8;

  let bg = "rgba(12, 26, 30, 0.78)";
  if (wrongFlash > 0) bg = `rgba(140, 48, 48, ${0.65 + wrongFlash * 0.25})`;
  if (gateUnlockFlash > 0) bg = `rgba(48, 138, 102, ${0.65 + gateUnlockFlash * 0.25})`;

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 8);
  ctx.fill();

  ctx.strokeStyle = gateUnlockFlash > 0
    ? "rgba(165, 245, 200, 0.9)"
    : wrongFlash > 0
      ? "rgba(255, 160, 160, 0.9)"
      : "rgba(170, 220, 215, 0.35)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Top stats row
  const waterPct = Math.round(Math.min(100, Math.max(0, (waterLevel / H) * 100)));
  ctx.fillStyle = "rgba(226, 242, 240, 0.92)";
  ctx.font = "600 10.5px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`LVL ${currentLevelIndex + 1}/${LEVELS.length}   SCORE: ${score}`, px + 10, py + 13);

  ctx.textAlign = "right";
  ctx.fillStyle = waterPct >= 72 ? "#ffaaaa" : waterPct >= 40 ? "#ffe082" : "#b8f7e4";
  ctx.fillText(`WATER: ${waterPct}%`, px + panelW - 10, py + 13);

  if (currentGateIndex >= ACOUSTIC_GATES.length) {
    ctx.fillStyle = "#e8fff3";
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("All Acoustic Gates Unlocked!", W / 2, py + 34);
  } else {
    const gate = ACOUSTIC_GATES[currentGateIndex];
    ctx.fillStyle = "rgba(226, 242, 240, 0.85)";
    ctx.font = "600 10.5px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`GATES: ${currentGateIndex}/${ACOUSTIC_GATES.length}  (${gate.name})`, px + 10, py + 34);

    // Chord note pills
    const pillW = 28;
    const pillH = 19;
    const gap = 5;
    const startX = px + panelW - 10 - (gate.chord.length * pillW + (gate.chord.length - 1) * gap);
    const pillY = py + 24;

    gate.chord.forEach((note, idx) => {
      const x = startX + idx * (pillW + gap);
      const hit = matchedNotes.has(note);

      ctx.fillStyle = hit ? "rgba(255, 212, 102, 0.95)" : "rgba(38, 66, 70, 0.88)";
      ctx.beginPath();
      ctx.roundRect(x, pillY, pillW, pillH, 5);
      ctx.fill();

      ctx.strokeStyle = hit ? "#fff0b8" : "rgba(180, 220, 215, 0.4)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = hit ? "#1a2826" : "#dcefe9";
      ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(note, x + pillW / 2, pillY + pillH / 2 + 0.5);
    });
  }

  // Clear visual feedback for bell strikes and gate unlocks
  if (feedbackTimer > 0 && feedbackText) {
    const alpha = Math.min(1, feedbackTimer * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(10, 22, 26, 0.72)";
    ctx.beginPath();
    ctx.roundRect(W / 2 - 96, 86, 192, 20, 6);
    ctx.fill();
    ctx.fillStyle = feedbackColor;
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(feedbackText, W / 2, 96.5);
    ctx.restore();
  }

  // Level-specific instruction strip at bottom
  ctx.fillStyle = "rgba(12, 26, 30, 0.68)";
  ctx.beginPath();
  ctx.roundRect(18, H - 30, W - 36, 22, 6);
  ctx.fill();
  ctx.fillStyle = "rgba(226, 242, 240, 0.9)";
  ctx.font = "500 10.5px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(LEVELS[currentLevelIndex].hint, W / 2, H - 19);
}

function drawOverlay(title, subtitle, hint) {
  ctx.fillStyle = "rgba(12, 24, 28, 0.62)";
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#e2f2f0";
  ctx.font = "700 28px system-ui, -apple-system, sans-serif";
  ctx.fillText(title, W / 2, H / 2 - 28);

  ctx.fillStyle = "#a8d4ce";
  ctx.font = "500 14px system-ui, -apple-system, sans-serif";
  ctx.fillText(subtitle, W / 2, H / 2 + 8);

  ctx.fillStyle = "rgba(226, 242, 240, 0.72)";
  ctx.font = "400 12px system-ui, -apple-system, sans-serif";
  ctx.fillText(hint, W / 2, H / 2 + 42);
}

function drawRisingWater(t) {
  if (waterLevel <= 0) return;
  const surfaceY = H - waterLevel;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, surfaceY);
  for (let x = 0; x <= W; x += 12) {
    const wave = Math.sin(t * 2.8 + x * 0.045) * 4 + Math.cos(t * 1.9 - x * 0.03) * 2;
    ctx.lineTo(x, surfaceY + wave);
  }
  ctx.lineTo(W, H);
  ctx.closePath();

  const floodGrad = ctx.createLinearGradient(0, surfaceY, 0, H);
  floodGrad.addColorStop(0, "rgba(72, 168, 178, 0.58)");
  floodGrad.addColorStop(0.25, "rgba(38, 118, 128, 0.68)");
  floodGrad.addColorStop(1, "rgba(18, 56, 66, 0.82)");
  ctx.fillStyle = floodGrad;
  ctx.fill();

  // Animated foam crest along the rising surface
  ctx.strokeStyle = "rgba(215, 248, 250, 0.72)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 12) {
    const wave = Math.sin(t * 2.8 + x * 0.045) * 4 + Math.cos(t * 1.9 - x * 0.03) * 2;
    if (x === 0) ctx.moveTo(x, surfaceY + wave);
    else ctx.lineTo(x, surfaceY + wave);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFloodWarning(t) {
  if (currentState !== GAME_STATES.PLAYING) return;
  const ratio = Math.min(1, Math.max(0, waterLevel / H));

  let level = "LOW";
  let badgeBg = "rgba(24, 92, 86, 0.76)";
  let badgeText = "#b8f7e4";
  let borderColor = null;
  let pulse = 0;

  if (ratio >= 0.72) {
    level = "HIGH";
    const urgency = Math.min(1, (ratio - 0.72) / 0.28);
    pulse = 0.5 + 0.5 * Math.sin(t * (7 + urgency * 8));
    badgeBg = `rgba(155, 28, 28, ${0.78 + pulse * 0.2})`;
    badgeText = "#ffe5e5";
    borderColor = `rgba(255, 86, 86, ${(0.35 + urgency * 0.5) * pulse})`;
  } else if (ratio >= 0.4) {
    level = "MEDIUM";
    const urgency = (ratio - 0.4) / 0.32;
    pulse = 0.5 + 0.5 * Math.sin(t * (4 + urgency * 3));
    badgeBg = `rgba(158, 108, 24, ${0.74 + pulse * 0.16})`;
    badgeText = "#fff0c2";
    borderColor = `rgba(255, 196, 72, ${(0.22 + urgency * 0.28) * pulse})`;
  }

  // Pulsing border vignette intensifying with water level
  if (borderColor) {
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = level === "HIGH" ? 6 + ((ratio - 0.72) / 0.28) * 6 : 4;
    ctx.strokeRect(0, 0, W, H);
    ctx.restore();
  }

  // LOW / MEDIUM / HIGH water level badge
  ctx.save();
  ctx.fillStyle = badgeBg;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 68, 62, 136, 20, 6);
  ctx.fill();

  ctx.fillStyle = badgeText;
  ctx.font = "700 10.5px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(level === "HIGH" ? `⚠ WATER: ${level}` : `WATER: ${level}`, W / 2, 72.5);
  ctx.restore();

  // Slim water-level gauge on right edge
  const gx = W - 12;
  const gy = 96;
  const gh = H - 150;
  ctx.fillStyle = "rgba(10, 24, 28, 0.55)";
  ctx.beginPath();
  ctx.roundRect(gx, gy, 6, gh, 3);
  ctx.fill();

  const fillH = gh * ratio;
  ctx.fillStyle = level === "HIGH" ? "#ff5c5c" : level === "MEDIUM" ? "#ffc448" : "#5ce0c4";
  ctx.beginPath();
  ctx.roundRect(gx, gy + gh - fillH, 6, fillH, 3);
  ctx.fill();
}

function drawWinScreen() {
  const hasNext = currentLevelIndex + 1 < LEVELS.length;
  ctx.fillStyle = "rgba(8, 22, 24, 0.72)";
  ctx.fillRect(0, 0, W, H);

  // Polished card panel
  const cardX = W / 2 - 128;
  const cardY = H / 2 - 118;
  const cardW = 256;
  const cardH = hasNext ? 248 : 220;

  ctx.fillStyle = "rgba(16, 44, 42, 0.94)";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = "#9bf5cd";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Golden crest circle
  ctx.fillStyle = "rgba(255, 214, 102, 0.18)";
  ctx.beginPath();
  ctx.arc(W / 2, cardY + 34, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe082";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", W / 2, cardY + 35);

  ctx.fillStyle = "#9bf5cd";
  ctx.font = "800 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(hasNext ? "LEVEL 1 COMPLETE!" : "VICTORY!", W / 2, cardY + 74);

  ctx.fillStyle = "#dcefe9";
  ctx.font = "500 12.5px system-ui, -apple-system, sans-serif";
  ctx.fillText(hasNext ? "All acoustic gates unlocked" : "The monsoon harvest is saved!", W / 2, cardY + 98);

  // Stats pill
  ctx.fillStyle = "rgba(10, 26, 26, 0.65)";
  ctx.beginPath();
  ctx.roundRect(W / 2 - 90, cardY + 116, 180, 30, 8);
  ctx.fill();
  ctx.fillStyle = "#ffe8a3";
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(`SCORE: ${score}  •  GATES: 3/3`, W / 2, cardY + 131.5);

  // Primary button: NEXT LEVEL (after Level 1) or PLAY AGAIN (after Level 2)
  ctx.fillStyle = "#3b9c7e";
  ctx.beginPath();
  ctx.roundRect(NEXT_BTN.x, NEXT_BTN.y, NEXT_BTN.w, NEXT_BTN.h, 8);
  ctx.fill();
  ctx.strokeStyle = "#b8f7e4";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(hasNext ? "NEXT LEVEL" : "PLAY AGAIN", W / 2, NEXT_BTN.y + NEXT_BTN.h / 2 + 0.5);

  // Secondary RETRY button after Level 1
  if (hasNext) {
    ctx.fillStyle = "rgba(38, 66, 70, 0.85)";
    ctx.beginPath();
    ctx.roundRect(WIN_RETRY_BTN.x, WIN_RETRY_BTN.y, WIN_RETRY_BTN.w, WIN_RETRY_BTN.h, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(180, 220, 215, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#dcefe9";
    ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
    ctx.fillText("RETRY", W / 2, WIN_RETRY_BTN.y + WIN_RETRY_BTN.h / 2 + 0.5);
  }
}

function drawLoseScreen() {
  ctx.fillStyle = "rgba(14, 10, 14, 0.74)";
  ctx.fillRect(0, 0, W, H);

  // Card panel
  const cardX = W / 2 - 124;
  const cardY = H / 2 - 106;
  const cardW = 248;
  const cardH = 212;

  ctx.fillStyle = "rgba(42, 20, 26, 0.94)";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = "#ff8585";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Warning icon badge
  ctx.fillStyle = "rgba(255, 102, 102, 0.18)";
  ctx.beginPath();
  ctx.arc(W / 2, cardY + 32, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff9999";
  ctx.font = "700 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("!", W / 2, cardY + 33);

  ctx.fillStyle = "#ffb3b3";
  ctx.font = "800 26px system-ui, -apple-system, sans-serif";
  ctx.fillText("GAME OVER", W / 2, cardY + 70);

  ctx.fillStyle = "#f2dddd";
  ctx.font = "500 12px system-ui, -apple-system, sans-serif";
  ctx.fillText(`The monsoon water flooded Level ${currentLevelIndex + 1}`, W / 2, cardY + 95);

  // Score pill
  ctx.fillStyle = "rgba(22, 10, 14, 0.65)";
  ctx.beginPath();
  ctx.roundRect(W / 2 - 80, cardY + 114, 160, 28, 8);
  ctx.fill();
  ctx.fillStyle = "#ffe082";
  ctx.font = "700 12.5px system-ui, -apple-system, sans-serif";
  ctx.fillText(`SCORE: ${score}`, W / 2, cardY + 128.5);

  // RETRY button
  ctx.fillStyle = "#c94c4c";
  ctx.beginPath();
  ctx.roundRect(RETRY_BTN.x, RETRY_BTN.y, RETRY_BTN.w, RETRY_BTN.h, 8);
  ctx.fill();
  ctx.strokeStyle = "#ffc2c2";
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("RETRY", W / 2, RETRY_BTN.y + RETRY_BTN.h / 2 + 0.5);
}

function drawStateUI() {
  switch (currentState) {
    case GAME_STATES.MENU:
      drawOverlay("Monsoon Carillon", "Level 1 • Press Enter or Tap to Start", "Match 2 bells (1–5) to open each gate");
      break;
    case GAME_STATES.PLAYING:
      drawTitleOverlay();
      break;
    case GAME_STATES.PAUSED:
      drawOverlay("Paused", "Tap or press P / Esc to Resume", "Enter: Resume  •  M: Menu");
      break;
    case GAME_STATES.WIN:
      drawWinScreen();
      break;
    case GAME_STATES.LOSE:
      drawLoseScreen();
      break;
  }
}

function update(dt) {
  if (currentState !== GAME_STATES.PLAYING && currentState !== GAME_STATES.MENU) {
    return;
  }
  elapsed += dt;
  for (const r of raindrops) {
    r.y += r.speed * dt;
    r.x -= r.speed * 0.22 * dt;
    if (r.y > H + 20) {
      r.y = -20;
      r.x = Math.random() * (W + 60);
    }
    if (r.x < -20) {
      r.x = W + 20;
    }
  }

  // Update bell swing physics and glow decay
  for (const b of bells) {
    const accel = -42 * b.swing - 4.2 * b.swingVel;
    b.swingVel += accel * dt;
    b.swing += b.swingVel * dt;
    if (b.glow > 0) {
      b.glow = Math.max(0, b.glow - dt * 1.4);
    }
  }

  if (wrongFlash > 0) {
    wrongFlash = Math.max(0, wrongFlash - dt * 1.8);
  }
  if (gateUnlockFlash > 0) {
    gateUnlockFlash = Math.max(0, gateUnlockFlash - dt * 1.4);
  }
  if (feedbackTimer > 0) {
    feedbackTimer = Math.max(0, feedbackTimer - dt);
  }

  // Smooth transition timer between Level 1 and Level 2
  if (levelTransitionTimer > 0) {
    const prev = levelTransitionTimer;
    levelTransitionTimer = Math.max(0, levelTransitionTimer - dt);
    if (prev > 0.9 && levelTransitionTimer <= 0.9 && pendingLevelIndex >= 0) {
      loadLevel(pendingLevelIndex);
      pendingLevelIndex = -1;
    }
  } else if (currentState === GAME_STATES.PLAYING) {
    // Periodic heavy monsoon rain bursts (stronger in Level 2)
    const rainWave = Math.sin(elapsed * 0.55);
    isHeavyRain = rainWave > 0.35;

    // Gradually raise floodwater from bottom to top across the paddy terraces
    const baseRate = currentLevelIndex === 0 ? 7.5 : 16.0;
    const rainMultiplier = isHeavyRain ? (currentLevelIndex === 0 ? 1.65 : 1.9) : 1.0;
    waterLevel += baseRate * rainMultiplier * dt;
    if (waterLevel >= H) {
      waterLevel = H;
      setState(GAME_STATES.LOSE);
    }
  }

  // Smoothly animate unlocked acoustic gates sliding open
  for (let i = 0; i < TERRACES.length; i++) {
    if (!isTerraceGateLocked(i) && gateOpenProgress[i] < 1) {
      gateOpenProgress[i] = Math.min(1, gateOpenProgress[i] + dt * 1.35);
    }
  }

  // Smoothly rotate puzzle rings with momentum transfer & damping
  for (let g = 0; g < 3; g++) {
    ringAngles[g] += ringVel[g] * dt;
    // Realistic viscous damping so gears coast smoothly to rest
    ringVel[g] *= Math.exp(-3.2 * dt);

    if (g < currentGateIndex) {
      // Unlocked: smoothly align to 0 rad (top marker)
      const diff = 0 - ringAngles[g];
      ringVel[g] += diff * 18 * dt;
      ringVel[g] *= Math.exp(-3.5 * dt);
    } else if (g === currentGateIndex) {
      // Active: gentle spring settle toward target + subtle drift
      ringTargetAngles[g] += Math.sin(elapsed * 0.9 + g) * dt * 0.18;
      const diff = ringTargetAngles[g] - ringAngles[g];
      ringVel[g] += diff * 6.5 * dt;
    } else {
      // Locked waiting: gentle ambient drift
      ringAngles[g] += dt * (g % 2 === 0 ? 0.14 : -0.12);
    }
  }
}

function drawGear(gx, gy, outerR, teeth, angle, color, hubColor) {
  const innerR = outerR - 2.2;
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(angle);

  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / teeth;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Center axle hub
  ctx.fillStyle = hubColor;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, outerR * 0.36), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawPuzzleRings(t) {
  const cx = W / 2;
  const cy = 108;
  const radii = [44, 33, 22];

  // Subtle conduit lines connecting the ring hub to each terrace sluice gate
  for (let g = 0; g < ACOUSTIC_GATES.length; g++) {
    const unlocked = g < currentGateIndex;
    const active = g === currentGateIndex;
    const tIdx = ACOUSTIC_GATES[g].terraces[0];
    const targetX = TERRACES[tIdx].sluiceX;
    const targetY = TERRACES[tIdx].y + TERRACES[tIdx].h + 2;

    ctx.strokeStyle = unlocked
      ? "rgba(155, 245, 205, 0.35)"
      : active
        ? "rgba(255, 220, 125, 0.25)"
        : "rgba(150, 190, 190, 0.12)";
    ctx.lineWidth = unlocked ? 1.6 : 1;
    ctx.setLineDash(unlocked ? [] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, cy + radii[g]);
    ctx.quadraticCurveTo(cx, (cy + targetY) * 0.5, targetX, targetY);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Outer mechanism housing shadow
  ctx.fillStyle = "rgba(10, 22, 26, 0.45)";
  ctx.beginPath();
  ctx.arc(cx, cy, 50, 0, Math.PI * 2);
  ctx.fill();

  // Connected gears between neighbouring puzzle rings
  // Outer <-> Middle ring gear pair (left side)
  const g01Color = currentGateIndex >= 1 ? "#9bf5cd" : currentGateIndex === 0 ? "#e3b857" : "rgba(165, 200, 205, 0.65)";
  const g01Angle = -ringAngles[0] * (radii[0] / 7);
  drawGear(cx - 38.5, cy, 7, 8, g01Angle, g01Color, "#1d2f36");
  drawGear(cx + 38.5, cy, 7, 8, -g01Angle + 0.2, g01Color, "#1d2f36");

  // Middle <-> Inner ring gear pair (top-right / bottom-left diagonal)
  const g12Color = currentGateIndex >= 2 ? "#9bf5cd" : currentGateIndex === 1 ? "#e3b857" : "rgba(165, 200, 205, 0.65)";
  const g12Angle = -ringAngles[1] * (radii[1] / 6);
  const d12 = 27.5 * 0.7071;
  drawGear(cx + d12, cy - d12, 6, 7, g12Angle, g12Color, "#1d2f36");
  drawGear(cx - d12, cy + d12, 6, 7, -g12Angle + 0.15, g12Color, "#1d2f36");

  // 3 concentric rotating puzzle rings
  for (let g = 0; g < 3; g++) {
    const r = radii[g];
    const unlocked = g < currentGateIndex;
    const active = g === currentGateIndex;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ringAngles[g]);

    // Ring track
    ctx.strokeStyle = unlocked
      ? "rgba(155, 245, 205, 0.85)"
      : active
        ? "rgba(255, 214, 112, 0.85)"
        : "rgba(165, 200, 205, 0.38)";
    ctx.lineWidth = active ? 3.5 : 2.6;
    ctx.setLineDash([16, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Alignment notch jewel on the ring (at local -90 deg / top when angle === 0)
    const nx = 0;
    const ny = -r;
    ctx.fillStyle = unlocked
      ? "#9bf5cd"
      : active
        ? "#ffe082"
        : "rgba(180, 210, 215, 0.55)";
    ctx.beginPath();
    ctx.arc(nx, ny, active ? 4 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Center core indicator
  const corePulse = 0.7 + 0.3 * Math.sin(t * 3.5);
  ctx.fillStyle = currentGateIndex >= ACOUSTIC_GATES.length
    ? `rgba(155, 245, 205, ${corePulse})`
    : `rgba(255, 214, 112, ${0.55 * corePulse})`;
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();

  // Fixed alignment marker at 12 o'clock
  ctx.fillStyle = "#e8fff3";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 49);
  ctx.lineTo(cx - 4.5, cy - 56);
  ctx.lineTo(cx + 4.5, cy - 56);
  ctx.closePath();
  ctx.fill();
}

function render(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;

  update(dt);

  ctx.clearRect(0, 0, W, H);
  drawSky(elapsed);
  drawDistantHills();
  drawPuzzleRings(elapsed);
  drawTerraces(elapsed);
  drawRisingWater(elapsed);
  drawRain();
  drawFloodWarning(elapsed);
  drawStateUI();

  // Level transition overlay (smooth fade & banner between Level 1 and Level 2)
  if (levelTransitionTimer > 0) {
    const p = 1 - levelTransitionTimer / 1.8;
    const alpha = Math.sin(p * Math.PI);
    ctx.fillStyle = `rgba(10, 26, 30, ${alpha * 0.72})`;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * 1.4);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#9bf5cd";
    ctx.font = "700 24px system-ui, -apple-system, sans-serif";
    ctx.fillText("Level 1 Complete!", W / 2, H / 2 - 18);

    ctx.fillStyle = "#e2f2f0";
    ctx.font = "500 13px system-ui, -apple-system, sans-serif";
    ctx.fillText("Unlocking Level 2 • 6 Bells & Active Runoff", W / 2, H / 2 + 16);
    ctx.restore();
  }

  requestAnimationFrame(render);
}

// Basic state switching & bell controls (keyboard + mouse)
window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
    if (currentState === GAME_STATES.PLAYING) {
      e.preventDefault();
      selectedBellIndex = (selectedBellIndex - 1 + ACTIVE_BELL_COUNT) % ACTIVE_BELL_COUNT;
    }
    return;
  }
  if (e.key === "ArrowDown" || e.key === "ArrowRight") {
    if (currentState === GAME_STATES.PLAYING) {
      e.preventDefault();
      selectedBellIndex = (selectedBellIndex + 1) % ACTIVE_BELL_COUNT;
    }
    return;
  }

  if (key === "enter" || key === " ") {
    if (currentState === GAME_STATES.MENU) {
      setState(GAME_STATES.PLAYING);
    } else if (currentState === GAME_STATES.WIN) {
      if (currentLevelIndex + 1 < LEVELS.length) {
        loadLevel(currentLevelIndex + 1);
      } else {
        score = 0;
        loadLevel(0);
      }
      currentState = GAME_STATES.PLAYING;
    } else if (currentState === GAME_STATES.LOSE) {
      loadLevel(currentLevelIndex);
      currentState = GAME_STATES.PLAYING;
    } else if (currentState === GAME_STATES.PAUSED) {
      setState(GAME_STATES.PLAYING);
    } else if (currentState === GAME_STATES.PLAYING) {
      e.preventDefault();
      ringBell(bells[selectedBellIndex]);
    }
  } else if (key === "p" || key === "escape") {
    if (currentState === GAME_STATES.PLAYING) {
      setState(GAME_STATES.PAUSED);
    } else if (currentState === GAME_STATES.PAUSED) {
      setState(GAME_STATES.PLAYING);
    }
  } else if (key === "m") {
    setState(GAME_STATES.MENU);
  } else if (key === "w" && currentState === GAME_STATES.PLAYING) {
    setState(GAME_STATES.WIN);
  } else if (key === "l" && currentState === GAME_STATES.PLAYING) {
    setState(GAME_STATES.LOSE);
  } else if (currentState === GAME_STATES.PLAYING && key >= "1" && key <= String(ACTIVE_BELL_COUNT)) {
    selectedBellIndex = Number(key) - 1;
    ringBell(bells[selectedBellIndex]);
  }
});

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    mx: (e.clientX - rect.left) * (W / rect.width),
    my: (e.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener("mousemove", (e) => {
  if (currentState !== GAME_STATES.PLAYING) {
    canvas.style.cursor = "pointer";
    return;
  }
  const { mx, my } = getCanvasCoords(e);
  let hoveringBell = false;
  for (let i = 0; i < ACTIVE_BELL_COUNT; i++) {
    const b = bells[i];
    const dx = mx - b.x;
    const dy = my - b.y;
    if (dx * dx + dy * dy <= 28 * 28) {
      selectedBellIndex = b.index;
      hoveringBell = true;
      break;
    }
  }
  canvas.style.cursor = hoveringBell ? "pointer" : "default";
});

canvas.addEventListener("click", (e) => {
  if (currentState === GAME_STATES.MENU) {
    setState(GAME_STATES.PLAYING);
    return;
  }
  if (currentState === GAME_STATES.WIN) {
    const { mx, my } = getCanvasCoords(e);
    const hasNext = currentLevelIndex + 1 < LEVELS.length;
    if (
      mx >= NEXT_BTN.x &&
      mx <= NEXT_BTN.x + NEXT_BTN.w &&
      my >= NEXT_BTN.y &&
      my <= NEXT_BTN.y + NEXT_BTN.h
    ) {
      if (hasNext) {
        loadLevel(currentLevelIndex + 1);
      } else {
        score = 0;
        loadLevel(0);
      }
      currentState = GAME_STATES.PLAYING;
    } else if (
      hasNext &&
      mx >= WIN_RETRY_BTN.x &&
      mx <= WIN_RETRY_BTN.x + WIN_RETRY_BTN.w &&
      my >= WIN_RETRY_BTN.y &&
      my <= WIN_RETRY_BTN.y + WIN_RETRY_BTN.h
    ) {
      loadLevel(currentLevelIndex);
      currentState = GAME_STATES.PLAYING;
    }
    return;
  }
  if (currentState === GAME_STATES.LOSE) {
    const { mx, my } = getCanvasCoords(e);
    if (
      mx >= RETRY_BTN.x &&
      mx <= RETRY_BTN.x + RETRY_BTN.w &&
      my >= RETRY_BTN.y &&
      my <= RETRY_BTN.y + RETRY_BTN.h
    ) {
      loadLevel(currentLevelIndex);
      currentState = GAME_STATES.PLAYING;
    }
    return;
  }
  if (currentState === GAME_STATES.PAUSED) {
    setState(GAME_STATES.PLAYING);
    return;
  }
  if (currentState === GAME_STATES.PLAYING) {
    const { mx, my } = getCanvasCoords(e);
    for (let i = 0; i < ACTIVE_BELL_COUNT; i++) {
      const b = bells[i];
      const dx = mx - b.x;
      const dy = my - b.y;
      if (dx * dx + dy * dy <= 28 * 28) {
        selectedBellIndex = b.index;
        ringBell(b);
        break;
      }
    }
  }
});

requestAnimationFrame(render);

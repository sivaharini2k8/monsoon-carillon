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

function setState(nextState) {
  if (!Object.values(GAME_STATES).includes(nextState)) return;
  if (gameState === nextState) return;
  gameState = nextState;
}

// Basic keyboard state-switching controls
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

// Basic click/tap state-switching
canvas.addEventListener("click", () => {
  if (gameState === GAME_STATES.MENU || gameState === GAME_STATES.PAUSED) {
    setState(GAME_STATES.PLAYING);
  } else if (gameState === GAME_STATES.WIN || gameState === GAME_STATES.LOSE) {
    setState(GAME_STATES.MENU);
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

  // Wooden sluice gate crossbeam at the top of the channel
  ctx.fillStyle = "#5c4028";
  ctx.fillRect(sx - 7, sy - 3, sw + 14, 7);
  ctx.fillStyle = "#7a5838";
  ctx.fillRect(sx - 6, sy - 3, sw + 12, 2);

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
    ctx.fillStyle = "rgba(15, 23, 32, 0.55)";
    ctx.beginPath();
    ctx.roundRect(10, 10, 190, 26, 6);
    ctx.fill();
    ctx.fillStyle = "#d9ede7";
    ctx.font = "12px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("Playing  |  P: Pause  W/L: Test", 18, 23);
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
    drawTerrace(terraces[i], time);
    drawSluiceChannel(terraces[i], terraces[i + 1], time);
  }

  drawRiceSprouts(time);
  drawRipples(activeDt);
  drawRain(activeDt);
  drawStateOverlay();

  requestAnimationFrame(render);
}

requestAnimationFrame(render);

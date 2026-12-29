const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

function init() {
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "24px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Monsoon Carillon", canvas.width / 2, canvas.height / 2);
}

init();

const palette = {
  r: "#e8352a",
  o: "#ff8c00",
  y: "#ffd800",
  g: "#2db82d",
  G: "#0b6b1d",
  b: "#1f4fd8",
  B: "#0a1f66",
  c: "#22d3ee",
  w: "#ffffff",
  k: "#000000",
  s: "#9aa3ad",
  d: "#6b4423",
  p: "#ff4fd8",
};

const icons = {
  roof: ["....rrrr....", "...rrrrrr...", "..rrrrrrrr..", ".rrrrrrrrrr.", "rrrrrrrrrrrr", "..wwwwwwww..", "..wbbwwddw..", "..wbbwwddw..", "..wwwwwddw.."],
  kilka: [".ssssssssss.", "srrrrrrrrrrs", "srrwwwwwwrrs", "srwbk..bkwrs", "srwwwwwwwwrs", "srrrrrrrrrrs", "srroooooorrs", ".ssssssssss."],
  corn: ["....yy....", "...yyyy...", "..yykyyy..", "..yyyyky..", "G.ykyyyy.G", "GG.yyyy.GG", ".GG.yy.GG.", "..GGGGGG..", "...GGGG..."],
  eye: ["..kkkkkk..", ".kwwwwwwk.", "kwwbbbbwwk", "kwbbkkbbwk", "kwbbkkbbwk", "kwwbbbbwwk", ".kwwwwwwk.", "..kkkkkk.."],
  tomato: ["...GG.G...", "..GGGGG...", ".rrrGrrrr.", "rrrrrrrrwr", "rrrrrrrrwr", "rrrrrrrrrr", ".rrrrrrrr.", "..rrrrrr.."],
  floppy: ["kkkkkkkkkk", "kBsssssBBk", "kBsssskBBk", "kBsssssBBk", "kBBBBBBBBk", "kBwwwwwwBk", "kBwkkkkwBk", "kBwwwwwwBk", "kkkkkkkkkk"],
  crt: ["ssssssssssss", "skkkkkkkkkks", "skgkkkkkkkks", "skkgggkkkkks", "skkkkkkgkkks", "skkkkkkkkkks", "ssssssssssss", "....ssss....", "..ssssssss.."],
  bolt: ["....yyy", "...yyy.", "..yyy..", ".yyyyyy", "...yyy.", "..yyy..", ".yy....", "yy....."],
  battery: ["kkkkkkkkkk.", "k........kk", "krr......kk", "krr......kk", "k........kk", "kkkkkkkkkk."],
  resistor: ["......kkkkkkkkk......", "kkkkkksbrsyosgsskkkkkk", "......kkkkkkkkk......"],
};

export const iconNames = Object.keys(icons);

export function pixelIcon(name, scale) {
  const rows = icons[name];
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(...rows.map((row) => row.length));
  canvas.height = rows.length;
  const context = canvas.getContext("2d");
  rows.forEach((row, y) =>
    [...row].forEach((cell, x) => {
      if (!palette[cell]) return;
      context.fillStyle = palette[cell];
      context.fillRect(x, y, 1, 1);
    }),
  );
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  canvas.style.imageRendering = "pixelated";
  return canvas;
}

const animations = [];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let lastFrame = 0;

function loop(time) {
  if (time - lastFrame > 66) {
    lastFrame = time;
    for (const { context, draw, canvas } of animations) if (canvas.isConnected) draw(context, time / 1000);
  }
  requestAnimationFrame(loop);
}

function animated(width, height, draw, displayScale = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width * displayScale}px`;
  canvas.style.height = `${height * displayScale}px`;
  if (displayScale > 1) canvas.style.imageRendering = "pixelated";
  const context = canvas.getContext("2d");
  draw(context, 0);
  if (!reduced) {
    if (!animations.length) requestAnimationFrame(loop);
    animations.push({ canvas, context, draw });
  }
  return canvas;
}

function staticNoise(context) {
  const { width, height } = context.canvas;
  const image = context.createImageData(width, height);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.random() * 255;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
}

function plasma(context, t) {
  const { width, height } = context.canvas;
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = Math.sin(x / 6 + t) + Math.sin(y / 5 - t) + Math.sin((x + y) / 9 + t * 1.3);
      const i = (y * width + x) * 4;
      image.data[i] = 128 + 127 * Math.sin(v * Math.PI);
      image.data[i + 1] = 128 + 127 * Math.sin(v * Math.PI + 2);
      image.data[i + 2] = 128 + 127 * Math.sin(v * Math.PI + 4);
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
}

const cubePoints = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));
const cubeEdges = cubePoints.flatMap((a, i) => cubePoints.map((b, j) => [i, j]).filter(([, j]) => j > i && a.filter((v, k) => v !== cubePoints[j][k]).length === 1));

function cube(color) {
  return (context, t) => {
    const { width, height } = context.canvas;
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    const project = ([x, y, z]) => {
      const x1 = x * Math.cos(t) - z * Math.sin(t);
      const z1 = x * Math.sin(t) + z * Math.cos(t);
      const y1 = y * Math.cos(t * 0.7) - z1 * Math.sin(t * 0.7);
      const z2 = y * Math.sin(t * 0.7) + z1 * Math.cos(t * 0.7);
      const scale = (Math.min(width, height) * 0.9) / (z2 + 4);
      return [width / 2 + x1 * scale, height / 2 + y1 * scale];
    };
    const points = cubePoints.map(project);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.beginPath();
    for (const [a, b] of cubeEdges) {
      context.moveTo(...points[a]);
      context.lineTo(...points[b]);
    }
    context.stroke();
  };
}

function scope(context, t) {
  const { width, height } = context.canvas;
  context.fillStyle = "#031a03";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "#0b4d0b";
  context.lineWidth = 1;
  for (let x = 0; x <= width; x += width / 8) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y <= height; y += height / 6) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.strokeStyle = "#5dff5d";
  context.lineWidth = 2;
  context.beginPath();
  for (let x = 0; x < width; x++) {
    const y = height / 2 + Math.sin(x / 9 + t * 4) * height * 0.3 * Math.sin(t / 2 + x / 70);
    if (x) context.lineTo(x, y);
    else context.moveTo(x, y);
  }
  context.stroke();
}

function loader(label) {
  return (context, t) => {
    const { width, height } = context.canvas;
    context.fillStyle = "#c0c0c0";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#000";
    context.font = "12px Tahoma, Verdana, sans-serif";
    context.fillText(label, 6, 14);
    context.strokeStyle = "#808080";
    context.strokeRect(6, 22, width - 12, 16);
    const progress = Math.min(0.99, (t % 9) / 4);
    context.fillStyle = "#000080";
    const blocks = Math.floor(((width - 16) * progress) / 10);
    for (let i = 0; i < blocks; i++) context.fillRect(9 + i * 10, 25, 8, 10);
    context.fillStyle = "#000";
    context.fillText(`${Math.floor(progress * 100)}%`, width - 40, 14);
  };
}

function spinText(text, colors) {
  return (context, t) => {
    const { width, height } = context.canvas;
    context.clearRect(0, 0, width, height);
    context.save();
    context.translate(width / 2, height / 2);
    context.scale(Math.cos(t * 2), 1);
    context.font = `bold ${height * 0.55}px Impact, "Arial Black", sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const gradient = context.createLinearGradient(0, -height / 2, 0, height / 2);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    context.fillStyle = gradient;
    context.fillText(text, 0, 0);
    context.strokeStyle = "#000";
    context.strokeText(text, 0, 0);
    context.restore();
  };
}

export function makeCanvas(kind, { color, label, text, gradient }) {
  if (kind === "static") return animated(64, 48, staticNoise, 3);
  if (kind === "plasma") return animated(64, 48, plasma, 3);
  if (kind === "cube") return animated(140, 140, cube(color));
  if (kind === "scope") return animated(220, 120, scope);
  if (kind === "loader") return animated(240, 44, loader(label));
  return animated(300, 80, spinText(text, gradient));
}

export const canvasKinds = ["static", "plasma", "cube", "scope", "loader", "spin"];

export function texture(colors) {
  const canvas = document.createElement("canvas");
  const size = 48;
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const style = Math.floor(Math.random() * 4);
  context.fillStyle = colors[0];
  context.fillRect(0, 0, size, size);
  context.fillStyle = colors[1];
  if (style === 0) {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if ((x + y) % 4 === 0 || Math.random() < 0.08) context.fillRect(x, y, 1, 1);
  } else if (style === 1) {
    for (let y = 0; y < size; y += 8) for (let x = (y / 8) % 2 ? 8 : 0; x < size; x += 16) context.fillRect(x, y, 8, 8);
  } else if (style === 2) {
    for (let i = -size; i < size; i += 12) {
      context.beginPath();
      context.moveTo(i, 0);
      context.lineTo(i + 6, 0);
      context.lineTo(i + 6 + size, size);
      context.lineTo(i + size, size);
      context.fill();
    }
  } else {
    for (let i = 0; i < 40; i++) {
      context.font = `${8 + Math.random() * 14}px monospace`;
      context.fillText(["2", "0", "0", "ㅤ", "/", "▓", "░", "*"][i % 8], Math.random() * size, Math.random() * size);
    }
  }
  return canvas.toDataURL();
}

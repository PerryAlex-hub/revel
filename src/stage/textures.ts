import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { columns, isSafe, size, track, yards } from "../ludo/layout.ts";
import { colours, indigo, ivory } from "../palette.ts";

type Draw = CanvasRenderingContext2D;

export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function canvas(pixels: number, draw: (context: Draw, pixels: number) => void): HTMLCanvasElement {
  const element = document.createElement("canvas");
  element.width = element.height = pixels;
  draw(element.getContext("2d", { willReadFrequently: true })!, pixels);
  return element;
}

function texture(source: HTMLCanvasElement, { colour = true, repeat = 1 } = {}): Texture {
  const result = new CanvasTexture(source);
  if (colour) result.colorSpace = SRGBColorSpace;
  result.wrapS = result.wrapT = RepeatWrapping;
  result.repeat.set(repeat, repeat);
  result.anisotropy = 16;
  return result;
}

const blurred = (source: HTMLCanvasElement, radius: number) =>
  canvas(source.width, (context) => {
    context.filter = `blur(${radius}px)`;
    context.drawImage(source, 0, 0);
  });

function normals(source: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const n = source.width;
  const pixels = new Uint32Array(source.getContext("2d")!.getImageData(0, 0, n, n).data.buffer);
  const heights = new Float32Array(n * n);
  for (let i = 0; i < heights.length; i++) heights[i] = ((pixels[i] & 255) / 255) * strength;
  return canvas(n, (context) => {
    const image = context.createImageData(n, n);
    const out = new Uint32Array(image.data.buffer);
    for (let y = 0; y < n; y++) {
      const row = y * n;
      const above = (y === 0 ? n - 1 : y - 1) * n;
      const below = (y === n - 1 ? 0 : y + 1) * n;
      for (let x = 0; x < n; x++) {
        const dx = heights[row + (x === 0 ? n - 1 : x - 1)] - heights[row + (x === n - 1 ? 0 : x + 1)];
        const dy = heights[below + x] - heights[above + x];
        const scale = 127 / Math.sqrt(dx * dx + dy * dy + 1);
        out[row + x] = 0xff000000 | ((scale + 128) << 16) | ((dy * scale + 128) << 8) | (dx * scale + 128);
      }
    }
    context.putImageData(image, 0, 0);
  });
}

function grain(context: Draw, n: number, base: string, dark: string, light: string, lines: number, seed: number) {
  const next = random(seed);
  context.fillStyle = base;
  context.fillRect(0, 0, n, n);
  for (let i = 0; i < lines; i++) {
    const y = next() * n;
    const wave = next() * n * 0.012;
    const turn = next() * 6;
    context.globalAlpha = 0.07 + next() * 0.24;
    context.strokeStyle = next() > 0.35 ? dark : light;
    context.lineWidth = (0.4 + next() ** 3 * 5) * (n / 1024);
    context.beginPath();
    for (let x = 0; x <= n; x += n / 24) context.lineTo(x, y + Math.sin((x / n) * Math.PI * 4 + turn) * wave);
    context.stroke();
  }
  context.globalAlpha = 1;
}

export const woodTexture = () => texture(canvas(512, (context, n) => grain(context, n, "#6d3d20", "#1f0d05", "#c08350", 620, 11)));

function star(context: Draw, x: number, y: number, radius: number) {
  context.beginPath();
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const reach = i % 2 === 0 ? radius : radius * 0.52;
    context.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
  }
  context.closePath();
}

const starts = [0, 13, 26, 39];

function boardShapes(context: Draw, n: number, paint: (kind: string, colour?: number) => void) {
  const cell = n / size;
  const tile = (x: number, y: number, inset: number, width = 1, corner = 0.14) => {
    context.beginPath();
    context.roundRect((x + inset) * cell, (y + inset) * cell, (width - inset * 2) * cell, (width - inset * 2) * cell, corner * cell);
  };
  yards.forEach(([x, y], colour) => {
    tile(x, y, 0.1, 6, 0.55);
    paint("yard", colour);
    tile(x, y, 0.85, 6, 0.5);
    paint("inner", colour);
    for (const [dx, dy] of [[1.65, 1.65], [3.35, 1.65], [1.65, 3.35], [3.35, 3.35]]) {
      context.beginPath();
      context.arc((x + dx + 0.5) * cell, (y + dy + 0.5) * cell, cell * 0.62, 0, Math.PI * 2);
      paint("well", colour);
    }
  });
  track.forEach(([x, y], index) => {
    const start = starts.indexOf(index);
    tile(x, y, 0.045);
    paint(start >= 0 ? "lane" : "tile", start);
    if (isSafe(index)) {
      star(context, (x + 0.5) * cell, (y + 0.5) * cell, cell * 0.32);
      paint(start >= 0 ? "starLight" : "star");
    }
  });
  columns.forEach((cells, colour) => {
    for (const [x, y] of cells) {
      tile(x, y, 0.045);
      paint("lane", colour);
    }
  });
  const middle = 7.5 * cell;
  const corners = [[6, 9], [6, 6], [9, 6], [9, 9]];
  corners.forEach(([x, y], colour) => {
    const [nextX, nextY] = corners[(colour + 1) % 4];
    const gap = 0.045 * cell;
    const [cx, cy] = [middle + (colour === 0 ? -gap : colour === 2 ? gap : 0), middle + (colour === 1 ? -gap : colour === 3 ? gap : 0)];
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(x * cell + (cx - middle), y * cell + (cy - middle));
    context.lineTo(nextX * cell + (cx - middle), nextY * cell + (cy - middle));
    context.closePath();
    paint("lane", colour);
  });
}

export function boardTextures(pixels: number) {
  const colour = canvas(pixels, (context, n) => {
    grain(context, n, "#4a2817", "#1f0e07", "#7d4a2a", 500, 5);
    const next = random(3);
    boardShapes(context, n, (kind, index = -1) => {
      const own = index >= 0 ? colours[index].hex : ivory;
      context.fillStyle = kind === "tile" || kind === "inner" || kind === "starLight" ? ivory : kind === "star" ? "#9a7a55" : own;
      context.fill();
      if (kind === "well") {
        context.fillStyle = "rgb(20 8 0 / 0.22)";
        context.fill();
      }
      if (kind === "tile" || kind === "lane") {
        context.fillStyle = `rgb(60 25 0 / ${next() * 0.055})`;
        context.fill();
      }
    });
  });
  const half = Math.min(1024, pixels);
  const height = canvas(half, (context, n) => {
    context.fillStyle = "#000";
    context.fillRect(0, 0, n, n);
    boardShapes(context, n, (kind) => {
      context.fillStyle = { yard: "#bbb", inner: "#888", well: "#333", star: "#777", starLight: "#777" }[kind] ?? "#bbb";
      context.fill();
    });
  });
  return { map: texture(colour), normalMap: texture(normals(blurred(height, half / 900), 3), { colour: false }) };
}

function adire(context: Draw, n: number, ground: string, line: string) {
  const next = random(29);
  context.fillStyle = ground;
  context.fillRect(0, 0, n, n);
  const block = n / 4;
  context.lineCap = "round";
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const [x, y] = [(column + 0.5) * block, (row + 0.5) * block];
      context.globalAlpha = 0.2 + next() * 0.1;
      context.strokeStyle = context.fillStyle = line;
      context.lineWidth = n / 330;
      const kind = (row * 3 + column) % 4;
      if (kind === 0) {
        for (let ring = 1; ring < 6; ring++) {
          const dots = ring * 7;
          for (let i = 0; i < dots; i++) {
            const angle = (i / dots) * Math.PI * 2;
            context.beginPath();
            context.arc(x + Math.cos(angle) * ring * block * 0.078, y + Math.sin(angle) * ring * block * 0.078, n / (300 + next() * 90), 0, 7);
            context.fill();
          }
        }
      } else if (kind === 1) {
        for (let i = -4; i <= 4; i++) {
          context.beginPath();
          for (let t = 0; t <= 20; t++) context.lineTo(x + (t / 20 - 0.5) * block * 0.8, y + i * block * 0.09 + Math.sin(t * 0.95) * block * 0.028);
          context.stroke();
        }
      } else if (kind === 2) {
        context.beginPath();
        for (let t = 0; t < 130; t++) {
          const angle = t * 0.19;
          context.lineTo(x + Math.cos(angle) * t * block * 0.003, y + Math.sin(angle) * t * block * 0.003);
        }
        context.stroke();
      } else {
        for (let i = 0; i < 8; i++) {
          context.save();
          context.translate(x, y);
          context.rotate((i / 8) * Math.PI * 2);
          context.beginPath();
          context.ellipse(0, -block * 0.23, block * 0.055, block * 0.15, 0, 0, 7);
          context.moveTo(0, -block * 0.12);
          context.lineTo(0, -block * 0.34);
          context.stroke();
          context.restore();
        }
      }
      context.globalAlpha = 0.15;
      context.setLineDash([n / 300, n / 110]);
      context.strokeRect(column * block + n / 170, row * block + n / 170, block - n / 85, block - n / 85);
      context.setLineDash([]);
    }
  }
  context.globalAlpha = 1;
}

export const clothTexture = (ground: string, line: string) => texture(canvas(1024, (context, n) => adire(context, n, ground, line)), { repeat: 5 });

export function clothWeave() {
  const weave = canvas(256, (context, n) => {
    const next = random(17);
    for (let y = 0; y < n; y += 4) {
      for (let x = 0; x < n; x += 4) {
        const over = (x / 4 + y / 4) % 2 === 0;
        const shade = (over ? 165 : 95) + next() * 45;
        context.fillStyle = `rgb(${shade} ${shade} ${shade})`;
        context.fillRect(x, y, over ? 4 : 3, over ? 3 : 4);
      }
    }
  });
  return texture(normals(weave, 0.9), { colour: false, repeat: 60 });
}

const pips: Record<number, number[][]> = {
  1: [[0, 0]],
  2: [[-1, -1], [1, 1]],
  3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};

export function diceTextures(faces: readonly number[]) {
  const each = (context: Draw, n: number, paint: (value: number, x: number, y: number, radius: number) => void) => {
    const cell = n / 4;
    faces.forEach((value, i) => {
      const [x, y] = [((i % 4) + 0.5) * cell, (Math.floor(i / 4) + 0.5) * cell];
      for (const [dx, dy] of pips[value]) paint(value, x + dx * cell * 0.25, y + dy * cell * 0.25, cell * (value === 1 ? 0.13 : 0.092));
    });
    void context;
  };
  const map = canvas(512, (context, n) => {
    context.fillStyle = "#fbf3e2";
    context.fillRect(0, 0, n, n);
    each(context, n, (value, x, y, radius) => {
      context.fillStyle = value === 1 ? colours[0].hex : indigo;
      context.beginPath();
      context.arc(x, y, radius, 0, 7);
      context.fill();
    });
  });
  const height = canvas(512, (context, n) => {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, n, n);
    each(context, n, (_, x, y, radius) => {
      context.fillStyle = "#000";
      context.beginPath();
      context.arc(x, y, radius, 0, 7);
      context.fill();
    });
  });
  return { map: texture(map), normalMap: texture(normals(blurred(height, 2), 2.2), { colour: false }) };
}

export const shadowTexture = () =>
  texture(
    canvas(128, (context, n) => {
      const fade = context.createRadialGradient(n / 2, n / 2, n * 0.12, n / 2, n / 2, n / 2);
      fade.addColorStop(0, "rgb(0 0 0 / 0.75)");
      fade.addColorStop(1, "rgb(0 0 0 / 0)");
      context.fillStyle = fade;
      context.fillRect(0, 0, n, n);
    }),
  );

export const duskTexture = (night: string) =>
  texture(
    canvas(256, (context, n) => {
      const fade = context.createRadialGradient(n / 2, n / 2, n * 0.09, n / 2, n / 2, n * 0.36);
      fade.addColorStop(0, `${night}00`);
      fade.addColorStop(0.55, `${night}88`);
      fade.addColorStop(1, `${night}f5`);
      context.fillStyle = fade;
      context.fillRect(0, 0, n, n);
    }),
  );

export const glowTexture = () =>
  texture(
    canvas(128, (context, n) => {
      const fade = context.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      fade.addColorStop(0, "rgb(255 196 110 / 0.9)");
      fade.addColorStop(0.3, "rgb(255 150 60 / 0.3)");
      fade.addColorStop(1, "rgb(255 130 40 / 0)");
      context.fillStyle = fade;
      context.fillRect(0, 0, n, n);
    }),
  );

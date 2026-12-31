import { colours, ivory } from "../palette.ts";
import { random } from "../stage/random.ts";
import { blurred, canvas, type Draw, grain, normals, texture } from "../stage/textures.ts";
import { columns, size, track, yards } from "./layout.ts";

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
    if (start >= 0) {
      star(context, (x + 0.5) * cell, (y + 0.5) * cell, cell * 0.32);
      paint("star");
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
      context.fillStyle = kind === "tile" || kind === "inner" || kind === "star" ? ivory : own;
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
      context.fillStyle = { yard: "#bbb", inner: "#888", well: "#333", star: "#777" }[kind] ?? "#bbb";
      context.fill();
    });
  });
  return { map: texture(colour), normalMap: texture(normals(blurred(height, half / 900), 3), { colour: false }) };
}

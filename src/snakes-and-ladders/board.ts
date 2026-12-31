import { colours, indigo, ivory } from "../palette.ts";
import { random } from "../stage/random.ts";
import { blurred, canvas, normals, texture } from "../stage/textures.ts";
import { cellOf, last } from "./layout.ts";

const tints = [colours[0].hex, colours[2].hex, colours[1].hex, colours[3].hex];
const font = '"Gabarito Variable", system-ui, sans-serif';

export function boardTextures(pixels: number) {
  const each = (n: number, paint: (square: number, x: number, y: number, size: number) => void) => {
    const size = n / 10;
    for (let square = 1; square <= last; square++) {
      const [x, y] = cellOf(square);
      paint(square, x * size, y * size, size);
    }
  };
  const map = canvas(pixels, (context, n) => {
    const next = random(77);
    context.fillStyle = "#d9c7a2";
    context.fillRect(0, 0, n, n);
    each(n, (square, x, y, size) => {
      const tint = square % 2 === 0 ? tints[(square / 2) % 4] : undefined;
      context.fillStyle = ivory;
      context.beginPath();
      context.roundRect(x + size * 0.03, y + size * 0.03, size * 0.94, size * 0.94, size * 0.09);
      context.fill();
      if (tint) {
        context.globalAlpha = 0.86;
        context.fillStyle = tint;
        context.fill();
        context.globalAlpha = 1;
      }
      context.fillStyle = tint && tint !== colours[2].hex ? "#fff7e6" : indigo;
      context.textBaseline = "top";
      context.font = `800 ${size * (square === last ? 0.36 : 0.27)}px ${font}`;
      context.textAlign = "left";
      context.fillText(String(square), x + size * 0.1, y + size * 0.1);
      if (square === last) {
        context.strokeStyle = "#fff7e6";
        context.lineWidth = size * 0.035;
        context.strokeRect(x + size * 0.08, y + size * 0.08, size * 0.84, size * 0.84);
        context.font = `800 ${size * 0.22}px ${font}`;
        context.fillText("Home", x + size * 0.12, y + size * 0.64);
      }
    });
    for (let i = 0; i < 2600; i++) {
      context.globalAlpha = next() * 0.05;
      context.fillStyle = next() > 0.5 ? "#000" : "#fff";
      context.fillRect(next() * n, next() * n, n * 0.02 * next(), n * 0.0012);
    }
    context.globalAlpha = 1;
  });
  const height = canvas(1024, (context, n) => {
    context.fillStyle = "#666";
    context.fillRect(0, 0, n, n);
    context.fillStyle = "#fff";
    each(n, (_, x, y, size) => {
      context.beginPath();
      context.roundRect(x + size * 0.03, y + size * 0.03, size * 0.94, size * 0.94, size * 0.09);
      context.fill();
    });
  });
  return { map: texture(map), normalMap: texture(normals(blurred(height, 2), 1.6), { colour: false }) };
}

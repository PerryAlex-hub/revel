import type { Draw } from "../stage/textures.ts";
import { isMask, names, numberOf, shapeOf, size } from "./rules.ts";

const rays = Array.from({ length: 24 }, (_, i) => {
  const [angle, reach] = [(i / 24) * Math.PI * 2, i % 2 ? 7.4 : 11.3];
  return `${i ? "L" : "M"}${(12 + Math.sin(angle) * reach).toFixed(2)} ${(12 - Math.cos(angle) * reach).toFixed(2)}`;
}).join("");
export const outlines = [
  `${rays}Z`,
  "M15.2 1.9A10.4 10.4 0 1 0 22.1 15.6A8.6 8.6 0 0 1 15.2 1.9Z",
  "M12 .8C12 .8 4 10.3 4 15.2A8 8 0 0 0 20 15.2C20 10.3 12 .8 12 .8Z",
  "M12 .8C20.6 6 20.8 15.6 12 23.2C3.2 15.6 3.4 6 12 .8Z",
  "M12 .8L21 9.4L12 23.2L3 9.4Z",
];
export const inks = ["#d9860a", "#6a3d9a", "#16739f", "#1b7a50", "#c02f1c"];
const font = '"Gabarito Variable", system-ui, sans-serif';
export const back = size;

function mark(context: Draw, shape: number, x: number, y: number, wide: number, ink = inks[shape]) {
  context.save();
  context.translate(x - wide / 2, y - wide / 2);
  context.scale(wide / 24, wide / 24);
  context.fillStyle = ink;
  context.fill(new Path2D(outlines[shape]));
  if (shape === 3) {
    context.strokeStyle = "rgb(255 255 255 / 0.75)";
    context.lineWidth = 0.9;
    context.stroke(new Path2D("M12 5V20M12 10L16 7.4M12 10L8 7.4M12 15L16.4 11.6M12 15L7.6 11.6"));
  }
  context.restore();
}

function paintBack(context: Draw, w: number, h: number) {
  context.fillStyle = "#fbf3e2";
  context.fillRect(0, 0, w, h);
  context.fillStyle = "#17255a";
  context.beginPath();
  context.roundRect(w * 0.055, w * 0.055, w * 0.89, h - w * 0.11, w * 0.06);
  context.fill();
  context.clip();
  context.strokeStyle = "#f2b233";
  context.lineWidth = w * 0.012;
  for (let i = 1; i < 9; i++) {
    context.globalAlpha = i % 2 ? 0.75 : 0.35;
    for (const y of [0, h]) {
      context.beginPath();
      context.arc(w / 2, y, w * 0.1 * i, 0, 7);
      context.stroke();
    }
  }
  context.globalAlpha = 1;
  context.fillStyle = "#17255a";
  context.beginPath();
  context.arc(w / 2, h / 2, w * 0.24, 0, 7);
  context.fill();
  context.stroke();
  for (let i = 0; i < 5; i++) mark(context, i, w / 2 + Math.sin((i / 5) * 6.283) * w * 0.135, h / 2 - Math.cos((i / 5) * 6.283) * w * 0.135, w * 0.1, "#f2b233");
}

function paintMask(context: Draw, w: number, h: number) {
  context.fillStyle = "#fbf3e2";
  context.fillRect(0, 0, w, h);
  context.fillStyle = "#17255a";
  context.beginPath();
  context.roundRect(w * 0.055, w * 0.055, w * 0.89, h - w * 0.11, w * 0.06);
  context.fill();
  for (let i = 0; i < 5; i++) mark(context, i, w * (0.18 + i * 0.16), h * 0.13, w * 0.12, "#f2b233");
  context.save();
  context.translate(w / 2, h * 0.5);
  context.scale(w / 100, w / 100);
  const fill = (ink: string, path: string) => {
    context.fillStyle = ink;
    context.fill(new Path2D(path));
  };
  fill("#a8481f", "M0 -40C22 -40 29 -22 27 0C25 26 12 42 0 44C-12 42 -25 26 -27 0C-29 -22 -22 -40 0 -40Z");
  fill("#f2b233", "M0 -40C8 -40 12 -36 12 -30L0 -18L-12 -30C-12 -36 -8 -40 0 -40Z");
  fill("#1c1008", "M-20 -7Q-12 -14 -5 -6Q-12 -1 -20 -7ZM20 -7Q12 -14 5 -6Q12 -1 20 -7Z");
  fill("#7a2f12", "M-3.4 -10L3.4 -10L6 14Q0 18 -6 14Z");
  fill("#1c1008", "M-10 24Q0 19 10 24Q0 34 -10 24Z");
  fill("#f7ecd8", "M-24 6L-15 10L-24 14ZM24 6L15 10L24 14ZM-22 18L-13 20L-20 25ZM22 18L13 20L20 25Z");
  context.restore();
  context.fillStyle = "#fbf3e2";
  context.textAlign = "center";
  context.font = `800 ${w * 0.115}px ${font}`;
  context.fillText("Any shape", w / 2, h * 0.92);
}

export function paintCard(context: Draw, card: number, w: number, h: number) {
  if (card === back) paintBack(context, w, h);
  else if (isMask(card)) paintMask(context, w, h);
  else paintFace(context, card, w, h);
  context.strokeStyle = "rgb(70 45 25 / 0.55)";
  context.lineWidth = w * 0.014;
  context.beginPath();
  context.roundRect(w * 0.006, w * 0.006, w * 0.988, h - w * 0.012, w * 0.082);
  context.stroke();
}

function paintFace(context: Draw, card: number, w: number, h: number) {
  const [shape, number] = [shapeOf(card)!, numberOf(card)!];
  context.fillStyle = "#fbf3e2";
  context.fillRect(0, 0, w, h);
  const special = names[number];
  if (special) {
    context.fillStyle = inks[shape];
    context.beginPath();
    context.roundRect(w * 0.08, h * 0.8, w * 0.84, h * 0.14, w * 0.05);
    context.fill();
  }
  mark(context, shape, w / 2, h * (special ? 0.5 : 0.56), w * 0.56);
  context.fillStyle = inks[shape];
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.font = `900 ${w * 0.34}px ${font}`;
  context.fillText(String(number), w * 0.07, h * 0.225);
  mark(context, shape, w * 0.84, h * 0.125, w * 0.18);
  if (!special) return;
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.font = `800 ${w * (special.length > 9 ? 0.108 : 0.13)}px ${font}`;
  context.fillText(special, w / 2, h * 0.893);
}

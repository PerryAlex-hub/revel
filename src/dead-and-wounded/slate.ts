import { type Group, Mesh, MeshStandardMaterial, PlaneGeometry, Group as Holder } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { random } from "../stage/random.ts";
import { canvas, texture } from "../stage/textures.ts";
import type { Guess } from "./rules.ts";

export const slateSize = { width: 7.4, depth: 9.4 };
export const font = '"Gabarito Variable", system-ui, sans-serif';
const pixels = 1024;
const chalk = { plain: "#f3efe2", dead: "#ff8a75", wounded: "#ffd166", quiet: "#a9b8b0" };

export class Slate {
  readonly group: Group = new Holder();
  private readonly drawing = canvas(pixels, () => {});
  private readonly map = texture(this.drawing);

  constructor(wood: MeshStandardMaterial) {
    const { width, depth } = slateSize;
    const frame = new Mesh(new RoundedBoxGeometry(width, 0.5, depth, 3, 0.16), wood);
    frame.position.y = 0.25;
    const face = new Mesh(new PlaneGeometry(width - 0.9, depth - 0.9), new MeshStandardMaterial({ map: this.map, roughness: 0.9, envMapIntensity: 0.3 }));
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.51;
    frame.castShadow = frame.receiveShadow = face.receiveShadow = true;
    this.group.add(frame, face);
  }

  write({ title, guesses, length, note }: { title: string; guesses: Guess[]; length: number; note?: string }) {
    const context = this.drawing.getContext("2d")!;
    const next = random(guesses.length + 3);
    context.globalCompositeOperation = "source-over";
    context.fillStyle = "#16362f";
    context.fillRect(0, 0, pixels, pixels);
    for (let i = 0; i < 46; i++) {
      context.fillStyle = `rgb(190 215 205 / ${0.008 + next() * 0.018})`;
      context.beginPath();
      context.ellipse(next() * pixels, next() * pixels, 60 + next() * 210, 14 + next() * 60, next() * 3, 0, 7);
      context.fill();
    }
    const squash = (slateSize.width - 0.9) / (slateSize.depth - 0.9);
    const put = (text: string, x: number, y: number, size: number, colour: string, align: CanvasTextAlign = "left") => {
      context.save();
      context.translate(x, y);
      context.scale(1 / squash, 1);
      context.rotate((next() - 0.5) * 0.014);
      context.font = `600 ${size}px ${font}`;
      context.textAlign = align;
      context.textBaseline = "middle";
      context.fillStyle = colour;
      context.fillText(text, 0, 0);
      context.restore();
    };
    const [top, bottom] = [150, note ? 900 : 990];
    put(title, pixels / 2, 78, 76, chalk.plain, "center");
    context.strokeStyle = "rgb(243 239 226 / 0.5)";
    context.lineWidth = 5;
    context.beginPath();
    for (let x = 70; x <= 954; x += 40) context.lineTo(x, 136 + Math.sin(x) * 2.5);
    context.stroke();
    const row = Math.min(105, (bottom - top) / Math.max(1, guesses.length));
    const size = Math.min(92, row * 0.88);
    guesses.forEach(({ code, dead, wounded }, i) => {
      const y = top + row * (i + 0.56);
      code.forEach((digit, at) => put(String(digit), 105 + at * (length === 3 ? 125 : 108), y, size, chalk.plain, "center"));
      put(`${dead}D`, 690, y, size * 0.86, dead > 0 ? chalk.dead : chalk.quiet, "center");
      put(`${wounded}W`, 880, y, size * 0.86, wounded > 0 ? chalk.wounded : chalk.quiet, "center");
    });
    if (note) put(note, pixels / 2, 948, 62, chalk.quiet, "center");
    context.globalCompositeOperation = "destination-out";
    context.fillStyle = "rgb(0 0 0 / 0.16)";
    for (let i = 0; i < 5200; i++) context.fillRect(next() * pixels, next() * pixels, 1 + next() * 5, 1 + next() * 2);
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#16362f";
    context.fillRect(0, 0, pixels, pixels);
    this.map.needsUpdate = true;
  }
}

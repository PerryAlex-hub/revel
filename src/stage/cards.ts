import { CanvasTexture, ExtrudeGeometry, Shape, SRGBColorSpace } from "three";
import type { Draw } from "./textures.ts";

export const cardWide = 1.9;
export const cardTall = 2.66;
export const cardThick = 0.034;

export function cardSheet(count: number, columns: number, paint: (context: Draw, i: number, wide: number, tall: number) => void) {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const wide = memory < 4 ? 168 : 256;
  const tall = Math.round((wide * cardTall) / cardWide);
  const rows = Math.ceil(count / columns);
  const sheet = document.createElement("canvas");
  [sheet.width, sheet.height] = [wide * columns, tall * rows];
  const context = sheet.getContext("2d")!;
  for (let i = 0; i < count; i++) {
    context.save();
    context.translate((i % columns) * wide, Math.floor(i / columns) * tall);
    context.beginPath();
    context.rect(0, 0, wide, tall);
    context.clip();
    paint(context, i, wide, tall);
    context.restore();
  }
  const map = new CanvasTexture(sheet);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 16;
  const cell = (i: number, x: number, y: number) => [((i % columns) + x) / columns, 1 - (Math.floor(i / columns) + 1 - y) / rows];
  const geometry = (front: number, back: number) => cardGeometry((i, x, y) => cell(i, x, y), front, back);
  return { map, geometry };
}

function cardGeometry(cell: (i: number, x: number, y: number) => number[], front: number, back: number) {
  const [w, h, r] = [cardWide / 2, cardTall / 2, 0.16];
  const outline = new Shape();
  outline.moveTo(-w + r, -h).lineTo(w - r, -h).absarc(w - r, -h + r, r, -Math.PI / 2, 0, false);
  outline.lineTo(w, h - r).absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  outline.lineTo(-w + r, h).absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false);
  outline.lineTo(-w, -h + r).absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  const geometry = new ExtrudeGeometry(outline, { depth: cardThick, bevelEnabled: false, curveSegments: 6 });
  geometry.translate(0, 0, -cardThick / 2);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i) / cardWide + 0.5, position.getY(i) / cardTall + 0.5, normal.getZ(i)];
    const [u, v] = Math.abs(z) < 0.5 ? cell(front, 0.03, 0.5) : z > 0 ? cell(front, x, y) : cell(back, 1 - x, y);
    uv.setXY(i, u, v);
  }
  return geometry;
}

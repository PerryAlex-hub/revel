import { CircleGeometry, LatheGeometry, Mesh, MeshStandardMaterial, Vector2 } from "three";
import { floor } from "./scenery.ts";
import { trayRadius } from "./throw.ts";

export function pawnGeometry() {
  const outline = [[0, 0], [0.36, 0], [0.4, 0.05], [0.4, 0.12], [0.34, 0.18], [0.25, 0.27], [0.18, 0.42], [0.145, 0.58], [0.16, 0.63], [0.21, 0.66], [0.21, 0.7], [0.15, 0.74]];
  const points = outline.map(([x, y]) => new Vector2(x, y));
  for (let i = 0; i <= 9; i++) {
    const angle = -0.95 + (i / 9) * (Math.PI / 2 + 0.95);
    points.push(new Vector2(Math.max(0, Math.cos(angle) * 0.235), 0.93 + Math.sin(angle) * 0.235));
  }
  return new LatheGeometry(points, 28);
}

export function tray(wood: MeshStandardMaterial): Mesh[] {
  const outline = [[trayRadius + 0.36, 0], [trayRadius + 0.42, 0.42], [trayRadius + 0.3, 0.55], [trayRadius + 0.1, 0.55], [trayRadius, 0.42], [trayRadius, 0.1]];
  const rim = new Mesh(new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), 64), wood);
  rim.position.y = floor;
  rim.castShadow = rim.receiveShadow = true;
  const felt = new Mesh(new CircleGeometry(trayRadius + 0.05, 48), new MeshStandardMaterial({ color: "#5f2417", roughness: 0.98 }));
  felt.rotation.x = -Math.PI / 2;
  felt.position.y = floor + 0.1;
  felt.receiveShadow = true;
  return [rim, felt];
}

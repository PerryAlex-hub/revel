import {
  AdditiveBlending,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Euler,
  Vector2,
  Vector3,
} from "three";
import { random } from "./random.ts";
import { glowTexture } from "./textures.ts";

const turned = (outline: number[][], parts = 36) => new LatheGeometry(outline.map(([x, y]) => new Vector2(x, y)), parts);

function build(...meshes: Mesh[]): Group {
  const group = new Group();
  for (const mesh of meshes) mesh.castShadow = mesh.receiveShadow = true;
  group.add(...meshes);
  return group;
}

const enamel = new MeshStandardMaterial({ color: "#f4f0e6", roughness: 0.22 });
const rimBlue = new MeshStandardMaterial({ color: "#1d4a9c", roughness: 0.25 });

export function cup(): Group {
  const body = new Mesh(turned([[0, 0], [0.85, 0], [0.98, 0.1], [1.02, 1.7], [1.06, 1.74], [0.95, 1.74], [0.92, 0.2], [0, 0.16]]), enamel);
  const rim = new Mesh(new TorusGeometry(1.02, 0.055, 10, 40), rimBlue);
  rim.position.y = 1.74;
  rim.rotation.x = Math.PI / 2;
  const handle = new Mesh(new TorusGeometry(0.46, 0.09, 10, 24, Math.PI), rimBlue);
  handle.position.set(1, 0.92, 0);
  handle.rotation.z = -Math.PI / 2;
  const drink = new Mesh(new CircleGeometry(0.93, 32), new MeshStandardMaterial({ color: "#5a0d1f", roughness: 0.06 }));
  drink.position.y = 1.42;
  drink.rotation.x = -Math.PI / 2;
  return build(body, rim, handle, drink);
}

export function plate(): Group {
  const dish = new Mesh(turned([[0, 0.02], [1.1, 0.02], [1.75, 0.34], [1.8, 0.36], [1.72, 0.4], [1.08, 0.12], [0, 0.12]]), enamel);
  const rim = new Mesh(new TorusGeometry(1.76, 0.05, 8, 48), rimBlue);
  rim.position.y = 0.37;
  rim.rotation.x = Math.PI / 2;
  const next = random(41);
  const nuts = new InstancedMesh(new CapsuleGeometry(0.13, 0.13, 4, 10), new MeshStandardMaterial({ roughness: 0.62 }), 58);
  const matrix = new Matrix4();
  for (let i = 0; i < 58; i++) {
    const reach = Math.sqrt(next()) * 1.12;
    const angle = next() * 6.28;
    const height = 0.2 + (1.15 - reach) * 0.42 * next();
    matrix.compose(new Vector3(Math.cos(angle) * reach, height, Math.sin(angle) * reach), new Quaternion().setFromEuler(new Euler(1.2 + next(), next() * 6, next() * 6)), new Vector3(1, 1, 1));
    nuts.setMatrixAt(i, matrix);
    nuts.setColorAt(i, new Color("#a4552c").lerp(new Color("#d99a5b"), next()));
  }
  return build(dish, rim, nuts);
}

export function lantern(): Group {
  const metal = new MeshStandardMaterial({ color: "#7d2a1c", roughness: 0.38, metalness: 0.55 });
  const base = new Mesh(turned([[0, 0], [1.05, 0], [1.1, 0.12], [1.02, 0.62], [0.6, 0.78], [0.5, 1], [0, 1]]), metal);
  const top = new Mesh(turned([[0.52, 2.7], [0.72, 2.75], [0.66, 2.9], [0.4, 3.1], [0.42, 3.3], [0.2, 3.42], [0, 3.42]]), metal);
  const glass = new Mesh(turned([[0.48, 1], [0.78, 1.5], [0.82, 1.85], [0.66, 2.35], [0.5, 2.7]]), new MeshBasicMaterial({ color: "#ffc877", transparent: true, opacity: 0.38, depthWrite: false }));
  const flame = new Mesh(turned([[0, 1.08], [0.15, 1.25], [0.17, 1.45], [0.08, 1.8], [0, 2.02]], 16), new MeshBasicMaterial({ color: new Color("#ffd27a").multiplyScalar(2.2) }));
  const bars = [0, Math.PI].map((angle) => {
    const bar = new Mesh(new CylinderGeometry(0.055, 0.055, 2.2, 8), metal);
    bar.position.set(Math.cos(angle) * 1, 1.75, Math.sin(angle) * 1);
    return bar;
  });
  const hoop = new Mesh(new TorusGeometry(1, 0.05, 8, 30, Math.PI), metal);
  hoop.position.y = 2.84;
  const group = build(base, top, ...bars, hoop);
  const map = glowTexture();
  const halo = new Sprite(new SpriteMaterial({ map, blending: AdditiveBlending, depthWrite: false, opacity: 0.75, fog: false }));
  halo.scale.setScalar(6.5);
  halo.position.y = 1.75;
  const pool = new Mesh(new PlaneGeometry(13, 13), new MeshBasicMaterial({ map, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55, fog: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.05;
  group.add(glass, flame, halo, pool);
  return group;
}

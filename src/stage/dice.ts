import { InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Stage } from "./stage.ts";
import { throwDice, trayRadius, width, type Throw } from "./throw.ts";
import { diceTextures } from "./textures.ts";

export const faces = [3, 4, 1, 6, 2, 5] as const;
export const axes = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)];

export function diceGeometry() {
  const geometry = new RoundedBoxGeometry(width, width, width, 3, width * 0.17);
  const uv = geometry.attributes.uv;
  geometry.groups.forEach(({ start, count }, face) => {
    for (let i = start; i < start + count; i++) uv.setXY(i, ((face % 4) + uv.getX(i)) / 4, 1 - (Math.floor(face / 4) + 1 - uv.getY(i)) / 4);
  });
  geometry.clearGroups();
  return geometry;
}

export class Dice {
  readonly mesh: InstancedMesh;
  readonly centre = new Vector3();
  onKnock: (strength: number) => void = () => {};
  private readonly stage: Stage;
  private count = 2;
  private readonly spots = [
    { position: new Vector3(-0.85, width / 2, 0.2), turn: new Quaternion().setFromAxisAngle(axes[2], 0.4) },
    { position: new Vector3(0.95, width / 2, -0.3), turn: new Quaternion().setFromAxisAngle(axes[2], -0.3) },
  ];

  constructor(stage: Stage) {
    this.stage = stage;
    this.mesh = new InstancedMesh(diceGeometry(), new MeshStandardMaterial({ ...diceTextures(faces), roughness: 0.24 }), 2);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    stage.scene.add(this.mesh);
  }

  setCount(count: number) {
    this.count = count;
    this.place();
  }

  show(values: number[]) {
    values.forEach((value, i) => {
      const spot = this.spots[i];
      const heading = new Quaternion().setFromAxisAngle(axes[2], i === 0 ? 0.4 : -0.3);
      spot.turn.setFromUnitVectors(axes[faces.indexOf(value as 1)], axes[2]).premultiply(heading);
    });
    this.place();
  }

  place() {
    const matrix = new Matrix4();
    this.spots.forEach(({ position, turn }, i) => {
      const scale = i < this.count ? 1 : 0;
      this.mesh.setMatrixAt(i, matrix.compose(position.clone().add(this.centre), turn, new Vector3(scale, scale, scale)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.boundingSphere = null;
    this.stage.redraw(true);
  }

  async roll(values: number[]) {
    const { steps, tops, knocks }: Throw = throwDice(values.length);
    const fixes = tops.map((top, i) => new Quaternion().setFromUnitVectors(axes[faces.indexOf(values[i] as 1)], axes[top]));
    let heard = 0;
    await this.stage.animate((steps.length / 60) * 1000, (progress) => {
      const at = progress * (steps.length - 1);
      const [before, after] = [steps[Math.floor(at)], steps[Math.ceil(at)]];
      values.forEach((_, i) => {
        const spot = this.spots[i];
        spot.position.lerpVectors(before[i].position, after[i].position, at % 1);
        spot.turn.slerpQuaternions(before[i].turn, after[i].turn, at % 1).multiply(fixes[i]);
      });
      while (heard < knocks.length && knocks[heard].step <= at) this.onKnock(knocks[heard++].strength);
      this.place();
    });
  }
}

export { trayRadius, width as diceWidth };

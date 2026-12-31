import { Color, DoubleSide, Euler, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from "three";
import type { Stage } from "./stage.ts";

const most = 260;
type Piece = { from: Vector3; speed: Vector3; spin: Vector3; size: number; born: number; life: number };

export class Confetti {
  private readonly mesh = new InstancedMesh(new PlaneGeometry(0.26, 0.16), new MeshBasicMaterial({ side: DoubleSide }), most);
  private readonly pieces: (Piece | undefined)[] = Array.from({ length: most }, () => undefined);
  private readonly stage: Stage;
  private next = 0;
  private flying = false;

  constructor(stage: Stage) {
    this.stage = stage;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    stage.scene.add(this.mesh);
  }

  burst(at: Vector3, colours: string[], count: number, power = 1) {
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const out = Math.random() * 4.2 * power;
      this.pieces[this.next] = {
        from: at.clone(),
        speed: new Vector3(Math.cos(angle) * out, (5 + Math.random() * 6) * Math.sqrt(power), Math.sin(angle) * out),
        spin: new Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14),
        size: 0.6 + Math.random() * 0.8 * power,
        born: now,
        life: 900 + Math.random() * 900 * power,
      };
      this.mesh.setColorAt(this.next, new Color(colours[i % colours.length]));
      this.next = (this.next + 1) % most;
    }
    this.mesh.instanceColor!.needsUpdate = true;
    if (!this.flying) void this.fly();
  }

  private async fly() {
    this.flying = true;
    this.mesh.visible = true;
    while (this.pieces.some(Boolean)) await this.stage.animate(300, () => this.draw(), false);
    this.mesh.visible = false;
    this.flying = false;
  }

  private draw() {
    const now = performance.now();
    const matrix = new Matrix4();
    this.pieces.forEach((piece, i) => {
      const age = piece ? (now - piece.born) / 1000 : 0;
      if (!piece || age * 1000 > piece.life) {
        this.pieces[i] = undefined;
        this.mesh.setMatrixAt(i, matrix.makeScale(0, 0, 0));
        return;
      }
      const slow = 1 - Math.exp(-1.6 * age);
      const place = piece.from.clone().addScaledVector(piece.speed, slow / 1.6);
      place.y = Math.max(0.06, place.y - 4.4 * age * age);
      const size = piece.size * Math.min(1, (piece.life - age * 1000) / 250);
      const turn = new Quaternion().setFromEuler(new Euler(piece.spin.x * age, piece.spin.y * age, piece.spin.z * age));
      this.mesh.setMatrixAt(i, matrix.compose(place, turn, new Vector3(size, size, size)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

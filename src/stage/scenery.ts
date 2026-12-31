import { type Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Vector3 } from "three";
import { colours } from "../palette.ts";
import type { Cloth } from "../profile.ts";
import { Confetti } from "./confetti.ts";
import { cup, lantern, plate } from "./props.ts";
import { calm, easeInOut, type Stage } from "./stage.ts";
import { clothTexture, clothWeave, duskTexture } from "./textures.ts";

export const floor = -0.8;
type Spots = Record<"lantern" | "cup" | "plate", [x: number, z: number]>;

export class Scenery {
  private readonly stage: Stage;
  private readonly cloth = new MeshStandardMaterial({ normalMap: clothWeave(), roughness: 0.95 });
  private readonly dusk = new MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
  private readonly props: Record<keyof Spots, Group> = { lantern: lantern(), cup: cup(), plate: plate() };
  private readonly confetti: Confetti;
  private party?: ReturnType<typeof setInterval>;

  constructor(stage: Stage) {
    this.stage = stage;
    this.confetti = new Confetti(stage);
    const lay = (material: Mesh["material"], [x, y, z]: number[]) => {
      const mesh = new Mesh(new PlaneGeometry(90, 90), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      stage.scene.add(mesh);
      return mesh;
    };
    lay(this.cloth, [0, floor, 0]).receiveShadow = true;
    lay(this.dusk, [2, floor + 0.02, 2]);
    stage.scene.add(...Object.values(this.props));
  }

  place(spots: Spots, turn: number) {
    for (const [name, [x, z]] of Object.entries(spots)) {
      const prop = this.props[name as keyof Spots];
      prop.position.set(x, floor, z);
      prop.rotation.y = turn;
    }
  }

  dress({ ground, line, night }: Cloth) {
    this.cloth.map?.dispose();
    this.dusk.map?.dispose();
    this.cloth.map = clothTexture(ground, line);
    this.dusk.map = duskTexture(night);
    this.cloth.needsUpdate = this.dusk.needsUpdate = true;
    this.stage.mood(night);
    this.stage.redraw(true);
  }

  burst(at: Vector3, shades: string[], count: number, power = 1) {
    if (!calm()) this.confetti.burst(at, shades, count, power);
  }

  async celebrate({ at = new Vector3(0, 0.5, 0), spin = true } = {}) {
    if (calm()) return;
    const throwSome = (power: number) => this.burst(at, [...colours.map(({ hex }) => hex), "#fff3d6"], 130, power);
    throwSome(2.4);
    clearInterval(this.party);
    const party = (this.party = setInterval(() => throwSome(2.1), 900));
    let turned = 0;
    await this.stage.animate(5200, (t) => {
      if (this.party !== party || !spin) return;
      const turn = easeInOut(t) * Math.PI * 2;
      this.stage.yaw += turn - turned;
      turned = turn;
      this.stage.frame();
    });
    clearInterval(party);
  }

  calmDown() {
    clearInterval(this.party);
    this.party = undefined;
  }
}

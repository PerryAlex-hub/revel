import { Color, Group, MeshStandardMaterial, NoColorSpace, type Skeleton, type SkinnedMesh, SRGBColorSpace, type Texture, TextureLoader, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Cloth } from "../profile.ts";
import { canvas, texture } from "../stage/textures.ts";
import { type Pose, Rig } from "./rig.ts";

const files = {
  ade: { body: new URL("./assets/ade.glb", import.meta.url), paint: new URL("./assets/ade-paint.webp", import.meta.url), folds: new URL("./assets/ade-folds.webp", import.meta.url) },
  tobi: { body: new URL("./assets/tobi.glb", import.meta.url), paint: new URL("./assets/tobi-paint.webp", import.meta.url), folds: new URL("./assets/tobi-folds.webp", import.meta.url) },
};
export type Name = keyof typeof files;
export type Strip = { shirt: string; shorts: string; socks: string; trim: string; boots: string; number: number };

const print = ({ shirt, trim, number }: Strip, cloth: Cloth) =>
  texture(canvas(1024, (context, n) => {
    const half = n / 2;
    context.fillStyle = shirt;
    context.fillRect(0, 0, n, n);
    for (const x of [0, half]) {
      context.save();
      context.beginPath();
      context.rect(x, 0, half, n);
      context.clip();
      context.strokeStyle = cloth.line;
      context.globalAlpha = 0.16;
      context.lineWidth = 5;
      for (let i = -2; i < 9; i++) for (let j = 0; j < 9; j++) for (let ring = 1; ring < 4; ring++) {
        context.beginPath();
        context.ellipse(x + i * 64 + (j % 2) * 32, j * 124 + 130, ring * 10, ring * 19, 0, 0, 7);
        context.stroke();
      }
      context.restore();
    }
    context.globalAlpha = 1;
    context.fillStyle = trim;
    context.textAlign = "center";
    context.textBaseline = "middle";
    const write = (text: string, x: number, y: number, size: number, wide = 0.62) => {
      context.save();
      context.translate(x, y);
      context.scale(wide, 1);
      context.font = `900 ${size}px "Gabarito Variable", system-ui, sans-serif`;
      context.fillText(text, 0, 0);
      context.restore();
    };
    write("REVEL", half / 2, n * 0.47, 120, 0.5);
    write(String(number), half * 0.34, n * 0.29, 96);
    write("REVEL", half * 1.5, n * 0.21, 84, 0.5);
    write(String(number), half * 1.5, n * 0.47, 420, 0.6);
  }));

export class Player {
  readonly root = new Group();
  readonly grips;
  private readonly rig: Rig;
  private readonly gear: SkinnedMesh;
  private readonly tints = Array.from({ length: 8 }, () => new Color("#fff"));
  private readonly printed: { value: Texture | null } = { value: null };
  private readonly sleeved = { value: false };
  private readonly trim = { value: new Color("#fff") };

  private constructor(body: SkinnedMesh, gear: SkinnedMesh, skeleton: Skeleton, paint: Texture, folds: Texture) {
    const material = new MeshStandardMaterial({ map: paint, normalMap: folds, roughness: 1 });
    const shoulder = skeleton.bones.find(({ name }) => name === "armL")!;
    const elbow = skeleton.bones.find(({ name }) => name === "foreL")!;
    const from = { value: shoulder.getWorldPosition(new Vector3()) };
    const arm = { value: elbow.getWorldPosition(new Vector3()).sub(from.value) };
    const collar = { value: skeleton.bones.find(({ name }) => name === "neck")!.getWorldPosition(new Vector3()).y };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { tints: { value: this.tints }, printed: this.printed, trim: this.trim, sleeved: this.sleeved, shoulder: from, arm, collar });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float _kit;\nvarying float vKit;\nvarying vec3 vRest;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvKit = _kit;\nvRest = position * 2.2;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vKit;\nvarying vec3 vRest;\nuniform vec3 tints[8];\nuniform vec3 trim;\nuniform vec3 shoulder;\nuniform vec3 arm;\nuniform float collar;\nuniform sampler2D printed;\nuniform bool sleeved;\nint kit;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          kit = int(vKit + 0.5);
          vec3 tint = tints[kit];
          if (kit == 1) {
            vec3 mirrored = vec3(abs(vRest.x), vRest.yz) - shoulder;
            float along = dot(mirrored, arm) / dot(arm, arm);
            bool front = vRest.z > 0.02;
            vec2 spot = vec2((front ? vRest.x : -vRest.x) / 0.52 + 0.5, (vRest.y - 0.86) / 0.72);
            vec3 cloth = texture2D(printed, vec2(clamp(spot.x, 0.004, 0.996) * 0.5 + (front ? 0.0 : 0.5), spot.y)).rgb;
            tint = along > 0.0 && abs(vRest.x) > shoulder.x ? texture2D(printed, vec2(0.03, 0.02)).rgb : cloth;
            if (abs(vRest.x) > shoulder.x && (sleeved ? along > 1.86 : along > 0.535)) tint = trim;
            if (vRest.y > collar + 0.004 - 0.022 * smoothstep(-0.02, 0.1, vRest.z)) tint = trim;
          } else if (kit == 2 && abs(vRest.x) > 0.19 && abs(vRest.z - 0.01) < 0.022) tint = trim;
          else if (kit == 3 && vRest.y > 0.475 && vRest.y < 0.497) tint = trim;
          if (kit == 1 || kit == 2) diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.4));
          diffuseColor.rgb *= tint;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = kit == 0 ? mix(0.95, 0.5, smoothstep(0.012, 0.04, diffuseColor.r)) : kit == 4 ? 0.34 : kit == 5 ? 0.6 : kit == 7 ? 0.12 : 0.78;");
    };
    for (const mesh of [body, gear]) {
      mesh.material = material;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.root.add(mesh);
    }
    this.root.add(skeleton.bones[0]);
    this.gear = gear;
    this.rig = new Rig(skeleton.bones);
    this.grips = this.rig.grips;
  }

  static async load(name: Name): Promise<Player> {
    const { body, paint, folds } = files[name];
    const loader = new TextureLoader();
    const [{ scene }, map, normal] = await Promise.all([new GLTFLoader().loadAsync(body.href), loader.loadAsync(paint.href), loader.loadAsync(folds.href)]);
    for (const image of [map, normal]) [image.flipY, image.anisotropy] = [false, 4];
    map.colorSpace = SRGBColorSpace;
    normal.colorSpace = NoColorSpace;
    const [worn, gear] = ["player", "keeper"].map((part) => scene.getObjectByName(part) as SkinnedMesh);
    scene.updateMatrixWorld(true);
    return new Player(worn, gear, worn.skeleton, map, normal);
  }

  wear(strip: Strip, cloth: Cloth, keeper: boolean) {
    this.gear.visible = this.sleeved.value = keeper;
    this.printed.value?.dispose();
    this.printed.value = print(strip, cloth);
    this.trim.value.set(strip.trim);
    [strip.shorts, strip.socks, strip.boots, "#f4f6fa"].forEach((colour, i) => this.tints[i + 2].set(colour));
    this.tints[4].multiplyScalar(5);
  }

  pose(pose: Pose) {
    this.rig.apply(pose);
  }
}

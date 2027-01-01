import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  RingGeometry,
  type Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from "three";
import type { Cloth } from "../profile.ts";
import { random } from "../stage/random.ts";
import { calm, type Stage } from "../stage/stage.ts";
import { canvas, glowTexture, normals, texture } from "../stage/textures.ts";
import { bar, depth, far, half, type Spot } from "./flight.ts";

const fansAcross = 8;
const lit = new Color(0.84, 1.1, 0.78);
const facing = new Color(0.56, 0.84, 0.5);

export type Ground = { grass: Texture; fans: Texture };

export async function loadGround(): Promise<Ground> {
  const loader = new TextureLoader();
  const [grass, fans] = await Promise.all([new URL("./assets/grass.webp", import.meta.url), new URL("./assets/fans.webp", import.meta.url)].map(({ href }) => loader.loadAsync(href)));
  grass.colorSpace = fans.colorSpace = SRGBColorSpace;
  return { grass, fans };
}

const patches = () =>
  texture(canvas(512, (context, n) => {
    const next = random(8);
    context.fillStyle = "#808080";
    context.fillRect(0, 0, n, n);
    for (let i = 0; i < 90; i++) {
      const [x, y, size] = [next() * n, next() * n, 20 + next() * 70];
      const light = next() > 0.5 ? 255 : 0;
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
        const glow = context.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, size);
        glow.addColorStop(0, `rgb(${light} ${light} ${light} / 0.1)`);
        glow.addColorStop(1, `rgb(${light} ${light} ${light} / 0)`);
        context.fillStyle = glow;
        context.fillRect(0, 0, n, n);
      }
    }
  }), { colour: false });

const netting = () =>
  texture(canvas(128, (context, n) => {
    context.strokeStyle = "#fff";
    context.lineWidth = 20;
    context.strokeRect(0, 0, n, n);
  }));

export class Stadium {
  readonly behind = new Group();
  readonly opposite = new Group();
  private readonly stage: Stage;
  private readonly boards = new MeshStandardMaterial({ roughness: 0.5, emissive: "#ffffff", emissiveIntensity: 0.6 });
  private readonly turf = new MeshStandardMaterial();
  private readonly net: Mesh;
  private readonly rest: Float32Array;
  private readonly strings: MeshBasicMaterial[] = [];
  private readonly flashes: Points;
  private readonly cheer = { value: 0 };
  private readonly clock = { value: 0 };

  constructor(stage: Stage, { grass, fans }: Ground) {
    this.stage = stage;
    const { scene } = stage;
    this.pitch(scene, grass);
    this.net = this.goal(scene);
    const shape = this.net.geometry.attributes.position as BufferAttribute;
    shape.setUsage(DynamicDrawUsage);
    this.rest = shape.array.slice() as Float32Array;
    scene.add(this.behind, this.opposite);
    this.stand(this.behind, fans, 11, 104);
    this.stand(this.opposite, fans, 12, 156);
    this.behind.position.z = -22.5;
    this.opposite.position.z = 19;
    this.opposite.rotation.y = Math.PI;
    const next = random(3);
    const places = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) places.set([(next() - 0.5) * 50, 2.5 + next() * 8, i < 90 ? -24.5 - next() * 7 : 21 + next() * 7], i * 3);
    const shine = new BufferGeometry();
    shine.setAttribute("position", new BufferAttribute(places, 3));
    this.flashes = new Points(shine, new PointsMaterial({ map: glowTexture(), color: "#ffffff", size: 1.5, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.flashes.visible = false;
    scene.add(this.flashes);
  }

  private pitch(scene: Scene, grass: Texture) {
    grass.wrapS = grass.wrapT = RepeatWrapping;
    grass.anisotropy = 16;
    grass.repeat.set(64, 64);
    const image = grass.image as HTMLImageElement;
    const bumps = new CanvasTexture(normals(canvas(512, (context, n) => context.drawImage(image, 0, 0, n, n)), 2.4));
    bumps.wrapS = bumps.wrapT = RepeatWrapping;
    bumps.repeat.copy(grass.repeat);
    const turf = Object.assign(this.turf, { map: grass, normalMap: bumps, roughness: 0.9, envMapIntensity: 0.4 });
    const broad = patches();
    turf.onBeforeCompile = (shader) => {
      shader.uniforms.broad = { value: broad };
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGround;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(position, 1.0)).xz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vGround;\nuniform sampler2D broad;")
        .replace("#include <map_fragment>", `#include <map_fragment>
          float worn = texture2D(broad, vGround * 0.11).r + texture2D(broad, vGround.yx * 0.031).r - 1.0;
          float mown = smoothstep(-0.04, 0.04, sin(vGround.y * 0.5712 + 0.3) * 0.5);
          diffuseColor.rgb *= (1.06 + worn * 1.5) * mix(vec3(0.8, 0.86, 0.78), vec3(1.16, 1.14, 1.05), mown);
          float scuff = smoothstep(1.5, 0.2, length((vGround - vec2(0.0, -10.7)) * vec2(0.62, 1.5))) * 0.55 + smoothstep(0.5, 0.05, length(vGround - vec2(-0.25, 0.1))) * 0.35;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.17, 0.07), scuff * smoothstep(0.42, 0.62, texture2D(broad, vGround * 0.9).r + 0.05));`);
    };
    const field = new Mesh(new PlaneGeometry(90, 90), turf);
    field.rotation.x = -Math.PI / 2;
    field.position.z = 6;
    field.receiveShadow = true;
    scene.add(field);

    const chalk = new MeshStandardMaterial({ color: "#f3f7ef", roughness: 1, transparent: true, opacity: 0.86, depthWrite: false });
    const paint = (geometry: PlaneGeometry | RingGeometry, x: number, z: number) => {
      const mesh = new Mesh(geometry, chalk);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, 0.008, z);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      scene.add(mesh);
    };
    const stripe = (wide: number, long: number, x: number, z: number) => paint(new PlaneGeometry(wide, long), x, z);
    stripe(70, 0.12, 0, far);
    stripe(18.3, 0.12, 0, far + 5.5);
    stripe(40.3, 0.12, 0, far + 16.5);
    for (const side of [-1, 1]) {
      stripe(0.12, 5.5, side * 9.15, far + 2.75);
      stripe(0.12, 16.5, side * 20.15, far + 8.25);
    }
    const open = Math.acos(5.5 / 9.15);
    paint(new RingGeometry(9.03, 9.15, 48, 1, -Math.PI / 2 - open, open * 2), 0, 0);
    paint(new RingGeometry(0, 0.11, 24), 0, 0);
  }

  private goal(scene: Scene): Mesh {
    const white = new MeshStandardMaterial({ color: "#fbfcff", roughness: 0.28, emissive: "#ffffff", emissiveIntensity: 0.1 });
    const pole = (from: Vector3, to: Vector3, thick: number) => {
      const mesh = new Mesh(new CylinderGeometry(thick, thick, from.distanceTo(to) + thick, 20), white);
      mesh.position.copy(from).lerp(to, 0.5);
      mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    };
    const [wide, tall, back] = [half + 0.06, bar + 0.06, far - depth];
    pole(new Vector3(-wide, tall, far), new Vector3(wide, tall, far), 0.06);
    for (const side of [-wide, wide]) {
      pole(new Vector3(side, 0, far), new Vector3(side, tall, far), 0.06);
      pole(new Vector3(side, 0.02, far), new Vector3(side, 0.02, back), 0.025);
      pole(new Vector3(side, 0, back), new Vector3(side, tall, back), 0.02);
      pole(new Vector3(side, tall, far), new Vector3(side, tall, back), 0.02);
    }
    const weave = netting();
    const string = (across: number, up: number) => {
      const map = weave.clone();
      map.repeat.set(across / 0.12, up / 0.12);
      const made = new MeshBasicMaterial({ map, alphaMap: map, transparent: true, opacity: 0.8, side: DoubleSide, depthWrite: false, color: "#e4eaf6" });
      this.strings.push(made);
      return made;
    };
    const net = new Mesh(new PlaneGeometry(wide * 2, tall, 36, 14), string(wide * 2, tall));
    net.position.set(0, tall / 2, back);
    scene.add(net);
    for (const side of [-wide, wide]) {
      const edge = new Mesh(new PlaneGeometry(depth, tall), string(depth, tall));
      edge.rotation.y = Math.PI / 2;
      edge.position.set(side, tall / 2, far - depth / 2);
      scene.add(edge);
    }
    const roof = new Mesh(new PlaneGeometry(wide * 2, depth), string(wide * 2, depth));
    roof.rotation.x = -Math.PI / 2;
    roof.position.set(0, tall, far - depth / 2);
    scene.add(roof);
    return net;
  }

  private stand(group: Group, faces: Texture, seed: number, seats: number) {
    const next = random(seed);
    const [rows, apart] = [13, 0.58];
    const wide = seats * 0.6;
    const concrete = new MeshStandardMaterial({ color: "#131a36", roughness: 0.95 });
    for (let row = 0; row < rows; row++) {
      const step = new Mesh(new BoxGeometry(wide, 0.5, 0.95), concrete);
      step.position.set(0, 0.9 + row * 0.5, -1.4 - row * 0.9);
      group.add(step);
    }
    const front = new Mesh(new PlaneGeometry(wide, 1), this.boards);
    const edge = front.geometry.attributes.uv as BufferAttribute;
    for (let i = 0; i < edge.count; i++) edge.setX(i, (edge.getX(i) * seats) / 104);
    front.position.set(0, 0.5, 0.05);
    group.add(front);
    const roof = new Mesh(new BoxGeometry(wide + 2, 0.4, 11), new MeshBasicMaterial({ color: "#0c1230" }));
    roof.position.set(0, 12.6, -8);
    group.add(roof);
    const bright = new MeshBasicMaterial({ color: new Color("#eef4ff").multiplyScalar(2.2), toneMapped: false });
    const glare = new SpriteMaterial({ map: glowTexture(), color: "#cfe0ff", blending: AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false });
    const lamps = Math.floor(wide / 18);
    for (let i = -lamps; i <= lamps; i++) {
      const bank = new Mesh(new BoxGeometry(3.4, 0.42, 0.2), bright);
      bank.position.set(i * 8, 12.2, -2.3);
      const glow = new Sprite(glare);
      glow.scale.set(11, 7, 1);
      glow.position.set(i * 8, 12.1, -2);
      group.add(bank, glow);
    }
    const places: Matrix4[] = [];
    for (let row = 0; row < rows; row++) {
      for (let seat = 0; seat < seats; seat++) {
        if (next() < 0.05) continue;
        const size = 0.94 + next() * 0.14;
        places.push(new Matrix4().makeScale(size, size, 1).setPosition((seat - seats / 2 + 0.5 + (next() - 0.5) * 0.3) * apart, 1.1 + row * 0.5, -1.2 - row * 0.9 + (next() - 0.5) * 0.2));
      }
    }
    const quad = new PlaneGeometry(0.98, 1.47);
    quad.translate(0, 0.735, 0);
    const which = new Float32Array(places.length * 2);
    const material = new MeshBasicMaterial({ map: faces, alphaTest: 0.5, side: DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { cheer: this.cheer, clock: this.clock });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 which;\nuniform float cheer;\nuniform float clock;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>\nbool up = which.y < cheer;\nvMapUv = vec2((floor(which.x) + uv.x) / ${fansAcross}.0, (uv.y + (up ? 0.0 : 1.0)) * 0.5);`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y += abs(sin(clock * (5.0 + which.y * 3.0) + which.x * 9.0)) * 0.22 * (up ? cheer : 0.0);");
    };
    const crowd = new InstancedMesh(quad, material, places.length);
    const shade = new Color();
    places.forEach((place, i) => {
      crowd.setMatrixAt(i, place);
      which.set([next() * fansAcross, next()], i * 2);
      const light = 0.22 + next() * 0.24;
      crowd.setColorAt(i, shade.setRGB(light * (0.95 + next() * 0.1), light, light * (1.02 + next() * 0.14)));
    });
    quad.setAttribute("which", new InstancedBufferAttribute(which, 2));
    crowd.frustumCulled = false;
    group.add(crowd);
  }

  dress(cloth: Cloth) {
    this.boards.map?.dispose();
    const wide = texture(canvas(1024, (context, n) => {
      context.fillStyle = cloth.ground;
      context.fillRect(0, 0, n, n);
      context.strokeStyle = cloth.line;
      context.globalAlpha = 0.55;
      for (const x of [0, n / 2, n]) for (let ring = 1; ring < 9; ring++) {
        context.lineWidth = ring % 2 ? 8 : 3;
        context.beginPath();
        context.ellipse(x, n, ring * 22, ring * 112, 0, 0, 7);
        context.stroke();
      }
      context.globalAlpha = 1;
      context.fillStyle = "#f7ecd8";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.scale(1, 6);
      context.font = '900 118px "Gabarito Variable", system-ui, sans-serif';
      for (const x of [n / 4, (n * 3) / 4]) context.fillText("Revel", x, n / 12);
    }));
    wide.repeat.set(10, 1);
    this.boards.map = this.boards.emissiveMap = wide;
    this.boards.needsUpdate = true;
  }

  look(kicking: boolean) {
    this.behind.visible = kicking;
    this.opposite.visible = !kicking;
    for (const string of this.strings) string.opacity = kicking ? 0.8 : 0.5;
    this.turf.color.copy(kicking ? lit : facing);
  }

  ripple({ x, y }: Spot) {
    const shape = this.net.geometry.attributes.position as BufferAttribute;
    void this.stage.animate(calm() ? 1 : 1500, (t) => {
      const force = Math.exp(-t * 4.2) * Math.cos(t * 15) * Number(t < 1);
      for (let i = 0; i < shape.count; i++) {
        const [dx, dy] = [this.rest[i * 3] - x, this.rest[i * 3 + 1] + this.net.position.y - y];
        shape.setZ(i, -(Math.exp(-(dx * dx + dy * dy) / 0.35) * 0.45 + Math.exp(-(dx * dx + dy * dy) / 2.2) * 0.3) * force);
      }
      shape.needsUpdate = true;
    }, false);
  }

  leap(power: number) {
    if (calm()) return;
    this.flashes.visible = true;
    const start = this.clock.value;
    void this.stage.animate(2600, (t) => {
      this.clock.value = start + t * 2.6;
      this.cheer.value = t === 1 ? 0 : Math.max(0, power * Math.min(1, t * 12) * Math.min(1, (1 - t) * 2.5));
      this.flashes.geometry.setDrawRange((Math.floor(t * 30) * 5) % 176, 5);
      if (t === 1) this.flashes.visible = false;
    }, false);
  }
}


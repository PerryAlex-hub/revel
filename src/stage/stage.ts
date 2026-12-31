import {
  ACESFilmicToneMapping,
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type Insets = { top: number; right: number; bottom: number; left: number };
type Running = { start: number; duration: number; step: (progress: number) => void; done: () => void };

export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

export class Stage {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(30, 1, 1, 160);
  yaw = 0;
  tilt = 0.95;
  resting = 0.95;
  points: Vector3[] = [];
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  onTap: (hits: Raycaster) => void = () => {};
  onLayout: (portrait: boolean) => void = () => {};
  private readonly running = new Set<Running>();
  private readonly raycaster = new Raycaster();
  private readonly canvas: HTMLCanvasElement;
  private queued = false;
  private stale = true;
  private last = 0;
  private slow = 0;
  private ratio = Math.min(window.devicePixelRatio, 2);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.background = new Color("#0b1230");
    this.scene.fog = new Fog("#0b1230", 44, 92);
    this.light();
    this.listen();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
  }

  private light() {
    const room = new Scene();
    room.add(new Mesh(new SphereGeometry(20, 24, 12), new MeshBasicMaterial({ color: "#2a3357", side: BackSide })));
    const panel = (colour: string, power: number, [x, y, z]: number[], [w, h, d]: number[]) => {
      const lamp = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(power) }));
      lamp.position.set(x, y, z);
      room.add(lamp);
    };
    panel("#ffd9a0", 9, [-7, 13, -8], [7, 0.4, 5]);
    panel("#ffe9cf", 4, [9, 14, 2], [6, 0.4, 9]);
    panel("#8fb0ff", 2.2, [0, 6, 17], [18, 5, 0.4]);
    const generator = new PMREMGenerator(this.renderer);
    this.scene.environment = generator.fromScene(room, 0.02).texture;
    this.scene.environmentIntensity = 0.5;
    generator.dispose();

    const lamp = new DirectionalLight("#ffd39a", 3.3);
    lamp.position.set(-14, 21, -11);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 3.5;
    lamp.shadow.normalBias = 0.04;
    lamp.shadow.bias = -0.0006;
    Object.assign(lamp.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 4, far: 52 });
    this.scene.add(lamp, new HemisphereLight("#bcd0ff", "#3a2415", 0.22));
  }

  private listen() {
    let from: { x: number; y: number; yaw: number; tilt: number; moved: boolean } | undefined;
    const { canvas } = this;
    canvas.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary) return;
      from = { x: event.clientX, y: event.clientY, yaw: this.yaw, tilt: this.tilt, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!from || !event.isPrimary) return;
      const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
      if (!from.moved && Math.hypot(dx, dy) < 9) return;
      from.moved = true;
      this.yaw = Math.max(-0.7, Math.min(0.7, from.yaw - dx * 0.004));
      this.tilt = Math.max(0.6, Math.min(1.5, from.tilt + dy * 0.004));
      this.frame();
    });
    canvas.addEventListener("pointerup", (event) => {
      if (from && !from.moved) {
        const area = canvas.getBoundingClientRect();
        const x = ((event.clientX - area.left) / area.width) * 2 - 1;
        const y = 1 - ((event.clientY - area.top) / area.height) * 2;
        this.raycaster.setFromCamera(new Vector2(x, y), this.camera);
        this.onTap(this.raycaster);
      }
      from = undefined;
    });
    canvas.addEventListener("pointercancel", () => (from = undefined));
    document.addEventListener("visibilitychange", () => this.redraw());
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement!;
    if (width === 0 || height === 0) return;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const portrait = width < height * 1.05;
    const resting = portrait ? 1.16 : 0.95;
    if (this.tilt === this.resting) this.tilt = resting;
    this.resting = resting;
    this.onLayout(portrait);
    this.frame();
    this.renderer.render(this.scene, this.camera);
  }

  frame() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement!;
    const { camera, insets, points } = this;
    if (points.length === 0 || width === 0) return;
    const away = new Vector3(Math.sin(this.yaw) * Math.cos(this.tilt), Math.sin(this.tilt), Math.cos(this.yaw) * Math.cos(this.tilt));
    const target = points.reduce((sum, point) => sum.add(point), new Vector3()).divideScalar(points.length);
    const [left, right] = [(insets.left / width) * 2 - 1, 1 - (insets.right / width) * 2];
    const [bottom, top] = [(insets.bottom / height) * 2 - 1, 1 - (insets.top / height) * 2];
    let distance = 50;
    const seen = new Vector3();
    camera.updateProjectionMatrix();
    for (let i = 0; i < 14; i++) {
      camera.position.copy(target).addScaledVector(away, distance);
      camera.up.set(0, this.tilt > 1.45 ? 0 : 1, this.tilt > 1.45 ? -1 : 0);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const point of points) {
        seen.copy(point).project(camera);
        [x0, x1, y0, y1] = [Math.min(x0, seen.x), Math.max(x1, seen.x), Math.min(y0, seen.y), Math.max(y1, seen.y)];
      }
      const tall = Math.tan((camera.fov * Math.PI) / 360) * distance;
      const across = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(across, ((x0 + x1 - left - right) / 2) * tall * camera.aspect);
      target.addScaledVector(up, ((y0 + y1 - bottom - top) / 2) * tall);
      distance *= 1 + (Math.max((x1 - x0) / (right - left), (y1 - y0) / (top - bottom)) - 1) * 0.9;
    }
    const fog = this.scene.fog as Fog;
    [fog.near, fog.far] = [distance + 10, distance + 46];
    this.redraw();
  }

  redraw(shadows = false) {
    this.stale ||= shadows;
    if (this.queued || document.hidden) return;
    this.queued = true;
    requestAnimationFrame((time) => this.tick(time));
  }

  animate(duration: number, step: (progress: number) => void): Promise<void> {
    return new Promise((done) => {
      this.running.add({ start: performance.now(), duration, step, done });
      this.redraw(true);
    });
  }

  private tick(time: number) {
    this.queued = false;
    const finished: Running[] = [];
    for (const item of this.running) {
      const progress = Math.min(1, Math.max(0, (time - item.start) / item.duration));
      item.step(progress);
      if (progress === 1) finished.push(item);
    }
    for (const item of finished) this.running.delete(item);
    this.renderer.shadowMap.needsUpdate = this.stale || this.running.size > 0 || finished.length > 0;
    this.stale = false;
    this.renderer.render(this.scene, this.camera);
    if (this.running.size > 0) {
      this.adapt(time);
      this.redraw();
    } else this.last = 0;
    for (const item of finished) item.done();
  }

  private adapt(time: number) {
    const gap = this.last ? time - this.last : 16;
    this.last = time;
    this.slow = gap > 24 && gap < 400 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow < 18 || this.ratio <= 1) return;
    this.slow = 0;
    this.ratio = Math.max(1, this.ratio - 0.35);
    this.renderer.setPixelRatio(this.ratio);
  }
}

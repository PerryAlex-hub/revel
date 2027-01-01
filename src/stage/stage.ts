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
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";

export type Insets = { top: number; right: number; bottom: number; left: number };
type Running = { start: number; duration: number; step: (progress: number) => void; done: () => void; shadows: boolean; gentle: boolean };

export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Stage {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly camera = new PerspectiveCamera(30, 1, 1, 160);
  yaw = 0;
  tilt = 0.95;
  resting = 0.95;
  rests: [portrait: number, landscape: number] = [1.16, 0.95];
  readonly lamp = new DirectionalLight("#ffd39a", 3.3);
  points: Vector3[] = [];
  eye?: { at: Vector3; to: Vector3; fov: number };
  grab?: (kind: "down" | "move" | "up", event: PointerEvent, ray: Raycaster) => void;
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  onPoint: (hits?: Raycaster) => void = () => {};
  onTap: (hits: Raycaster) => void = () => {};
  onLayout: (portrait: boolean, shape: number) => void = () => {};
  private readonly running = new Set<Running>();
  private readonly raycaster = new Raycaster();
  private readonly canvas: HTMLCanvasElement;
  private queued = false;
  private stale = true;
  private last = 0;
  private slow = 0;
  private sharp = 1;
  private moving = 1.6;
  private rest?: ReturnType<typeof setTimeout>;
  private zoom = 1;
  private readonly pan = new Vector3();
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private glide = 0;
  private reach = 50;
  private size = "";
  private closed = false;
  private drawn = false;
  private dirty = false;
  private readonly leaving = new AbortController();
  private readonly watcher = new ResizeObserver(() => this.size !== this.measure() && this.resize());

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
  }

  dispose() {
    this.closed = true;
    this.leaving.abort();
    this.watcher.disconnect();
    clearTimeout(this.rest);
    this.running.clear();
    this.scene.environment?.dispose();
    this.scene.traverse((item) => {
      const { geometry, material } = item as Mesh;
      geometry?.dispose();
      for (const one of material ? [material].flat() : []) {
        for (const value of Object.values(one)) if (value instanceof Texture) value.dispose();
        one.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private measure() {
    const { clientWidth, clientHeight } = this.canvas.parentElement!;
    return `${clientWidth} ${clientHeight}`;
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

    const { lamp } = this;
    lamp.position.set(-14, 21, -11);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 2.5;
    lamp.shadow.normalBias = 0.04;
    lamp.shadow.bias = -0.0006;
    Object.assign(lamp.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 4, far: 52 });
    this.scene.add(lamp, new HemisphereLight("#bcd0ff", "#3a2415", 0.22));
  }

  private listen() {
    const { canvas, fingers } = this;
    const { signal } = this.leaving;
    let travelled = 0;
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return { gap: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    };
    const aim = ({ clientX, clientY }: PointerEvent) => this.cast(clientX, clientY);
    canvas.addEventListener("pointerleave", () => this.onPoint());
    canvas.addEventListener("pointerdown", (event) => {
      this.onPoint(fingers.size === 0 ? aim(event) : undefined);
      canvas.setPointerCapture(event.pointerId);
      if (this.grab && fingers.size === 0) this.grab("down", event, aim(event));
      if (fingers.size === 0) travelled = 0;
      this.glide = 0;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (fingers.size > 1) travelled = 99;
    });
    canvas.addEventListener("pointermove", (event) => {
      const finger = fingers.get(event.pointerId);
      if (!finger) {
        this.onPoint(aim(event));
        return;
      }
      if (this.grab) {
        if (fingers.size === 1) this.grab("move", event, aim(event));
        return;
      }
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
      if (fingers.size === 2) {
        const before = spread();
        Object.assign(finger, { x: event.clientX, y: event.clientY });
        const after = spread();
        const turn = Math.atan2(Math.sin(after.angle - before.angle), Math.cos(after.angle - before.angle));
        this.yaw += turn;
        this.zoomTo(this.zoom * (after.gap / Math.max(1, before.gap)), after.x, after.y);
        this.slide(after.x - before.x, after.y - before.y);
        this.frame();
        return;
      }
      if (travelled < 9 && Math.hypot(dx, dy) + travelled < 9) return;
      travelled = 99;
      Object.assign(finger, { x: event.clientX, y: event.clientY });
      if (event.buttons === 2 || event.shiftKey) this.slide(dx, dy);
      else {
        this.yaw -= dx * 0.0065;
        this.tilt = Math.max(0.3, Math.min(1.5, this.tilt + dy * 0.005));
        this.glide = dx * 0.0065;
      }
      this.frame();
    });
    const lift = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId)) return;
      if (this.grab) {
        if (fingers.size === 0) this.grab("up", event, aim(event));
        return;
      }
      if (event.pointerType !== "mouse") this.onPoint();
      if (event.type === "pointerup" && travelled < 9) {
        this.onTap(aim(event));
      } else if (fingers.size === 0 && Math.abs(this.glide) > 0.01) void this.coast();
    };
    canvas.addEventListener("pointerup", lift);
    canvas.addEventListener("pointercancel", lift);
    canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      this.zoomTo(this.zoom * Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * (event.ctrlKey ? 0.012 : 0.004)), event.clientX, event.clientY);
      this.frame();
    }, { passive: false, signal });
    document.addEventListener("wheel", (event) => event.ctrlKey && event.preventDefault(), { passive: false, signal });
    document.addEventListener("gesturestart", (event) => event.preventDefault(), { signal });
    document.addEventListener("visibilitychange", () => this.redraw(), { signal });
  }

  private async coast() {
    const speed = Math.max(-0.12, Math.min(0.12, this.glide));
    let done = 0;
    await this.animate(650, (t) => {
      if (this.glide === 0) return;
      const travelled = easeOut(t) * speed * 9;
      this.yaw -= travelled - done;
      done = travelled;
      this.frame();
    });
  }

  private get scale() {
    return (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.reach) / this.canvas.clientHeight;
  }

  private slide(dx: number, dy: number) {
    const flat = this.scale / Math.max(0.35, Math.sin(this.tilt));
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const [x, z] = [-dx * this.scale, -dy * flat];
    this.pan.x = Math.max(-9, Math.min(9, this.pan.x + x * cos + z * sin));
    this.pan.z = Math.max(-9, Math.min(9, this.pan.z - x * sin + z * cos));
  }

  private zoomTo(value: number, x: number, y: number) {
    const next = Math.max(0.7, Math.min(4.5, value));
    const area = this.canvas.getBoundingClientRect();
    const [dx, dy] = [x - area.left - area.width / 2, y - area.top - area.height / 2];
    const change = 1 - this.zoom / next;
    this.slide(-dx * change, -dy * change);
    this.zoom = next;
    if (next <= 1) this.pan.multiplyScalar(0.8);
  }

  zoomBy(factor: number) {
    const [from, to] = [this.zoom, Math.max(0.7, Math.min(4.5, this.zoom * factor))];
    void this.animate(220, (t) => {
      const { clientWidth, clientHeight } = this.canvas;
      this.zoomTo(from + (to - from) * easeOut(t), clientWidth / 2, clientHeight / 2);
      this.frame();
    });
  }

  turnBy(angle: number) {
    const from = this.yaw;
    void this.animate(320, (t) => {
      this.yaw = from + angle * easeInOut(t);
      this.frame();
    });
  }

  look(tilt: number, duration = 480): Promise<void> {
    if (this.zoom === 1 && this.yaw === 0 && this.tilt === tilt && this.pan.lengthSq() === 0) return Promise.resolve();
    this.glide = 0;
    const full = Math.PI * 2;
    const from = { yaw: this.yaw - Math.round(this.yaw / full) * full, tilt: this.tilt, zoom: this.zoom, pan: this.pan.clone() };
    return this.animate(duration, (t) => {
      const eased = easeInOut(t);
      this.yaw = from.yaw * (1 - eased);
      this.tilt = from.tilt + (tilt - from.tilt) * eased;
      this.zoom = from.zoom + (1 - from.zoom) * eased;
      this.pan.copy(from.pan).multiplyScalar(1 - eased);
      this.frame();
    });
  }

  shake(power: number) {
    if (calm()) return;
    void this.animate(320, (t) => {
      const force = power * (1 - t) ** 2;
      this.camera.position.x += Math.sin(t * 46) * force;
      this.camera.position.y += Math.cos(t * 39) * force;
      if (t === 1) this.frame();
    });
  }

  cast(x: number, y: number): Raycaster {
    const area = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new Vector2(((x - area.left) / area.width) * 2 - 1, 1 - ((y - area.top) / area.height) * 2), this.camera);
    return this.raycaster;
  }

  onScreen(place: Vector3): { x: number; y: number } {
    const area = this.canvas.getBoundingClientRect();
    const { x, y } = place.clone().project(this.camera);
    return { x: area.left + ((x + 1) / 2) * area.width, y: area.top + ((1 - y) / 2) * area.height };
  }

  every(step: (ms: number, gap: number) => boolean): Promise<void> {
    return new Promise((done) => {
      let [start, last] = [0, 0];
      const item: Running = { start: performance.now(), duration: Infinity, shadows: true, gentle: false, done: () => {}, step: () => {
        const now = performance.now();
        start ||= now;
        const going = step(now - start, Math.min(50, now - (last || now)));
        last = now;
        if (going) return;
        this.running.delete(item);
        done();
      } };
      this.running.add(item);
      this.redraw(true);
    });
  }

  resize() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement!;
    if (width === 0 || height === 0) return;
    const pixels = matchMedia("(pointer: coarse)").matches ? 3.2e6 : 6e6;
    this.sharp = Math.max(1, Math.min(Math.max(window.devicePixelRatio, 2), 3, Math.sqrt(pixels / (width * height))));
    const { drawn } = this;
    this.renderer.setPixelRatio(drawn ? Math.min(this.moving, this.sharp) : 1);
    this.size = this.measure();
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    const portrait = width < height * 1.05;
    const resting = this.rests[portrait ? 0 : 1];
    if (this.tilt === this.resting) this.tilt = resting;
    this.resting = resting;
    const { top, right, bottom, left } = this.insets;
    this.onLayout(portrait, (width - left - right) / Math.max(1, height - top - bottom));
    this.frame();
    this.renderer.shadowMap.needsUpdate = this.stale;
    this.stale = this.dirty = false;
    this.renderer.render(this.scene, this.camera);
    clearTimeout(this.rest);
    this.rest = setTimeout(() => this.settle(), 160);
    if (drawn) return;
    this.drawn = true;
    this.canvas.dataset.drawn = "";
    this.watcher.observe(this.canvas.parentElement!);
  }

  frame() {
    const { clientWidth: width, clientHeight: height } = this.canvas.parentElement!;
    const { camera, insets, points, eye } = this;
    if (eye && width > 0) {
      camera.fov = eye.fov;
      camera.position.copy(eye.at);
      camera.lookAt(eye.to);
      camera.setViewOffset(width, height, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, width, height);
      camera.updateMatrixWorld();
      this.redraw();
      return;
    }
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
      camera.up.set(0, 1, 0);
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
    [fog.near, fog.far] = [distance + 14, distance + 52];
    this.reach = distance / this.zoom;
    target.add(this.pan);
    camera.position.copy(target).addScaledVector(away, this.reach);
    camera.updateMatrixWorld();
    this.redraw();
  }

  redraw(shadows = false) {
    this.dirty = true;
    this.stale ||= shadows;
    if (this.queued || document.hidden) return;
    this.queued = true;
    requestAnimationFrame((time) => this.tick(time));
  }

  animate(duration: number, step: (progress: number) => void, shadows = true, gentle = false): Promise<void> {
    return new Promise((done) => {
      this.running.add({ start: performance.now(), duration, step, done, shadows, gentle });
      this.redraw(shadows);
    });
  }

  private tick(time: number) {
    this.queued = false;
    if (this.closed || (!this.dirty && this.running.size === 0)) return;
    this.dirty = false;
    const finished: Running[] = [];
    for (const item of this.running) {
      const progress = Math.min(1, Math.max(0, (time - item.start) / item.duration));
      item.step(progress);
      if (progress === 1) finished.push(item);
    }
    for (const item of finished) this.running.delete(item);
    const busy = this.fingers.size > 0 || [...this.running].some(({ gentle }) => !gentle);
    if (busy) {
      this.adapt(time);
      this.setRatio(Math.min(this.moving, this.sharp));
    } else this.last = 0;
    this.renderer.shadowMap.needsUpdate = this.stale || [...this.running, ...finished].some(({ shadows }) => shadows);
    this.stale = false;
    this.renderer.render(this.scene, this.camera);
    clearTimeout(this.rest);
    if (this.running.size > 0) this.redraw();
    else if (this.renderer.getPixelRatio() !== this.sharp) this.rest = setTimeout(() => this.settle(), 160);
    for (const item of finished) item.done();
  }

  private settle() {
    if (this.renderer.getPixelRatio() === this.sharp || [...this.running].some(({ gentle }) => !gentle) || this.fingers.size > 0) return;
    this.setRatio(this.sharp);
    this.redraw();
  }

  private setRatio(ratio: number) {
    if (Math.abs(this.renderer.getPixelRatio() - ratio) > 0.01) this.renderer.setPixelRatio(ratio);
  }

  private adapt(time: number) {
    const gap = this.last ? time - this.last : 16;
    this.last = time;
    this.slow = gap > 24 ? this.slow + Math.min(5, gap / 24) : Math.max(0, this.slow - 0.5);
    if (this.slow < 18 || this.moving <= 1) return;
    this.slow = 0;
    this.moving = Math.max(1, this.moving - 0.3);
  }

  get struggling() {
    return this.moving < 1.2;
  }

  get anisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  mood(night: string) {
    (this.scene.background as Color).set(night);
    (this.scene.fog as Fog).color.set(night);
  }
}

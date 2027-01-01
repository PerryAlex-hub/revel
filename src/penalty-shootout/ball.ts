import { Vector3 } from "three";
import { canvas, texture } from "../stage/textures.ts";

export const footballSkin = () => {
  const golden = (1 + Math.sqrt(5)) / 2;
  const corners: Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-golden, golden]) corners.push(new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a));
  for (const corner of corners) corner.normalize();
  const faces: Vector3[] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
    const [a, b, c] = [corners[i], corners[j], corners[k]];
    if (a.dot(b) > 0.4 && b.dot(c) > 0.4 && a.dot(c) > 0.4) faces.push(new Vector3().add(a).add(b).add(c).normalize());
  }
  const centres = [...corners.map((at) => at.multiplyScalar(1 / 2.327)), ...faces.map((at) => at.multiplyScalar(1 / 2.267))];
  return texture(canvas(512, (context, n) => {
    const image = context.createImageData(n, n);
    const pixels = new Uint32Array(image.data.buffer);
    for (let v = 0; v < n; v++) {
      const [high, wide] = [Math.cos(((v + 0.5) / n) * Math.PI), Math.sin(((v + 0.5) / n) * Math.PI)];
      for (let u = 0; u < n; u++) {
        const angle = (u / n) * Math.PI * 2;
        const [x, z] = [-Math.cos(angle) * wide, Math.sin(angle) * wide];
        let [best, second, which] = [0, 0, 0];
        for (let i = 0; i < 32; i++) {
          const near = centres[i].x * x + centres[i].y * high + centres[i].z * z;
          if (near > best) [second, best, which] = [best, near, i];
          else if (near > second) second = near;
        }
        const seam = best - second < 0.0042;
        pixels[v * n + u] = seam ? 0xff55504c : which < 12 ? 0xff1f1a18 : 0xfff6f8fa;
      }
    }
    context.putImageData(image, 0, 0);
  }));
};

export const ringSkin = (colour: string) =>
  texture(canvas(128, (context, n) => {
    context.strokeStyle = colour;
    context.lineWidth = 9;
    context.beginPath();
    context.arc(n / 2, n / 2, n * 0.4, 0, 7);
    context.stroke();
    context.fillStyle = colour;
    context.beginPath();
    context.arc(n / 2, n / 2, n * 0.07, 0, 7);
    context.fill();
  }));

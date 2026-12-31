import { Body, Box, ContactMaterial, Material, Plane, Quaternion as Turn, Vec3, World } from "cannon-es";
import { Quaternion, Vector3 } from "three";

export const width = 1.12;
export const trayRadius = 3.15;

export type Throw = {
  steps: { position: Vector3; turn: Quaternion }[][];
  tops: number[];
  knocks: { step: number; strength: number }[];
};

function topFace(turn: Turn): { face: number; level: number } {
  const up = turn.inverse().vmult(new Vec3(0, 1, 0));
  const sides = [up.x, -up.x, up.y, -up.y, up.z, -up.z];
  const level = Math.max(...sides);
  return { face: sides.indexOf(level), level };
}

function attempt(count: number): Throw | undefined {
  const world = new World({ gravity: new Vec3(0, -38, 0), allowSleep: true });
  const bone = new Material();
  const wood = new Material();
  world.addContactMaterial(new ContactMaterial(bone, wood, { friction: 0.28, restitution: 0.38 }));
  world.addContactMaterial(new ContactMaterial(bone, bone, { friction: 0.12, restitution: 0.45 }));
  const floor = new Body({ mass: 0, material: wood, shape: new Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const wall = new Body({ mass: 0, material: wood, shape: new Plane() });
    wall.position.set(Math.cos(angle) * trayRadius, 0, Math.sin(angle) * trayRadius);
    wall.quaternion.setFromEuler(0, -angle - Math.PI / 2, 0);
    world.addBody(wall);
  }
  const knocks: Throw["knocks"] = [];
  let step = 0;
  const spin = () => (Math.random() - 0.5) * 34;
  const angle = Math.random() * Math.PI * 2;
  const bodies = Array.from({ length: count }, (_, i) => {
    const body = new Body({ mass: 1, material: bone, shape: new Box(new Vec3(width / 2, width / 2, width / 2)), sleepSpeedLimit: 0.35, sleepTimeLimit: 0.12 });
    const side = i === 0 ? -0.85 : 0.85;
    body.position.set(-Math.cos(angle) * 1.5 - Math.sin(angle) * side, 4.6 + i * 0.7, -Math.sin(angle) * 1.5 + Math.cos(angle) * side);
    body.velocity.set(Math.cos(angle) * 7, -5, Math.sin(angle) * 7);
    body.angularVelocity.set(spin(), spin(), spin());
    body.quaternion.setFromEuler(spin(), spin(), spin());
    body.addEventListener("collide", (event: { contact: { getImpactVelocityAlongNormal(): number } }) => {
      const strength = Math.abs(event.contact.getImpactVelocityAlongNormal());
      if (strength > 1.6) knocks.push({ step, strength: Math.min(1, strength / 14) });
    });
    world.addBody(body);
    return body;
  });
  const steps: Throw["steps"] = [];
  for (; step < 260; step++) {
    world.step(1 / 60);
    steps.push(
      bodies.map(({ position, quaternion }) => ({
        position: new Vector3(position.x, position.y, position.z),
        turn: new Quaternion(quaternion.x, quaternion.y, quaternion.z, quaternion.w),
      })),
    );
    if (bodies.every(({ sleepState }) => sleepState === Body.SLEEPING)) break;
  }
  const tops = bodies.map(({ quaternion }) => topFace(quaternion));
  const settled = tops.every(({ level }) => level > 0.996) && bodies.every(({ position }) => Math.abs(position.y - width / 2) < 0.06);
  return settled && step < 260 ? { steps, tops: tops.map(({ face }) => face), knocks } : undefined;
}

export function throwDice(count: number): Throw {
  for (;;) {
    const result = attempt(count);
    if (result) return result;
  }
}

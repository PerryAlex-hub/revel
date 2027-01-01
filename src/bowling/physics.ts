type Vec = [number, number, number];
export type Body = {
  at: Vec;
  turn: [number, number, number, number];
  speed: Vec;
  spin: Vec;
  up: Vec;
  light: number;
  across: number;
  along: number;
  parts: [radius: number, high: number][];
  foot: number;
  grip: number;
  asleep: boolean;
  still: number;
};
type Contact = { a: Body; b?: Body; n: Vec; ra: Vec; rb: Vec; deep: number; bounce: number; grip: number; push: number; mass: number; slide: Vec };
export type World = { bodies: Body[]; half: number; back: number; end: number; pit: number; wall: number; hit: (strength: number) => void };

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: Vec, b: Vec, by: number) => {
  a[0] += b[0] * by;
  a[1] += b[1] * by;
  a[2] += b[2] * by;
};
const along = (a: Vec, b: Vec, by: number): Vec => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by];
const none: Vec = [0, 0, 0];

const twist = ({ across, along: length, up }: Body, torque: Vec): Vec => {
  const extra = (length - across) * dot(up, torque);
  return [torque[0] * across + up[0] * extra, torque[1] * across + up[1] * extra, torque[2] * across + up[2] * extra];
};
const moving = (body: Body, r: Vec): Vec => {
  const turned = cross(body.spin, r);
  return [body.speed[0] + turned[0], body.speed[1] + turned[1], body.speed[2] + turned[2]];
};
const meeting = ({ a, b, ra, rb }: Contact): Vec => {
  const [mine, theirs] = [moving(a, ra), b ? moving(b, rb) : none];
  return [mine[0] - theirs[0], mine[1] - theirs[1], mine[2] - theirs[2]];
};
const weight = (body: Body, r: Vec, n: Vec) => body.light + dot(n, cross(twist(body, cross(r, n)), r));
const pushed = ({ a, b, ra, rb }: Contact, n: Vec, by: number) => {
  add(a.speed, n, by * a.light);
  add(a.spin, twist(a, cross(ra, n)), by);
  if (!b) return;
  add(b.speed, n, -by * b.light);
  add(b.spin, twist(b, cross(rb, n)), -by);
};

function touch(found: Contact[], a: Body, b: Body | undefined, n: Vec, at: Vec, deep: number, bounce: number, grip: number) {
  const contact: Contact = { a, b, n, ra: along(at, a.at, -1), rb: b ? along(at, b.at, -1) : none, deep, bounce: 0, grip, push: 0, mass: 0, slide: none };
  const closing = dot(meeting(contact), n);
  contact.bounce = closing < -1.2 ? -closing * bounce : 0;
  contact.mass = 1 / (weight(a, contact.ra, n) + (b ? weight(b, contact.rb, n) : 0));
  found.push(contact);
  return -closing;
}

function ground(found: Contact[], { half, back, end, pit, wall, hit }: World, body: Body, point: Vec, radius: number) {
  const meet = (n: Vec, deep: number, bounce: number) => {
    const strength = touch(found, body, undefined, n, along(point, n, -radius), deep, bounce, body.grip);
    if (strength > 4) hit(strength);
  };
  const [x, y, z] = point;
  if (Math.abs(x) < half && z > end) {
    if (y < radius) meet([0, 1, 0], radius - y, 0.25);
  } else {
    const near: Vec = [Math.max(-half, Math.min(half, x)), Math.min(0, y), Math.max(end, z)];
    const gap = along(point, near, -1);
    const far = Math.sqrt(dot(gap, gap));
    if (far < radius && far > 0) meet([gap[0] / far, gap[1] / far, gap[2] / far], radius - far, 0.2);
    if (y < pit + radius) meet([0, 1, 0], pit + radius - y, 0.1);
  }
  if (Math.abs(x) > wall - radius) meet([-Math.sign(x), 0, 0], Math.abs(x) + radius - wall, 0.45);
  if (z < back + radius) meet([0, 0, 1], back + radius - z, 0.1);
}

function pair(found: Contact[], world: World, a: Body, b: Body) {
  const gap = along(a.at, b.at, -1);
  if (dot(gap, gap) > 2.9) return;
  let best = 0;
  let second = 0;
  const hits: [Vec, Vec, number][] = [];
  for (const [ra, high] of a.parts) {
    const pa = along(a.at, a.up, high);
    for (const [rb, low] of b.parts) {
      const reach = ra + rb;
      const dx = pa[0] - b.at[0] - b.up[0] * low;
      const dy = pa[1] - b.at[1] - b.up[1] * low;
      const dz = pa[2] - b.at[2] - b.up[2] * low;
      const far = dx * dx + dy * dy + dz * dz;
      if (far >= reach * reach || far === 0) continue;
      const length = Math.sqrt(far);
      const deep = reach - length;
      if (deep <= second) continue;
      const n: Vec = [dx / length, dy / length, dz / length];
      const hit: [Vec, Vec, number] = [n, along(pa, n, -ra), deep];
      if (deep > best) {
        hits.unshift(hit);
        [second, best] = [best, deep];
      } else {
        hits.splice(1, 0, hit);
        second = deep;
      }
    }
  }
  for (const [n, at, deep] of hits.slice(0, 2)) {
    a.asleep = b.asleep = false;
    a.still = b.still = 0;
    const strength = touch(found, a, b, n, at, deep, 0.66, 0.1);
    if (strength > 2.5) world.hit(strength);
  }
}

export function step(world: World, time: number) {
  const { bodies } = world;
  const found: Contact[] = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) if (!bodies[i].asleep || !bodies[j].asleep) pair(found, world, bodies[i], bodies[j]);
  }
  for (const body of bodies) {
    if (body.asleep) continue;
    body.speed[1] -= 39 * time;
    const { at, up, foot } = body;
    for (const [radius, high] of body.parts) ground(found, world, body, along(at, up, high), radius);
    if (foot === 0) continue;
    const base = along(at, up, foot);
    let side: Vec = [up[0] * up[1], up[1] * up[1] - 1, up[2] * up[1]];
    const length = Math.sqrt(dot(side, side));
    side = length > 1e-4 ? [side[0] / length, side[1] / length, side[2] / length] : [1, 0, 0];
    const other = cross(up, side);
    for (const [way, far] of [[side, 0.1], [side, -0.1], [other, 0.1], [other, -0.1]] as const) ground(found, world, body, along(base, way, far), 0.012);
  }
  for (let round = 0; round < 8; round++) {
    for (const contact of found) {
      const { n, deep, bounce, grip, mass } = contact;
      const closing = dot(meeting(contact), n);
      const lift = Math.max(bounce, Math.min(3, (Math.max(0, deep - 0.004) * 0.2) / time));
      const before = contact.push;
      contact.push = Math.max(0, before + (lift - closing) * mass);
      pushed(contact, n, contact.push - before);
      const rubbing = meeting(contact);
      add(rubbing, n, -dot(rubbing, n));
      const fast = Math.sqrt(dot(rubbing, rubbing));
      if (fast < 1e-6) continue;
      const way: Vec = [rubbing[0] / fast, rubbing[1] / fast, rubbing[2] / fast];
      const hold = Math.min(fast / (weight(contact.a, contact.ra, way) + (contact.b ? weight(contact.b, contact.rb, way) : 0)), (grip * contact.push) / 4);
      pushed(contact, way, -hold);
    }
  }
  for (const body of bodies) {
    if (body.asleep) continue;
    add(body.at, body.speed, time);
    const { turn: q, spin, up } = body;
    for (let i = 0; i < 3; i++) spin[i] *= body.foot === 0 ? 1 : 1 - 0.35 * time;
    const [x, y, z, w] = q;
    const h = time / 2;
    q[0] += h * (spin[0] * w + spin[1] * z - spin[2] * y);
    q[1] += h * (spin[1] * w + spin[2] * x - spin[0] * z);
    q[2] += h * (spin[2] * w + spin[0] * y - spin[1] * x);
    q[3] -= h * (spin[0] * x + spin[1] * y + spin[2] * z);
    const size = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
    for (let i = 0; i < 4; i++) q[i] *= size;
    up[0] = 2 * (q[0] * q[1] - q[3] * q[2]);
    up[1] = 1 - 2 * (q[0] * q[0] + q[2] * q[2]);
    up[2] = 2 * (q[1] * q[2] + q[3] * q[0]);
    body.still = dot(body.speed, body.speed) + dot(spin, spin) < 0.06 ? body.still + 1 : 0;
    if (body.still > 14) {
      body.asleep = true;
      body.speed.fill(0);
      spin.fill(0);
    }
  }
}

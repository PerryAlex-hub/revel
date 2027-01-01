import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { after, before, test } from "node:test";
import { chooseThrow } from "../../src/bowling/bot.ts";
import type { State as Frames } from "../../src/bowling/rules.ts";
import { chooseGuess } from "../../src/dead-and-wounded/bot.ts";
import type { State as Codes } from "../../src/dead-and-wounded/rules.ts";
import { chooseMove } from "../../src/ludo/bot.ts";
import type { State as Board } from "../../src/ludo/rules.ts";
import { chooseColumn } from "../../src/four-in-a-row/bot.ts";
import type { State as Grid } from "../../src/four-in-a-row/rules.ts";
import { decide } from "../../src/liars-dice/bot.ts";
import type { State as Cups } from "../../src/liars-dice/rules.ts";
import { chooseLetter } from "../../src/guess-my-word/bot.ts";
import type { State as Words } from "../../src/guess-my-word/rules.ts";
import { decide as chooseCard } from "../../src/last-card/bot.ts";
import type { State as Cards } from "../../src/last-card/rules.ts";
import { table as penalties } from "../../src/penalty-shootout/online.ts";
import type { State as Kicks } from "../../src/penalty-shootout/rules.ts";
import { chooseMove as sneak, chooseSearch } from "../../src/police-and-thief/bot.ts";
import type { State as Town } from "../../src/police-and-thief/rules.ts";
import type { FromClient, FromServer, RoomView } from "../../src/online/messages.ts";

const port = 5190 + Math.floor(Math.random() * 5);
const site = `http://127.0.0.1:${port}`;
let server: ChildProcess;

before(async () => {
  server = spawn("node", ["node_modules/wrangler/bin/wrangler.js", "dev", "--port", String(port), "--inspector-port", "0", "--persist-to", `.wrangler/test-${port}`], { stdio: "ignore", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  for (let i = 0; i < 150; i++) {
    if (await fetch(`${site}/rooms/ABCDE`).then(({ status }) => status === 404, () => false)) return;
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error("The server didn't start");
});
after(() => server.kill());

class Visitor {
  readonly heard: FromServer[] = [];
  private readonly socket: WebSocket;
  private readonly look = new Set<() => void>();
  closed = false;

  constructor(code: string, name: string, token = crypto.randomUUID() as string) {
    this.socket = new WebSocket(`ws://127.0.0.1:${port}/rooms/${code}`);
    this.socket.onopen = () => this.send({ kind: "hello", token, name });
    this.socket.onmessage = ({ data }) => {
      this.heard.push(JSON.parse(data));
      for (const check of this.look) check();
    };
    this.socket.onclose = () => (this.closed = true);
  }

  send(message: FromClient) {
    this.socket.send(JSON.stringify(message));
  }

  close() {
    this.socket.close();
  }

  until<T>(find: () => T | undefined | false): Promise<T> {
    return new Promise((done, fail) => {
      const check = () => {
        const found = find();
        if (!found) return;
        clearTimeout(timer);
        this.look.delete(check);
        done(found);
      };
      const timer = setTimeout(() => fail(new Error(`Nothing came. Last: ${JSON.stringify(this.heard.at(-1))}`)), 8000);
      this.look.add(check);
      check();
    });
  }

  get room() {
    return this.heard.findLast((message): message is RoomView => message.kind === "room");
  }

  get now() {
    const last = this.heard.findLast((message) => message.kind === "event" || message.kind === "room")!;
    return last as { count: number; state: Board | Codes | Grid | Cups | Cards | Words | Town | Frames | Kicks; waiting: number[] };
  }

  refused() {
    return this.until(() => this.heard.find((message) => message.kind === "refused"));
  }
}

async function open(game: string, options: object = {}) {
  const answer = await fetch(`${site}/rooms`, { method: "POST", body: JSON.stringify({ game, options }) });
  assert.equal(answer.status, 201);
  return (await answer.json()).code as string;
}

async function pair(game: string, options?: object) {
  const code = await open(game, options);
  const [mine, yours] = [crypto.randomUUID() as string, crypto.randomUUID() as string];
  const a = new Visitor(code, "Ada", mine);
  await a.until(() => a.room);
  const b = new Visitor(code, "Bola", yours);
  await a.until(() => a.room!.people.length === 2);
  await b.until(() => b.room);
  return { code, a, b, mine, yours };
}

async function started(game: string, options?: object) {
  const seats = await pair(game, options);
  seats.a.send({ kind: "start" });
  await Promise.all([seats.a, seats.b].map((one) => one.until(() => one.room?.match === 1)));
  return seats;
}

test("the site and its missing page are served beside the rooms", async () => {
  assert.equal((await fetch(site)).status, 200);
  assert.equal((await fetch(`${site}/ludo`)).status, 200);
  assert.equal((await fetch(`${site}/nothing`)).status, 404);
  assert.equal((await fetch(`${site}/rooms`, { method: "POST", body: "{" })).status, 400);
  assert.equal((await fetch(`${site}/rooms`, { method: "POST", body: JSON.stringify({ game: "poker" }) })).status, 400);
  const code = await open("ludo");
  assert.deepEqual(await (await fetch(`${site}/rooms/${code}`)).json(), { game: "ludo" });
});

test("two people finish a whole game of Ludo, dropping out and coming back", async () => {
  const { code, a, b, mine, yours } = await started("ludo", { dice: 2, twoHouses: true });
  const players = [a, b];
  const sent = [0, 0];
  let steps = 0;
  while (players[0].now.waiting.length > 0) {
    assert.ok(++steps < 3000);
    const { state, count } = players[0].now;
    const { turn, phase } = state as Board;
    if (++sent[turn] % 50 === 0) {
      players[turn].close();
      const back = new Visitor(code, "", [mine, yours][turn]);
      players[turn] = back;
      await back.until(() => back.room);
    }
    const player = players[turn];
    await player.until(() => player.now.count === count);
    player.send({ kind: "act", count, action: phase === "roll" ? { kind: "roll" } : { kind: "move", ...chooseMove(state as Board) } });
    await player.until(() => player.now.count === count + 1);
    await players[0].until(() => players[0].now.count === count + 1);
  }
  await players[1].until(() => players[1].now.waiting.length === 0);
  assert.equal((players[0].now.state as Board).phase, "over");
  assert.deepEqual(players[0].now.state, players[1].now.state);
});

test("two people play Dead and Wounded, and secrets stay on the server", async () => {
  const { a, b } = await started("dead-and-wounded", { length: 4 });
  b.send({ kind: "act", count: 0, action: { kind: "secret", code: [9, 8, 7, 6] } });
  await a.until(() => a.now.count === 1);
  a.send({ kind: "act", count: 1, action: { kind: "secret", code: [1, 2, 3, 4] } });
  await b.until(() => b.now.count === 2);
  b.send({ kind: "act", count: 2, action: { kind: "guess", code: [1, 2, 3, 4] } });
  await b.refused();
  while (a.now.waiting.length > 0) {
    const { count } = a.now;
    const state = a.now.state as Codes;
    assert.ok(!JSON.stringify(a.heard).includes("9,8,7,6"));
    assert.ok(!JSON.stringify(b.heard).includes("1,2,3,4"));
    const player = [a, b][state.turn];
    await player.until(() => player.now.count === count);
    player.send({ kind: "act", count, action: { kind: "guess", code: chooseGuess(state.players[state.turn].guesses, 4, "easy", Math.random) } });
    await a.until(() => a.now.count === count + 1);
  }
  assert.deepEqual((a.now.state as Codes).players.map(({ secret }) => secret), [[1, 2, 3, 4], [9, 8, 7, 6]]);
  a.send({ kind: "again" });
  await b.until(() => b.room!.again.length === 1);
  b.send({ kind: "again" });
  await a.until(() => a.room!.match === 2);
  const { wins, target } = a.now.state as Codes;
  assert.deepEqual([wins![0] + wins![1], target], [1, 3]);
});

const moves = {
  "penalty-shootout": (state: Kicks) => penalties.auto({ ...state, level: "normal" }, state.turn, Math.random),
  bowling: (state: Frames) => ({ kind: "bowl", thrown: chooseThrow(state, Math.random) }),
  "four-in-a-row": (state: Grid) => ({ kind: "drop", column: chooseColumn(state, "easy", Math.random) }),
  "snakes-and-ladders": () => ({ kind: "roll" }),
  "liars-dice": (state: Cups) => decide(state, state.turn, Math.random),
  "last-card": (state: Cards) => chooseCard(state, state.turn, Math.random),
  "guess-my-word": (state: Words) => ({ kind: state.phase, ...(state.phase === "hide" ? { word: "TIGER" } : { letter: chooseLetter(state, state.turn, Math.random) }) }),
  "police-and-thief": (state: Town) => ({ kind: "go", house: state.phase === "move" ? sneak(state, Math.random) : chooseSearch(state, Math.random) }),
};

for (const [game, choose] of Object.entries(moves)) {
  test(`two people finish a whole game of ${game}`, async () => {
    const { code, a, b, mine, yours } = await started(game, { each: 3 });
    const players = [a, b];
    const sent = [0, 0];
    for (let count = 0; players[0].now.waiting.length > 0; count++) {
      const turn = players[0].now.waiting[0];
      if (++sent[turn] % 50 === 0) {
        players[turn].close();
        players[turn] = new Visitor(code, "", [mine, yours][turn]);
        await players[turn].until(() => players[turn].room);
      }
      const player = players[turn];
      await player.until(() => player.now.count === count);
      if (game === "last-card") players.forEach(({ now }, i) => assert.ok(now.count !== count || (now.state as Cards).hands[1 - i].every((card) => card === -1)));
      if (game === "guess-my-word") players.forEach(({ now }, i) => assert.ok(now.count !== count || (now.state as Words).words[1 - i] === ""));
      if (game === "police-and-thief") players.forEach(({ now }, i) => assert.ok(now.count !== count || (now.state as Town).thief === i || (now.state as Town).path.every((house) => house === -1)));
      if (game === "penalty-shootout") assert.ok(players.every(({ now }, i) => now.count !== count || i !== (now.state as Kicks).kicker || !(now.state as Kicks).dive));
      if (game === "liars-dice") players.forEach(({ now }, i) => assert.ok(now.count !== count || (now.state as Cups).dice[1 - i].every((value) => value === 0)));
      player.send({ kind: "act", count, action: choose(player.now.state as never) as never });
      await Promise.all(players.map((each) => each.until(() => each.now.count === count + 1)));
    }
    assert.equal(players[0].now.state.phase, "over");
    assert.deepEqual(players[0].now.state, players[1].now.state);
  });
}

test("both players can hide a number at the same moment", async () => {
  const { a, b } = await started("dead-and-wounded");
  a.send({ kind: "act", count: 0, action: { kind: "secret", code: [1, 2, 3, 4] } });
  b.send({ kind: "act", count: 0, action: { kind: "secret", code: [5, 6, 7, 8] } });
  await Promise.all([a, b].map((player) => player.until(() => player.now.state.phase === "guess")));
  assert.ok(![...a.heard, ...b.heard].some(({ kind }) => kind === "refused"));
});

test("someone who drops out can come back to the same seat and game", async () => {
  const { code, a, b, yours } = await started("dead-and-wounded");
  a.send({ kind: "act", count: 0, action: { kind: "secret", code: [1, 2, 3, 4] } });
  await b.until(() => b.now.count === 1);
  b.close();
  await a.until(() => a.room!.people[1].here === false);
  const back = new Visitor(code, "Someone", yours);
  await back.until(() => back.room);
  assert.equal(back.room!.seat, 1);
  assert.equal(back.room!.people[1].name, "Bola");
  assert.equal(back.now.count, 1);
  const twice = new Visitor(code, "Bola", yours);
  await twice.until(() => twice.room);
  assert.match(JSON.stringify(await back.refused()), /somewhere else/);
  assert.equal(twice.room!.people[1].here, true);
});

test("the computer plays on only after someone asks it to, and a stranger can't get in", async () => {
  const { code, a, b } = await started("ludo", { dice: 1 });
  const stranger = new Visitor(code, "Chidi");
  assert.match(JSON.stringify(await stranger.refused()), /started/);
  b.send({ kind: "leave" });
  await a.until(() => a.room!.people[1].left);
  assert.equal(a.room!.people[1].covered, false);
  a.send({ kind: "cover", seat: 1 });
  await a.until(() => a.room!.people[1].covered);
  for (let i = 0; i < 12; i++) {
    await a.until(() => a.now.waiting[0] === 0);
    const { count } = a.now;
    const state = a.now.state as Board;
    a.send({ kind: "act", count, action: state.phase === "roll" ? { kind: "roll" } : { kind: "move", ...chooseMove(state) } });
    await a.until(() => a.now.count > count);
  }
  assert.ok(a.heard.some((message) => message.kind === "event"));
});

test("the next person can start the game when the first one leaves the lobby", async () => {
  const { code, a, b } = await pair("ludo");
  const c = new Visitor(code, "Chidi");
  await b.until(() => b.room!.people.length === 3);
  a.send({ kind: "leave" });
  await b.until(() => b.room!.people.length === 2);
  assert.equal(b.room!.seat, 0);
  c.send({ kind: "start" });
  b.send({ kind: "start" });
  await c.until(() => c.room?.match === 1);
  assert.equal(c.room!.seat, 1);
});

test("anyone can ask to see the room again, and a rematch goes on without people who left", async () => {
  const { code, a, b } = await pair("dead-and-wounded", { length: 3 });
  const before = a.heard.length;
  a.send({ kind: "look" });
  await a.until(() => a.heard.length > before && a.room!.people.length === 2);
  a.send({ kind: "start" });
  await b.until(() => b.room!.match === 1);
  b.send({ kind: "leave" });
  await a.until(() => a.room!.people[1].left);
  a.send({ kind: "cover", seat: 1 });
  a.send({ kind: "act", count: 0, action: { kind: "secret", code: [1, 2, 3] } });
  await a.until(() => a.room!.people[1].covered);
  a.send({ kind: "again" });
  a.send({ kind: "look" });
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(a.room!.match, 1);
  assert.match(JSON.stringify(await new Visitor(code, "Chidi").refused()), /started/);
});

test("floods and nonsense are turned away without hurting the room", async () => {
  const { a, b } = await started("ludo");
  for (const action of [null, 5, "roll", { kind: "win" }, { kind: "move", colour: 9, seed: -1, die: 4 }]) a.send({ kind: "act", count: 0, action });
  for (let i = 0; i < 80; i++) b.send({ kind: "say", phrase: 99 });
  assert.match(JSON.stringify(await b.until(() => b.heard.find((message) => message.kind === "refused" && message.final))), /Too many/);
  await a.until(() => !a.room!.people[1].here);
  const { count } = a.now;
  a.send({ kind: "act", count, action: { kind: "roll" } });
  await a.until(() => a.now.count === count + 1);
});

test("a ping is answered without telling the room anything", async () => {
  const code = await open("last-card");
  const socket = new WebSocket(`ws://127.0.0.1:${port}/rooms/${code}`);
  await new Promise((done) => (socket.onopen = done));
  const answer = new Promise((done) => (socket.onmessage = ({ data }) => done(data)));
  socket.send("ping");
  assert.equal(await answer, "pong");
  socket.close();
});

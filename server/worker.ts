import { DurableObject } from "cloudflare:workers";
import { isGame } from "../src/games.ts";
import { codeLength, type FromClient, type FromServer, isRoomCode, newCode, phrases } from "../src/online/messages.ts";
import { act, askAgain, begin, cover, finished, leave, newRoom, type Played, playCovered, Refused, type Room, seen, sit, view } from "../src/online/room.ts";

type Env = { ROOMS: DurableObjectNamespace<GameRoom>; ASSETS: Fetcher };
type Tag = { token?: string; from: number; sent: number };

const hour = 60 * 60 * 1000;
const day = 24 * hour;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" };
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export class GameRoom extends DurableObject<Env> {
  private room?: Room;
  private kept = 0;

  constructor(context: DurableObjectState, env: Env) {
    super(context, env);
    this.room = context.storage.kv.get<Room>("room");
    context.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async open(code: string, game: Room["game"], options: Record<string, unknown>) {
    if (this.room) return false;
    this.room = newRoom(code, game, options);
    await this.save();
    return true;
  }

  game() {
    return this.room?.game;
  }

  private async save() {
    this.ctx.storage.kv.put("room", this.room);
    if (Date.now() - this.kept < hour) return;
    this.kept = Date.now();
    await this.ctx.storage.setAlarm(this.kept + day);
  }

  async alarm() {
    for (const socket of this.ctx.getWebSockets()) socket.close(1000, "This room has closed");
    this.room = undefined;
    this.kept = 0;
    await this.ctx.storage.deleteAll();
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.room) this.refuse(server, "There is no room with that code. It may have closed.");
    else if (this.ctx.getWebSockets().length > 12) this.refuse(server, "Too many people are trying to join.");
    return new Response(null, { status: 101, webSocket: client });
  }

  private refuse(socket: WebSocket, reason: string) {
    this.tell(socket, { kind: "refused", reason, final: true });
    socket.close(1000, reason);
  }

  private tell(socket: WebSocket, message: FromServer) {
    try {
      socket.send(JSON.stringify(message));
    } catch {}
  }

  private seatOf(socket: WebSocket) {
    const { token } = (socket.deserializeAttachment() as Tag | null) ?? {};
    return token ? this.room!.seats.findIndex((seat) => seat.token === token) : -1;
  }

  private seated(): [WebSocket, number][] {
    return this.ctx.getWebSockets().flatMap((socket): [WebSocket, number][] => {
      const seat = socket.readyState === WebSocket.OPEN ? this.seatOf(socket) : -1;
      return seat >= 0 ? [[socket, seat]] : [];
    });
  }

  private here(): boolean[] {
    const seats = new Set(this.seated().map(([, seat]) => seat));
    return this.room!.seats.map((_, i) => seats.has(i));
  }

  private showRoom() {
    const here = this.here();
    for (const [socket, seat] of this.seated()) this.tell(socket, view(this.room!, seat, here));
  }

  private show({ count, event, state, waiting }: Played) {
    for (const [socket, seat] of this.seated()) this.tell(socket, { kind: "event", count, event, waiting, state: seen(this.room!, state, seat) });
  }

  private coverTurns() {
    while (this.here().some(Boolean)) {
      const played = playCovered(this.room!, random, Date.now());
      if (!played) return;
      this.show(played);
    }
  }

  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer) {
    if (!this.room || typeof data !== "string" || data.length > 600) return;
    const tag = (socket.deserializeAttachment() as Tag | null) ?? { from: 0, sent: 0 };
    if (Date.now() - tag.from > 10_000) Object.assign(tag, { from: Date.now(), sent: 0 });
    tag.sent += 1;
    socket.serializeAttachment(tag);
    if (tag.sent > 60) {
      this.refuse(socket, "Too many messages. Try again in a moment.");
      return;
    }
    let message: FromClient;
    try {
      message = JSON.parse(data);
      await this.hear(socket, tag, message);
    } catch (error) {
      const seat = this.seatOf(socket);
      if (seat < 0) this.refuse(socket, error instanceof Refused ? error.message : "Something went wrong.");
      else {
        this.tell(socket, { kind: "refused", reason: "That came too late.", final: false });
        this.tell(socket, view(this.room, seat, this.here()));
      }
    }
  }

  private async hear(socket: WebSocket, tag: Tag, message: FromClient) {
    const room = this.room!;
    if (message.kind === "hello") {
      const { token, name } = message;
      if (typeof token !== "string" || token.length < 20 || token.length > 60 || typeof name !== "string") throw new Refused("Something went wrong.");
      const seat = sit(room, token, name);
      for (const [other, taken] of this.seated()) if (taken === seat && other !== socket) this.refuse(other, "You opened this game somewhere else.");
      socket.serializeAttachment({ ...tag, token });
      this.showRoom();
      this.coverTurns();
      await this.save();
      return;
    }
    const seat = this.seatOf(socket);
    if (seat < 0) return;
    if (message.kind === "look") {
      this.tell(socket, view(room, seat, this.here()));
      return;
    }
    if (message.kind === "say") {
      if (Number.isInteger(message.phrase) && phrases[message.phrase]) for (const [other] of this.seated()) this.tell(other, { kind: "said", by: seat, phrase: message.phrase });
      return;
    }
    if (message.kind === "start") {
      if (seat !== 0 || room.state) return;
      begin(room, random, Date.now());
      this.showRoom();
    } else if (message.kind === "again") {
      askAgain(room, seat, this.here(), random, Date.now());
      this.showRoom();
      this.coverTurns();
    } else if (message.kind === "act") {
      this.show(act(room, seat, message.count, message.action, random, Date.now()));
      if (room.seats[seat].covered) {
        room.seats[seat].covered = false;
        this.showRoom();
      }
      this.coverTurns();
    } else if (message.kind === "cover") {
      if (!Number.isInteger(message.seat) || !room.seats[message.seat] || !cover(room, message.seat, this.here()[message.seat], Date.now())) return;
      this.showRoom();
      this.coverTurns();
    } else if (message.kind === "leave") {
      socket.serializeAttachment({ ...tag, token: undefined });
      leave(room, seat);
      socket.close(1000, "Left");
      this.votes();
      this.showRoom();
      this.coverTurns();
    }
    await this.save();
  }

  private votes() {
    const [first] = this.room!.again;
    if (finished(this.room!) && first !== undefined) askAgain(this.room!, first, this.here(), random, Date.now());
  }

  async webSocketClose(socket: WebSocket) {
    const tag = socket.deserializeAttachment() as Tag | null;
    try {
      socket.close();
    } catch {}
    if (!this.room || !tag?.token) return;
    socket.serializeAttachment({ ...tag, token: undefined });
    this.votes();
    this.showRoom();
    this.coverTurns();
    await this.save();
  }

  webSocketError(socket: WebSocket) {
    return this.webSocketClose(socket);
  }
}

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

async function openRoom(request: Request, env: Env) {
  const text = await request.text();
  if (text.length > 400) return reply({ reason: "That request is too long." }, 413);
  let given: { game?: unknown; options?: unknown } | null = null;
  try {
    given = JSON.parse(text);
  } catch {}
  if (!isGame(given?.game)) return reply({ reason: "There is no such game." }, 400);
  const options = given.options && typeof given.options === "object" ? (given.options as Record<string, unknown>) : {};
  for (let i = 0; i < 6; i++) {
    const code = newCode(random);
    if (await env.ROOMS.getByName(code).open(code, given.game, options)) return reply({ code }, 201);
  }
  return reply({ reason: "Couldn't open a room. Try again." }, 503);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!/^\/rooms(\/|$)/.test(pathname)) return env.ASSETS.fetch(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (pathname === "/rooms" && request.method === "POST") return openRoom(request, env);
    const code = pathname.slice("/rooms/".length);
    if (request.method !== "GET" || code.length !== codeLength || !isRoomCode(code)) return reply({ reason: "There is no room with that code." }, 404);
    const room = env.ROOMS.getByName(code);
    if (request.headers.get("upgrade") === "websocket") return room.fetch(request);
    const game = await room.game();
    return game ? reply({ game }) : reply({ reason: "There is no room with that code. It may have closed." }, 404);
  },
} satisfies ExportedHandler<Env>;

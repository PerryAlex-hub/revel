import { cleanCode, type FromClient, type FromServer, type GameName } from "./messages.ts";

const server = process.env.NEXT_PUBLIC_ROOMS || "";
const off = "Online play isn't switched on here yet.";
const base = () => server || location.origin;

function token(): string {
  try {
    const kept = localStorage.getItem("player") ?? crypto.randomUUID();
    localStorage.setItem("player", kept);
    return kept;
  } catch {
    return crypto.randomUUID();
  }
}

export function savedName(): string {
  try {
    return localStorage.getItem("name") ?? "";
  } catch {
    return "";
  }
}

export function keepName(name: string) {
  try {
    localStorage.setItem("name", name);
  } catch {}
}

async function ask<T>(path: string, init?: RequestInit): Promise<T> {
  let body: (T & { reason?: string }) | undefined;
  let ok = false;
  try {
    const answer = await fetch(base() + path, init);
    body = await answer.json();
    ok = answer.ok;
  } catch {
    throw new Error(navigator.onLine ? off : "You're offline. Check your connection.");
  }
  if (!ok) throw new Error(body?.reason ?? off);
  return body!;
}

export const openRoom = (game: GameName, options: object) => ask<{ code: string }>("/rooms", { method: "POST", body: JSON.stringify({ game, options }) }).then(({ code }) => code);
export const findRoom = (code: string) => ask<{ game: GameName }>(`/rooms/${cleanCode(code)}`).then(({ game }) => game);

export class Connection {
  onMessage: (message: FromServer) => void = () => {};
  onBroken: (broken: boolean) => void = () => {};
  private readonly code: string;
  private readonly name: string;
  private readonly me = token();
  private readonly leaving = new AbortController();
  private socket?: WebSocket;
  private tries = 0;
  private retry?: ReturnType<typeof setTimeout>;
  private heard = 0;
  private readonly beat: ReturnType<typeof setInterval>;

  constructor(code: string, name: string) {
    [this.code, this.name] = [code, name];
    const { signal } = this.leaving;
    this.beat = setInterval(() => this.check(), 15_000);
    document.addEventListener("visibilitychange", () => document.hidden || this.check(), { signal });
    addEventListener("online", () => this.open(), { signal });
  }

  open() {
    if (this.leaving.signal.aborted) return;
    clearTimeout(this.retry);
    this.drop();
    const socket = new WebSocket(`${base().replace(/^http/, "ws")}/rooms/${this.code}`);
    this.socket = socket;
    this.heard = Date.now();
    socket.onopen = () => {
      this.tries = 0;
      this.send({ kind: "hello", token: this.me, name: this.name });
    };
    socket.onmessage = ({ data }) => {
      this.heard = Date.now();
      if (data === "pong") return;
      const message = JSON.parse(data) as FromServer;
      if (message.kind === "refused" && message.final) this.close();
      this.onMessage(message);
    };
    socket.onclose = () => this.again();
  }

  private again() {
    if (this.leaving.signal.aborted) return;
    this.onBroken(true);
    clearTimeout(this.retry);
    this.retry = setTimeout(() => this.open(), Math.min(8000, 400 * 2 ** this.tries++));
  }

  private check() {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    if (Date.now() - this.heard > 40_000) {
      this.onBroken(true);
      this.open();
    } else this.socket.send("ping");
  }

  send(message: FromClient) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private drop() {
    if (!this.socket) return;
    this.socket.onclose = this.socket.onmessage = this.socket.onopen = null;
    this.socket.close();
  }

  close() {
    this.leaving.abort();
    clearInterval(this.beat);
    clearTimeout(this.retry);
    this.drop();
  }
}

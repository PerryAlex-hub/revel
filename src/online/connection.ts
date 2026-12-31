import type { GameName } from "../games.ts";
import { cleanCode, type FromClient, type FromServer } from "./messages.ts";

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

export function savedRoom(): string {
  try {
    return sessionStorage.getItem("room") ?? "";
  } catch {
    return "";
  }
}

export function keepRoom(code: string) {
  try {
    sessionStorage.setItem("room", code);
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
  private doubt?: ReturnType<typeof setTimeout>;
  private due = 0;
  private beat?: ReturnType<typeof setInterval>;

  constructor(code: string, name: string) {
    [this.code, this.name] = [code, name];
    const { signal } = this.leaving;
    this.pace(false);
    const back = () => document.hidden || this.check(1500);
    document.addEventListener("visibilitychange", back, { signal });
    for (const sign of ["pageshow", "focus", "online"]) addEventListener(sign, back, { signal });
  }

  pace(playing: boolean) {
    clearInterval(this.beat);
    this.beat = setInterval(() => document.hidden || this.ping(), playing ? 15_000 : 4000);
  }

  open() {
    if (this.leaving.signal.aborted) return;
    clearTimeout(this.retry);
    this.drop();
    const socket = new WebSocket(`${base().replace(/^http/, "ws")}/rooms/${this.code}`);
    this.socket = socket;
    this.expect(9000);
    socket.onopen = () => {
      this.tries = 0;
      this.send({ kind: "hello", token: this.me, name: this.name });
    };
    socket.onmessage = ({ data }) => {
      clearTimeout(this.doubt);
      this.doubt = undefined;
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

  private ping() {
    if (this.socket?.readyState !== WebSocket.OPEN) return this.check(4000);
    this.socket.send("ping");
    this.expect(4000);
  }

  private check(patience: number) {
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ kind: "look" }, patience);
    else if (this.socket?.readyState !== WebSocket.CONNECTING) this.open();
  }

  private expect(time: number) {
    const due = Date.now() + time;
    if (this.doubt && this.due <= due) return;
    clearTimeout(this.doubt);
    this.due = due;
    this.doubt = setTimeout(() => {
      this.doubt = undefined;
      this.onBroken(true);
      this.open();
    }, time);
  }

  send(message: FromClient, patience = 4000) {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify(message));
    this.expect(patience);
  }

  private drop() {
    clearTimeout(this.doubt);
    this.doubt = undefined;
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

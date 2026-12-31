"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GameName } from "../games.ts";
import { Connection, keepName, keepRoom, openRoom, savedName, savedRoom } from "./connection.ts";
import { Feed, type Link } from "./link.ts";
import { type FromServer, isRoomCode, phrases, type RoomView } from "./messages.ts";

export type Wear<Event, State> = { state: (state: State, seat: number) => State; event?: (event: Event, seat: number) => Event; place?: (at: number, seat: number) => number };
export type Match<Action, Event, State> = { state: State; link: Link<Action, Event, State> };

export function useOnline<Action, Event, State>(game: GameName, wear: Wear<Event, State>, shout: (said: { text: string; big: boolean; by: number }) => void) {
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [broken, setBroken] = useState(false);
  const [problem, setProblem] = useState("");
  const [room, setRoom] = useState<RoomView>();
  const [match, setMatch] = useState<Match<Action, Event, State>>();
  const connection = useRef<Connection>(undefined);

  useEffect(() => {
    const read = () => {
      const code = location.hash.slice(1).toUpperCase();
      if (!connection.current) setInvite(isRoomCode(code) ? code : "");
    };
    read();
    addEventListener("hashchange", read);
    return () => {
      removeEventListener("hashchange", read);
      connection.current?.close();
      connection.current = undefined;
    };
  }, []);

  const mark = (code: string) => history.replaceState(history.state, "", code ? `#${code}` : location.pathname + location.search);

  const reset = useCallback(() => {
    connection.current?.close();
    connection.current = undefined;
    setRoom(undefined);
    setMatch(undefined);
    setBroken(false);
    setBusy(false);
  }, []);

  const join = useCallback(
    (code: string, name: string) => {
      reset();
      setProblem("");
      setBusy(true);
      keepName(name);
      const live = new Connection(code, name);
      connection.current = live;
      let last = { match: -1, count: -1 };
      let seat = 0;
      let feed: Feed<Action, Event, State>;
      live.onBroken = (value) => {
        setBroken(value);
        last = { match: -1, count: -1 };
      };
      live.onMessage = (message: FromServer) => {
        if (message.kind === "refused") {
          last = { match: -1, count: -1 };
          if (!message.final) return;
          reset();
          setProblem(message.reason);
        } else if (message.kind === "said") {
          shout({ text: phrases[message.phrase], big: false, by: wear.place?.(message.by, seat) ?? message.by });
        } else if (message.kind === "event") {
          if (message.count !== last.count + 1) {
            live.open();
            return;
          }
          last.count = message.count;
          setRoom((old) => old && { ...old, count: message.count, waiting: message.waiting });
          const event = message.event as Event;
          feed.push({ event: wear.event?.(event, seat) ?? event, state: wear.state(message.state as State, seat) });
        } else {
          if (message.game !== game) {
            location.assign(`/${message.game}#${message.code}`);
            return;
          }
          seat = message.seat;
          mark(message.code);
          keepRoom(message.code);
          setBusy(false);
          setBroken(false);
          setRoom(message);
          if (!message.state || (message.match === last.match && message.count === last.count)) return;
          last = { match: message.match, count: message.count };
          feed = new Feed((action) => live.send({ kind: "act", count: last.count, action }));
          live.pace(true);
          setMatch({ state: wear.state(message.state as State, seat), link: feed });
        }
      };
      live.open();
    },
    [game, reset, shout, wear],
  );

  useEffect(() => {
    const code = location.hash.slice(1).toUpperCase();
    if (isRoomCode(code) && savedRoom() === code) join(code, savedName());
  }, [join]);

  const create = async (options: object, name: string) => {
    setProblem("");
    setBusy(true);
    try {
      join(await openRoom(game, options), name);
    } catch (error) {
      setBusy(false);
      setProblem((error as Error).message);
    }
  };

  const leave = () => {
    connection.current?.send({ kind: "leave" });
    reset();
    keepRoom("");
    mark("");
    setInvite("");
    setProblem("");
  };

  return {
    game,
    invite,
    busy,
    broken,
    problem,
    room,
    match,
    join,
    create,
    leave,
    start: () => connection.current?.send({ kind: "start" }),
    again: () => connection.current?.send({ kind: "again" }),
    say: (phrase: number) => connection.current?.send({ kind: "say", phrase }),
    cover: (seat: number) => connection.current?.send({ kind: "cover", seat }),
  };
}

export type Online = Omit<ReturnType<typeof useOnline>, "match">;
export const place = ({ match, room, invite }: { match?: unknown; room?: RoomView; invite: string }) => (match ? "game" : room ? "lobby" : invite ? "invite" : undefined);

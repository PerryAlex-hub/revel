"use client";

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { effects, quiet, tune, wake } from "../audio/sound.ts";
import type { GameName } from "../games.ts";
import type { Stage } from "../stage/stage.ts";

type Playable = { stop(): void; dress(): void };
type Open<G> = { stage: Stage; game: G };

export function useRoom<G extends Playable>(game: GameName, name: string, load: () => Promise<new (stage: Stage) => G>, layout: string) {
  const view = useRef<HTMLDivElement>(null);
  const ui = useRef<HTMLElement>(null);
  const [room, setRoom] = useState<Open<G>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let left = false;
    let open: Open<G> | undefined;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-label", name);
    view.current!.append(canvas);
    Promise.all([import("../stage/stage.ts"), load()])
      .then(([{ Stage }, Game]) => {
        if (left) return;
        const stage = new Stage(canvas);
        open = { stage, game: new Game(stage) };
        open.game.dress();
        if (process.env.NODE_ENV === "development") Object.assign(window, open);
        setRoom(open);
      })
      .catch((error) => {
        console.error(error);
        if (!left) setFailed(true);
      });
    return () => {
      left = true;
      open?.game.stop();
      open?.stage.dispose();
      canvas.remove();
      setRoom(undefined);
    };
  }, [name, load]);

  useLayoutEffect(() => {
    if (!room) return;
    const fit = () => {
      const style = getComputedStyle(ui.current!);
      const read = (side: string) => Number.parseFloat(style.getPropertyValue(`--${side}`)) || 0;
      const panel = ui.current!.querySelector(".welcome, .over")?.getBoundingClientRect();
      const insets = { top: read("top"), right: read("right"), bottom: read("bottom"), left: read("left") };
      if (panel && panel.width === innerWidth) insets.bottom = panel.height + 14;
      room.stage.insets = insets;
      room.stage.resize();
    };
    let left = false;
    queueMicrotask(() => left || fit());
    addEventListener("resize", fit);
    return () => {
      left = true;
      removeEventListener("resize", fit);
    };
  }, [room, layout]);

  useEffect(() => {
    tune(game);
    const leaving = new AbortController();
    const { signal } = leaving;
    for (const press of ["pointerup", "keydown"]) addEventListener(press, wake, { signal });
    addEventListener("click", (event) => (event.target as Element).closest(".room button, .room input") && effects.tap(), { signal });
    return () => {
      leaving.abort();
      quiet();
    };
  }, [game]);

  return { room, view, ui, failed };
}

type RoomProps = { view: RefObject<HTMLDivElement | null>; ui: RefObject<HTMLElement | null>; ready: boolean; failed: boolean; screen: string; over: boolean; children: ReactNode };

export function Room({ view, ui, ready, failed, screen, over, children }: RoomProps) {
  return (
    <div className="room">
      <div className="view" ref={view} />
      {!ready && screen !== "start" && !failed && <p className="loading">Setting the table</p>}
      <main className="ui" ref={ui} data-screen={screen} data-over={over || undefined}>
        {children}
      </main>
      {failed && <p className="loading failed" role="alert">This browser can&apos;t draw the 3D table. Try updating it, or turn on hardware acceleration.</p>}
    </div>
  );
}

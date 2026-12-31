import "@fontsource-variable/gabarito";
import "./style.css";
import { effects, wake } from "./audio/sound.ts";
import { Game, savedGame } from "./ludo/game.ts";
import { newGame } from "./ludo/rules.ts";
import { type Insets, Stage } from "./stage/stage.ts";
import { gameScreen, lookScreen, startScreen } from "./ui/screens.ts";

const ui = document.querySelector<HTMLElement>("#ui")!;
const loading = document.querySelector<HTMLElement>("#loading")!;

function open() {
  const stage = new Stage(document.querySelector("#canvas")!);
  const game = new Game(stage);
  const demo = newGame([0, 1, 2, 3].map((colour) => ({ name: "", bot: true, colours: [colour] })), { dice: 2, captureGoesHome: false });
  demo.seeds = [[-1, 4, 23, -1], [-1, -1, 11, 53], [2, -1, -1, 30], [-1, 8, 17, 56]];

  const fit = () => {
    const read = (name: string) => Number.parseFloat(getComputedStyle(ui).getPropertyValue(name)) || 0;
    const panel = ui.querySelector(".welcome, .over:not([hidden])")?.getBoundingClientRect();
    const insets: Insets = { top: read("--top"), right: read("--right"), bottom: read("--bottom"), left: read("--left") };
    if (panel && panel.width === innerWidth) insets.bottom = panel.height + 14;
    stage.insets = insets;
    stage.resize();
  };
  const turnView = () => void stage.look(stage.tilt > 1.4 ? stage.resting : 1.5);
  const actions = {
    start: (...args: Parameters<Game["start"]>) => {
      const { show, shout } = gameScreen(ui, actions);
      [game.onChange, game.onShout] = [show, shout];
      void stage.look(stage.resting);
      game.start(...args);
      fit();
    },
    quit: () => {
      game.stop();
      game.preview(demo);
      startScreen(ui, savedGame(), actions);
      void stage.look(stage.resting);
      fit();
    },
    roll: () => game.roll(),
    pickDie: (die: number) => game.pickDie(die),
    move: (move: Parameters<Game["move"]>[0]) => game.move(move),
    turnView,
    centre: () => void stage.look(stage.resting),
    turn: (angle: number) => stage.turnBy(angle),
    zoom: (factor: number) => stage.zoomBy(factor),
    dress: () => game.dress(),
    fit,
    look: () => {
      lookScreen(ui, actions);
      fit();
    },
  };
  addEventListener("resize", fit);
  for (const press of ["pointerup", "keydown"]) addEventListener(press, wake);
  addEventListener("click", (event) => (event.target as Element).closest("button, input") && effects.tap());
  game.dress();
  ui.hidden = false;
  actions.quit();
  loading.remove();
  if (import.meta.env.DEV) Object.assign(window, { stage, game });
}

try {
  open();
} catch (error) {
  loading.textContent = "This browser can't draw the 3D table. Try updating it, or turn on hardware acceleration.";
  console.error(error);
}

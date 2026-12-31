import "@fontsource-variable/gabarito";
import "./style.css";
import { Game, savedGame } from "./ludo/game.ts";
import { newGame } from "./ludo/rules.ts";
import { type Insets, Stage } from "./stage/stage.ts";
import { gameScreen, startScreen } from "./ui/screens.ts";

const ui = document.querySelector<HTMLElement>("#ui")!;
const loading = document.querySelector<HTMLElement>("#loading")!;

function open() {
  const stage = new Stage(document.querySelector("#canvas")!);
  const game = new Game(stage);
  const demo = newGame([0, 1, 2, 3].map((colour) => ({ name: "", bot: true, colours: [colour] })), { dice: 2, captureGoesHome: false });
  demo.seeds = [[-1, 4, 23, -1], [-1, -1, 11, 53], [2, -1, -1, 30], [-1, 8, 17, 56]];

  const fit = () => {
    const read = (name: string) => Number.parseFloat(getComputedStyle(ui).getPropertyValue(name)) || 0;
    const panel = ui.querySelector(".welcome")?.getBoundingClientRect();
    const insets: Insets = { top: read("--top"), right: read("--right"), bottom: read("--bottom"), left: read("--left") };
    if (panel && panel.width === innerWidth) insets.bottom = panel.height + 14;
    stage.insets = insets;
    stage.resize();
  };
  const turnView = () => {
    const { tilt, yaw } = stage;
    const next = tilt > 1.4 ? stage.resting : 1.5;
    void stage.animate(420, (t) => {
      const eased = t * t * (3 - 2 * t);
      stage.tilt = tilt + (next - tilt) * eased;
      stage.yaw = yaw * (1 - eased);
      stage.frame();
    });
  };
  const actions = {
    start: (state: Parameters<Game["start"]>[0]) => {
      game.onChange = gameScreen(ui, actions);
      game.start(state);
      fit();
    },
    quit: () => {
      game.stop();
      game.preview(demo);
      startScreen(ui, savedGame(), actions);
      fit();
    },
    roll: () => game.roll(),
    pickDie: (die: number) => game.pickDie(die),
    move: (move: Parameters<Game["move"]>[0]) => game.move(move),
    turnView,
  };
  addEventListener("resize", fit);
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

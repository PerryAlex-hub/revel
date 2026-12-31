import { home } from "../ludo/layout.ts";
import type { View } from "../ludo/game.ts";
import { homeCount, newGame, type Player, type State } from "../ludo/rules.ts";
import { colours } from "../palette.ts";
import { isMuted, setMuted } from "./sound.ts";

type Actions = {
  start: (state: State) => void;
  quit: () => void;
  roll: () => void;
  pickDie: (die: number) => void;
  move: (move: View["moves"][number]) => void;
  turnView: () => void;
};
type Children = (Node | string | false | undefined)[];

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Children): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) element.addEventListener(key.slice(2), value as EventListener);
    else if (key === "style") element.style.cssText = value as string;
    else if (typeof value === "boolean") element.toggleAttribute(key, value);
    else if (value !== undefined) element.setAttribute(key, String(value));
  }
  element.append(...children.filter((child): child is Node | string => Boolean(child) || child === ""));
  return element;
}

const seatOrder: Record<number, number[]> = { 2: [3, 1], 3: [3, 0, 1], 4: [3, 0, 1, 2] };

function setup(count: number, against: "computer" | "friends", twoHouses: boolean): Player[] {
  const own = against === "friends";
  if (count === 2 && twoHouses) {
    return [
      { name: own ? "Player 1" : "You", bot: false, colours: [3, 0] },
      { name: own ? "Player 2" : "Computer", bot: !own, colours: [1, 2] },
    ];
  }
  return seatOrder[count].map((colour, i) => ({ name: i === 0 && !own ? "You" : colours[colour].name, bot: !own && i > 0, colours: [colour] }));
}

function choice<T extends string | number>(name: string, label: string, options: [T, string][], value: T, change: (value: T) => void) {
  return make(
    "fieldset",
    {},
    make("legend", {}, label),
    make(
      "div",
      { class: "options" },
      ...options.map(([option, text]) =>
        make(
          "label",
          {},
          make("input", { type: "radio", name, value: option, checked: option === value, onchange: () => change(option) }),
          make("span", {}, text),
        ),
      ),
    ),
  );
}

export function startScreen(root: HTMLElement, resume: State | undefined, actions: Actions) {
  let count = 2;
  let against: "computer" | "friends" = "computer";
  let dice: 1 | 2 = 2;
  let twoHouses = true;
  let captureGoesHome = false;
  const houses = make(
    "label",
    { class: "switch" },
    make("input", { type: "checkbox", role: "switch", checked: twoHouses, onchange: (event: Event) => (twoHouses = (event.target as HTMLInputElement).checked) }),
    make("span", {}, "Two houses each"),
  );
  root.dataset.screen = "start";
  root.replaceChildren(
    make(
      "section",
      { class: "welcome" },
      make("h1", {}, "Compound"),
      make("p", {}, "Pull up a chair. Ludo is on the table."),
      make(
        "form",
        {
          onsubmit: (event: Event) => {
            event.preventDefault();
            const players = setup(count, against, twoHouses);
            actions.start(newGame(players, { dice, captureGoesHome }));
          },
        },
        choice("against", "Play with", [["computer", "Computer"], ["friends", "Friends, one screen"]], against, (value) => (against = value)),
        choice("count", "Players", [[2, "2"], [3, "3"], [4, "4"]], count, (value) => {
          count = value;
          houses.hidden = value !== 2;
        }),
        choice("dice", "Dice", [[1, "One"], [2, "Two"]], dice, (value) => (dice = value as 1 | 2)),
        houses,
        make(
          "label",
          { class: "switch" },
          make("input", { type: "checkbox", role: "switch", onchange: (event: Event) => (captureGoesHome = (event.target as HTMLInputElement).checked) }),
          make("span", {}, "Capture a seed and go straight home"),
        ),
        make("button", { class: "main", type: "submit" }, resume ? "Start a new game" : "Start playing"),
        resume && make("button", { type: "button", onclick: () => actions.start(resume) }, "Continue last game"),
      ),
    ),
  );
}

export function gameScreen(root: HTMLElement, actions: Actions) {
  root.dataset.screen = "game";
  const sound = make("button", { type: "button", onclick: () => (setMuted(!isMuted()), label()) });
  const label = () => (sound.textContent = isMuted() ? "Sound off" : "Sound on");
  label();
  const people = make("ul", { class: "people" });
  const said = make("p", { class: "said", role: "status" });
  const dice = make("div", { class: "dice", role: "group", "aria-label": "Choose a die" });
  const rollButton = make("button", { class: "main", type: "button", onclick: actions.roll }, "Roll");
  const list = make("div", { class: "moves" });
  const over = make("div", { class: "over", hidden: true });
  root.replaceChildren(
    make(
      "header",
      {},
      make("button", { type: "button", onclick: actions.quit }, "Leave"),
      make("div", { class: "tools" }, make("button", { type: "button", onclick: actions.turnView }, "Turn view"), sound),
    ),
    people,
    make("div", { class: "actions" }, said, dice, rollButton, list),
    over,
  );

  return ({ state, moves, die, busy, rolled, said: news }: View) => {
    const player = state.players[state.turn];
    people.replaceChildren(
      ...state.players.map((one, i) =>
        make(
          "li",
          { "aria-current": i === state.turn && state.phase !== "over" ? "true" : undefined },
          make("span", { class: "dots" }, ...one.colours.map((colour) => make("i", { style: `background:${colours[colour].hex}` }))),
          make("span", { class: "name" }, one.name),
          make("span", { class: "count", "aria-label": "seeds home" }, `${homeCount(state, one)}/${one.colours.length * 4}`),
        ),
      ),
    );
    const mine = !player.bot && !busy;
    const yours = player.name === "You" ? "Your turn" : `${player.name}'s turn`;
    said.textContent = news || (mine ? (state.phase === "roll" ? `${yours} to roll` : "Tap a seed to move it") : player.bot ? `${player.name} is playing` : "");
    const choosing = mine && state.phase === "move";
    dice.hidden = !choosing || state.dice.length < 2;
    dice.replaceChildren(
      ...rolled.map((value, i) =>
        make("button", { type: "button", "aria-pressed": i === die ? "true" : "false", disabled: state.used[i] ?? true, onclick: () => actions.pickDie(i) }, String(value)),
      ),
    );
    rollButton.hidden = choosing || state.phase === "over";
    rollButton.disabled = !(mine && state.phase === "roll");
    list.replaceChildren(
      ...moves.map((move) =>
        make("button", { type: "button", onclick: () => actions.move(move) }, `Move ${colours[move.colour].name} seed ${move.seed + 1}${move.to === home ? " home" : ` ${state.dice[move.die]} steps`}`),
      ),
    );
    over.hidden = state.phase !== "over";
    if (state.phase === "over") {
      over.replaceChildren(
        make("h2", {}, player.name === "You" ? "You won!" : `${player.name} won`),
        make("p", {}, `All ${player.colours.length * 4} seeds are home.`),
        make("button", { class: "main", type: "button", onclick: () => actions.start(newGame(state.players, state.rules, (state.turn + 1) % state.players.length)) }, "Play again"),
        make("button", { type: "button", onclick: actions.quit }, "Change the game"),
      );
    }
  };
}

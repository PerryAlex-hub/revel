import { home } from "../ludo/layout.ts";
import { effects, isOn, setOn } from "../audio/sound.ts";
import { savedTally, type Shout, type View } from "../ludo/game.ts";
import { homeCount, newGame, type Player, type State } from "../ludo/rules.ts";
import { colours } from "../palette.ts";
import { badges, cloths, finishes, levelOf, loadProfile, pointsFor, saveProfile, type Tally } from "../profile.ts";

type Actions = {
  start: (state: State, tally?: Tally) => void;
  look: () => void;
  dress: () => void;
  fit: () => void;
  turn: (angle: number) => void;
  zoom: (factor: number) => void;
  centre: () => void;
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

const icons = {
  left: "M4 11a8 8 0 1 1 2.4 6.7M4 4v7h7",
  right: "M20 11a8 8 0 1 0-2.4 6.7M20 4v7h-7",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  centre: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 12h.01",
  top: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  effects: "M4 9.5v5h3.5L13 19V5L7.5 9.5zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11",
};

function iconButton(icon: keyof typeof icons, label: string, press: () => void, pressed?: boolean) {
  const button = make("button", { type: "button", class: "icon", "aria-label": label, title: label, "aria-pressed": pressed === undefined ? undefined : String(pressed), onclick: press });
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[icon]}"/></svg>`;
  return button;
}

function soundButton(channel: "music" | "effects", label: string) {
  const button = iconButton(channel, label, () => {
    setOn(channel, !isOn(channel));
    button.setAttribute("aria-pressed", String(isOn(channel)));
  }, isOn(channel));
  return button;
}

function levelBar(points: number) {
  const level = levelOf(points);
  const [from, to] = [pointsFor(level), pointsFor(level + 1)];
  return make(
    "div",
    { class: "level" },
    make("b", {}, `Level ${level}`),
    make("div", { class: "bar", role: "progressbar", "aria-label": "Points to the next level", "aria-valuemin": 0, "aria-valuemax": to - from, "aria-valuenow": points - from }, make("i", { style: `width:${((points - from) / (to - from)) * 100}%` })),
    make("span", {}, `${to - points} to go`),
  );
}

const seatOrder: Record<number, number[]> = { 2: [3, 1], 3: [3, 0, 1], 4: [3, 0, 1, 2] };

const rivals = ["Zainab", "Emeka", "Tobi"];

function setup(count: number, against: "computer" | "friends", twoHouses: boolean): Player[] {
  const own = against === "friends";
  if (count === 2 && twoHouses) {
    return [
      { name: own ? "Player 1" : "You", bot: false, colours: [3, 0] },
      { name: own ? "Player 2" : rivals[0], bot: !own, colours: [1, 2] },
    ];
  }
  return seatOrder[count].map((colour, i) => ({ name: own ? colours[colour].name : ["You", ...rivals][i], bot: !own && i > 0, colours: [colour] }));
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
  const profile = loadProfile();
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
      make("h1", {}, "Ludo"),
      make("p", {}, "Pull up a chair. The board is ready."),
      profile.played > 0 && levelBar(profile.points),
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
        make(
          "details",
          { ontoggle: actions.fit },
          make("summary", {}, "House rules"),
          choice("dice", "Dice", [[1, "One"], [2, "Two"]], dice, (value) => (dice = value as 1 | 2)),
          houses,
        make(
          "label",
          { class: "switch" },
          make("input", { type: "checkbox", role: "switch", onchange: (event: Event) => (captureGoesHome = (event.target as HTMLInputElement).checked) }),
          make("span", {}, "Knock-out bonus", make("small", {}, "Land on a rival's seed and it goes back to the start. With this on, your own seed also jumps straight to the finish.")),
        ),
        ),
        make("button", { class: "main", type: "submit" }, resume ? "Start a new game" : "Start playing"),
        resume && make("button", { type: "button", onclick: () => actions.start(resume, savedTally()) }, "Continue last game"),
        make("button", { type: "button", onclick: actions.look }, "Change cloth and seeds"),
      ),
    ),
  );
}

export function gameScreen(root: HTMLElement, actions: Actions) {
  root.dataset.screen = "game";
  const people = make("ul", { class: "people" });
  const said = make("p", { class: "said", role: "status" });
  const dice = make("div", { class: "dice", role: "group", "aria-label": "Choose a die" });
  const rollButton = make("button", { class: "main", type: "button", onclick: actions.roll }, "Roll");
  const list = make("div", { class: "moves" });
  const over = make("div", { class: "over", hidden: true });
  const banner = make("p", { class: "banner", "aria-hidden": "true" });
  const bubble = make("p", { class: "bubble", hidden: true });
  let hush: ReturnType<typeof setTimeout>;
  root.replaceChildren(
    make(
      "header",
      {},
      make("button", { type: "button", onclick: actions.quit }, "Leave"),
      make("div", { class: "tools" }, iconButton("top", "See from above", actions.turnView), iconButton("centre", "Centre the board", actions.centre), soundButton("music", "Music"), soundButton("effects", "Sounds")),
    ),
    people,
    banner,
    bubble,
    make("div", { class: "camera turns" }, iconButton("left", "Turn the board left", () => actions.turn(-Math.PI / 4)), iconButton("right", "Turn the board right", () => actions.turn(Math.PI / 4))),
    make("div", { class: "camera zooms" }, iconButton("plus", "Zoom in", () => actions.zoom(1.4)), iconButton("minus", "Zoom out", () => actions.zoom(1 / 1.4))),
    make("div", { class: "actions" }, said, dice, rollButton, list),
    over,
  );

  const shout = ({ text, big, by }: Shout) => {
    if (big) {
      banner.replaceChildren(make("span", {}, text));
      return;
    }
    const chip = people.children[by!]?.getBoundingClientRect();
    if (!chip) return;
    bubble.textContent = text;
    bubble.hidden = false;
    const half = bubble.offsetWidth / 2;
    bubble.style.left = `${Math.max(12 + half, Math.min(innerWidth - 12 - half, chip.left + chip.width / 2))}px`;
    bubble.style.top = `${chip.bottom + 10}px`;
    clearTimeout(hush);
    hush = setTimeout(() => (bubble.hidden = true), 2400);
  };

  const show = ({ state, moves, die, busy, rolled, said: news, reward }: View) => {
    const player = state.players[state.turn];
    people.replaceChildren(
      ...state.players.map((one, i) =>
        make(
          "li",
          { "aria-current": i === state.turn && state.phase !== "over" ? "true" : undefined },
          make("span", { class: "dots" }, ...one.colours.map((colour) => make("i", { style: `background:${colours[colour].hex}` }))),
          make("span", { class: "name" }, one.name),
          make("span", { class: "count", "aria-label": "seeds home" }, `${homeCount(state, one)}/${one.colours.length * 4}`),
          make("span", { class: "track" }, make("i", { style: `width:${(homeCount(state, one) / (one.colours.length * 4)) * 100}%` })),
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
    rollButton.classList.toggle("ready", mine && state.phase === "roll");
    rollButton.disabled = !(mine && state.phase === "roll");
    list.replaceChildren(
      ...moves.map((move) =>
        make("button", { type: "button", onclick: () => actions.move(move) }, `Move ${colours[move.colour].name} seed ${move.seed + 1}${move.to === home ? " home" : ` ${state.dice[move.die]} steps`}`),
      ),
    );
    root.toggleAttribute("data-over", state.phase === "over");
    over.hidden = state.phase !== "over";
    if (state.phase === "over") {
      const lines: Children = [
        make("h2", {}, player.name === "You" ? "You won!" : `${player.name} won`),
        make("p", {}, `All ${player.colours.length * 4} seeds are home.`),
        reward && make("p", { class: "points" }, `+${reward.points} points`),
        reward && levelBar(loadProfile().points),
        reward && reward.after > reward.before && make("p", { class: "news" }, `You reached level ${reward.after}!`),
        ...(reward?.badges ?? []).map((id) => make("p", { class: "badge" }, make("b", {}, badges[id].name), ` ${badges[id].how}`)),
        reward && reward.unlocked.length > 0 && make("p", { class: "news" }, `Unlocked: ${reward.unlocked.join(", ")}`),
        make("button", { class: "main", type: "button", onclick: () => actions.start(newGame(state.players, state.rules, (state.turn + 1) % state.players.length)) }, "Play again"),
        make("button", { type: "button", onclick: actions.quit }, "Change the game"),
      ];
      over.replaceChildren(...lines.filter((line): line is Node => line instanceof Node));
      actions.fit();
    }
  };
  return { show, shout };
}

export function lookScreen(root: HTMLElement, actions: Actions) {
  const profile = loadProfile();
  const level = levelOf(profile.points);
  const pick = (kind: "cloth" | "finish", label: string, options: { id: string; name: string; level: number; ground?: string }[]) =>
    make(
      "fieldset",
      {},
      make("legend", {}, label),
      make(
        "div",
        { class: "looks" },
        ...options.map((option) =>
          make(
            "label",
            {},
            make("input", { type: "radio", name: kind, value: option.id, checked: profile[kind] === option.id, disabled: option.level > level, onchange: () => {
              profile[kind] = option.id;
              saveProfile(profile);
              effects.tap();
              actions.dress();
            } }),
            make("span", {}, option.ground && make("i", { style: `background:${option.ground}` }), option.name, option.level > level && make("small", {}, `Level ${option.level}`)),
          ),
        ),
      ),
    );
  root.replaceChildren(
    make(
      "section",
      { class: "welcome" },
      make("h1", {}, "Your table"),
      make("p", {}, "Play the computer to earn points and unlock more."),
      make(
        "form",
        {},
        levelBar(profile.points),
        pick("cloth", "Cloth", cloths),
        pick("finish", "Seeds", finishes),
        make("fieldset", {}, make("legend", {}, "Badges"), make("ul", { class: "badges" }, ...Object.entries(badges).map(([id, { name, how }]) => make("li", { "data-earned": String(profile.badges.includes(id)) }, make("b", {}, name), make("small", {}, how))))),
        make("button", { class: "main", type: "button", onclick: actions.quit }, "Done"),
      ),
    ),
  );
}

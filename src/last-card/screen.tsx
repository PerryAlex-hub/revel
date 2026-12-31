"use client";

import { colours } from "../palette.ts";
import { secure } from "../play/loop.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, People } from "../ui/parts.tsx";
import { inks, outlines } from "./art.ts";
import type { Game } from "./game.ts";
import type { Action, Options } from "./online.ts";
import { canPlay, type Card, isMask, names, newGame, numberOf, shapeOf, shapes, type State, type Turn } from "./rules.ts";

const dots = [colours[3], colours[0], colours[1], colours[2]];
const demo: State = {
  players: [0, 1, 2, 3].map((i) => ({ name: String(i), bot: true })),
  hands: [[3, 21, 36, 44, 50], [-1, -1, -1, -1], [-1, -1, -1, -1, -1], [-1, -1, -1]],
  deck: new Array(26).fill(-1),
  pile: [12, 32, 38, 28],
  owed: 0,
  deal: 6,
  turn: 0,
  phase: "play",
};
const say = (card: Card) => (isMask(card) ? "Mask" : `${numberOf(card)} ${shapes[shapeOf(card)!]}${names[numberOf(card)!] ? `, ${names[numberOf(card)!]}` : ""}`);

function Playing({ view: { state, busy, said, covered, card }, game }: PlayingProps<State, Game>) {
  const { players, hands, turn, phase, owed, asked, pile } = state;
  const over = phase === "over";
  const player = players[turn];
  const you = player.name === "You";
  const hand = hands[turn];
  const stuck = !hand.some((held) => canPlay(state, held));
  const prompt = () => {
    if (said) return said;
    if (player.bot) return `${player.name} is thinking`;
    if (covered) return `Pass the screen to ${player.name}`;
    if (busy) return "";
    const who = you ? "" : `${player.name}, `;
    const start = (text: string) => (you ? text[0].toUpperCase() + text.slice(1) : who + text);
    if (owed > 0) return start(stuck ? `pick ${owed} cards` : `play a 2, or pick ${owed}`);
    if (stuck) return start("nothing matches, so pick a card");
    return start(asked === undefined ? "tap a card to play it" : `play a ${shapes[asked]}`);
  };
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => ({ name, score: String(hands[i].length), about: hands[i].length === 1 ? "card" : "cards", done: 0, dots: [dots[i].hex] }))} />
      {!over && (
        <div className="actions">
          <p className="said" role="status">{card === undefined ? prompt() : "Which shape do you want?"}</p>
          {card !== undefined && !busy ? (
            <div className="row shapes">
              {shapes.map((shape, i) => (
                <button key={shape} type="button" aria-label={shape} onClick={() => game?.want(i)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={outlines[i]} fill={inks[i]} /></svg>
                </button>
              ))}
            </div>
          ) : covered && !busy ? (
            <button className="main ready" type="button" onClick={() => game?.peek()}>Look at your cards</button>
          ) : (
            <button className={`main${!busy && stuck ? " ready" : ""}`} type="button" disabled={busy} onClick={() => game?.draw()}>{owed > 0 && !busy ? `Pick ${owed} cards` : "Pick a card"}</button>
          )}
          <div className="moves">
            {!busy && !covered && hand.filter((held) => canPlay(state, held)).map((held) => <button key={held} type="button" onClick={() => game?.use(held)}>Play {say(held)}</button>)}
          </div>
        </div>
      )}
      {!covered && !busy && !player.bot && <p className="unseen">On top: {say(pile.at(-1)!)}. Your cards: {hand.map(say).join("; ")}.</p>}
    </>
  );
}

export const LastCard = createScreen<State, Action, Turn, Options, Game>({
  id: "last-card",
  line: "Match the shape or the number. Empty your hand first.",
  label: "Cards on a table",
  pieces: "Cards",
  seats: [2, 3, 4],
  options: { deal: 6 },
  demo,
  help: (
    <>
      <p>Play a card with the same shape or the same number as the top card. If you can&apos;t, pick one from the pack. The first person with no cards wins.</p>
      <p><b>1, Hold on:</b> play again. <b>2, Pick two:</b> the next person picks two, unless they add another 2. <b>5, Skip:</b> the next person misses a turn. <b>7, General market:</b> everyone else picks one, and you play again.</p>
      <p><b>The mask</b> goes on anything. You choose the next shape.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, options, first, last) => newGame(people, last?.deal ?? options.deal, secure, first),
  Fields: ({ options, change }) => <Choice name="deal" label="Cards each" options={[[4, "4, quick"], [6, "6, classic"]]} value={options.deal} change={(deal) => change({ deal })} />,
  Playing,
  result({ players, turn, hands }) {
    const { name } = players[turn];
    const left = hands.flat().length;
    return { title: name === "You" ? "You won!" : `${name} won`, note: `Everyone else still had ${left} ${left === 1 ? "card" : "cards"}.` };
  },
});

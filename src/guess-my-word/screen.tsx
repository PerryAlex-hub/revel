"use client";

import { useLayoutEffect, useState } from "react";
import { secure } from "../play/loop.ts";
import { winsOf } from "../play/match.ts";
import { createScreen, type PlayingProps } from "../play/screen.tsx";
import { Choice, outOf, People } from "../ui/parts.tsx";
import type { Game } from "./game.ts";
import type { Action, Event } from "./online.ts";
import { alphabet, gap, isWord, type Level, newGame, randomWord, type State } from "./rules.ts";

const rows = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const demo: State = {
  players: [{ name: "You", bot: false }, { name: "Zainab", bot: true }],
  words: ["PIRATE", "ORANGE"],
  seen: ["_I_A__", "_RA__E"],
  tried: ["", ""],
  length: 6,
  starter: 0,
  level: "normal",
  turn: 0,
  phase: "guess",
};

function Playing({ view: { state, busy, said }, game }: PlayingProps<State, Game>) {
  const { players, seen, tried, words, turn, phase, length } = state;
  const [typed, setTyped] = useState("");
  const over = phase === "over";
  const hiding = phase === "hide";
  const [player, other] = [players[turn], players[1 - turn]];
  const you = player.name === "You";
  const front = players.some(({ bot }) => bot) ? players.findIndex(({ bot }) => !bot) : turn;
  const target = tried[1 - front];

  const change = (word: string) => {
    setTyped(word);
    game?.type(word);
  };
  const press = (letter: string) => {
    if (busy) return;
    if (!hiding) {
      if (!target.includes(letter)) game?.act({ kind: "guess", letter });
    } else if (typed.length < length) change(typed + letter);
  };
  const lock = () => {
    if (!isWord(typed, length)) return;
    setTyped("");
    game?.act({ kind: "hide", word: typed });
  };

  useLayoutEffect(() => {
    if (busy) return;
    const type = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const letter = event.key.toUpperCase();
      if (alphabet.includes(letter)) press(letter);
      else if (hiding && event.key === "Backspace") change(typed.slice(0, -1));
      else if (hiding && event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) lock();
    };
    addEventListener("keydown", type);
    return () => removeEventListener("keydown", type);
  });

  const prompt = () => {
    if (busy && said) return said;
    if (player.bot) return hiding ? `${player.name} is choosing a word` : `${player.name} is guessing your word`;
    if (busy) return "";
    if (hiding) return you ? `Hide a ${length}-letter word` : `${player.name}, hide a ${length}-letter word. ${other.name}, look away!`;
    return you ? `Guess a letter in ${other.name}'s word` : `${player.name}, guess a letter in ${other.name}'s word`;
  };
  const read = (word: string) => [...word].map((letter) => (letter === gap ? "blank" : letter)).join(" ");
  return (
    <>
      <People turn={over ? undefined : turn} seats={players.map(({ name }, i) => {
        const found = [...seen[1 - i]].filter((letter) => letter !== gap).length;
        return { name, score: `${found}/${length}`, about: "letters found", done: found / length, won: outOf(winsOf(state)[i], state.target) };
      })} />
      {!over && (
        <div className="actions letters">
          <p className="said" role="status">{prompt()}</p>
          <div className="keyboard" role="group" aria-label="Letters">
            {rows.map((row) => (
              <div key={row}>
                {[...row].map((letter) => {
                  const used = !hiding && target.includes(letter);
                  const right = used && seen[1 - front].includes(letter);
                  return <button key={letter} type="button" data-used={used ? (right ? "right" : "wrong") : undefined} aria-label={used ? `${letter}, ${right ? "in the word" : "not in the word"}` : letter} disabled={busy || used || (hiding && typed.length === length)} onClick={() => press(letter)}>{letter}</button>;
                })}
              </div>
            ))}
          </div>
          {hiding && !player.bot && (
            <div className="row">
              <button type="button" disabled={busy} onClick={() => change(randomWord(length, secure))}>Pick for me</button>
              <button type="button" disabled={busy || !typed} onClick={() => change(typed.slice(0, -1))}>Delete</button>
              <button className="main" type="button" disabled={busy || typed.length !== length} onClick={lock}>Hide it</button>
            </div>
          )}
        </div>
      )}
      <p className="unseen">{hiding ? `Your word: ${typed}` : `${players[1 - front].name}'s word: ${read(seen[1 - front])}. ${words[front] && player.name === "You" ? `Your word, ${words[front]}, shows ${read(seen[front])}.` : ""}`}</p>
    </>
  );
}

export const GuessMyWord = createScreen<State, Action, Event, { length: number; level: Level }, Game>({
  id: "guess-my-word",
  line: "Hide a word. Find theirs, letter by letter.",
  label: "Two racks of letter tiles",
  pieces: "Tiles",
  layout: "letters",
  seats: [2],
  rounds: true,
  options: { length: 5, level: "normal" },
  demo,
  help: (
    <>
      <p>Each player hides a word of the same length. Use a real word, not a name.</p>
      <p>Take turns to guess a letter in the other word. If it&apos;s there, every copy of it turns over and you guess again. If not, your turn ends.</p>
      <p>The first to turn over the whole word wins.</p>
    </>
  ),
  load: () => import("./game.ts").then(({ Game }) => Game),
  begin: (people, options, first, last) => newGame(people, last?.length ?? options.length, secure, last ? 1 - last.starter : first, last?.level ?? options.level),
  Fields: ({ options, change, against }) => (
    <>
      {against === "computer" && <Choice name="level" label="Computer's skill" options={[["easy", "Easy"], ["normal", "Normal"], ["sharp", "Sharp"]]} value={options.level} change={(level) => change({ level })} />}
      <Choice name="length" label="Letters" options={[[5, "5"], [6, "6"], [7, "7"]]} value={options.length} change={(length) => change({ length })} />
    </>
  ),
  Playing,
  result({ players, turn, words }) {
    const [winner, loser] = [players[turn], players[1 - turn]];
    const theirs = winner.name === "You" ? "Your word" : `${winner.name}'s word`;
    return { title: winner.name === "You" ? "You found it!" : `${winner.name} found it`, note: `${loser.name === "You" ? "Your" : `${loser.name}'s`} word was ${words[1 - turn]}. ${theirs} was ${words[turn]}.` };
  },
});

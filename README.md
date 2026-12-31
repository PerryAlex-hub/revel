# Revel

[![CI](https://github.com/PerryAlex-hub/revel/actions/workflows/ci.yml/badge.svg)](https://github.com/PerryAlex-hub/revel/actions/workflows/ci.yml)

**Free 3D games to play in your browser.** No sign-up and nothing to install.

![A Ludo board and a wooden box with number wheels, on an indigo adire cloth](docs/table.jpg)

> Status: early development. Five games work, against the computer, with friends online, or with friends on one screen.

**Play it at [revel.ifechinwokedi.workers.dev](https://revel.ifechinwokedi.workers.dev/).**

| Game | Players | What you do |
|---|---|---|
| Ludo | 1 to 4 | Race your seeds home and send rivals back to the start |
| Dead and Wounded | 1 to 2 | Crack your rival's secret number before they crack yours |
| Four in a row | 1 to 2 | Drop your discs and line up four |
| Snakes and ladders | 1 to 4 | Climb the ladders, dodge the snakes, and get to 100 first |
| Liar's dice | 1 to 4 | Hide your dice, raise the bid, and catch whoever is lying |

## Play without internet

Open Revel once with a connection, and the browser saves every game. After that you can play the computer, or friends on one screen, with no internet at all. Only rooms with friends online need a connection. You can also add Revel to your home screen like an app.

## Play with friends online

Choose **Friends online**, open a room, and send the link or read out the five-letter code. Nobody needs an account.

- Every game can be played online.
- If you lose connection, or close the page by mistake, open the link again to get your seat back.
- If someone leaves, you choose: let the computer play for them, or end the game.
- The server rolls the dice and checks every move. It never sends your secret number to the other player before the game ends, or your dice before somebody calls "Liar!".
- There is no free chat, only a few ready-made phrases. A room is deleted about a day after its last move.

## Ludo

- Play against the computer, or with up to four friends on one screen.
- Turn the board all the way round, zoom in on any square and move across it.
- Earn points, levels and badges against the computer or friends online, and unlock new cloths and seeds.
- Choose one or two dice, and one or two houses each.
- See where each seed will land before you move it.
- Works on phones, tablets and laptops, by touch, mouse or keyboard.
- Your game is saved in your browser, so you can close the page and continue later.

## Dead and Wounded

- Hide a number with no digit repeated, then take turns to guess. **Dead** is a right digit in the right place, and **wounded** is a right digit in the wrong place.
- Play the computer at three levels, or a friend.
- Every guess is written on a slate, and you can cross off digits you have ruled out.

## Four in a row

- Drop discs into a wooden frame that stands on the table.
- The computer has three levels. It looks further ahead on the harder ones.

## Snakes and ladders

- The snakes and ladders stand up from the board, and pieces climb and slide along them.
- Choose whether you must land exactly on 100. A 6 rolls again.

## Liar's dice

- Everyone hides their dice under a cup, then bids on all the dice on the table together.
- Call "Liar!" and every cup is lifted. Whoever was wrong loses a die.
- Choose three or five dice each, and whether 1s count as any number.
- On one screen, the dice stay covered until you pass the phone on.

## Run it

You need [Node 22.18 or newer](https://nodejs.org).

```sh
git clone https://github.com/PerryAlex-hub/revel
cd revel
npm install
npm run dev
```

Open `http://localhost:3000`. The offline games work straight away.

To try online play too, run the finished site and the rooms together:

```sh
npm run build
npm start
```

Then open `http://localhost:8787` in two windows. To work on the pages at the same time, keep `npm start` running and use `NEXT_PUBLIC_ROOMS=http://localhost:8787 npm run dev`.

## Put it online

The site and the online rooms run together on [Cloudflare Workers](https://developers.cloudflare.com/workers/), on its free plan.

1. In the Cloudflare dashboard, open **Workers & Pages**, create an application, and import this repository.
2. Set the build command to `npm run build` and the deploy command to `npx wrangler deploy`.
3. Deploy. Every push to `main` then goes live by itself.

Or run `npx wrangler login` once, then `npm run deploy`, from your own computer.

The free plan has daily limits. If they run out, rooms stop opening until the next day, and the offline games keep working.

## How it works

| Folder | What it does |
|---|---|
| `src/app` | The pages, made with Next.js |
| `src/ludo/rules.ts` | The rules, with no graphics, so the browser and the server share them |
| `src/ludo/bot.ts` | The computer player |
| `src/ludo/table.ts` | The board and seeds in 3D |
| `src/dead-and-wounded`, `src/four-in-a-row`, `src/snakes-and-ladders`, `src/liars-dice` | The same parts for each of the other games |
| `src/games.ts` | The list of games, which the homepage and the server both read |
| `src/play` | The start screen and turn loop that the newer games share |
| `src/online` | Rooms, messages and the connection for online play |
| `server/worker.ts` | The server: it keeps each room and passes moves along |
| `src/stage` | The camera, light, dice and textures that every game will share |
| `src/audio` | The sound effects and a song for each game, made by code |
| `scripts` | Makes the file that saves the site for playing offline |
| `src/profile.ts` | Points, levels, badges and unlocks |
| `src/ui` | The React parts that every game shares: menus, buttons and the 3D room |

- **The dice are fair.** Secure random numbers pick the result first. Then a physics engine throws the dice, and each one is turned so that the picked number lands on top.
- **The games use no image or music files.** The wood, cloth and board are drawn in code, and the music is played by code too. The pictures on the homepage were taken from the games.
- **The menu comes first.** Every page is built in advance, so the menu appears before the 3D has loaded.
- **It rests when nothing moves.** A new picture is drawn only when something changes, which saves battery.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).

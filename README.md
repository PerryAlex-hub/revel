# Revel

[![CI](https://github.com/PerryAlex-hub/revel/actions/workflows/ci.yml/badge.svg)](https://github.com/PerryAlex-hub/revel/actions/workflows/ci.yml)

**Free 3D games to play in your browser.** No sign-up and nothing to install.

![A Ludo board and a wooden box with number wheels, on an indigo adire cloth](docs/table.jpg)

> Status: early development. Two games work, against the computer, with friends online, or with friends on one screen.

## Play with friends online

Choose **Friends online**, open a room, and send the link or read out the five-letter code. Nobody needs an account.

- Two to four people can play Ludo, and two can play Dead and Wounded.
- If you lose connection, or close the page by mistake, open the link again to get your seat back.
- If someone leaves or takes too long, the computer can play for them until they return.
- The server rolls the dice and checks every move. It never sends your secret number to the other player before the game ends.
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
| `src/dead-and-wounded` | The same parts for Dead and Wounded: rules, computer player and 3D |
| `src/online` | Rooms, messages and the connection for online play |
| `server/worker.ts` | The server: it keeps each room and passes moves along |
| `src/stage` | The camera, light, dice and textures that every game will share |
| `src/audio` | The music and sound effects, made by code |
| `src/profile.ts` | Points, levels, badges and unlocks |
| `src/ui` | The React parts that every game shares: menus, buttons and the 3D room |

- **The dice are fair.** Secure random numbers pick the result first. Then a physics engine throws the dice, and each one is turned so that the picked number lands on top.
- **The games use no image or music files.** The wood, cloth and board are drawn in code, and the music is played by code too. The pictures on the homepage were taken from the games.
- **The menu comes first.** Every page is built in advance, so the menu appears before the 3D has loaded.
- **It rests when nothing moves.** A new picture is drawn only when something changes, which saves battery.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).

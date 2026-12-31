# Revel

[![CI](https://github.com/PerryAlex-hub/revel/actions/workflows/ci.yml/badge.svg)](https://github.com/PerryAlex-hub/revel/actions/workflows/ci.yml)

**Free 3D games to play in your browser.** No sign-up and nothing to install.

![A Ludo board and a wooden box with number wheels, on an indigo adire cloth](docs/table.jpg)

> Status: early development. Two games work, against the computer or on one screen with friends. Playing online with friends comes next.

## Ludo

- Play against the computer, or with up to four friends on one screen.
- Turn the board all the way round, zoom in on any square and move across it.
- Earn points, levels and badges against the computer, and unlock new cloths and seeds.
- Choose one or two dice, and one or two houses each.
- See where each seed will land before you move it.
- Works on phones, tablets and laptops, by touch, mouse or keyboard.
- Your game is saved in your browser, so you can close the page and continue later.

## Dead and Wounded

- Hide a number with no digit repeated, then take turns to guess. **Dead** is a right digit in the right place, and **wounded** is a right digit in the wrong place.
- Play the computer at three levels, or a friend on one screen.
- Every guess is written on a slate, and you can cross off digits you have ruled out.

## Run it

You need [Node 22.18 or newer](https://nodejs.org).

```sh
git clone https://github.com/PerryAlex-hub/revel
cd revel
npm install
npm run dev
```

Open `http://localhost:3000`. `npm run build` writes the finished site to `out`, as plain files that any static host can serve.

## Put it online

Import the repository on [Vercel](https://vercel.com/new) and deploy. There is nothing to configure, and every push to `main` goes live by itself.

## How it works

| Folder | What it does |
|---|---|
| `src/app` | The pages, made with Next.js |
| `src/ludo/rules.ts` | The rules, with no graphics, so they can be tested and later shared with a server |
| `src/ludo/bot.ts` | The computer player |
| `src/ludo/table.ts` | The board and seeds in 3D |
| `src/dead-and-wounded` | The same parts for Dead and Wounded: rules, computer player and 3D |
| `src/stage` | The camera, light, dice and textures that every game will share |
| `src/audio` | The music and sound effects, made by code |
| `src/profile.ts` | Points, levels, badges and unlocks |
| `src/ui` | The React parts that every game shares: menus, buttons and the 3D room |

- **The dice are fair.** The browser's secure random numbers pick the result first. Then a physics engine throws the dice, and each one is turned so that the picked number lands on top.
- **The games use no image or music files.** The wood, cloth and board are drawn in code, and the music is played by code too. The pictures on the homepage were taken from the games.
- **The menu comes first.** Every page is built in advance, so the menu appears before the 3D has loaded.
- **It rests when nothing moves.** A new picture is drawn only when something changes, which saves battery.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).

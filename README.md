# Compound

**Free 3D games to play in your browser.** No sign-up and nothing to install.

![A Ludo board on an indigo adire cloth, with two dice in a wooden tray](docs/ludo.jpg)

> Status: early development. Ludo works on one screen. Playing online with friends comes next.

## Ludo

- Play against the computer, or with up to four friends on one screen.
- Choose one or two dice, one or two houses each, and whether a capture sends your seed straight home.
- Works on phones, tablets and laptops, by touch, mouse or keyboard.
- Your game is saved in your browser, so you can close the page and continue later.

## Run it

You need [Node 22.18 or newer](https://nodejs.org).

```sh
git clone https://github.com/PerryAlex-hub/compound
cd compound
npm install
npm run dev
```

## How it works

| Folder | What it does |
|---|---|
| `src/ludo/rules.ts` | The rules, with no graphics, so they can be tested and later shared with a server |
| `src/ludo/bot.ts` | The computer player |
| `src/ludo/table.ts` | The board and seeds in 3D |
| `src/stage` | The camera, light, dice and textures that every game will share |
| `src/ui` | Menus, buttons and sound |

- **The dice are fair.** The browser's secure random numbers pick the result first. Then a physics engine throws the dice, and each one is turned so that the picked number lands on top.
- **There are no image downloads.** The wood, cloth and board are drawn in code when the page opens.
- **It rests when nothing moves.** A new picture is drawn only when something changes, which saves battery.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).

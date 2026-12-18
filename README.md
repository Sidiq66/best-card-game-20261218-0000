# Lanterns of the Ninth Tide

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Sidiq66/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Sidiq66/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

An original **open-hand card duel** for the desktop browser. The harbour lanterns light
**both** hands — yours and Warden Sella's — so there are no hidden cards and no bluffing.
She reads your hand too: she holds removal for your biggest threat, hides behind Guards,
trades up, and goes for the throat when lethal is on the table. Out-read her.

![The table, mid-duel](screenshots/2-table.jpg)

## How to play

- You and Sella start at **24 life** (Storm Tide: she starts at 28 with an extra card).
  First hero to 0 life loses.
- **Tide** is your energy: it grows by 1 each round (max 8) and refills at the start of
  your turn. The blue drop on a card is its cost.
- **Play** creatures (max 5 on your side) and spells by clicking a glowing card in your
  hand, or pressing **1–7**. Targeted spells then ask you to click a target.
- **Attack** by clicking one of your ready creatures (green glow), then an enemy creature
  or Sella herself. Defenders fight back with their attack value.
- Draw a card each round; hands cap at 7. An empty deck bites — fatigue grows every draw.

## Keywords

| Keyword | Meaning |
| --- | --- |
| **Guard** | Enemies must attack this creature first. |
| **Swift** | May attack the turn it is played (others wait a round). |
| **Leech** | Heals its hero for the damage it deals. |
| **Spark N** | Deals N damage to the enemy hero when played. |
| **Mend N** | Heals its hero N when played. |
| **Draw** | Draw a card when played. |

Suits are Ember ◆, Tide ●, Thorn ♣ and Star ★. The 30-card recipe mixes cheap early
creatures, six spells (Harbour Bolt, Ninth Wave, Lantern Feast, Chart Gust, Ember Forge,
Stillwater) and finishers like the Lantern Whale, Tide Dragon and Old Kraken.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Play cards, choose attackers and targets, buttons |
| `1`–`7` | Play the card in that hand slot |
| `E` / `Space` | End turn |
| `Esc` | Cancel selection / close help |
| `H` | Help overlay |
| `M` | Mute / unmute |
| `Enter` | Start duel / rematch |
| `R` | Rematch after the duel |

## Run it

Static files, no build step, no network requests, no external assets — cards are DOM/CSS,
sound is procedural WebAudio.

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in a desktop browser. Screenshot scenes:
`game/index.html?shot=title|table|win|loss`.

Hand-in program (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html`, `game/src/style.css`, `game/src/main.js` — the whole game.
- `screenshots/` — title, mid-duel table (both hands lit), victory, defeat.
- `main.ts` — deterministic hand-in program; `vendor/makefun-game.ts` is the kit library,
  copied unchanged. `serve.ts` is the kit's local static server.

MIT licensed. All names, cards, art direction and sounds are original.

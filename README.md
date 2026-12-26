# Wraeclast Spire

A single-player deckbuilder that crosses Slay the Spire 2's turn structure with Path of Exile 2's buildcraft: Support Gems socketed into cards, an 84-node passive tree with Weapon Sets, crafting orbs, Spirit reservations, and Waystone Tiers that escalate after each victory. It runs entirely in the browser. All art, animation and sound are generated in code, and nothing is downloaded at runtime.

## Run it

```bash
npm install
npm run dev        # development server
npm run build      # self-contained production build in dist/
npm run preview    # serve dist/
```

`dist/` uses relative paths, so any static host or subfolder works. Open it through a web server, because browsers block module scripts on `file://`.

## Checks

| Command | What it proves |
| --- | --- |
| `npm run typecheck` | TypeScript strict, no errors |
| `npm run lint` | ESLint; `any` is an error |
| `npm test` | Rules, content, saves, plus random legal play for each class |
| `npm run sim` | 1,000 bot runs; exits 1 if a balance or stability gate fails |
| `npm run smoke` | Plays one whole winning run through the built UI in headless Chromium |

`npm run smoke` needs Playwright, which is not a project dependency: `npm i -g playwright`, then `NODE_PATH=$(npm root -g) npm run smoke`. It finds a seed the bot wins headlessly, replays that run with real clicks and keys, and compares the page's save with the headless engine after every action.

Useful simulator flags: `--runs 300` for a quick sample, `--offset 5001` for a different set of seeds, `--verbose` for causes of death.

## Controls

`1`-`9` select or play a card, `E` end turn, `R` Dodge Roll, `Tab` swap Weapon Set, `Q` / `W` flasks, `T` passive tree, `G` gem and crafting bench, `D` deck, `Esc` close or open Settings. Cards can also be dragged onto a target. Settings holds volume, game speed, and save export and import.

## How it is built

- `src/engine/` is pure TypeScript with no DOM. `stepRun(state, action, meta)` returns the next state and a list of visual events. An illegal action returns the same state object.
- Randomness comes from seeded streams stored in the save, so a seed and a list of actions always replay identically.
- Card previews, enemy intents and combat share one damage pipeline, so the numbers on screen are the numbers dealt.
- `src/content/` holds the game data, validated by Zod in development and in tests.
- `src/ui/store.ts` saves after every action, then plays the events back so the screen trails the real state during animation.

## Interpretation notes

Where the specification left room, this is what the game does.

**Progression**
- Tier 0 is always played without an Ascendancy. From Tier 1 a run uses every point that class has earned (2, 4, 6 and 8 points for clearing Tiers 0, 2, 5 and 9). Selection unlocks for all classes after any Tier 0 clear; points belong to each class.
- Tier values given as ranges are interpolated evenly.
- The Act 3 boss ends the run as a victory at once and pays out. Endless Waves continue from there in sets of three fights, paid as they are cleared.
- Starting a new run ends a saved one and still pays the Atlas Shards it earned.
- Fifteen Unique items: 5 from the first run, 5 with each of the first two Expanded Pools. Each pool also adds 2 advanced Support Gems; the third doubles the Unique chance.

**Build**
- One Weapon Set point holds one Set I node and one Set II node, up to 8 in each.
- Gems, Spirit Skills and passives can be edited any time outside combat. Orbs work only at Campfires, where the first craft commits the fire.
- Refunds: 3 per Campfire, plus 2 free per Act with Respec Wells.
- A fight offers one card *or* one gem. Treasure offers a Unique *or* a Blessing. Replaced gear is salvaged for 12 Gold.

**Combat**
- Chaos hits bypass your Guard unless Turtle Charm is allocated. Damage over time ignores Guard and Armor.
- Flat Buildup is halved against Bosses. Sly cards deal 30% More as your first card of the turn.
- An unblocked Slam costs you 1 Energy next turn. Damage you deal to yourself cannot kill you.
- Companions are hit only by Slams, unless Meat Shield or the Hellhound intercepts.
- Doom executes at the end of your turn, once it is at least the enemy's HP, Guard and Energy Shield.

**Balance**
- Class, Ascendancy and Tier values follow the specification. Difficulty is tuned only through per-Act enemy multipliers (`DIALS` in `src/content/enemies.ts`), chosen on three separate sets of 1,000 seeds rather than only the one `npm run sim` checks.
- The simulator measures a simple greedy bot. Its Tier 8 clear rate is close to zero, so high tiers are untested for fairness against a skilled player.

`typescript-eslint` and `@types/node` were added as development dependencies beyond the specified stack.

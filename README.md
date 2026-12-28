# Hamza Wars

**Play it: https://hamzawars.pages.dev** (TV screen: https://hamzawars.pages.dev/tv)

![A battle in Neon Alley](public/img/battle.jpg)

A cyberpunk bunker war for up to 20 players, in the spirit of the old StarCraft bunker maps. Play it three ways:

- **Play solo** against the computer
- **Play with friends**, each on their own phone. One phone starts the game and sends a link. No TV needed
- **Host on a TV**: the TV is the battlefield and every phone is a commander

- 25 races, each with its own bunker, power, ten levels of unit and three heroes to choose from (250 units, 75 heroes, 75 different abilities)
- Two game modes. **Classic** gets straight into battle. **Expedition** has huge maps, fog of war, and creep camps to hunt for experience
- Heroes earn their own levels, ten of them, by being where the fighting is
- In teams, a Help button calls everyone, computer team mates included. When a bunker falls, its troops join the team, the hero fights on, and holding the ruins for 20 seconds brings it back once
- Chat in the lobby, in battle and on the results screen, to everyone or to your team only
- **How to play**: a practice battle that teaches by doing, a tour of the menu, and a guide to look things up in. In the lobby, the battle menu and on the front page
- 18 maps that grow with the number of bunkers, with a big open arena in the middle of each
- Box-select squads, send them anywhere, or hit **MASS** and throw everything at one bunker
- Pick one of three upgrade cards at every level (25 cards, a different army every match)
- A boss wakes up in the middle and fights for whoever lands the last hit
- Lose your bunker and you haunt the match: meteors, blessings, and a bet on who wins
- Payback for whoever knocked you out last time, a crown for the last winner, and an award for everyone
- Mastery for each race, which unlocks skins, hero glows and death effects
- A daily battle, the same for everyone, with a leaderboard
- Fusion rounds, bounties, a core worth holding, trains, folding bridges, acid and meteors
- Last bunker standing or King of the Core, free for all, in teams from 1v1 to 10v10, or everyone against the computer

## Controls

| | Phone | Computer |
| --- | --- | --- |
| Select | Drag a box, or tap a unit (twice for all of that type) | Drag a box |
| Send | Tap anywhere. Units fight whatever they meet on the way | Right-click |
| Run instead of fight | Fight / Run button | R |
| Everyone at once | MASS, then tap anywhere on the map | M |
| Power | The round button | Q |
| Hero | Hero to select them, the gold button for their ability | H, F |
| Load or unload a garrison bunker | Load | E |
| Look around | Two fingers, the Pan button, or drag on the little map | Scroll, arrow keys, Space for home |

TV keys: `F` full screen, `M` music, `Enter` start.

## Run it at home

Needs [Node.js](https://nodejs.org) 22 or newer. Everyone must be on the same Wi-Fi.

    npm install
    npm run party

Open the address it prints on the TV.

## Deploy (Cloudflare free plan)

The game is a Worker, and `pages/` is a tiny Pages project that gives it the `hamzawars.pages.dev` address.
Both are connected to this repo, so **`git push` to `main` deploys**. To deploy by hand:

    npm install
    npx wrangler login
    npm run deploy                        # the game
    npx wrangler pages deploy --cwd pages # only if pages/ changed

First-time setup in the Cloudflare dashboard, under Workers & Pages:

1. Create a **Worker** from this repo, named `hamza-wars`. Deploy command `npx wrangler deploy`, build command `npm run build`.
2. Then create a **Pages** project from this repo, named `hamzawars`. Root directory `pages`, output directory `public`, no build command.

Phones that installed the app update themselves: `npm run build` stamps a version from the files, and the app checks it whenever it
starts or comes back online. It never interrupts a battle.

## Where things are

| File | What's in it |
| --- | --- |
| `src/races.js` | Every race, unit, trait and power description. Start here to add one |
| `src/sim.js` | The battle: movement, combat, powers, computer players |
| `src/maps.js` | The map generator |
| `src/models.js` | Every unit and bunker model, built from simple shapes |
| `src/view.js`, `src/stage.js` | The 3D renderer, animation and effects. `stage.js` has the boss and what only some maps need |
| `src/extras.js` | Upgrade cards, awards, bosses, mastery ranks and looks, and the daily battle |
| `src/host.js` | Lobby and match flow, for the TV and for a phone that hosts |
| `src/tv.js`, `src/play.js`, `src/home.js` | The three screens |
| `src/update.js`, `scripts/build.mjs` | Version stamp and self-updating |
| `src/learn.js` | How to play: the guide, the menu tour and the practice battle's captions |
| `src/audio.js` | Music, and playing the recorded sounds |
| `public/snd` | One sound pack per race: voices, weapons, deaths and power |
| `tools/cast.py`, `tools/make_sounds.py` | Who voices each unit, what they say, and how every sound is made |
| `worker/index.js` | Passes messages between the players, and keeps the daily leaderboard |
| `test/sim.mjs` | `npm test` plays full matches between computer players |

The TV runs the whole battle and the server only passes messages, so it fits easily in the free plan. TV browsers can be slow: the
game lowers its own detail to keep up, and a laptop on HDMI looks best.

Voices were made with the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) speech model (Apache 2.0), with each unit's voice blended from two of its
actors. Weapons, creatures and explosions are synthesised from scratch by `tools/make_sounds.py`.

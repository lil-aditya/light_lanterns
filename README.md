# Trodden

A daily path puzzle for Reddit, built on Devvit Web.

Every day a new meadow grows. Drag one unbroken trail from the gate to the arch, lighting every lantern on the way, in as few steps as you can. Each board has a **par**: the shortest possible walk, computed exactly. When you finish, the meadow fills with the glowing **desire paths** of everyone who walked it before you.

## How to play

- Drag from the gate (or tap the next tile) to walk. Drag back along your trail to rewind.
- Your trail can't cross itself.
- Light every lantern, then reach the arch.
- Terrain gets richer as the week goes on:

| Day | Name | What's new |
| --- | --- | --- |
| Mon | Stroll | 3 lanterns, rocks and trees |
| Tue | Amble | Mud: each mud tile costs 3 steps |
| Wed | Ramble | A river: cross on bridges, end to end, no turning |
| Thu | Hike | 5 lanterns, mud and river together |
| Fri | Trek | Stiles: one-way, straight through |
| Sat | Scramble | 6 lanterns, everything |
| Sun | Expedition | The biggest walk of the week |

Only your first finish counts. You can step back and look for a shorter way before you finish.

## Reddit features used

- **Daily posts:** a scheduler job posts each day's meadow at 00:01 UTC. Installing the app posts today's meadow straight away, and moderators get a subreddit menu item to post it by hand.
- **Community reveal:** finished walkers see every other player's trail layered on the board, a score histogram, how many people walked their exact route, and today's top walkers with their avatars.
- **Streaks:** tracked per user. Only today's meadow keeps a streak alive. Older posts stay playable as an archive.
- **Score comments**, following Reddit's rules: the player taps *Comment my result* to post it themselves. Score-only replies go under one pinned "trail log" comment; adding a note makes it a top-level comment. The comment never shows the route.
- **Join the subreddit:** a separate, optional button.
- **Logged-out players can play.** A walk made before logging in is credited to the account afterwards.
- **Feed card:** the inline card shows a preview of today's board and live counts. It has no scroll traps; drag input is only used in the expanded game view.

## Develop

Needs Node 22.12 or newer.

```bash
npm install
npm run preview      # local preview with a mock Reddit, at http://localhost:5199/splash.html
npm run test:unit    # rules, generator and server logic
npm run test:types && npm run lint
```

Preview query options (on `splash.html` or `game.html`):

- `?date=2026-12-10` shows another day's meadow.
- `&crowd=40` simulates 40 earlier walkers.
- `&finish=par` jumps straight to the results.
- `&anon` plays as a logged-out visitor.

Run it on Reddit:

```bash
npx devvit login
npm run dev          # devvit playtest: installs to your test subreddit, live reloads
npm run deploy       # type-check, lint, then devvit upload (does not publish)
```

After installing, use the subreddit's mod menu item **Post today's Trodden meadow** if no post appeared.

If `devvit upload` says the name `trodden-trails` is taken, change `name` in both `devvit.json` and `package.json`.

## How it works

- `src/shared/puzzle.ts`: board model, move rules, the seeded daily generator, and an exact solver. Dijkstra searches over (cell, lanterns lit, entry direction). The generator keeps a board only if the shortest walk the solver finds never revisits a tile; that guarantees the par is the true optimum for the no-crossing rule. Quality filters, which tighten through the week, reject boards where walking to the nearest lantern first already gives par, or where mud and stiles never change the best route.
- `src/server/core/game.ts`: walk validation and storage, crowd stats, streaks, the leaderboard, and guest-walk adoption. It is written against a small Redis interface, so tests and the local preview run the same code on an in-memory store.
- `src/server/routes/`: `/api/*` endpoints for the game, plus the scheduler, trigger and menu handlers.
- `src/client/`: React and SVG. `splash.tsx` is the inline feed card; `game.tsx` is the expanded game and results view.
- `tools/preview/`: the local preview server, a mock Devvit client, and a crowd simulator. Not shipped.

The server re-checks every submitted walk, so a forged path can't post a score below par.

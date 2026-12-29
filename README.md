# Winquest

A responsive, dark game-night challenge board for two teams. Create 24 challenges, share an eight-character room code, and compete for 80 points.

## Play rules

- The board is a shared pool of 24 tiles. Revealing a tile claims it exclusively for that team.
- Each team can have one active challenge. Any teammate can mark it complete, then reveal another.
- Four tiles award 1 point, sixteen award 3, and four award 7. The creator assigns each tile's category and writes its game and completion rule before publishing.
- The game ends when all 24 tiles are completed. Highest score wins; equal scores are a tie.
- Completion is on the honor system. Teams cannot change after joining. The creator knows the tile contents; players receive hidden contents only after a reveal.

## Host on Vercel

1. Put this entire `winquest` directory in a Git repository and import it into Vercel. If importing a parent repository, set the Root Directory to the folder containing this README and package.json.
2. Select the **Vite** framework preset. Build command: `npm run build`. Output directory: `dist`. The `api/room.js` file deploys as a Vercel Function alongside the frontend.
3. From your Vercel project's Storage / Marketplace section, connect a **Neon Postgres** database. Ensure the connection is available under the server-only environment variable `DATABASE_URL` for your deployment environment. Never prefix this variable with `VITE_`.
4. Deploy or redeploy after connecting storage. The API creates its `winquest_rooms` table on its first request; the database role needs table creation privileges. No manual seed is required.
5. Open the deployed URL, click **Create a challenge**, edit all tiles, enter your name and choose a team, then create the room. Share the generated room link/code. Friends choose **Join with code**, enter their name, and choose a side. Team 1 and Team 2 follow the order of the team names entered by the creator.

Vercel documentation: https://vercel.com/docs/frameworks/frontend/vite

Neon integration: https://vercel.com/marketplace/neon/neon

Driver documentation: https://neon.com/docs/serverless/serverless-driver

## Local development

Requires Node.js 22+ and npm.

```sh
npm ci
npm test
npm run build
```

For UI-only development, `npm run dev` serves the frontend. **Explore demo** runs an isolated, in-memory board; it does not persist or connect to other devices. It includes a simulated opposing team, which does not make moves automatically. Refreshing discards demo changes.

For full multiplayer locally, authenticate with the Vercel CLI, link the project with `vercel link`, pull the database environment with `vercel env pull .env.local`, then run `vercel dev`. A bare Vite dev server does not run Vercel Functions.

## Implementation and limits

- React + Vite frontend, Vercel Node Function, Neon Postgres HTTP driver.
- Rooms refresh every three seconds. Room updates use optimistic database version checks, so simultaneous claims cannot overwrite each other. Failed races are retried against the latest state.
- Session credentials use random 256-bit bearer tokens; only hashes are stored in the database. The browser remembers its room credential in local storage. Do not share that credential. Leaving clears this browser's saved credential; rejoining creates a new player entry.
- Unrevealed contents and points are removed by the API, rather than merely hidden with CSS. The shared room code admits new players; use this for trusted friend groups. Room membership is capped at 100 entries. There is no account recovery, automatic room expiry, moderation, or built-in abuse rate limiting.
- Published boards are immutable. Changes should be made in the creator before publishing; start a new room for different rules.
- Database persistence requires the external Neon setup above. No database or live deployment is bundled with this source.
- Fonts use Google Fonts with system fallbacks. No game assets or copyrighted music are included.

The tests cover scoring distribution, hidden-data redaction, exclusive claiming, one active tile per team, team authorization, repeat completion, and finishing the full board.

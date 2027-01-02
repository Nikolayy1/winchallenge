# Win Challenge
Plain HTML, CSS and JavaScript. Open index.html to play on one device. The browser saves one board locally. Switch teams before picking or completing tiles.

For GitHub Pages select Settings → Pages → GitHub Actions. Run Deploy to GitHub Pages on main.

For online rooms create a Supabase project and run supabase/setup.sql in SQL Editor. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY as repository variables under Settings → Secrets and variables → Actions → Variables. Use only a public publishable key. Run the workflow again. Share the generated invite and tell friends which team number to choose.

For existing online rooms, rerun supabase/setup.sql in Supabase SQL Editor to enable game names, timers and skips. Earlier attempts without a recorded start show a dash. Skips close tiles permanently for zero points.

Descriptions are optional. Each tile accepts a nonnegative whole number of points. Rerun supabase/setup.sql for online rooms to accept custom scoring.

## Two boards

Run the latest supabase/setup.sql in SQL Editor before playing online. Refresh all browsers. The migration keeps existing tiles and order. Only new games have a shuffled order and optional team board.

Import example.csv or example.json in New challenge. Use Name, optional Description and Points. The first 24 rows populate regular challenges. An additional 0–12 rows set the team board size. Import a shorter team list separately using Import team challenges. Review all fields before starting.

Each team can play one regular tile. Skips earn zero and remain available until won. Every retry starts another timed attempt. A team match pauses both regular timers until either team records the winner. The last completion or skip can be undone before the next game action. This restores the original running timer. Joins and departures do not affect undo. Winning all tiles across both boards ends the game.

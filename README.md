# Win Challenge
Plain HTML, CSS and JavaScript. Open index.html to play on one device. The browser saves one board locally. Switch teams before picking or completing tiles.

For GitHub Pages select Settings → Pages → GitHub Actions. Run Deploy to GitHub Pages on main.

For online rooms create a Supabase project and run supabase/setup.sql in SQL Editor. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY as repository variables under Settings → Secrets and variables → Actions → Variables. Use only a public publishable key. Run the workflow again. Share the generated invite and tell friends which team number to choose.

For existing online rooms, rerun supabase/setup.sql in Supabase SQL Editor to enable game names, timers and skips. Earlier attempts without a recorded start show a dash. Skips close tiles permanently for zero points.

Descriptions are optional. Each tile accepts a nonnegative whole number of points. Rerun supabase/setup.sql for online rooms to accept custom scoring.

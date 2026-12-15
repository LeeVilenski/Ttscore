# Lunchtime TT

Score tracker for lunchtime table tennis. Next.js on Vercel, results stored as one JSON file in a private Vercel Blob store.

- **Adding a result:** tap who played, type the final score (e.g. 5–4), Save. 2 players → Singles; 3 → 3-way; 4 → Doubles (or Singles); Custom for anything else. Optional bagel (11–0) counts.
- **Table:** Week / Month / Season / All time with ‹ › to step back. League, Head-to-head and Doubles pairs as tabs. Tap a player for their page, or a head-to-head score for that rivalry.
- **Stats:** all-time totals and who's top this week, this month and all time, then a page each for win % over time, matches played, player of the week/month and records (weekly or monthly).
- **Players:** everyone's win %, record, form and weeks topped. Each player's page opens on all time and can switch to a season, month or week: headline numbers, singles/doubles split, win % trend, record against each opponent (tap through to the rivalry page), doubles partners and recent matches.
- **History:** results grouped by week, filterable by player. Tap a week to open its table. Each result has **Change date** (to move it to another day) and **Delete**.
- Guests are kept off the tables and charts unless "Include guests" is ticked.

## Env vars
- `BLOB_READ_WRITE_TOKEN` (added by connecting the Blob store)

Without the token (local dev) results are kept in `.data.json`.

Live at https://ttscore-lunch.vercel.app

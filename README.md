# Lunchtime TT

Score tracker for lunchtime table tennis. Next.js on Vercel, results stored as one JSON file in a private Vercel Blob store.

- **Formats:** Singles (best of 9), 3-way (9 games, 3 v each opponent), Doubles (9 games, partners rotate), Custom (pick sides game by game, mix singles and doubles).
- **Per game:** who won, and whether it was a bagel (11–0).
- **Stats:** season or all-time table (all/singles/doubles), bagels given/taken, sessions won, singles head-to-head, doubles partnerships. Guests are kept off the tables unless "Include guests" is ticked.

## Env vars
- `BLOB_READ_WRITE_TOKEN` (added by connecting the Blob store)
- `ADMIN_PIN` (group PIN required to log or delete results)

Live at https://ttscore-lunch.vercel.app

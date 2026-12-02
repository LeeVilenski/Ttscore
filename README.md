# Lunchtime TT

Score tracker for lunchtime table tennis. Next.js on Vercel, results stored as one JSON file in a private Vercel Blob store.

- **Adding a result:** tap who played, type the final score (e.g. 5–4), Save. 2 players → Singles; 3 → 3-way; 4 → Doubles (or Singles); Custom for anything else. Optional bagel (11–0) counts.
- **Stats:** season or all-time table (all/singles/doubles), bagels given/taken, singles head-to-head, doubles partnerships. Guests are kept off the tables unless "Include guests" is ticked.

## Env vars
- `BLOB_READ_WRITE_TOKEN` (added by connecting the Blob store)

Without the token (local dev) results are kept in `.data.json`.

Live at https://ttscore-lunch.vercel.app

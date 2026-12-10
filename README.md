# MLRNOTES

Minimalist session notes directory for **Ministers' Leadership Retreat (MLR) 2026 — IF MY PEOPLE…**.

## Structure
- `index.html`, `styles.css`, `app.js` — Zero-dependency static directory & study-notes reader (light/dark mode, search, day & handler filters, clickable YouTube timestamps, print/PDF support).
- `data/index.json` — Directory manifest of all sessions.
- `data/sessions/<slug>.json` — Full structured notes for each session.
- `scripts/fetch_transcript.py` — Extracts any exact timeframe slice from a YouTube livestream replay.

## Adding a New Session
1. Add `data/sessions/<slug>.json` with the session metadata, handler name, structured sections, Scriptures table, and reflection points.
2. Add its summary entry to `data/index.json`.
3. `git push origin main` — Vercel automatically deploys the update.

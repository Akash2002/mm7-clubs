# MM7 Games — Pro Clubs stats

A stats site for the EA SPORTS FC 27 Pro Clubs team MM7 Games: club overview, a player-by-stat matrix, player pages and match pages.

- `collector/collect.mjs` polls EA's undocumented Pro Clubs service, saves each match's raw response once under `data/matches/`, and compiles everything into `public/data/db.json`.
- `src/` is the site (React + Vite). `src/stats.ts` is the catalogue of every stat shown.
- `.github/workflows/update.yml` runs the collector and redeploys the site when there is new data. GitHub fires its schedule far less often than the cron asks (about once every 16 hours on this account), so something else has to trigger it too: `gh workflow run update.yml -R Akash2002/mm7-clubs` every 20 minutes from any machine that is signed in to `gh`.

EA serves only a club's last 10 matches, so the saved history starts on 8 Dec 2026.

```
npm install
npm run collect   # fetch new matches and rebuild db.json
npm run dev       # run the site locally
```

Event stats use the community's decoding of EA's event codes: https://github.com/Interactive-63/eafc-pro-clubs-api-research. Not affiliated with EA. Fonts: Archivo and Martian Mono (SIL Open Font License).

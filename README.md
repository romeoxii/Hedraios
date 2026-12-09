# Hedraios

Daily documentation + faith tracking. A minimal, calm, offline-first PWA:
multiple journal entries per day (body + mood + tags), a prayer tracker
(active/answered), and a scripture reading log — all synced to a self-hosted
Laravel API.

## Stack

- Vite + React 19 + TypeScript
- Tailwind CSS v4, Framer Motion, date-fns
- Dexie (IndexedDB, offline-first source of truth) + Laravel API (auth + sync)
- Laravel + Sanctum on PostgreSQL, Backblaze B2 for images, Resend for email
- vite-plugin-pwa (installable, offline shell), Oxlint

## Getting started

Prerequisites: Node 20+, Bun (or npm), plus PHP 8.3+ and Composer for the API.

```bash
bun install        # or npm install
```

Create a `.env` file for the frontend (never committed — see `.gitignore`):

```bash
VITE_API_URL=http://127.0.0.1:8000   # optional in dev; this is the default
```

Run the API (`backend/`) locally:

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve            # http://127.0.0.1:8000
```

Locally you only need SQLite and `MAIL_MAILER=log`: the sign-in link and 6-digit
code are written to `backend/storage/logs/laravel.log`. Production swaps in
Neon Postgres, B2 and Resend via environment variables — see
`backend/.env.example`.

```bash
bun run dev      # start dev server
bun run build    # tsc -b && vite build (also emits the PWA service worker)
bun run lint     # oxlint
bun run preview  # preview the production build
```

## How it works

- **Design**: neutral-clean system in `src/index.css` — light/dark token
  pairs plus shared primitives (`.field`, `.btn`, `.card`, `.chip`, …);
  components style through tokens, not one-off colors. Restrained color:
  per-section hues (Today violet, Prayers amber, Readings teal) tint active
  tabs, pills, and labels; tag chips get stable hashed pastels. Theme is
  user-controlled (`useTheme`: light/dark toggle in the header, OS default
  until picked, persisted, no first-paint flash). Buttons are small,
  thin-ring bordered, green primary, red-tint danger;
  deletes confirm through a modal dialog (Escape/outside-click cancels).

- **Auth**: magic-link email plus a 6-digit code (`src/components/AuthGate.tsx`,
  `src/lib/auth*.tsx`, `src/hooks/useAuth.ts`). The link signs you in on the
  web; the code exists because an installed PWA has its own storage, so a link
  opened in the browser cannot sign the app in. The code is hashed at rest,
  expires in 15 minutes, allows five attempts and is single use; tokens last
  90 days. Expired/used links and wrong codes fail with a clear message.
- Render crashes are caught by `ErrorBoundary` (`main.tsx`) with a
  try-again/reload fallback; data stays safe in Dexie and on the server.
- Vendor libs are code-split (react/dexie/motion/dates) so the
  main chunk stays small and caches independently in the PWA precache.
- **Offline-first**: every write goes to Dexie immediately (`dirty: 1`),
  then pushes to the API in the background; pulls merge remote rows while
  local dirty rows win (`src/lib/sync.ts`, `src/hooks/use*`). Every hook
  also resyncs on the browser `online` event, so reconnecting catches up
  without waiting for your next tap.
- **Conflict policy (deliberate: local-dirty-wins)**:
    - Push-then-pull order per sync; a row with unsynced local changes is
      never overwritten by remote state.
    - Deletes are tombstones: hidden instantly, purged remotely on next sync
      (works fully offline).
    - Remote deletes propagate to other devices on pull — except rows with
      unsynced local edits, which keep local state and re-upload instead.
    - If an edited row was deleted remotely in the meantime, push detects
      the update-miss (zero rows touched) and re-inserts it, so the offline
      edit resurrects instead of vanishing.
    - Guard rail: propagation only runs when the full remote set was fetched
      (below the 500-row page limit), so pagination can never look like mass
      deletion.
- **Tabs**: Today (timeline of everything, grouped by date), Notes (composer + search + feed), Prayers (active/answered),
  Readings (grouped by date) — `src/components/`. Routes (`react-router-dom`): `/`, `/notes`, `/prayers`, `/readings`, `/read/:kind/:id`; mobile bottom tab bar, desktop segmented tabs.
- Sync failures are never silent: console warning + red banner in the UI.
- Deletes are tombstoned locally and purged remotely on next sync, so
  offline deletes no longer orphan remote rows.
- PWA icons live in `public/pwa-*.png` (rasterized from `favicon.svg`,
  incl. a padded `maskable` variant) plus `apple-touch-icon.png` for iOS
  home-screen install.
- **Export**: header Export button downloads all entries, prayers, and
  readings as `hedraios-export-DATE.json` (sync metadata stripped,
  deleted rows excluded) — your data, your file.

## Deployment

- **Frontend** — Vercel, static build. Set `VITE_API_URL` to the API origin as
  a plain (non-sensitive) variable: `VITE_*` values are inlined into the public
  client bundle.
- **API** — Render free plan, Docker image from `backend/Dockerfile`. The
  entrypoint binds Render's `$PORT`, caches config and runs `migrate --force`
  on boot. `backend/docker-entrypoint.sh` is the place to look if a deploy
  boots but the API does not answer.
- **Database** — Neon Postgres (free). Use the direct host (no `-pooler`) and
  `DB_SSLMODE=require`.
- **Images** — Backblaze B2 private bucket over the S3-compatible API. The
  database stores bare paths (`images/{userId}/…`); reads return 7-day signed
  URLs, so nothing public is exposed.
- **Email** — Resend (`MAIL_MAILER=resend`). The same email carries the link
  and the 6-digit code, which keeps both browser and installed-app sign-in
  working on every platform.

## Project layout

```
backend/                 # Laravel JSON API (auth, sync, images)
backend/app/Http/        # controllers: entries, prayers, readings, images, auth
backend/app/Console/     # app:import-export (legacy data + images)
backend/Dockerfile       # Render image: PHP 8.5 + Apache
src/lib/                 # apiClient, Dexie db, sync, streak, reading, toast, export
src/hooks/               # useAuth, useEntries, usePrayers, useReadings, useOnline, useStats, useTheme
src/components/          # AuthGate, Timeline, Notes, Prayers, Readings, ReaderView, etc.
src/App.tsx              # auth gate + header + adaptive nav + routes
vercel.json              # SPA rewrite for deep links
```

## Local-only files (gitignored)

`chats.md` (session memory), `paste.md` (error dropbox), `.env*`, `.vscode/settings.json`.

## Known limitations

- None blocking: last known sync gaps (offline-delete orphans, remote-delete
  propagation, update-miss resurrection) are all fixed and covered above.

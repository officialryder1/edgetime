# EdgeTime

Athletics competition management platform: registration, competitions, camera/VAR timing integration, result review and public results.
Start with `PROJECT.md`, `docs/ARCHITECTURE.md` and `TODO.md`.

**Stack:** Next.js 16 (App Router, TypeScript) · Supabase · Tailwind v4 · shadcn/ui

## Commands

```bash
npm ci           # install exactly what the lockfile pins
npm run dev      # local dev server on http://localhost:3000
npm run check    # lint + type-check + unit tests
npm run build    # production build (webpack; see note below)
npm start        # run the production server (reads PORT)
npm audit        # must report 0 vulnerabilities before deploying
```

Environment: copy `.env.example` to `.env.local` and fill in the Supabase values. Never commit `.env.local`.

## Deploy (Hostinger, Node.js app)

| Setting | Value |
|---|---|
| Node.js version | 24 |
| Install | `npm ci` |
| Build | `npm run build` |
| Start | `npm start` |
| Environment variables | as in `.env.example` |

The build uses `next build --webpack`: Hostinger's build sandbox blocks the loopback connections Turbopack needs.

## Dependency safety

Exact versions only, lockfile committed, no version younger than 7 days, `npm audit` clean, installs with `--ignore-scripts`. See `PROJECT.md §7`.

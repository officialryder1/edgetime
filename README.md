# EdgeTime

Next.js (App Router, static export) landing page — deployment test project.

## Commands

```bash
npm install      # install dependencies
npm run dev      # local dev server
npm run build    # static build -> out/
npm run start    # serve out/ locally
npm run audit    # check dependencies for known vulnerabilities
```

## Dependency safety

- Only 3 direct dependencies (next, react, react-dom), pinned to exact versions.
- `package-lock.json` is committed; install with `npm ci` for reproducible installs.
- Run `npm audit` before every deploy; do not deploy if it reports vulnerabilities.

## Deploy to Hostinger

1. Run `npm run build`
2. Upload the contents of `out/` into `public_html/` via hPanel File Manager or FTP

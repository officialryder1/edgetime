# EdgeTime

Simple React (Vite) landing page — deployment test project.

## Commands

```bash
npm install      # install dependencies
npm run dev      # local dev server
npm run build    # production build -> dist/
npm run preview  # serve the production build locally
```

## Deploy to Hostinger

1. Run `npm run build`
2. Upload the contents of `dist/` into `public_html/` (or a subfolder) via hPanel File Manager or FTP
3. The `base: './'` in `vite.config.js` keeps asset paths relative, so subfolder deploys work

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' so the build works when served from a subfolder (e.g. Hostinger public_html/edgetime)
export default defineConfig({
  base: './',
  plugins: [react()],
})

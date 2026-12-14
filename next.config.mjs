/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',          // static HTML in out/ -> upload to Hostinger public_html
  trailingSlash: true,       // folder/index.html style, works on shared hosting
  images: { unoptimized: true },
  poweredByHeader: false,
}
export default nextConfig

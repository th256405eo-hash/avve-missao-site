/**
 * Build script para Vercel / hospedagem estática.
 * Se SITE_URL (ou VERCEL_PROJECT_PRODUCTION_URL / VERCEL_URL) estiver definida,
 * injeta a URL absoluta nas meta tags Open Graph (og:url e og:image) de public/index.html.
 * Caso contrário, mantém os caminhos relativos para portabilidade total.
 */
const fs = require('fs');
const path = require('path');

const indexPath = path.join(__dirname, '..', 'public', 'index.html');

if (!fs.existsSync(indexPath)) {
  console.log('[build] public/index.html não encontrado, pulando injeção de SITE_URL.');
  process.exit(0);
}

const rawSiteUrl =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : '');

const siteUrl = rawSiteUrl.replace(/\/+$/, '');

if (!siteUrl) {
  console.log('[build] SITE_URL não definida; mantendo caminhos relativos nas meta tags Open Graph.');
  process.exit(0);
}

let html = fs.readFileSync(indexPath, 'utf8');

html = html
  .replace(
    /(<meta\s+property="og:url"\s+content=")([^"]*)("\s*\/?>)/i,
    `$1${siteUrl}/$3`
  )
  .replace(
    /(<meta\s+property="og:image"\s+content=")([^"]*)("\s*\/?>)/i,
    `$1${siteUrl}/assets/logo-avve.jpg$3`
  )
  .replace(
    /(<meta\s+name="twitter:image"\s+content=")([^"]*)("\s*\/?>)/i,
    `$1${siteUrl}/assets/logo-avve.jpg$3`
  );

fs.writeFileSync(indexPath, html, 'utf8');
console.log(`[build] Meta tags Open Graph atualizadas para: ${siteUrl}`);

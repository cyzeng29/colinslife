// Runs after `vite build` (see package.json). For every page in
// src/data/pageMeta.js it writes dist/<path>/index.html with that page's own
// title, description and link preview tags, and for case studies their text,
// so link previews, search engines and readers without scripts see the page.
// Also writes dist/sitemap.xml and dist/robots.txt.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

// render with React's production build, as the site itself ships
process.env.NODE_ENV = 'production'

const root = fileURLToPath(new URL('..', import.meta.url))
const dist = new URL('../dist/', import.meta.url)

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function headTags(site, meta, url) {
  const image = site.url + site.image
  const tags = [
    ['name', 'description', meta.description],
    ['property', 'og:type', 'website'],
    ['property', 'og:site_name', site.name],
    ['property', 'og:title', meta.title],
    ['property', 'og:description', meta.description],
    ['property', 'og:url', url],
    ['property', 'og:image', image],
    ['property', 'og:image:width', '1200'],
    ['property', 'og:image:height', '630'],
    ['property', 'og:image:alt', site.imageAlt],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', meta.title],
    ['name', 'twitter:description', meta.description],
    ['name', 'twitter:image', image],
  ]
  return [
    `<link rel="canonical" href="${escape(url)}" />`,
    ...tags.map(([attr, key, value]) => `<meta ${attr}="${key}" content="${escape(value)}" />`),
  ].join('\n    ')
}

const template = await readFile(new URL('index.html', dist), 'utf8')
const MARKER = /<!-- page-meta:[^>]*-->/
if (!MARKER.test(template) || !template.includes('<div id="root"></div>')) {
  throw new Error('dist/index.html is missing the page-meta marker or the empty #root: run `vite build` first')
}

const vite = await createServer({ root, logLevel: 'error', appType: 'custom', server: { middlewareMode: true } })
try {
  const { site, metaForPath, prerenderPaths } = await vite.ssrLoadModule('/src/data/pageMeta.js')
  const { renderPage } = await vite.ssrLoadModule('/src/prerender.jsx')

  for (const path of prerenderPaths) {
    const meta = metaForPath(path)
    const url = site.url + path
    const html = template
      .replace(/<title>[^<]*<\/title>/, `<title>${escape(meta.title)}</title>`)
      .replace(MARKER, headTags(site, meta, url))
      .replace('<div id="root"></div>', `<div id="root">${renderPage(path)}</div>`)
    const dir = new URL(path === '/' ? './' : `.${path}/`, dist)
    await mkdir(dir, { recursive: true })
    await writeFile(new URL('index.html', dir), html)
  }

  const urls = prerenderPaths.map((p) => `  <url><loc>${escape(site.url + p)}</loc></url>`).join('\n')
  await writeFile(
    new URL('sitemap.xml', dist),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
  )
  await writeFile(new URL('robots.txt', dist), `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`)
  console.log(`prerendered ${prerenderPaths.length} pages, sitemap.xml and robots.txt`)
} finally {
  await vite.close()
}

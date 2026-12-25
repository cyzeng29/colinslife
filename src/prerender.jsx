// Build-time only (scripts/prerender.mjs): a case study's page as plain HTML,
// so its words are in the file before any script runs. The browser app
// replaces this markup when it starts (createRoot, not hydration).
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import CaseStudy from './pages/CaseStudy.jsx'

// The markup for `path`, or '' for pages that aren't prerendered
export function renderPage(path) {
  if (!path.startsWith('/work/') || path === '/work/list') return ''
  const page = renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/work/:id" element={<CaseStudy />} />
      </Routes>
    </MemoryRouter>,
  )
  // the same wrappers App puts around a page, so the site's styles apply
  return page && `<div class="shell"><div class="page active">${page}</div></div>`
}

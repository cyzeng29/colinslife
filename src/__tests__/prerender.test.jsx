// @vitest-environment node
// Runs without a browser window, as scripts/prerender.mjs does at build time
import { describe, expect, it } from 'vitest'
import { caseStudies } from '../data/caseStudies.js'
import { renderPage } from '../prerender.jsx'

describe('prerendered pages', () => {
  it('puts every case study’s headline and section headings in the HTML', () => {
    for (const study of caseStudies) {
      const html = renderPage(`/work/${study.id}`)
      expect(html).toContain('<h1 id="cs-title"')
      expect(html).toContain(study.headline.replace(/&/g, '&amp;'))
      for (const s of study.sections.slice(1).filter((s) => s.title)) expect(html).toContain(s.title.replace(/&/g, '&amp;'))
    }
  })

  it('leaves other pages to the app', () => {
    expect(renderPage('/')).toBe('')
    expect(renderPage('/about')).toBe('')
    expect(renderPage('/work/list')).toBe('')
  })
})

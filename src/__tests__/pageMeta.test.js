import { describe, expect, it } from 'vitest'
import { caseStudies } from '../data/caseStudies.js'
import { metaForPath, prerenderPaths, site } from '../data/pageMeta.js'

describe('page titles and descriptions', () => {
  it('gives every case study its own title and its summary as the description', () => {
    const titles = caseStudies.map((s) => metaForPath(`/work/${s.id}`).title)
    expect(new Set(titles).size).toBe(caseStudies.length)
    expect(metaForPath('/work/snaily')).toEqual({ title: 'Snaily | Colin Zeng', description: caseStudies.find((s) => s.id === 'snaily').summary })
  })

  it('ignores a trailing slash and falls back to the site for unknown pages', () => {
    expect(metaForPath('/about/').title).toBe('About | Colin Zeng')
    expect(metaForPath('/work/nope')).toEqual({ title: site.name, description: site.description })
  })

  it('lists every page that gets prerendered', () => {
    expect(prerenderPaths).toEqual(expect.arrayContaining(['/', '/about', '/work/list', '/create', '/work/ashbya-genome-database']))
    expect(prerenderPaths).toHaveLength(4 + caseStudies.length)
  })
})

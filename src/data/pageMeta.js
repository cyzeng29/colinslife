// The title and description of each page: shown in the browser tab, and
// written into the built HTML (scripts/prerender.mjs) so link previews and
// search engines see them without running the site's scripts.
import { caseStudies } from './caseStudies.js'

export const site = {
  name: 'Colin Zeng',
  url: 'https://colinslife.vercel.app',
  description:
    'Colin Zeng studies computer science and statistics at Duke and builds databases, web tools and apps. Case studies, drawings and music.',
  // the link preview picture, 1200 × 630, in public/
  image: '/og-image.png',
  imageAlt: 'A hand-drawn desk: a sleeping dog, two globes, a backpack, a camera and a pixel-art Colin in headphones',
}

const titled = (name) => `${name} | ${site.name}`

const pages = {
  '/': { title: site.name, description: site.description },
  '/work/list': { title: titled('All work'), description: 'Every role and project Colin Zeng has worked on, with tools, dates and links.' },
  '/about': { title: titled('About'), description: 'About Colin Zeng: Duke CS and statistics, ultimate frisbee, pickleball, piano, guitar and drawing.' },
  '/create': { title: titled('Create'), description: 'Fetch: help Kora the dog catch frisbees to music and paint a picture as she goes.' },
}

const studyMeta = (s) => ({
  title: titled(s.at ? `${s.title} @ ${s.at}` : s.title),
  description: s.summary,
})

// Every page worth a link preview, with its address
export const prerenderPaths = [...Object.keys(pages), ...caseStudies.map((s) => `/work/${s.id}`)]

// { title, description } for a pathname; unknown pages get the site's own
export function metaForPath(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const study = path.startsWith('/work/') && caseStudies.find((s) => `/work/${s.id}` === path)
  if (study) return studyMeta(study)
  return pages[path] ?? pages['/']
}

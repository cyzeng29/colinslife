import { useEffect } from 'react'
import { metaForPath } from '../data/pageMeta.js'

// Keeps the tab title and the description tag in step with the page, so
// each case study has its own name in tabs, history and bookmarks.
export default function useDocumentMeta(pathname) {
  useEffect(() => {
    const { title, description } = metaForPath(pathname)
    document.title = title
    let tag = document.head.querySelector('meta[name="description"]')
    if (!tag) {
      tag = document.createElement('meta')
      tag.name = 'description'
      document.head.appendChild(tag)
    }
    tag.content = description
  }, [pathname])
}

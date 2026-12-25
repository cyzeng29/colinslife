import { useCallback, useState } from 'react'
import useMediaQuery from './useMediaQuery.js'

// How the visitor is playing, for wording the instructions: 'mouse', 'touch'
// (a finger or a pen) or 'keyboard'. Starts as a guess from the device and
// follows what's actually used; `note` is told each time, and only a change
// of kind changes anything.
export default function useInputKind() {
  const noHover = useMediaQuery('(hover: none)')
  const [seen, setSeen] = useState(null)
  const note = useCallback((kind) => setSeen(kind), [])
  return [seen ?? (noHover ? 'touch' : 'mouse'), note]
}

export const pointerKind = (e) => ((e.pointerType || 'mouse') === 'mouse' ? 'mouse' : 'touch')

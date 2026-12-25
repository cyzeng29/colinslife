import { useEffect, useMemo, useRef, useState } from 'react'
import { create as copy } from '../../data/content.js'
import { makeDemoSong } from '../../game/fetch/demoSong.js'
import { makePracticeSong } from '../../game/fetch/practiceSong.js'
import { loadSong, loadSongList } from '../../game/fetch/songLibrary.js'
import FetchStage from './FetchStage.jsx'

// Try one throw or pick a song, then play it
export default function FetchGame() {
  const [list, setList] = useState({ status: 'loading', songs: [] })
  const [song, setSong] = useState(null)
  const [practising, setPractising] = useState(false)
  const [opening, setOpening] = useState(null) // the id being loaded
  const [failed, setFailed] = useState(false)
  const focusRef = useRef(null)
  const latestPick = useRef(null)
  const practice = useMemo(makePracticeSong, [])

  useEffect(() => {
    let current = true
    loadSongList()
      .then((songs) => current && setList({ status: 'ready', songs }))
      .catch(() => current && setList({ status: 'failed', songs: [] }))
    return () => {
      current = false
      latestPick.current = null
    }
  }, [])

  // Coming back from a song or from practice: focus shouldn't be left on nothing
  const onStage = Boolean(song) || practising
  const wasOnStage = useRef(false)
  useEffect(() => {
    if (wasOnStage.current && !onStage) focusRef.current?.focus()
    wasOnStage.current = onStage
  }, [onStage])

  async function pick(id) {
    latestPick.current = id
    setOpening(id)
    setFailed(false)
    try {
      const loaded = await loadSong(id)
      if (latestPick.current === id) setSong(loaded)
    } catch {
      if (latestPick.current === id) setFailed(true)
    } finally {
      if (latestPick.current === id) {
        setOpening(null)
        setPractising(false)
      }
    }
  }

  // A tune to try things with, only while developing
  const demo = import.meta.env.DEV ? makeDemoSong() : null

  // After practice: on to the first song there is. With none, practice only offers another go.
  const first = list.songs[0]
  const startPlaying = first ? () => opening === null && pick(first.id) : demo ? () => setSong(demo) : undefined

  function quit() {
    latestPick.current = null // a song still loading from practice no longer opens
    setOpening(null)
    setSong(null)
    setPractising(false)
  }

  if (song) return <FetchStage key={song.id} song={song} onQuit={quit} />
  if (practising) return <FetchStage key={practice.id} song={practice} practice onStart={startPlaying} onQuit={quit} />

  const nothing = list.status === 'ready' && list.songs.length === 0 && !demo

  return (
    <div className="fetch-picker">
      <img className="fetch-picker-kora" src={`${import.meta.env.BASE_URL}images/game/kora-idle-1.png`} alt="" />
      <h3>{copy.title}</h3>
      <p>{copy.intro}</p>
      <button type="button" className="fetch-button is-primary" onClick={() => setPractising(true)}>
        {copy.practice}
      </button>
      <h4 id="fetch-songs-label">{copy.pick}</h4>
      {list.status === 'loading' && <p role="status">{copy.loading}</p>}
      {list.status === 'failed' && <p role="alert">{copy.failed}</p>}
      {nothing && <p role="status">{copy.empty}</p>}
      {failed && <p role="alert">{copy.failed}</p>}
      <ul className="fetch-songs" aria-labelledby="fetch-songs-label">
        {list.songs.map((s, i) => (
          <li key={s.id}>
            <button ref={i === 0 ? focusRef : null} type="button" className="fetch-button" aria-disabled={opening !== null} onClick={() => opening === null && pick(s.id)}>
              {s.title}
            </button>
          </li>
        ))}
        {demo && (
          <li>
            <button ref={list.songs.length === 0 ? focusRef : null} type="button" className="fetch-button" onClick={() => setSong(demo)}>
              {demo.title}
            </button>
          </li>
        )}
      </ul>
    </div>
  )
}

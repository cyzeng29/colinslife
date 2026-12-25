import FetchGame from '../components/create/FetchGame.jsx'
import usePianoHeight from '../hooks/usePianoHeight.js'

export default function Create() {
  usePianoHeight() // sets --piano-h, so the game can fill the window below the piano
  return (
    <section className="fetch-page" aria-labelledby="create-label">
      <h2 className="sr-only" id="create-label">
        create
      </h2>
      <FetchGame />
    </section>
  )
}

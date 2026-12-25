// Loading what `npm run songs` wrote to public/songs. These files are checked,
// since a stale or hand-edited one shouldn't be able to break the game.
const url = (name) => `${import.meta.env.BASE_URL}songs/${name}.json`

async function getJson(name) {
  const response = await fetch(url(name))
  if (!response.ok) throw new Error(`couldn't load ${name} (${response.status})`)
  return response.json()
}

const isSpot = (s) => Number.isInteger(s?.degree) && s.degree >= 0 && s.degree <= 7 && [-1, 0, 1].includes(s.ring)

export function isValidSong(song) {
  return (
    typeof song?.title === 'string' &&
    song.bpm > 0 &&
    song.beatsPerBar > 0 &&
    song.beats > 0 &&
    Array.isArray(song.backing) &&
    Array.isArray(song.melody) &&
    song.melody.some((n) => n.catch) &&
    song.melody.every((n) => Number.isFinite(n.beat) && Number.isFinite(n.midi) && isSpot(n.spot))
  )
}

export async function loadSongList() {
  const list = await getJson('index')
  if (!Array.isArray(list)) throw new Error('the song list is not a list')
  return list.filter((s) => typeof s?.id === 'string' && typeof s.title === 'string')
}

export async function loadSong(id) {
  const song = await getJson(id)
  if (!isValidSong(song)) throw new Error(`${id} is not a playable song`)
  return song
}

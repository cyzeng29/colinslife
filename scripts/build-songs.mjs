// npm run songs
// Turns every music/*.mid into public/songs/<name>.json for the fetch game, and
// lists them in public/songs/index.json. Prints a report to read for each song.
// Fix anything it got wrong in music/songs.config.mjs and run it again.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import midiPackage from '@tonejs/midi'
import { midiToSong } from '../src/game/fetch/midiToSong.js'

const { Midi } = midiPackage // a CommonJS package, so no named import in Node

const [musicDir = 'music', outDir = 'public/songs'] = process.argv.slice(2)

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const configPath = join(musicDir, 'songs.config.mjs')
const config = existsSync(configPath) ? (await import(pathToFileURL(resolve(configPath)).href)).default : {}

function describe(file, r) {
  const track = r.melodyTrackName ? `track ${r.melodyTrack} "${r.melodyTrackName}"` : `track ${r.melodyTrack}`
  const lines = [
    file,
    `  tempo ${r.bpm}, key ${r.key}, melody: ${track}`,
    `  ${r.seconds}s, ${r.catches} notes to catch${r.averageGap ? `, one every ${r.averageGap.toFixed(1)}s` : ''}, ${r.autoPlayed} play by themselves`,
    `  uses ${r.spotsUsed} of 8 directions, rings: ${r.rings.join(', ')}`,
    ...r.warnings.map((w) => `  warning: ${w}`),
  ]
  return lines.join('\n')
}

mkdirSync(outDir, { recursive: true })
const files = existsSync(musicDir) ? readdirSync(musicDir).filter((f) => /\.midi?$/i.test(f)).sort() : []
const index = []
let failed = 0

for (const file of files) {
  const id = slug(basename(file).replace(/\.midi?$/i, ''))
  try {
    const midi = new Midi(readFileSync(join(musicDir, file)))
    const { song, report } = midiToSong(midi, { id, ...config[id] })
    writeFileSync(join(outDir, `${id}.json`), JSON.stringify(song))
    index.push({ id, title: song.title, seconds: report.seconds })
    console.log(describe(file, report) + '\n')
  } catch (error) {
    failed += 1
    // The MIDI parser throws plain strings for files it can't read
    console.error(`${file}\n  skipped: ${error.message ?? `not a readable MIDI file (${error})`}\n`)
  }
}

// Songs whose .mid is gone shouldn't linger in the game
const known = new Set(files.map((f) => `${slug(basename(f).replace(/\.midi?$/i, ''))}.json`))
for (const old of readdirSync(outDir)) {
  if (old.endsWith('.json') && old !== 'index.json' && !known.has(old)) rmSync(join(outDir, old))
}

writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 2) + '\n')
console.log(`${index.length} ${index.length === 1 ? 'song' : 'songs'} ready${failed ? `, ${failed} skipped` : ''}${files.length ? '' : `: add .mid files to ${musicDir}/`}`)
if (failed) process.exitCode = 1

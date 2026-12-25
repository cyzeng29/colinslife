import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeDemoSong } from '../demoSong.js'
import { isValidSong, loadSong, loadSongList } from '../songLibrary.js'

function serve(body, ok = true, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok, status, json: async () => body })))
}
afterEach(() => vi.unstubAllGlobals())

describe('the song library', () => {
  it('loads a good song', async () => {
    serve(makeDemoSong())
    expect((await loadSong('demo')).title).toBe('test tune')
  })

  it('refuses a broken song', async () => {
    serve({ title: 'broken', melody: [] })
    await expect(loadSong('broken')).rejects.toThrow(/not a playable/)
  })

  it('reports a missing file', async () => {
    serve({}, false, 404)
    await expect(loadSong('gone')).rejects.toThrow(/404/)
  })

  it('loads the list and drops bad entries', async () => {
    serve([{ id: 'a', title: 'a' }, { nope: true }])
    expect(await loadSongList()).toEqual([{ id: 'a', title: 'a' }])
  })

  it('refuses a list that is not one', async () => {
    serve({ id: 'a' })
    await expect(loadSongList()).rejects.toThrow(/not a list/)
  })

  it('checks spots are on the field', () => {
    const song = makeDemoSong()
    expect(isValidSong(song)).toBe(true)
    song.melody[0].spot = { degree: 9, ring: 0 }
    expect(isValidSong(song)).toBe(false)
  })
})

# colin-zeng-site

React + Vite version of the portfolio, with real routes (`/`, `/work`, `/about`)
instead of show/hide divs.

## Run it locally

```bash
npm install
npm run dev
```

Opens at http://localhost:5173

Tests (Vitest + Testing Library, in `src/**/__tests__/`):

```bash
npm test
```

## Where things live

- `src/data/content.js` — every work/project entry, the Home intro, the About bio,
  the desk interests, and every image slot. `recruiter` holds Recruiter Mode
  (`/work/list`): a one-line summary, then one line and the skills gained for
  each role and project, with an optional `caseStudy` id to link its page.
- `src/data/caseStudies.js` — the case studies: the grid under the Home landing
  (the EXPERIENCE key scrolls there, `/#case-studies`; old `/work` links
  redirect to it), and each one's page (`/work/<id>`). Add `other: true` to list
  one under "Other projects", the smaller cards after the main grid:
  card text, tile picture, and the story (context, solution, process,
  results). Role, dates, tools and links come from the matching entry in
  `content.js`. A case study's Reflection section appears once its
  `reflection` is filled in.
- Images: put files in `public/images/` and set `src: 'images/name.jpg'` on any
  slot in `content.js`. Empty slots show a sketch-style placeholder.
- Videos: put silent screen recordings in `public/videos/` and add a
  `{ video: { src, alt, caption } }` block to a case study's section.
- About desk drawings: originals live in `drawings/`; web copies (transparent,
  1400px wide) live in `public/images/desk/`. The table and penguins must share
  one canvas size and crop so each penguin lands on the tabletop.
- Resume: add `public/Colin_Zeng_Resume.pdf`. The `resume ↗` link appears on the next build
  (restart `npm run dev` after adding it); until then it shows "resume · soon".
- `src/pages/` — one file per page: Home (with the case study grid), CaseStudy,
  WorkList (the full list), About, Create. Opening a different page starts at
  its top (`src/hooks/useScrollToTopOnNavigate.js`).
- `src/components/create/` — the create page, which is the fetch game, with its
  copy in `create` in `content.js`. A machine fires a frisbee for each main note
  of a song, the player paints a line to where it will land, and Kora runs it so
  the catch plays on its beat. A song with a scene in `src/data/gameScenes.js` is
  painted along that scene (each stroke is one phrase, `scenes.js` places the notes
  and `guide.js` keeps the brush on the line); any other song's landing spots run
  around one of Colin's drawings, revealed at the end. Its rules are in `src/game/fetch/` (`conductor.js`
  runs a performance, `run.js` paces Kora along the line, `paintBrush.js` is the
  brush, `figures.js` turns a drawing's outline into the places the
  frisbees land on, `board.js` the coordinates). To add a drawing to trace,
  list it in `scripts/build-figures.mjs` and run `npm run figures`. Colin's frames are in
  `drawings/game/`: list new ones in `scripts/build-game-sprites.mjs` and run
  `npm run sprites` (it recolours their lines to the site's olive; the originals
  are left as drawn). The catch bursts, shadows, spot outlines and the dotted
  guide are drawn by code in `FetchField.jsx`: a full-size outline is the spot to
  reach, a small dashed one is the spot after, and the outline opens into petals
  once the line is enough for the catch (the same rule that decides it).
  In a scene the line has to be traced: the brush only moves while the pointer
  keeps to the dotted line just ahead of it (`guide.js`), so hovering on the
  landing spot paints nothing.
  `FetchBar.jsx` is the footer (song, time, progress, controls, tally). The
  picker's "try one throw" is a practice with no deadline: `practiceSong.js` and
  the `practice` scene, played with `waitForLine` in `useFetchGame`. A scene can
  set `machine` to stand the frisbee machine clear of its drawing.
- `src/components/sketchbook/` — the open book, on the About page's art tab
  (the art interest's `images`) and, larger, in the desk's sketchbook pop-up
  (`sketchbook` in `content.js`, with `SketchGrid.jsx` for its grid view): one
  spread per entry (its caption's kind and title
  on the left page, the piece on the right). Drag a page to turn it, throw it, or
  click a page or use the arrow keys. `leaf.js` is the bend: the turning leaf is
  a chain of hinged strips, each turned a little more than the last. The paper
  and the wash behind the book are our own SVG textures in
  `public/images/sketchbook/`.
- `src/components/PianoNav.jsx` — the drawn piano bar (every page): 曾 毅
  tiles, the third tile as the sound on/off switch (remembered per browser),
  and one octave C–C. Invisible hit areas sit over each drawn key; C, E, A and
  high C navigate (home, experience, about, create), the rest only play a note.
  It condenses (`src/hooks/useHeaderCondense.js`, maths in
  `src/components/headerMotion.js`): as Home reaches the case studies the
  tiles (sound tile included) fade, the sidebar's name and tagline fly up
  into their corner and a green band fades in behind the bar; a drawn
  underline sits under HOME over the landing and glides to EXPERIENCE once the
  case studies fill a good part of the window. Other pages stay condensed.
- `src/components/landing/` — the Home landing, built from Colin's drawing:
  sidebar, strings (a key click makes the character walk over and pluck its
  string, then navigates), the bridge in the fog, and the desk (the backpack
  opens onto a cloud of skills that link to their case studies; the globe opens
  onto a dotted map of places explored that curls between 2d and 3d and zooms
  (a click, the wheel, a pinch or its + and − buttons; `ZOOM` in
  `globeProjection.js` sets how far); the sketchbook opens the full `sketchbook`
  from `content.js` as a book or a grid (a page with `items` holds a few
  drawings; the grid shows each on its own); the monitor switches its screen
  on; and a click on Kora startles her awake for a moment).
  Scrolling walks the character down to the desk (`src/hooks/useScrollProgress.js`),
  where the page holds still for a stretch of scrolling (`.stage-hold` in
  `src/index.css`) before moving on.

## Adding a place to the globe

Add a line to `places` in `src/data/content.js` with its `name`, `lat`, `lon` and
an optional `note`. It gets a marker on the map. Add `photos` (made with the
`photo()` helper there, files in `public/images/places/`) and picking the place
shows them in a strip under the caption, each enlarging on a click.

The map's dots live in `src/data/landDots.json`, generated from Natural Earth by
`npm run land`. It only needs running again to change the dot grid
(`LAND_GRID` in `src/components/landing/globeProjection.js`).


## Adding a song to the fetch game

1. Put the song's `.mid` file in `music/`. The file name becomes its ID, so
   `a-sky-full-of-stars.mid` is `a-sky-full-of-stars`.
2. Run `npm run songs`. It writes `public/songs/<id>.json` and the list in
   `public/songs/index.json`, then prints a report: tempo, key, which track it
   took as the melody, how many notes there are to catch, and any warnings. It
   picks a main note about every 2 seconds, and the rest play by themselves.
3. If it got something wrong or the song is too long, add an entry in
   `music/songs.config.mjs` (`title`, `bars`, `melodyTrack`, `tempo`, `key`, `melodyFloor`, and `every` /
   `flight` for more, quicker catches) and
   run it again. By default it uses about a minute from the first melody note.

To remove a song, delete its `.mid` and run `npm run songs` again.

## Updating the drawing

The landing and piano bar are Colin's Procreate drawing, exported as layers
(Share → PNG Files) on the 2732×2048 canvas, so every layer is already in
position.

1. Put the exported PNGs in `drawings/landing/`, named as in
   `scripts/layers.config.mjs` (e.g. `frame.png`, `header.png`, `dog.png`).
2. Run `npm run layers`. It trims each layer into `public/images/landing/` and
   writes where each one sits to `src/data/landingLayers.json`. Layers drawn
   as one (like the four strings) are split by the rectangles in the config.
3. The script lists drawings that aren't made yet (the framed sound tile,
   clouds, zzz); the site uses a fallback
   for each until they exist.

Words for the drawing (alt text, the bridge bubble, desk labels) live in
`landing` in `src/data/content.js`; measured spots in the drawing (key edges,
the pick, the desk panel) live in `src/data/landingGeometry.js`. The site
uses the drawing's palette (green page, light panels) in light and dark mode.
- `src/components/WorkCard.jsx` — the card layout, shared by experience and projects.
- `src/index.css` — every design token (colors, fonts) and component style, all in one file.

## Deploy

On Vercel, import this repo same as before, but this time the **Framework Preset**
will auto-detect as **Vite** (not "Other" like the static HTML version) — leave
the build command and output directory as their defaults (`npm run build`, `dist`).

## Page titles, link previews and search

Each page's tab title and description live in `src/data/pageMeta.js` (case
studies use their `title`, `at` and `summary` from `caseStudies.js`). The site's
address is set there too: change `site.url` if the domain changes.

`npm run build` runs `vite build`, then `scripts/prerender.mjs`, which writes a
`dist/<page>/index.html` for every page with its own title, description and
link preview tags, puts each case study's text in its HTML, and adds
`sitemap.xml` and `robots.txt`. The app replaces that HTML when it loads.

The favicons (`public/favicon.ico`, `favicon-32.png`, `icon-192.png`,
`apple-touch-icon.png`) are the mahjong tiles, and the link preview picture is
`public/og-image.png` (1200 × 630).

`npm run preview` only serves a prerendered page at an address that ends in a
slash (`/work/snaily/`); Vercel serves it at `/work/snaily` too.

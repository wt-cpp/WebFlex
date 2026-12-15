# WebFlex

WebFlex is a Netflix-inspired video library built with React, TypeScript and Vite. Play 16 [Blender open movies](https://studio.blender.org/films/), browse 30 additional movies and 21 TV shows on Netflix, or bring your own videos. Search by title, genre or year and save titles to My List.

## Discover movies and TV shows

**Trending Now** mixes the [Singapore movie chart](https://www.netflix.com/tudum/top10/singapore) and [TV chart](https://www.netflix.com/tudum/top10/singapore/tv) for 30 November through 6 December 2026. The global rows draw on Netflix’s [most popular movies](https://www.netflix.com/tudum/top10/most-popular) and [shows](https://www.netflix.com/tudum/top10/most-popular/tv) across English and non-English lists. The [catalog](src/discover.json) is a dated snapshot with repeat seasons grouped by series.

Select **Trailer** to load an official YouTube embed where available. **Watch on Netflix** opens the title on Netflix, which requires a membership and controls regional access and playback quality. Netflix artwork loads from Netflix’s image CDN. YouTube loads only when you request a trailer.

Choose **Movies → WebFlex** in the source filter for full films that play inside the app. Continue Watching tracks these and your local files. WebFlex has no access to your Netflix viewing history.

## Run locally

Use a recent version of Node.js (22.12 or newer) and npm.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [WebFlex on this computer](http://127.0.0.1:5173). No API key, login or backend is required. Streaming the catalog requires internet access.

## Add your videos

Choose **Local Videos → Add videos** or drag files into that page. WebFlex saves the original files and separate preview images in IndexedDB. The app plays the files through local blob URLs. It does not upload them. Removing a video deletes the browser copy and leaves the original on your device.

- Keep your originals. Browser storage is limited and may be cleared. If saving fails, the file stays playable for the current session.
- Use the same browser, hostname and port to return to your library. The two built-in profiles have separate lists and viewing progress, and share the local files. Anyone using this browser profile can access both.
- Formats depend on the browser and device. H.264/AAC MP4 and WebM are good starting points. Unsupported files are never converted.

## Playback quality

The player requests the highest-resolution direct MP4 listed by Blender’s video host for each title when the catalog was assembled. The [stream manifest](src/streams.json) records the dimensions and source filenames. WebFlex never re-encodes video or automatically lowers resolution. A slower connection may buffer.

The player shows the actual decoded width and height. It fits the video to the screen with the original aspect ratio. A widescreen movie such as *Charge* is 3840 × 1608 and may have black bars. Display detail depends on the screen and browser.

| Key | Action |
| --- | --- |
| Space or K | Play or pause |
| ← / → | Skip ten seconds |
| M | Toggle sound |
| F | Toggle fullscreen |
| Esc | Exit fullscreen or return to browsing |

## Verify

The Playwright tests use installed Google Chrome. Build first so the test server can serve the production files.

```sh
npm run build
npm test
```

Run `npm test -- tests/browser.spec.ts` for the interface tests. These cover navigation, filters, trailer controls, the watchlist, responsive layout and a SHA-256 comparison after reloading an imported file. The remaining tests use live media and check playback, seeking, resolution, fullscreen and resume. Remote availability and network speed can affect those tests.

## Credits

See [credits and licenses](public/credits.txt) for film, artwork, font and software credits. Each open movie’s details include links to its project and license. No film files or personal videos are distributed in this repository.

WebFlex is an independent project with no affiliation with Netflix or Blender Studio.

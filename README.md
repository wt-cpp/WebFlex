# WebFlex

WebFlex is a Netflix-inspired video library built with React, TypeScript and Vite. Browse 16 [Blender open movies](https://studio.blender.org/films/), filter by genre, search by title or year, and pick up where you left off. Trending and Top 10 are curated selections.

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

Run `npm test -- tests/browser.spec.ts` for just the local tests. These cover navigation, the watchlist, responsive layout and a SHA-256 comparison after reloading an imported file. The remaining tests use live media and check playback, seeking, resolution, fullscreen and resume. Remote availability and network speed can affect those tests.

## Credits

See [credits and licenses](public/credits.txt) for film, artwork, font and software credits. Each movie’s details include links to its project and license. No film files or personal videos are distributed in this repository.

WebFlex is an independent project with no affiliation with Netflix or Blender Studio.

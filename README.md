# WebFlex

WebFlex is a personal streaming library built with React, TypeScript, Vite and a same-origin Node/Express server. Browse live TMDB and Jikan metadata, or connect a private Jellyfin library for playback. Play 16 [Blender open movies](https://studio.blender.org/films/), browse 30 additional movies and 21 TV shows on Netflix, or bring your own videos. Search by title, genre or year and save titles to My List.

## Discover movies and TV shows

When TMDB is disconnected, **Trending Now** mixes the [Singapore movie chart](https://www.netflix.com/tudum/top10/singapore) and [TV chart](https://www.netflix.com/tudum/top10/singapore/tv) for 30 November through 6 December 2026. The global rows draw on Netflix’s [most popular movies](https://www.netflix.com/tudum/top10/most-popular) and [shows](https://www.netflix.com/tudum/top10/most-popular/tv) across English and non-English lists. The [catalog](src/discover.json) is a dated snapshot with repeat seasons grouped by series.

Select **Trailer** to load an official YouTube embed where available. **Watch on Netflix** opens the title on Netflix, which requires a membership and controls regional access and playback quality. Netflix artwork loads from Netflix’s image CDN. YouTube loads only when you request a trailer.

Choose **Movies → WebFlex** in the source filter for full films that play inside the app. Continue Watching tracks these and your local files. WebFlex has no access to your Netflix viewing history.

## Run locally

Use Node.js 24 LTS or later with npm. From the WebFlex folder, copy the template with `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` on macOS/Linux. Skip the copy if you already have a private .env.

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [WebFlex on this computer](http://127.0.0.1:5173). This starts both the frontend and API. Guest mode needs no account or API key. The hosted films, metadata, artwork and trailers require internet access.

## Connect live sources

1. Request a [TMDB API Read Access Token](https://developer.themoviedb.org/docs/authentication-application) and put it in `TMDB_TOKEN` in .env. Use the token without a Bearer prefix. Restart after changing the environment. Check [attribution and licensing](https://developer.themoviedb.org/docs/faq) before sharing your instance. This product uses the TMDB API but is not endorsed or certified by TMDB.
2. [Jikan](https://docs.api.jikan.moe/) supplies anime automatically. The trending shelf ranks currently airing anime. Jikan has no key here. Unavailable feeds offer retries. Search sends queries of two or more characters to enabled catalogue providers. Poster hosts receive image requests.
3. Follow [Accounts and administration](ACCOUNTS.md) to migrate Supabase, enable email login and assign the first administrator. Open the avatar menu → Account & settings. The two profiles separately store history, favourites, autoplay, progress and lists. Recommendations use genres from watches and saves. The app retains the latest 100 history IDs and 80 live title snapshots per profile. Older saves may require loading their source pages again.
4. Follow [Private Jellyfin setup](JELLYFIN.md). Give only trusted accounts the media role. The Jellyfin menu loads movies and episodes in pages of 60, automatically fetching up to five pages. Use Load more for larger libraries. Catalogue details match loaded titles by provider ID, then normalized title and movie year when IDs are absent. Check the episode name before playing. Next episode follows loaded season and episode numbers within a series.
5. The profile menu also opens History and Favourites. IDs for the admin feature field appear in live details, or use a Blender ID from src/streams.json. Featured items need artwork and must be loaded. Search, Movies, TV Shows and Anime include paging where providers have more results. The dated Netflix archive keeps its own links.

Server response caches last 15 minutes for metadata and one minute for library pages. Jikan calls are spaced and repeated requests share work. The process limits requests per IP per minute. A reverse proxy shares one limit by default. Never put tokens in frontend variables, the Docker image, or the repository.

## Self-host privately

Build with `npm run build`, then run `npm start` and open http://127.0.0.1:4173. The Node service serves dist and the private API together. Static-only hosting lacks these endpoints.

For Docker, run from the project root.

```sh
docker build -t webflex:local .
docker run --rm --name webflex --env-file .env -p 127.0.0.1:4173:4173 webflex:local
```

Use host.docker.internal on Docker Desktop for a host Jellyfin server, or a private Docker network and service DNS name. Keep the media port private. Terminate TLS at a trusted reverse proxy if accessing beyond localhost. Preserve Host, allow Range requests and disable proxy buffering for media. Run a single instance for in-memory sessions and HLS handles. Back up the database before migrations. For rollback stop the new instance and restart your previous image, leaving database tables intact.

## Add your videos

Choose **Local Videos → Add videos** or drag files into that page. WebFlex saves the original files and separate preview images in IndexedDB. The app plays the files through local blob URLs. It does not upload them. Removing a video deletes the browser copy and leaves the original on your device.

- Keep your originals. Browser storage is limited and may be cleared. If saving fails, the file stays playable for the current session.
- Use the same browser, hostname and port to return to your library. The two built-in profiles have separate lists and viewing progress, and share the local files. Anyone using this browser profile can access both.
- Formats depend on the browser and device. H.264/AAC MP4 and WebM are good starting points. Unsupported files are never converted.

## Playback quality

The player requests the highest-resolution direct MP4 listed by Blender’s video host for each title when the catalog was assembled. The [stream manifest](src/streams.json) records the dimensions and source filenames. Direct playback preserves the source bytes. Jellyfin HLS and alternate audio can trigger server transcoding. YouTube controls trailer resolution. A slower connection may buffer.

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
npm run lint
npm run typecheck
npm run unit
npm run build
npm test
```

Run `npm test -- tests/browser.spec.ts` for the interface tests. These cover navigation, filters, trailer controls, the watchlist, responsive layout and a SHA-256 comparison after reloading an imported file. The live.spec.ts tests simulate provider responses on mobile and desktop. The unit suite uses mocked services, a loopback Jellyfin fixture and embedded PostgreSQL. The streams.spec.ts tests use live media and check playback, seeking, resolution, fullscreen and resume. Remote availability and network speed can affect those tests.

## Credits

See [credits and licenses](public/credits.txt) for film, artwork, font and software credits. Each open movie’s details include links to its project and license. No film files or personal videos are distributed in this repository.

WebFlex is an independent project with no affiliation with Netflix or Blender Studio.

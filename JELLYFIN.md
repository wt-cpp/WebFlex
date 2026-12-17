# Private Jellyfin setup

Run WebFlex on the same machine or trusted network as Jellyfin. Inside a private container network, use the Jellyfin service name instead of localhost. Only the WebFlex Node service needs to reach Jellyfin. Do not forward port 8096 to the internet.

1. Create a dedicated non-admin Jellyfin user. Restrict its libraries to content all authorized WebFlex viewers may watch. Allow streaming and optionally enable audio/video transcoding. Add movies and shows in Jellyfin, run its scan, and check season numbers, provider IDs and language tags.
2. Set server-only environment variables. Use the actual web server base URL including any path prefix for JELLYFIN_URL. Use a dedicated user's access token for JELLYFIN_API_KEY and that user's ID for JELLYFIN_USER_ID. Avoid unrestricted administrator keys. To obtain these values, use the [Jellyfin API](https://api.jellyfin.org/) AuthenticateByName operation from a trusted client over HTTPS or loopback. Copy AccessToken and User.Id privately. Revoke the session in Jellyfin to invalidate it. Never commit credentials.
3. Restart the backend, enable the Jellyfin source, and synchronize. WebFlex shares this single media identity across permitted accounts. Restrict access to household viewers. Profiles are personalization settings and cannot enforce Jellyfin parental controls.
4. Check an episode and seek in Original mode. The server forwards byte ranges without encoding. Direct playback depends on browser container and codec support. For unsupported formats, try HLS. Quality values are upper bounds and transcoding can reduce quality. Choosing a specific audio track requests HLS. Text subtitles use Jellyfin's WebVTT endpoint. Image subtitles and DRM content are unsupported.

The proxy only accepts item routes and server-issued playlist handles. Handles expire after eight hours, on process restart, or on eviction from the bounded in-memory map. Use one server process or sticky routing. Reopen the player if a handle expires. Check Jellyfin logs and FFmpeg configuration if HLS fails. Do not log upstream URLs containing credentials.

Run `node --test tests/jelly.test.mjs` for loopback fixture tests. These do not certify codec compatibility, transcoding performance or the permissions of your particular server.

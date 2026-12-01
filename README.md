# UNBLOCKEDmusic

UNBLOCKEDmusic is a YouTube search and listening interface.

## Project structure

- `index.html`: main app, player, home, search, library and settings.
- `explorar.html`: dedicated discovery page with genre, language and content-type filters.
- `acerca.html`: project information and contact details.
- `privacidad.html`: privacy and local-data information.
- `assets/css/musikea.css`: shared application styles.
- `assets/css/pages.css`: styles for standalone pages.
- `assets/js/app.js`: main application, player, library and translations.
- `assets/js/explore.js`: discovery page search and result rendering.
- `assets/js/pages.js`: shared translations for standalone pages.
- `netlify/functions/`: serverless search, channel, stream and lyrics endpoints.

## Performance and audio

- Search requests race the configured Invidious-compatible instances and return the first usable result; recent queries are briefly cached.
- Audio stream lookup also races instances, prefers direct Opus/high-bitrate audio URLs, keeps a short-lived stream cache in the browser, and retries other instances if playback fails.
- The YouTube iframe API is loaded only when the user switches from artwork to video. The HTML audio stream remains the only audible source; the YouTube video is muted and kept approximately synchronized, so changing the artwork/video view does not switch the audio track.
- Lyrics are looked up in parallel from LRCLIB, LyricsPlus, Lyrics.ovh and available Invidious caption tracks. Synchronized lyrics are preferred, with plain lyrics as a fallback. Availability still depends on the song and third-party providers.
- The settings page includes an optional ten-band Web Audio equalizer (31 Hz–16 kHz), plus an independent Bass Boost control and ten sound presets. It is disabled by default; enabling it activates audio processing on the next track and may depend on the stream host permitting cross-origin audio access.

## Discovery filters

The search page and `explorar.html` support content type (music, podcasts and videos), music genre, and language-oriented searches. Genre and language selections are added to the search terms sent to the Invidious-compatible search service. These providers do not consistently expose structured genre or language metadata for every result, so the filters guide the search rather than guarantee an exact metadata match. Content-type labels are also heuristic.

## Deploy on Netlify

1. Import `EML0073/Unblocked-Music` from GitHub in Netlify.
2. Keep the build command empty.
3. Set the publish directory to `.`.
4. The repository's `netlify.toml` configures the serverless functions in `netlify/functions`.
5. Deploy the site.

The audio resolver and search function use public Invidious-compatible instances. Those instances are third-party services and can become unavailable, change behavior, or restrict requests. A successful Netlify deployment does not guarantee every video will have a playable audio stream.

## Playback behavior

- Search by title or paste a YouTube URL.
- Audio is played through an HTML audio element using a resolved audio stream.
- Clicking the artwork switches to the official YouTube embedded video player; clicking again returns to the cover and resumes audio near the same timestamp.
- The video player has no visible controls and does not receive pointer interaction.
- Favorites, playlists, listening history, language preferences and blocked items are stored in the browser's local storage.

## Important

UNBLOCKEDmusic is an independent interface and is not affiliated with YouTube or Invidious. Respect copyright, applicable law, and the terms of the services and content providers you use. The external instances are not controlled by UNBLOCKEDmusic.

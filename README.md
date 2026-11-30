# Musikea

Musikea is a YouTube search and listening interface.

## Deploy on Netlify

1. Import `EML0073/musikea` from GitHub in Netlify.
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
- Content labels (MUSIC, PODCAST, VIDEO) are heuristic labels based on available title/author metadata and may not always be correct.

## Important

Musikea is an independent interface and is not affiliated with YouTube or Invidious. Respect copyright, applicable law, and the terms of the services and content providers you use. The external instances are not controlled by Musikea.

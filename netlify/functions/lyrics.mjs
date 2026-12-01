export default async (req) => {
  const url = new URL(req.url);
  const title = (url.searchParams.get("title") || "").trim();
  const artist = (url.searchParams.get("artist") || "").trim();
  if (!title) return Response.json({ error: "Missing track title" }, { status: 400 });

  const params = new URLSearchParams({ track_name: title });
  if (artist) params.set("artist_name", artist);
  try {
    const response = await fetch("https://lrclib.net/api/search?" + params.toString(), {
      headers: { "User-Agent": "Musikea/1.0 (lyrics lookup)" },
      signal: AbortSignal.timeout(9000)
    });
    if (response.ok) {
      const results = await response.json();
      const match = Array.isArray(results) ? results.find(x => x.syncedLyrics || x.plainLyrics) : null;
      if (match) return Response.json({
        source: "LRCLIB",
        syncedLyrics: match.syncedLyrics || "",
        plainLyrics: match.plainLyrics || "",
        instrumental: !!match.instrumental
      }, { headers: { "Cache-Control": "public, max-age=3600" } });
    }
  } catch {}
  return Response.json({ error: "Lyrics not found for this track." }, { status: 404 });
};

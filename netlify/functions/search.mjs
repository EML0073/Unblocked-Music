const instances = [
  "https://invidious.schenkel.eti.br",
  "https://invidious.kemonomimi.nl",
  "https://echostreamz.com",
  "https://yt.chocolatemoo53.com",
  "https://eu.yt.chocolatemoo53.com"
];
const cache = new Map();
const CACHE_MS = 45_000;

export default async (req) => {
  const params = new URL(req.url).searchParams;
  const q = params.get("q")?.trim();
  const mode = params.get("mode") === "channel" ? "channel" : "video";
  if (!q) return Response.json({ error: "Missing search query" }, { status: 400 });

  const key = mode + ":" + q.toLowerCase();
  const cached = cache.get(key);
  if (cached && cached.until > Date.now()) {
    return Response.json(cached.data, { headers: cacheHeaders });
  }

  const lookups = instances.map(async host => {
    const response = await fetch(`${host}/api/v1/search?q=${encodeURIComponent(q)}&type=${mode}`, {
      headers: { Accept: "application/json", "User-Agent": "UNBLOCKEDmusic/1.0" },
      signal: AbortSignal.timeout(5200)
    });
    if (!response.ok) throw new Error("Search host unavailable");
    const results = await response.json();
    if (!Array.isArray(results)) throw new Error("Invalid search response");
    const items = mode === "channel"
      ? results.filter(x => x.type === "channel" && (x.authorId || x.channelId || x.id)).slice(0, 20).map(x => ({
          id: normalizeChannelId(x.authorId || x.channelId || x.id),
          title: x.author || x.authorName || "YouTube channel",
          author: x.author || x.authorName || "",
          description: x.description || "",
          subscribers: x.subCount || x.subscriberCount || 0,
          thumbnail: x.authorThumbnails?.at(-1)?.url || x.authorThumbnails?.[0]?.url || "",
          type: "channel"
        }))
      : results.filter(x => x.type === "video" && x.videoId).slice(0, 24).map(x => ({
          id: x.videoId,
          title: x.title || "Untitled",
          author: x.author || "",
          duration: x.lengthSeconds || 0,
          thumbnail: `https://i.ytimg.com/vi/${x.videoId}/hqdefault.jpg`,
          published: x.publishedText || "",
          views: x.viewCount || 0,
          type: classify(x)
        }));
    if (!items.length) throw new Error("No matching results on this host");
    return { results: items, mode };
  });

  try {
    const data = await Promise.any(lookups);
    cache.set(key, { data, until: Date.now() + CACHE_MS });
    return Response.json(data, { headers: cacheHeaders });
  } catch {
    return Response.json({ error: "Search services are temporarily unavailable. Try again shortly." }, { status: 503 });
  }
};

const cacheHeaders = {
  "Cache-Control": "public, max-age=45, stale-while-revalidate=180"
};

function normalizeChannelId(value) {
  const raw = String(value || "").trim();
  const urlMatch = raw.match(/(?:youtube\.com)?\/(?:channel\/)?(@[\w.-]+|UC[\w-]+)/i);
  if (urlMatch) return urlMatch[1];
  return raw.replace(/^\/+|\/+$/g, "").replace(/^channel\//i, "");
}

function classify(item) {
  const text = `${item.title || ""} ${item.author || ""} ${item.type || ""}`.toLowerCase();
  if (/podcast|episode|episodio|ep\.?\s?\d+|interview|entrevista/.test(text)) return "podcast";
  if (/- topic$/.test((item.author || "").toLowerCase()) || /official audio|lyrics|lyric video|music video|audio oficial|videoclip/.test(text)) return "music";
  return "video";
}

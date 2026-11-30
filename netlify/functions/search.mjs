const instances = [
  "https://invidious.schenkel.eti.br",
  "https://invidious.kemonomimi.nl",
  "https://echostreamz.com",
  "https://yt.chocolatemoo53.com",
  "https://eu.yt.chocolatemoo53.com"
];

export default async (req) => {
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return Response.json({ error: "Missing search query" }, { status: 400 });

  for (const host of instances) {
    try {
      const response = await fetch(`${host}/api/v1/search?q=${encodeURIComponent(q)}&type=video`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) continue;
      const results = await response.json();
      const items = results.filter(x => x.type === "video" && x.videoId).slice(0, 12).map(x => ({
        id: x.videoId,
        title: x.title || "Untitled",
        author: x.author || "",
        duration: x.lengthSeconds || 0,
        thumbnail: x.videoThumbnails?.find(t => t.quality === "high")?.url || `https://i.ytimg.com/vi/${x.videoId}/hqdefault.jpg`,
        published: x.publishedText || "",
        views: x.viewCount || 0,
        type: classify(x)
      }));
      return Response.json({ results: items }, { headers: { "Cache-Control": "public, max-age=60" } });
    } catch {}
  }
  return Response.json({ error: "Search services are temporarily unavailable. Try again shortly." }, { status: 503 });
};

function classify(item) {
  const text = `${item.title || ""} ${item.author || ""} ${item.type || ""}`.toLowerCase();
  if (/podcast|episode|episodio|ep\.?\s?\d+|interview|entrevista/.test(text)) return "podcast";
  if (/- topic$/.test((item.author || "").toLowerCase()) || /official audio|lyrics|lyric video|music video|audio oficial|videoclip/.test(text)) return "music";
  return "video";
}

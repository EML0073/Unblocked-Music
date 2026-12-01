const instances = [
  "https://invidious.schenkel.eti.br",
  "https://invidious.kemonomimi.nl",
  "https://echostreamz.com",
  "https://yt.chocolatemoo53.com",
  "https://eu.yt.chocolatemoo53.com"
];

export default async (req) => {
  const params = new URL(req.url).searchParams;
  const id = params.get("id")?.trim();
  if (!id || !/^[\\w-]+$/.test(id)) return Response.json({ error: "Invalid channel ID" }, { status: 400 });

  for (const host of instances) {
    try {
      const response = await fetch(`${host}/api/v1/channels/${encodeURIComponent(id)}/videos?sort_by=newest`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(9000)
      });
      if (!response.ok) continue;
      const data = await response.json();
      const results = Array.isArray(data) ? data : data.videos || [];
      const videos = results.filter(x => x.videoId).slice(0, 30).map(x => ({
        id: x.videoId,
        title: x.title || "Untitled",
        author: x.author || "",
        duration: x.lengthSeconds || 0,
        thumbnail: `https://i.ytimg.com/vi/${x.videoId}/hqdefault.jpg`,
        published: x.publishedText || "",
        views: x.viewCount || 0,
        type: "video"
      }));
      return Response.json({ results: videos }, { headers: { "Cache-Control": "public, max-age=60" } });
    } catch {}
  }
  return Response.json({ error: "This channel's videos are temporarily unavailable." }, { status: 503 });
};

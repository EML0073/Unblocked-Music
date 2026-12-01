const instances = [
  "https://invidious.schenkel.eti.br",
  "https://invidious.kemonomimi.nl",
  "https://echostreamz.com",
  "https://yt.chocolatemoo53.com",
  "https://eu.yt.chocolatemoo53.com"
];

export default async (req) => {
  const raw = new URL(req.url).searchParams.get("id") || "";
  const id = normalizeChannelId(raw);
  if (!id || !/^(?:UC[\w-]{20,}|@[\w.-]{2,}|[\w-]{3,})$/.test(id)) {
    return Response.json({ error: "Invalid channel ID" }, { status: 400 });
  }

  const attempts = instances.map(async host => {
    const endpoints = [
      `${host}/api/v1/channels/${encodeURIComponent(id)}/videos?sort_by=newest`,
      `${host}/api/v1/channels/${encodeURIComponent(id)}/videos`
    ];
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          headers: { Accept: "application/json", "User-Agent": "UNBLOCKEDmusic/1.0" },
          signal: AbortSignal.timeout(6500)
        });
        if (!response.ok) continue;
        const data = await response.json();
        const list = Array.isArray(data) ? data : data.videos || data.relatedStreams || [];
        const videos = list.filter(x => x.videoId || x.video_id).slice(0, 30).map(x => ({
          id: x.videoId || x.video_id,
          title: x.title || "Untitled",
          author: x.author || x.authorName || "",
          duration: x.lengthSeconds || x.length_seconds || 0,
          thumbnail: `https://i.ytimg.com/vi/${x.videoId || x.video_id}/hqdefault.jpg`,
          published: x.publishedText || x.published || "",
          views: x.viewCount || x.view_count || 0,
          type: "video"
        }));
        if (videos.length) return videos;
      } catch {}
    }
    throw new Error('No videos returned by this instance');
  });

  try {
    const videos = await Promise.any(attempts);
    return Response.json({ results: videos }, { headers: { "Cache-Control": "public, max-age=60" } });
  } catch {
    return Response.json({ error: "This channel's videos are temporarily unavailable. Try again shortly." }, { status: 503 });
  }
};

function normalizeChannelId(value) {
  let id = String(value || "").trim();
  try {
    if (/^https?:\/\//i.test(id)) id = new URL(id).pathname;
  } catch {}
  id = id.replace(/^\/+|\/+$/g, "");
  id = id.replace(/^channel\//i, "").replace(/^@/, "@");
  const channelMatch = id.match(/(?:^|\/)(UC[\w-]{20,})$/);
  if (channelMatch) return channelMatch[1];
  const handleMatch = id.match(/(?:^|\/)(@[\w.-]{2,})$/);
  if (handleMatch) return handleMatch[1];
  return id;
}

const instances = [
  "https://inv.nadeko.net",
  "https://invidious.nerdvpn.de",
  "https://yt.chocolatemoo53.com",
  "https://invidious.tiekoetter.com"
];

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[\w-]{11}$/.test(id)) return Response.json({ error: "Invalid YouTube video ID" }, { status: 400 });

  const results = await Promise.all(instances.map(async host => {
    try {
      const response = await fetch(`${host}/api/v1/videos/${id}`, {
        headers: { Accept: "application/json", "User-Agent": "Musikea/1.0" },
        signal: AbortSignal.timeout(8500)
      });
      if (!response.ok) return null;
      const data = await response.json();
      const formats = (data.adaptiveFormats || [])
        .filter(f => (f.type || f.mimeType || "").toLowerCase().startsWith("audio") && f.url)
        .map(f => ({
          url: f.url,
          type: f.type || f.mimeType || "",
          bitrate: Number(f.bitrate || 0),
          encoding: f.encoding || "",
          host,
          itag: String(f.itag || "")
        }));
      if (!formats.length) return null;
      formats.sort((a, b) => {
        const aOpus = /opus/i.test(a.type + " " + a.encoding) ? 1 : 0;
        const bOpus = /opus/i.test(b.type + " " + b.encoding) ? 1 : 0;
        return bOpus - aOpus || b.bitrate - a.bitrate;
      });
      return { host, data, formats };
    } catch {
      return null;
    }
  }));

  const available = results.filter(Boolean);
  if (!available.length) {
    return Response.json({ error: "Audio is currently unavailable. Try another track in a moment." }, { status: 503 });
  }

  const primary = available[0];
  const candidates = available.flatMap(x => x.formats.flatMap(format => {
    const proxied = format.itag
      ? `${x.host}/latest_version?id=${encodeURIComponent(id)}&itag=${encodeURIComponent(format.itag)}&local=true`
      : null;
    return [
      ...(proxied ? [{ ...format, url: proxied, proxied: true }] : []),
      { ...format, proxied: false }
    ];
  }));
  const seen = new Set();
  const audioCandidates = candidates.filter(x => {
    if (seen.has(x.url)) return false;
    seen.add(x.url);
    return true;
  }).slice(0, 20);

  return Response.json({
    id,
    title: primary.data.title || "YouTube video",
    author: primary.data.author || "",
    duration: Number(primary.data.lengthSeconds || 0),
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    audioUrl: audioCandidates[0]?.url,
    audioType: audioCandidates[0]?.type || "",
    audioCandidates,
    type: classify(primary.data)
  }, { headers: { "Cache-Control": "no-store" } });
};

function classify(data) {
  const title = (data.title || "").toLowerCase();
  const author = (data.author || "").toLowerCase();
  if (/podcast|episode|episodio|interview|entrevista/.test(title)) return "podcast";
  if (author.endsWith("- topic") || /official audio|lyrics|lyric video|music video|audio oficial|videoclip/.test(title)) return "music";
  return "video";
}

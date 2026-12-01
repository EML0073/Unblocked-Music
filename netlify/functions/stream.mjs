const instances = [
  "https://inv.nadeko.net",
  "https://invidious.nerdvpn.de",
  "https://yt.chocolatemoo53.com",
  "https://invidious.tiekoetter.com"
];

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[\w-]{11}$/.test(id)) return Response.json({ error: "Invalid YouTube video ID" }, { status: 400 });

  const requestUrl = new URL(req.url);
  const attempt = Math.max(0, Number(requestUrl.searchParams.get("retry") || 0));
  const equalizerRequested = requestUrl.searchParams.get("eq") === "1";
  const orderedInstances = instances.map((_, i) => instances[(i + attempt) % instances.length]);
  const lookups = orderedInstances.map(async host => {
    const response = await fetch(`${host}/api/v1/videos/${id}`, {
      headers: { Accept: "application/json", "User-Agent": "UNBLOCKEDmusic/1.0" },
      signal: AbortSignal.timeout(5200)
    });
    if (!response.ok) throw new Error("Instance unavailable");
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
    if (!formats.length) throw new Error("No audio formats");
    formats.sort((a, b) => {
      const opusA = /opus/i.test(a.type + " " + a.encoding) ? 1 : 0;
      const opusB = /opus/i.test(b.type + " " + b.encoding) ? 1 : 0;
      return opusB - opusA || b.bitrate - a.bitrate;
    });
    return { host, data, formats };
  });

  let primary;
  try {
    primary = await Promise.any(lookups);
  } catch {
    return Response.json({ error: "Audio is currently unavailable. Try another track in a moment." }, { status: 503 });
  }

  const candidates = primary.formats.slice(0, 4).flatMap(format => {
    const proxied = format.itag
      ? `${primary.host}/latest_version?id=${encodeURIComponent(id)}&itag=${encodeURIComponent(format.itag)}&local=true`
      : null;
    const direct = { ...format, proxied: false };
    const proxy = proxied ? { ...format, url: proxied, proxied: true } : null;
    return equalizerRequested ? [...(proxy ? [proxy] : []), direct] : [direct, ...(proxy ? [proxy] : [])];
  });
  const seen = new Set();
  const audioCandidates = candidates.filter(x => {
    if (seen.has(x.url)) return false;
    seen.add(x.url);
    return true;
  }).slice(0, 8);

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
  }, { headers: { "Cache-Control": "public, max-age=12, stale-while-revalidate=20" } });
};

function classify(data) {
  const title = (data.title || "").toLowerCase();
  const author = (data.author || "").toLowerCase();
  if (/podcast|episode|episodio|interview|entrevista/.test(title)) return "podcast";
  if (author.endsWith("- topic") || /official audio|lyrics|lyric video|music video|audio oficial|videoclip/.test(title)) return "music";
  return "video";
}

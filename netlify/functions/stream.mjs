const instances = [
  "https://invidious.schenkel.eti.br",
  "https://invidious.kemonomimi.nl",
  "https://echostreamz.com",
  "https://yt.chocolatemoo53.com",
  "https://eu.yt.chocolatemoo53.com"
];

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[\w-]{11}$/.test(id)) return Response.json({ error: "Invalid YouTube video ID" }, { status: 400 });

  for (const host of instances) {
    try {
      const response = await fetch(`${host}/api/v1/videos/${id}`, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) continue;
      const data = await response.json();
      const formats = (data.adaptiveFormats || []).filter(f => f.type?.startsWith("audio") && f.url);
      if (!formats.length) continue;
      const preferred = formats.sort((a,b) => Number(b.bitrate || 0) - Number(a.bitrate || 0));
      const audio = preferred.find(f => /opus/i.test(f.type || "")) || preferred[0];
      return Response.json({
        id,
        title: data.title || "YouTube video",
        author: data.author || "",
        duration: Number(data.lengthSeconds || 0),
        thumbnail: data.videoThumbnails?.find(t => t.quality === "maxres")?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        audioUrl: audio.url,
        audioType: audio.type,
        type: classify(data)
      }, { headers: { "Cache-Control": "no-store" } });
    } catch {}
  }
  return Response.json({ error: "Audio is unavailable from the current streaming instances." }, { status: 503 });
};

function classify(data) {
  const title = (data.title || "").toLowerCase();
  const author = (data.author || "").toLowerCase();
  if (/podcast|episode|episodio|interview|entrevista/.test(title)) return "podcast";
  if (author.endsWith("- topic") || /official audio|lyrics|lyric video|music video|audio oficial|videoclip/.test(title)) return "music";
  return "video";
}

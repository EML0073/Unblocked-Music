const lyricInstances = [
  "https://invidious.schenkel.eti.br",
  "https://invidious.kemonomimi.nl",
  "https://yt.chocolatemoo53.com",
  "https://eu.yt.chocolatemoo53.com"
];
const memoryCache = new Map();

export default async (req) => {
  const url = new URL(req.url);
  const rawTitle = url.searchParams.get("title") || "";
  const artist = (url.searchParams.get("artist") || "").replace(/\s+-\s+Topic$/i, "").trim();
  const title = cleanTitle(rawTitle, artist);
  const videoId = url.searchParams.get("id") || "";
  const duration = Number(url.searchParams.get("duration") || 0);
  if (!title) return Response.json({ error: "Missing track title" }, { status: 400 });

  const cacheKey = [title, artist, videoId, duration].join("|").toLowerCase();
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.until > Date.now()) return Response.json(cached.data, cacheHeaders);

  const syncedTasks = [
    lrclibLyrics(title, artist, duration, true),
    lyricsPlus(title, artist, duration),
    ...(videoId && /^[\w-]{11}$/.test(videoId) ? [youtubeCaptions(videoId)] : [])
  ];
  const plainTasks = [lrclibLyrics(title, artist, duration, false), lyricsOvh(title, artist)];
  const syncedLookup = Promise.any(syncedTasks).catch(() => null);
  const plainLookup = Promise.any(plainTasks).catch(() => null);
  const synced = await Promise.race([syncedLookup, delay(1800)]);
  if (synced?.syncedLyrics) return respond(cacheKey, synced);
  const plain = await Promise.race([plainLookup, delay(3200)]);
  if (plain) return respond(cacheKey, plain);
  const lateSynced = await Promise.race([syncedLookup, delay(1800)]);
  const result = lateSynced || synced;
  if (result && (result.plainLyrics || result.syncedLyrics)) return respond(cacheKey, result);

  return Response.json({ error: "Lyrics not found for this track." }, {
    status: 404,
    headers: { "Cache-Control": "public, max-age=900" }
  });
};

function respond(key, data) {
  memoryCache.set(key, { data, until: Date.now() + 6 * 60 * 60 * 1000 });
  return Response.json(data, cacheHeaders);
}
const cacheHeaders = { "Cache-Control": "public, max-age=21600, stale-while-revalidate=86400" };
function delay(ms) { return new Promise(resolve => setTimeout(() => resolve(null), ms)); }

function cleanTitle(value, artist = "") {
  let title = String(value).trim();
  if (artist) {
    const lowerTitle = title.toLowerCase(), lowerArtist = artist.toLowerCase();
    if (lowerTitle.startsWith(lowerArtist)) title = title.slice(artist.length).replace(/^\s*[-|–:]\s*/, "");
    if (title.toLowerCase().endsWith(lowerArtist)) title = title.slice(0, -artist.length).replace(/\s*[-|–:]\s*$/, "");
  }
  return title.replace(/\s*[-|–]\s*(official\s*)?(audio|video|music video|lyric video|lyrics|visualizer|4k|hd).*$/i, "")
    .replace(/\s*\((official|lyrics?|audio|video|visualizer|hd|4k)[^)]*\)/ig, "")
    .replace(/\s*\[[^\]]*(official|lyrics?|audio|video|visualizer|hd|4k)[^\]]*\]/ig, "")
    .replace(/\s+/g, " ").trim();
}

function normalizeLyrics(data, source) {
  if (!data || typeof data !== "object") return null;
  const root = data.data || data.result || data;
  const lyricObject = root.lyrics && typeof root.lyrics === "object" ? root.lyrics : {};
  let synced = root.syncedLyrics || root.synced_lyrics || root.lrc || lyricObject.syncedLyrics || lyricObject.lrc || "";
  let plain = root.plainLyrics || root.plain_lyrics || (typeof root.lyrics === "string" ? root.lyrics : "") || root.text || lyricObject.plainLyrics || "";
  if (typeof plain !== "string") plain = "";
  if (typeof synced !== "string") synced = "";
  if (!synced && typeof root.ttml === "string") synced = ttmlToLrc(root.ttml);
  if (!synced && typeof root.lyrics === "string" && /<tt\b|<p\b/i.test(root.lyrics)) synced = ttmlToLrc(root.lyrics);
  const lineItems = root.lines || lyricObject.lines || (Array.isArray(root.lyrics) ? root.lyrics : null);
  if (!synced && Array.isArray(lineItems)) {
    const rows = lineItems.map(line => {
      const ms = Number(line.startTimeMs ?? line.start_time_ms ?? line.timeMs);
      const rawTime = line.startTime ?? line.time ?? line.timestamp;
      let sec = Number(rawTime ?? (Number.isFinite(ms) ? ms / 1000 : NaN));
      if (!Number.isFinite(sec) && typeof rawTime === "string") {
        const parts = rawTime.match(/(?:(\d+):)?(\d{2}):(\d{2})(?:\.(\d+))?/);
        if (parts) sec = Number(parts[1] || 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]) + Number("0." + (parts[4] || "0"));
      }
      const rawText = line.words ?? line.text ?? line.lyrics ?? "";
      const text = (Array.isArray(rawText) ? rawText.map(word => typeof word === "string" ? word : (word.text || word.word || "")).join("") : String(rawText)).trim();
      if (!text || !Number.isFinite(sec)) return null;
      const minutes = Math.floor(sec / 60), seconds = (sec % 60).toFixed(2).padStart(5, "0");
      return "[" + String(minutes).padStart(2, "0") + ":" + seconds + "]" + text;
    }).filter(Boolean);
    synced = rows.join("\n");
  }
  if (!synced && typeof root.lyrics === "string" && /\[\d{1,2}:\d{2}/.test(root.lyrics)) synced = root.lyrics;
  if (!plain && synced) plain = synced.replace(/^\[\d{1,2}:\d{2}(?:\.\d+)?\]/gm, "").trim();
  if (!synced && !plain) return null;
  return { source, syncedLyrics: synced, plainLyrics: plain, instrumental: !!root.instrumental };
}

async function fetchJson(url, timeout = 5200, headers = {}) {
  const response = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "UNBLOCKEDmusic/1.0", ...headers }, signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error("Lyrics provider unavailable");
  return response.json();
}

async function lrclibLyrics(title, artist, duration, syncedOnly) {
  const variants = [...new Set([title, cleanTitle(title)].filter(Boolean))];
  const tasks = variants.map(async name => {
    const params = new URLSearchParams({ track_name: name });
    if (artist) params.set("artist_name", artist);
    if (duration > 0) params.set("duration", String(Math.round(duration)));
    const data = await fetchJson("https://lrclib.net/api/search?" + params, 5500);
    if (!Array.isArray(data)) throw new Error("No lyrics");
    const scored = data.map(item => {
      const track = String(item.trackName || "").toLowerCase();
      const by = String(item.artistName || "").toLowerCase();
      const titleScore = track === name.toLowerCase() ? 4 : track.includes(name.toLowerCase()) || name.toLowerCase().includes(track) ? 2 : 0;
      const artistScore = !artist ? 0 : by === artist.toLowerCase() ? 3 : by.includes(artist.toLowerCase()) || artist.toLowerCase().includes(by) ? 1 : -2;
      const durationScore = duration && item.duration ? Math.max(-2, 2 - Math.abs(Number(item.duration) - duration) / 5) : 0;
      return { item, score: titleScore + artistScore + durationScore };
    }).sort((a,b) => b.score - a.score);
    for (const { item } of scored) {
      const normalized = normalizeLyrics(item, "LRCLIB");
      if (normalized && (!syncedOnly || normalized.syncedLyrics)) return normalized;
    }
    throw new Error("No matching LRCLIB lyrics");
  });
  return Promise.any(tasks);
}

async function lyricsPlus(title, artist, duration) {
  if (!artist) throw new Error("Artist required");
  const params = new URLSearchParams({ title, artist });
  if (duration > 0) params.set("duration", String(duration));
  const data = await fetchJson("https://lyricsplus.prjktla.my.id/v2/lyrics/get?" + params, 6000, {
    "X-Client-Package": "UNBLOCKEDmusic <https://github.com/EML0073/Unblocked-Music>"
  });
  const result = normalizeLyrics(data, "LyricsPlus");
  if (!result?.syncedLyrics) throw new Error("No synced LyricsPlus lyrics");
  return result;
}

async function lyricsOvh(title, artist) {
  if (!artist) throw new Error("Artist required");
  const url = "https://api.lyrics.ovh/v1/" + encodeURIComponent(artist) + "/" + encodeURIComponent(title);
  const data = await fetchJson(url, 5500);
  const plainLyrics = String(data.lyrics || "").trim();
  if (!plainLyrics) throw new Error("No lyrics");
  return { source: "Lyrics.ovh", syncedLyrics: "", plainLyrics, instrumental: false };
}

async function youtubeCaptions(videoId) {
  const tasks = lyricInstances.map(async host => {
    const data = await fetchJson(`${host}/api/v1/captions/${videoId}`, 5000);
    const captions = data.captions || [];
    if (!captions.length) throw new Error("No captions");
    const chosen = captions.find(x => /lyrics|song/i.test(x.label || "")) || captions.find(x => /^en/i.test(x.languageCode || "")) || captions[0];
    const captionUrl = new URL(chosen.url, host).href;
    const response = await fetch(captionUrl, { headers: { "User-Agent": "UNBLOCKEDmusic/1.0" }, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("Caption fetch failed");
    const vtt = await response.text();
    const syncedLyrics = vttToLrc(vtt);
    if (!syncedLyrics) throw new Error("Empty captions");
    const plainLyrics = syncedLyrics.replace(/^\[\d{2}:\d{2}\.\d{2}\]/gm, "").trim();
    return { source: "YouTube captions (" + (chosen.label || chosen.languageCode || "auto") + ")", syncedLyrics, plainLyrics, instrumental: false };
  });
  return Promise.any(tasks);
}

function ttmlToLrc(ttml) {
  const out = [];
  const pattern = /<p\b[^>]*(?:begin|start)=["']([^"']+)["'][^>]*>([\s\S]*?)<\/p>/gi;
  for (const match of String(ttml).matchAll(pattern)) {
    const time = match[1].match(/(?:(\d+):)?(\d{2}):(\d{2})(?:\.(\d+))?/);
    if (!time) continue;
    const seconds = Number(time[1] || 0) * 3600 + Number(time[2]) * 60 + Number(time[3]) + Number("0." + (time[4] || "0"));
    const minutes = Math.floor(seconds / 60), remainder = (seconds % 60).toFixed(2).padStart(5, "0");
    const text = match[2].replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
    if (text) out.push("[" + String(minutes).padStart(2, "0") + ":" + remainder + "]" + text);
  }
  return out.join("\n");
}

function vttToLrc(vtt) {
  const lines = String(vtt).replace(/\r/g, "").split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/(?:(\d{2}):)?(\d{2}):(\d{2})[.,](\d{3})\s+-->\s+/);
    if (!match) continue;
    const total = (Number(match[1] || 0) * 3600) + Number(match[2]) * 60 + Number(match[3]) + Number(match[4]) / 1000;
    const text = [];
    for (let j = i + 1; j < lines.length && lines[j].trim(); j++) {
      if (/^(NOTE|STYLE|REGION)/.test(lines[j])) break;
      text.push(lines[j].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim());
    }
    const clean = text.join(" ").trim();
    if (clean) {
      const minutes = Math.floor(total / 60), seconds = (total % 60).toFixed(2).padStart(5, "0");
      out.push(`[${String(minutes).padStart(2, "0")}:${seconds}]${clean}`);
    }
  }
  return out.join("\n");
}

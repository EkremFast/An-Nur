// Finds new YouTube Shorts for the admin to review on review.html.
// Run by .github/workflows/find-videos.yml once a day, or by hand: node tools/find-videos.mjs
// Reads finder.txt (search terms and channels) and links.txt, writes candidates.json.
import fs from "node:fs";
import vm from "node:vm";

const ctx = { URL }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync("links.js", "utf8") + ";this.parseLinks=parseLinks;this.idFor=idFor;this.looksAi=looksAi;", ctx);
const { parseLinks, idFor, looksAi } = ctx;

const MAX_PER_SOURCE = 6, MAX_CHANNELS = 25, KEEP_DAYS = 60, MAX_ITEMS = 600;
const HEADERS = { "Accept-Language": "en-US,en;q=0.9", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36" };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const config = fs.existsSync("finder.txt") ? fs.readFileSync("finder.txt", "utf8") : "";
const searches = [], channels = new Set(), aiChannels = new Set();
for (const line of config.split(/\r?\n/)) {
  const ai = line.trim().match(/^ai channel\s*:\s*(.+)$/i);
  if (ai) { aiChannels.add(ai[1].trim().replace(/^https?:\/\/(www\.)?(youtube|instagram)\.com\//, "").replace(/^@/, "").toLowerCase()); continue; }
  const m = line.trim().match(/^(search|channel)\s*:\s*(.+)$/i);
  if (!m) continue;
  if (m[1].toLowerCase() === "search") searches.push(m[2].trim());
  else channels.add(m[2].trim().replace(/^https?:\/\/(www\.)?youtube\.com\//, "").replace(/^@?/, "@"));
}

const library = parseLinks(fs.existsSync("links.txt") ? fs.readFileSync("links.txt", "utf8") : "");
const known = new Set(library.map(v => v.id));
let old = { items: [] };
try { old = JSON.parse(fs.readFileSync("candidates.json", "utf8")); } catch {}
const cutoff = Date.now() - KEEP_DAYS * 864e5;
const items = (old.items || []).filter(x => !known.has(x.id) && Date.parse(x.found) > cutoff);
const have = new Set(items.map(x => x.id));

async function page(url) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.text();
    } catch (e) { if (i >= 2) throw e; await sleep(3000 * (i + 1)); }
  }
}
function initialData(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  return m ? JSON.parse(m[1]) : null;
}
// Pull Shorts out of a YouTube results or channel page.
function shortsIn(data) {
  const out = [];
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(walk);
    const s = o.shortsLockupViewModel;
    if (s) {
      const id = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId || (s.entityId || "").replace(/^shorts-shelf-item-/, "");
      const title = s.overlayMetadata?.primaryText?.content || (s.accessibilityText || "").replace(/, [\d.,]+\s*\w* views?.*$/i, "");
      if (id) out.push({ videoId: id, title });
    }
    const rr = o.reelItemRenderer;
    if (rr?.videoId) out.push({ videoId: rr.videoId, title: rr.headline?.simpleText || "" });
    for (const k in o) walk(o[k]);
  })(data);
  return out;
}
async function oembed(videoUrl) {
  const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(videoUrl)}`, { headers: HEADERS });
  return r.ok ? r.json() : null;
}
function add(found, source, channel) {
  let n = 0;
  for (const f of found) {
    if (n >= MAX_PER_SOURCE) break;
    const v = { platform: "youtube", embedId: f.videoId };
    const id = idFor(v);
    if (known.has(id) || have.has(id)) continue;
    have.add(id); n++;
    items.push({ id, url: `https://www.youtube.com/shorts/${f.videoId}`, title: (f.title || "").slice(0, 200), channel: channel || "", source, found: new Date().toISOString() });
  }
  return n;
}

// Channels of videos already in the feed
for (const v of library.filter(v => v.platform === "youtube").slice(-80)) {
  if (channels.size >= MAX_CHANNELS) break;
  try { const o = await oembed(v.url); const h = o?.author_url?.match(/youtube\.com\/(@[^/?#]+)/)?.[1]; if (h) channels.add(decodeURIComponent(h)); } catch (e) { console.log("oembed", v.url, e.message); }
  await sleep(150);
}

let total = 0;
for (const ch of channels) {
  try {
    const found = shortsIn(initialData(await page(`https://www.youtube.com/${encodeURIComponent(ch).replace("%40", "@")}/shorts`)));
    const n = add(found, `channel ${ch}`, ch); total += n;
    console.log(`${ch}: ${found.length} shorts, ${n} new`);
  } catch (e) { console.log(`${ch}: skipped (${e.message})`); }
  await sleep(800);
}
for (const q of searches) {
  try {
    const found = shortsIn(initialData(await page(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIYAQ%253D%253D`)));
    const n = add(found, `search "${q}"`, ""); total += n;
    console.log(`search "${q}": ${found.length} shorts, ${n} new`);
  } catch (e) { console.log(`search "${q}": skipped (${e.message})`); }
  await sleep(800);
}

// Fill in channel names for search results
for (const x of items.filter(x => !x.channel).slice(0, 150)) {
  try { const o = await oembed(x.url); if (o) { x.channel = o.author_name || ""; if (!x.title) x.title = o.title || ""; } } catch {}
  await sleep(120);
}

// ---------- AI detection ----------
// Checks titles (and Instagram captions) for signs of AI, plus channels listed as "ai channel:" in finder.txt.
// Results go to ai.json, which the site uses for the "Hide AI videos" setting.
let aiData = { checked: {} };
try { aiData = JSON.parse(fs.readFileSync("ai.json", "utf8")); } catch {}
const isAiChannel = (...names) => names.filter(Boolean).some(n => aiChannels.has(String(n).replace(/^@/, "").toLowerCase()));
async function checkVideo(v) {
  if (v.platform === "youtube") {
    const o = await oembed(`https://www.youtube.com/shorts/${v.embedId}`).catch(() => null);
    if (!o) return null;
    const handle = decodeURIComponent((o.author_url || "").match(/youtube\.com\/@([^/?#]+)/)?.[1] || "");
    const why = isAiChannel(handle, o.author_name) ? "AI channel" : looksAi(o.title);
    return { ai: !!why, why, title: (o.title || "").slice(0, 200), channel: o.author_name || "" };
  }
  if (v.platform === "instagram") {
    try {
      const html = await page(`https://www.instagram.com/${v.kind || "reel"}/${v.embedId}/embed/captioned/`);
      const user = (html.match(/class="UsernameText"[^>]*>([^<]+)</) || [])[1] || "";
      const cap = ((html.match(/class="Caption"[^>]*>([\s\S]*?)<div class="CaptionComments/) || [])[1] || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 600);
      if (!user && !cap) return null;
      const why = isAiChannel(user) ? "AI account" : looksAi(cap);
      // Reel length, so the feed can send the reel back to its start when it ends.
      const dur = +((html.match(/\\?"video_duration\\?"\s*:\s*([\d.]+)/) || [])[1] || 0);
      return { ai: !!why, why, title: cap.slice(0, 200), channel: user, duration: dur || null };
    } catch { return null; }
  }
  return null;
}
const toCheck = [...library, ...items.map(x => ({ ...parseLinks(x.url)[0], id: x.id }))].filter(v => v && v.platform && (!aiData.checked[v.id] || (v.platform === "instagram" && !("duration" in aiData.checked[v.id]))));
let aiFound = 0;
for (const v of toCheck.slice(0, 400)) {
  const r = await checkVideo(v);
  if (r) { aiData.checked[v.id] = r; if (r.ai) aiFound++; }
  await sleep(v.platform === "instagram" ? 1500 : 120);
}
// Channels on the AI list count even for videos checked before the channel was added.
for (const r of Object.values(aiData.checked)) if (!r.ai && isAiChannel(r.channel)) { r.ai = true; r.why = "AI channel"; }
fs.writeFileSync("ai.json", JSON.stringify(aiData, null, 1) + "\n");
for (const x of items) { const r = aiData.checked[x.id]; x.ai = !!(r && r.ai); if (r && !x.channel) x.channel = r.channel; }
console.log(`AI check: ${toCheck.length} checked, ${aiFound} look AI-made.`);

items.sort((a, b) => Date.parse(b.found) - Date.parse(a.found));
fs.writeFileSync("candidates.json", JSON.stringify({ updated: new Date().toISOString(), items: items.slice(0, MAX_ITEMS) }, null, 1) + "\n");
console.log(`Done: ${total} new, ${Math.min(items.length, MAX_ITEMS)} waiting for review.`);

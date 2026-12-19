// An-Nur: an admin-curated vertical video feed.
// No dependencies: run with `node server.js`. Data lives in data/videos.json.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "changeme";
const SITE_NAME = process.env.SITE_NAME || "An-Nur";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "videos.json");
const PUBLIC_DIR = path.join(__dirname, "public");

if (ADMIN_PASSWORD === "changeme") {
  console.warn("WARNING: ADMIN_PASSWORD is not set. Using the default 'changeme'. Set it before going live.");
}

// ---------- storage ----------
function load() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch { return []; }
}
function save(items) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

const STATS_FILE = path.join(DATA_DIR, "stats.json");
function loadStats() {
  try { return JSON.parse(fs.readFileSync(STATS_FILE, "utf8")); } catch { return {}; }
}
let stats = loadStats(), statsDirty = false;
setInterval(() => {
  if (!statsDirty) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(STATS_FILE + ".tmp", JSON.stringify(stats));
  fs.renameSync(STATS_FILE + ".tmp", STATS_FILE);
  statsDirty = false;
}, 5000).unref();
function parseTags(t) {
  const list = Array.isArray(t) ? t : String(t || "").split(",");
  return [...new Set(list.map(x => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
}

// ---------- link parsing ----------
async function resolveShortLink(url) {
  // vm.tiktok.com / vt.tiktok.com / tiktok.com/t/ links redirect to the full video URL.
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0" } });
    return res.url || url;
  } catch { return url; }
}

async function parseLink(raw) {
  let input = String(raw || "").trim();
  if (!input) throw new Error("Empty link");
  if (!/^https?:\/\//i.test(input)) input = "https://" + input;
  let u;
  try { u = new URL(input); } catch { throw new Error("Not a valid link"); }
  let host = u.hostname.replace(/^(www\.|m\.)/, "");

  // TikTok short links
  if (/^(vm|vt)\.tiktok\.com$/.test(host) || (host === "tiktok.com" && u.pathname.startsWith("/t/"))) {
    u = new URL(await resolveShortLink(u.href));
    host = u.hostname.replace(/^(www\.|m\.)/, "");
  }

  // YouTube (Shorts, watch, youtu.be, embed, live)
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    if (id) return { platform: "youtube", embedId: id };
  }
  if (host.endsWith("youtube.com")) {
    const v = u.searchParams.get("v");
    if (v) return { platform: "youtube", embedId: v };
    const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([\w-]{6,})/);
    if (m) return { platform: "youtube", embedId: m[2] };
  }

  // TikTok
  if (host.endsWith("tiktok.com")) {
    const m = u.pathname.match(/\/video\/(\d+)/) || u.pathname.match(/\/player\/v1\/(\d+)/);
    const who = u.pathname.match(/\/@([\w.-]+)/);
    if (m) return { platform: "tiktok", embedId: m[1], creator: who ? who[1].toLowerCase() : undefined };
  }

  // Instagram (reels and posts)
  if (host.endsWith("instagram.com")) {
    const m = u.pathname.match(/\/(reel|reels|p|tv)\/([\w-]+)/);
    if (m) return { platform: "instagram", embedId: m[2], kind: m[1] === "p" ? "p" : "reel" };
  }

  // Facebook (reels / videos)
  if (host.endsWith("facebook.com") || host === "fb.watch") {
    return { platform: "facebook", embedId: u.href };
  }

  // Vimeo
  if (host.endsWith("vimeo.com")) {
    const m = u.pathname.match(/(\d{5,})/);
    if (m) return { platform: "vimeo", embedId: m[1] };
  }

  // Direct video file
  if (/\.(mp4|webm|mov|m3u8)(\?|$)/i.test(u.pathname)) {
    return { platform: "video", embedId: u.href };
  }

  throw new Error("Unsupported link. Use YouTube, TikTok, Instagram, Facebook, Vimeo or a direct .mp4 link.");
}

// ---------- http helpers ----------
function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type === "application/json" ? JSON.stringify(body) : body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", c => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on("end", () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error("Bad JSON")); } });
    req.on("error", reject);
  });
}
function isAdmin(req) {
  const given = Buffer.from(String(req.headers["x-admin-password"] || ""));
  const real = Buffer.from(ADMIN_PASSWORD);
  return given.length === real.length && crypto.timingSafeEqual(given, real);
}
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

// ---------- routes ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  try {
    if (p === "/api/config" && req.method === "GET") return send(res, 200, { siteName: SITE_NAME });

    if (p === "/api/videos" && req.method === "GET") return send(res, 200, load());

    // Public, anonymous watch stats per video (used as a popularity hint by the feed)
    if (p === "/api/stats" && req.method === "GET") return send(res, 200, Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, { views: v.views, seconds: Math.round(v.seconds), skips: v.skips, opens: v.opens, shares: v.shares, viewers: Object.keys(v.viewers).length }])));

    // A viewer finished looking at a video: { videoId, viewerId, seconds, action }
    if (p === "/api/events" && req.method === "POST") {
      const b = await readBody(req);
      const id = String(b.videoId || "");
      if (!load().some(i => i.id === id)) return send(res, 404, { error: "Unknown video" });
      const s = stats[id] || (stats[id] = { views: 0, seconds: 0, skips: 0, opens: 0, shares: 0, viewers: {} });
      const sec = Math.max(0, Math.min(Number(b.seconds) || 0, 600));
      if (b.action === "open") s.opens++;
      else if (b.action === "share") s.shares++;
      else {
        s.views++; s.seconds += sec; if (sec < 2) s.skips++;
        const v = String(b.viewerId || "").slice(0, 40);
        if (v) s.viewers[v] = 1;
      }
      statsDirty = true;
      return send(res, 200, { ok: true });
    }

    if (p === "/api/login" && req.method === "POST") {
      return isAdmin(req) ? send(res, 200, { ok: true }) : send(res, 401, { error: "Wrong password" });
    }

    if (p.startsWith("/api/admin/")) {
      if (!isAdmin(req)) return send(res, 401, { error: "Wrong password" });

      // Add one or many links: { links: ["...", "..."], caption?: "..." }
      if (p === "/api/admin/videos" && req.method === "POST") {
        const body = await readBody(req);
        const links = Array.isArray(body.links) ? body.links : [body.url];
        const items = load();
        const added = [], errors = [];
        for (const link of links.map(s => String(s || "").trim()).filter(Boolean)) {
          try {
            const info = await parseLink(link);
            if ([...items, ...added].some(i => i.platform === info.platform && i.embedId === info.embedId)) {
              errors.push({ link, error: "Already in the feed" }); continue;
            }
            const item = { id: crypto.randomUUID(), url: link, ...info, caption: String(body.caption || "").slice(0, 300), tags: parseTags(body.tags), createdAt: new Date().toISOString() };
            added.push(item);
          } catch (e) { errors.push({ link, error: e.message }); }
        }
        save([...added, ...items]);
        return send(res, 200, { added, errors });
      }

      // Edit caption: PATCH /api/admin/videos/:id { caption }
      const m = p.match(/^\/api\/admin\/videos\/([\w-]+)$/);
      if (m && req.method === "PATCH") {
        const body = await readBody(req);
        const items = load();
        const item = items.find(i => i.id === m[1]);
        if (!item) return send(res, 404, { error: "Not found" });
        if (typeof body.caption === "string") item.caption = body.caption.slice(0, 300);
        if (body.tags !== undefined) item.tags = parseTags(body.tags);
        save(items);
        return send(res, 200, item);
      }
      if (m && req.method === "DELETE") {
        save(load().filter(i => i.id !== m[1]));
        delete stats[m[1]]; statsDirty = true;
        return send(res, 200, { ok: true });
      }

      // Reorder: PUT /api/admin/order { ids: [...] }
      if (p === "/api/admin/order" && req.method === "PUT") {
        const { ids = [] } = await readBody(req);
        const items = load();
        const byId = new Map(items.map(i => [i.id, i]));
        const ordered = ids.map(id => byId.get(id)).filter(Boolean);
        const rest = items.filter(i => !ids.includes(i.id));
        save([...ordered, ...rest]);
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: "Not found" });
    }

    // static files
    let file = p === "/" ? "/index.html" : p === "/admin" ? "/admin.html" : p;
    const full = path.normalize(path.join(PUBLIC_DIR, file));
    if (!full.startsWith(PUBLIC_DIR)) return send(res, 403, "Forbidden", "text/plain");
    fs.readFile(full, (err, buf) => {
      if (err) return send(res, 404, "Not found", "text/plain");
      res.writeHead(200, { "Content-Type": MIME[path.extname(full)] || "application/octet-stream" });
      res.end(buf);
    });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => console.log(`${SITE_NAME} running at http://localhost:${PORT}  (admin: /admin)`));

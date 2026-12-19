/* Shared link helpers, used by the feed (index.html) and the admin page (admin.html). */
function parseLink(raw) {
  let s = String(raw || "").trim();
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  const u = new URL(s);
  const h = u.hostname.replace(/^(www\.|m\.)/, "");
  const url = u.href;
  if (h === "youtu.be") return { platform: "youtube", embedId: u.pathname.slice(1).split("/")[0], url };
  if (h.endsWith("youtube.com")) {
    const v = u.searchParams.get("v") || (u.pathname.match(/^\/(shorts|embed|live)\/([\w-]{6,})/) || [])[2];
    if (v) return { platform: "youtube", embedId: v, url };
  }
  if (h.endsWith("tiktok.com")) {
    const id = (u.pathname.match(/\/video\/(\d+)/) || [])[1];
    const who = (u.pathname.match(/\/@([\w.-]+)/) || [])[1];
    if (id) return { platform: "tiktok", embedId: id, creator: who ? who.toLowerCase() : undefined, url };
    return { platform: "link", embedId: url, url }; // short links like vm.tiktok.com can't be embedded
  }
  if (h.endsWith("instagram.com")) {
    const m = u.pathname.match(/\/(reel|reels|p|tv)\/([\w-]+)/);
    if (m) return { platform: "instagram", embedId: m[2], kind: m[1] === "p" ? "p" : "reel", url };
  }
  if (h.endsWith("facebook.com") || h === "fb.watch") return { platform: "facebook", embedId: url, url };
  if (h.endsWith("vimeo.com")) { const m = u.pathname.match(/(\d{5,})/); if (m) return { platform: "vimeo", embedId: m[1], url }; }
  if (/\.(mp4|webm|mov)(\?|$)/i.test(u.pathname)) return { platform: "video", embedId: url, url };
  return { platform: "link", embedId: url, url };
}
function idFor(v) { // stable id, so the algorithm remembers videos between visits
  let h = 5381; for (const c of v.platform + ":" + v.embedId) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
function parseLinks(text) {
  const out = [], seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const [link, caption = "", tags = ""] = t.split("|").map(x => x.trim());
    try {
      const v = parseLink(link);
      v.id = idFor(v);
      if (seen.has(v.id)) continue; seen.add(v.id);
      v.caption = caption;
      v.tags = [...new Set(tags.split(",").map(x => x.trim().toLowerCase().replace(/^#/, "")).filter(Boolean))];
      out.push(v);
    } catch {}
  }
  return out;
}


// Turn "quran, Reminder,#nasheed" into ["quran", "reminder", "nasheed"]
function parseTags(t) {
  return [...new Set(String(t || "").split(",").map(x => x.trim().toLowerCase().replace(/^#/, "")).filter(Boolean))].slice(0, 12);
}

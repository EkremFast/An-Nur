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

/* ---------- Accounts and moderation (shared by the feed and the admin page) ---------- */
// The one admin account. Keep it the same as in firestore.rules.
const ADMIN_EMAIL = "ahmetcakar@gmail.com";
const isAdminEmail = user => !!user && user.emailVerified !== false && String(user.email || "").toLowerCase() === ADMIN_EMAIL;

// Swearing and toxic-comment filter. Returns a short reason, or "" if the text is fine.
// It sees through tricks like f*ck, sh1t, "f u c k" and fuuuck.
const checkText = (() => {
  const any = ["fuck", "shit", "bitch", "cunt", "nigger", "nigga", "faggot", "whore", "pussy", "motherfuck"]; // also inside longer words
  const words = ["ass", "asshole", "bastard", "dick", "cock", "slut", "damn", "fag", "retard", "retarded", "kike", "spic", "chink", "tranny", "wtf", "stfu", "kys", "piss", "bullshit", "twat", "wanker", "prick", "hoe"];
  const toxic = ["kill yourself", "kill urself", "go die", "hope you die", "i hate you", "shut up", "idiot", "moron", "stupid", "dumb", "loser", "ugly", "trash person", "disgusting person"];
  const loose = w => w.split("").map(c => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "+").join("");
  const reAny = new RegExp(any.map(loose).join("|"));
  const reWord = new RegExp("\\b(" + words.map(loose).join("|") + ")(s|es|ed|ing|er|ers|y)?\\b");
  const reToxic = new RegExp("\\b(" + toxic.map(t => t.split(" ").map(loose).join(" +")).join("|") + ")\\b");
  const leet = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "i", "*": "u" };
  return text => {
    let t = " " + String(text || "").toLowerCase().replace(/[013457@$!|*]/g, c => leet[c]) + " ";
    t = t.replace(/[^a-z\s]/g, "").replace(/\s+/g, " ");
    const joined = t.replace(/\b([a-z]) (?=[a-z]\b)/g, "$1"); // "f u c k" -> "fuck"
    for (const s of [t, joined]) {
      if (reAny.test(s.replace(/ /g, "")) || reAny.test(s) || reWord.test(s)) return "swearing";
      if (reToxic.test(s)) return "toxic";
    }
    return "";
  };
})();

// A video counts as AI-made if it has the "ai" tag in links.txt or the admin marked it.
const isAiVideo = (v, marks) => (v.tags || []).includes("ai") || !!(marks && marks[v.id] && marks[v.id].ai);

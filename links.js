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
  // Stand-ins for swearing ("fork you", "frick off", "what the heck") are caught too. "fork" on its own is fine.
  const soft = "fork|forking|forkin|frick|fricking|frickin|fricken|frik|freak|freaking|freakin|fudge|fudging|eff|effing|f+|fu+|fk|fck|fu+k|phuck|phuk|screw|sod|bleep|shoot|darn|dang|heck|hell|crap|crud";
  const reSoft = new RegExp("\\b(" + soft + ") +(you|u|ya|yu|yourself|urself|off|this|that|him|her|them|it|everyone)\\b|\\bwhat +the +(" + soft + ")\\b|\\b(fricking|frickin|fricken|freaking|freakin|effing|forking|fudging|stfu|gtfo|wtf|wth|omfg|fml|fu|fk|fck|fcking)\\b|\\bgo +to +hell\\b|\\b(son of a|piece of) +(gun|crap|trash)\\b");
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
      if (reSoft.test(s)) return "swearing";
    }
    return "";
  };
})();

// Words in a title or caption that give away an AI-made video.
const AI_WORDS = /(^|[^a-z0-9])(ai|a\.i\.)([^a-z0-9]|$)|#ai[a-z]*|\bai[- ]?(generated|art|animation|animated|video|made|film)|made (with|by|using) ai|artificial intelligence|midjourney|stable ?diffusion|\bsora\b|\bveo ?\d|\bkling\b|runway ?(ml|gen)|pika ?labs|dall-?e|chatgpt|\bgrok imagine|synthetic|yapay zeka/i;
function looksAi(...texts) {
  const t = texts.filter(Boolean).join(" \n ");
  const m = t.match(AI_WORDS);
  return m ? `mentions "${m[0].trim()}"` : "";
}

// A video counts as AI-made if the admin marked it, it has the "ai" tag in links.txt,
// or the finder detected it (ai.json). The admin's "Not an AI video" wins over the rest.
const isAiVideo = (v, marks) => {
  const m = marks && marks[v.id];
  if (m && m.ai === false && m.aiChecked) return false;
  if (m && m.ai) return true;
  if ((v.tags || []).includes("ai")) return true;
  const auto = typeof window !== "undefined" && window.AI_AUTO;
  return !!(auto && auto[v.id] && auto[v.id].ai) && !(m && m.ai === false && m.aiChecked);
};

// Rough language of a title or caption, so the algorithm can learn which languages someone watches.
function detectLang(text) {
  const t = String(text || "");
  if (!t.trim()) return "";
  const arabic = (t.match(/[\u0600-\u06FF\u0750-\u077F]/g) || []).length;
  const letters = (t.match(/\p{L}/gu) || []).length || 1;
  if (arabic / letters > 0.3) return "ar";
  if (/[ğışİĞŞçöüÇÖÜ]/.test(t) || /\b(ve|bir|bu|için|değil|nasıl|neden|çok|olan|gibi|ile|kuran|allah'ın|peygamber|sohbet|hz)\b/i.test(t)) return "tr";
  if (/[\u0400-\u04FF]/.test(t)) return "ru";
  if (/[a-z]/i.test(t)) return "en";
  return "";
}

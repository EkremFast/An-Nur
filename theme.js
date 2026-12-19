/* An-Nur moods: backgrounds and ambient sound.
   Picture moods ("rain", "cafe", "nature", "sunset") rotate through similar
   pictures in backgrounds/ with motion drawn on top; "calm" is drawn entirely
   on the canvas. Ambient sound is
   synthesized in the browser, so there are no audio files. */
(() => {
  const canvas = document.getElementById("bg");
  const ctx = canvas.getContext("2d");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, DPR = 1, mood = "calm", state = null, last = 0, raf = 0;

  const rand = (a, b) => a + Math.random() * (b - a);

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    state = scenes[mood].init();
  }

  /* ---------------- Calm: slow aurora bloom, like a desktop wallpaper ---------------- */
  const calm = {
    init() {
      const blobs = [
        { c: [56, 189, 248], r: .55, sx: .11, sy: .07, p: 0 },
        { c: [129, 140, 248], r: .6, sx: .07, sy: .09, p: 2 },
        { c: [232, 121, 249], r: .45, sx: .09, sy: .05, p: 4 },
        { c: [45, 212, 191], r: .5, sx: .05, sy: .08, p: 1 },
      ];
      const dust = Array.from({ length: 60 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(.5, 1.6), v: rand(4, 14), a: rand(.15, .5) }));
      return { blobs, dust, t: 0 };
    },
    frame(s, dt) {
      s.t += dt;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#070a17"; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      const M = Math.max(W, H);
      for (const b of s.blobs) {
        const x = W * (.5 + .38 * Math.sin(s.t * b.sx + b.p)), y = H * (.5 + .34 * Math.cos(s.t * b.sy + b.p * 1.3));
        const r = ctx.createRadialGradient(x, y, 0, x, y, M * b.r);
        r.addColorStop(0, `rgba(${b.c},.32)`); r.addColorStop(.5, `rgba(${b.c},.10)`); r.addColorStop(1, `rgba(${b.c},0)`);
        ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = "source-over";
      // a soft glass ribbon sweeping across
      ctx.save();
      ctx.translate(W / 2, H / 2); ctx.rotate(-0.5 + Math.sin(s.t * .05) * .1);
      const rg = ctx.createLinearGradient(-M, 0, M, 0);
      rg.addColorStop(0, "rgba(255,255,255,0)"); rg.addColorStop(.5, "rgba(255,255,255,.05)"); rg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = rg; ctx.fillRect(-M, -M * .08, M * 2, M * .16);
      ctx.restore();
      for (const d of s.dust) {
        d.y -= d.v * dt; if (d.y < -4) { d.y = H + 4; d.x = rand(0, W); }
        ctx.fillStyle = `rgba(220,230,255,${d.a * (0.6 + 0.4 * Math.sin(s.t + d.x))})`;
        ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      }
    },
  };

  /* ---------------- Picture moods ----------------
     A picture (or looping video) fills the screen behind the feed, and the
     canvas adds gentle motion on top of it. */
  const layer = document.getElementById("bgimg");
  // Each picture mood rotates through a set of similar backgrounds, cross-fading every 2.5 minutes.
  const SETS = {
    rain: [{ video: "rain", plain: true }, { src: "forest.webp", plain: true }, { src: "rain-city.webp" }, { src: "rain-window.webp" }, { src: "rain-lake.webp" }],
    cafe: [{ src: "cafe.webp", leaves: true }, { src: "cafe-cabin.webp" }, { src: "cafe-room.webp" }, { src: "cafe-balcony.webp" }, { src: "cafe-curtains.webp" }],
    nature: [{ src: "nature-lake.webp" }, { src: "nature-autumn.webp", leaves: true }, { src: "nature-camp.webp" }],
    sunset: [{ src: "sunset-dusk.webp" }, { src: "sunset-road.webp" }, { src: "sunset-city.webp" }, { src: "sunset-clouds.webp" }, { src: "sunset-pink.webp" }, { src: "sunset-red.webp" }, { src: "sunset-gate.webp" }],
  };
  const SWITCH_MS = 60000; // one minute per picture
  let picTimer = 0, picIndex = 0, curPic = {}, picToken = 0;
  function picEl(p) {
    const el = p.video
      ? Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, autoplay: !reduceMotion, poster: `backgrounds/${p.video}.jpg`,
          innerHTML: `<source src="backgrounds/${p.video}.webm" type="video/webm"><source src="backgrounds/${p.video}.mp4" type="video/mp4">` })
      : Object.assign(document.createElement("img"), { src: "backgrounds/" + p.src, alt: "", decoding: "async" });
    el.className = "pic";
    return el;
  }
  function showPic(p) {
    curPic = p;
    const el = picEl(p), token = ++picToken;
    const ready = () => {
      if (token !== picToken) return; // a newer picture was asked for meanwhile
      layer.appendChild(el);
      if (el.tagName === "VIDEO") el.play().catch(() => {});
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("on")));
      // remove the old pictures once the new one has faded in
      setTimeout(() => { if (token === picToken) [...layer.children].forEach(c => c !== el && c.remove()); }, 2200);
    };
    if (el.tagName === "IMG") { el.onload = ready; el.onerror = ready; } else ready();
  }
  // One long playlist: every picture of a set, then the next set, so related
  // backgrounds follow each other. The mood (motion, colours, sound) follows the picture.
  const PLAYLIST = Object.entries(SETS).flatMap(([m, list]) => list.map(p => ({ ...p, mood: m })));
  function showPicture(m) {
    // jump to the first picture of mood m
    clearInterval(picTimer);
    picIndex = Math.max(0, PLAYLIST.findIndex(p => p.mood === m));
    showPic(PLAYLIST[picIndex]);
    PLAYLIST.forEach(p => { if (p.src) new Image().src = "backgrounds/" + p.src; });
    if (!reduceMotion) picTimer = setInterval(() => {
      if (document.hidden) return;
      picIndex = (picIndex + 1) % PLAYLIST.length;
      const next = PLAYLIST[picIndex];
      if (next.mood !== mood) switchMood(next.mood);
      showPic(next);
    }, SWITCH_MS);
  }
  function switchMood(m) {
    mood = m; document.documentElement.dataset.mood = m;
    state = scenes[m].init();
    if (ambientOn) startSound();
    window.dispatchEvent(new CustomEvent("moodchange", { detail: m }));
  }

  function vignette(color, strength) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .25, W / 2, H / 2, Math.max(W, H) * .75);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(${color},${strength})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  // falling streaks, shared by the rainy pictures
  function streaks(s, dt, alpha, ground) {
    ctx.lineCap = "round";
    for (const d of s.drops) {
      d.y += d.v * dt; d.x += d.v * .08 * dt;
      if (d.y > ground + d.z * (H - ground)) {
        if (s.ripples && d.z > .4 && s.ripples.length < 90) s.ripples.push({ x: d.x, y: ground + d.z * (H - ground), r: 1, max: 5 + d.z * 16, a: .45 });
        d.y = rand(-120, -10); d.x = rand(-50, W + 50);
      }
      ctx.strokeStyle = `rgba(220,235,255,${alpha * (0.3 + d.z * 0.7)})`;
      ctx.lineWidth = 0.5 + d.z;
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * .08, d.y - d.len); ctx.stroke();
    }
    if (!s.ripples) return;
    for (let i = s.ripples.length - 1; i >= 0; i--) {
      const p = s.ripples[i]; p.r += 22 * dt; p.a -= .6 * dt;
      if (p.a <= 0 || p.r > p.max) { s.ripples.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(210,230,250,${p.a})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * .3, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  const makeDrops = n => Array.from({ length: n }, () => { const z = Math.random(); return { x: rand(-50, W + 50), y: rand(-H, H), z, len: 12 + z * 26, v: 600 + z * 700 }; });

  const rainPic = {
    picture: true,
    init() { return { drops: makeDrops(Math.round(W * H / 14000)), ripples: [] }; },
    frame(s, dt) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "rgba(4,10,20,.22)"; ctx.fillRect(0, 0, W, H); // a touch darker so the feed stands out
      if (!curPic.plain) streaks(s, dt, .4, H * .86); // the GIF and the forest picture already have rain
      vignette("2,6,14", .65);
    },
  };
  const cafePic = {
    picture: true,
    init() {
      const motes = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(.6, 2.2), vx: rand(-6, 6), vy: rand(-8, -2), a: rand(.2, .7), p: rand(0, 6) }));
      const leaves = Array.from({ length: 7 }, () => cafePic.leaf(true));
      return { motes, leaves, t: 0 };
    },
    leaf(anyY) { return { x: rand(0, W), y: anyY ? rand(-H, H) : -20, v: rand(30, 60), sw: rand(.8, 1.6), p: rand(0, 6), rot: rand(0, 6), size: rand(6, 11), hue: rand(18, 40) }; },
    frame(s, dt) {
      s.t += dt;
      ctx.clearRect(0, 0, W, H);
      // warm light wash from the windows
      const g = ctx.createLinearGradient(W, 0, 0, H);
      g.addColorStop(0, `rgba(255,200,120,${.12 + .03 * Math.sin(s.t * .4)})`); g.addColorStop(1, "rgba(255,200,120,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // dust floating in the sunbeams
      for (const m of s.motes) {
        m.x += m.vx * dt + Math.sin(s.t + m.p) * 4 * dt; m.y += m.vy * dt;
        if (m.y < -5) { m.y = H + 5; m.x = rand(0, W); }
        ctx.fillStyle = `rgba(255,235,190,${m.a * (0.5 + 0.5 * Math.sin(s.t * 1.3 + m.p))})`;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      }
      // a few autumn leaves drifting down
      for (const l of curPic.leaves ? s.leaves : []) {
        l.y += l.v * dt; l.x += Math.sin(s.t * l.sw + l.p) * 30 * dt; l.rot += dt * l.sw;
        if (l.y > H + 20) Object.assign(l, cafePic.leaf(false));
        ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot);
        ctx.fillStyle = `hsla(${l.hue},85%,48%,.9)`;
        ctx.beginPath(); ctx.ellipse(0, 0, l.size, l.size * .5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      vignette("30,14,4", .55);
    },
  };
  const naturePic = {
    picture: true,
    init() {
      const flies = Array.from({ length: 26 }, () => ({ x: rand(0, W), y: rand(H * .35, H), p: rand(0, 6), s: rand(.3, .9) }));
      return { flies, leaves: cafePic.init().leaves, motes: cafePic.init().motes.slice(0, 30), t: 0 };
    },
    frame(s, dt) {
      s.t += dt;
      ctx.clearRect(0, 0, W, H);
      // fireflies wandering and pulsing
      for (const f of s.flies) {
        f.x += Math.sin(s.t * f.s + f.p) * 18 * dt; f.y += Math.cos(s.t * f.s * .8 + f.p) * 12 * dt;
        const a = Math.max(0, Math.sin(s.t * f.s * 2 + f.p));
        const r = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 10);
        r.addColorStop(0, `rgba(230,255,150,${.8 * a})`); r.addColorStop(1, "rgba(230,255,150,0)");
        ctx.fillStyle = r; ctx.beginPath(); ctx.arc(f.x, f.y, 10, 0, Math.PI * 2); ctx.fill();
      }
      for (const l of curPic.leaves ? s.leaves : []) {
        l.y += l.v * dt; l.x += Math.sin(s.t * l.sw + l.p) * 30 * dt; l.rot += dt * l.sw;
        if (l.y > H + 20) Object.assign(l, cafePic.leaf(false));
        ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot);
        ctx.fillStyle = `hsla(${l.hue},85%,48%,.9)`; ctx.beginPath(); ctx.ellipse(0, 0, l.size, l.size * .5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      vignette("4,12,8", .5);
    },
  };
  const sunsetPic = {
    picture: true,
    init() { return { motes: cafePic.init().motes.slice(0, 40), stars: [], next: 3, t: 0 }; },
    frame(s, dt) {
      s.t += dt;
      ctx.clearRect(0, 0, W, H);
      for (const m of s.motes) {
        m.x += m.vx * dt; m.y += m.vy * dt; if (m.y < -5) { m.y = H + 5; m.x = rand(0, W); }
        ctx.fillStyle = `rgba(255,220,240,${m.a * .7 * (0.5 + 0.5 * Math.sin(s.t * 1.3 + m.p))})`;
        ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      }
      // a shooting star now and then
      if (s.t > s.next) { s.stars.push({ x: rand(W * .1, W * .9), y: rand(0, H * .35), vx: rand(-700, -400), vy: rand(150, 260), life: 1 }); s.next = s.t + rand(5, 12); }
      for (let i = s.stars.length - 1; i >= 0; i--) {
        const st = s.stars[i]; st.x += st.vx * dt; st.y += st.vy * dt; st.life -= dt * 1.2;
        if (st.life <= 0) { s.stars.splice(i, 1); continue; }
        const g = ctx.createLinearGradient(st.x, st.y, st.x - st.vx * .12, st.y - st.vy * .12);
        g.addColorStop(0, `rgba(255,255,255,${st.life})`); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(st.x, st.y); ctx.lineTo(st.x - st.vx * .12, st.y - st.vy * .12); ctx.stroke();
      }
      vignette("20,4,24", .5);
    },
  };

  const scenes = { rain: rainPic, cafe: cafePic, nature: naturePic, sunset: sunsetPic, calm };

  function loop(t) {
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    scenes[mood].frame(state, dt);
    if (!reduceMotion) raf = requestAnimationFrame(loop);
  }
  function start() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

  addEventListener("resize", () => { resize(); if (reduceMotion) scenes[mood].frame(state, 0); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });

  /* ---------------- Ambient sound (Web Audio, no files) ---------------- */
  let ac = null, master = null, nodes = [], timers = [];
  function noiseBuffer(type) {
    const len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
  }
  function noise(type, filters, gain) {
    const src = ac.createBufferSource(); src.buffer = noiseBuffer(type); src.loop = true;
    let node = src;
    for (const [kind, freq, q] of filters) { const f = ac.createBiquadFilter(); f.type = kind; f.frequency.value = freq; if (q) f.Q.value = q; node.connect(f); node = f; }
    const g = ac.createGain(); g.gain.value = gain; node.connect(g); g.connect(master);
    src.start(); nodes.push(src, g);
    return g;
  }
  function every(minMs, maxMs, fn) {
    const tick = () => { fn(); timers.push(setTimeout(tick, rand(minMs, maxMs))); };
    timers.push(setTimeout(tick, rand(minMs, maxMs)));
  }
  function blip(freq, dur, vol, type = "sine") {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05);
  }
  function drip(vol) { // a single raindrop: a short filtered noise tick
    const src = ac.createBufferSource(); src.buffer = dripBuf;
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = rand(1800, 5200); f.Q.value = 3;
    const g = ac.createGain(), t = ac.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + .06);
    src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + .08);
  }
  let dripBuf = null;
  const sounds = {
    rain() {
      noise("white", [["highpass", 500], ["lowpass", 7000]], .16);
      noise("brown", [["lowpass", 700]], .35);
      dripBuf = noiseBuffer("white");
      every(25, 110, () => drip(rand(.02, .08)));
    },
    cafe() {
      noise("brown", [["lowpass", 450]], .4);                       // room tone
      const murmur = noise("white", [["bandpass", 520, .7], ["lowpass", 1400]], .05); // voices in the distance
      every(400, 1100, () => murmur.gain.linearRampToValueAtTime(rand(.025, .08), ac.currentTime + .4));
      every(3500, 9000, () => { const f = rand(2200, 3600); blip(f, .5, .025); blip(f * 2.7, .3, .01); }); // cups and spoons
      every(9000, 20000, () => blip(rand(180, 260), 1.6, .02, "triangle"));                                // a soft low note
    },
    nature() {
      const wind = noise("white", [["bandpass", 500, .4], ["lowpass", 1800]], .05);
      every(2500, 6000, () => wind.gain.linearRampToValueAtTime(rand(.02, .08), ac.currentTime + 2.5));
      every(2500, 7000, () => { const f = rand(2400, 3600); blip(f, .1, .02); timers.push(setTimeout(() => blip(f * 1.15, .12, .016), 130)); }); // birds
      every(700, 1400, () => blip(rand(4200, 4600), .05, .006)); // crickets
    },
    sunset() { sounds.calm(); },
    calm() {
      const pad = ac.createGain(); pad.gain.value = 0; pad.connect(master); nodes.push(pad);
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900; lp.connect(pad);
      for (const f of [130.81, 196, 246.94, 329.63]) {
        for (const det of [-4, 4]) { const o = ac.createOscillator(); o.type = "sine"; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(); nodes.push(o); }
      }
      pad.gain.linearRampToValueAtTime(.05, ac.currentTime + 4);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .07; lg.gain.value = .02; lfo.connect(lg); lg.connect(pad.gain); lfo.start(); nodes.push(lfo, lg);
      const wind = noise("white", [["bandpass", 600, .5]], .03);
      every(3000, 6000, () => wind.gain.linearRampToValueAtTime(rand(.01, .05), ac.currentTime + 3));
    },
  };

  let ambientOn = false, volume = .6;
  function stopSound() {
    timers.forEach(clearTimeout); timers = [];
    nodes.forEach(n => { try { n.stop?.(); } catch {} try { n.disconnect(); } catch {} }); nodes = [];
  }
  function startSound() {
    if (!ambientOn) return;
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.connect(ac.destination); }
    ac.resume();
    stopSound();
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(0, ac.currentTime);
    master.gain.linearRampToValueAtTime(volume, ac.currentTime + 1.5);
    sounds[mood]();
  }

  window.Mood = {
    get current() { return mood; },
    get ambient() { return ambientOn; },
    get volume() { return volume; },
    set(m) {
      if (!scenes[m]) m = "calm";
      const same = m === mood && layer.children.length;
      mood = m; document.documentElement.dataset.mood = m;
      if (!same) showPicture(m);
      try { localStorage.setItem("annur-mood", m); } catch {}
      state = scenes[m].init();
      if (reduceMotion) scenes[m].frame(state, 0); else start();
      if (ambientOn) startSound();
    },
    setAmbient(on) {  // call from a click so the browser allows audio
      ambientOn = on;
      try { localStorage.setItem("annur-ambient", on ? "1" : "0"); } catch {}
      if (on) startSound();
      else if (ac) { master.gain.linearRampToValueAtTime(0, ac.currentTime + .6); setTimeout(() => { if (!ambientOn) stopSound(); }, 700); }
    },
    setVolume(v) { volume = v; if (ac && ambientOn) master.gain.linearRampToValueAtTime(v, ac.currentTime + .2); try { localStorage.setItem("annur-volume", v); } catch {} },
  };

  let saved = null;
  try { saved = localStorage.getItem("annur-mood"); ambientOn = localStorage.getItem("annur-ambient") === "1"; volume = +(localStorage.getItem("annur-volume") ?? .6); } catch {}
  // start on a random set each visit
  const sets = Object.keys(SETS);
  mood = sets[Math.floor(Math.random() * sets.length)];
  document.documentElement.dataset.mood = mood;
  resize();
  showPicture(mood);
  if (reduceMotion) scenes[mood].frame(state, 0); else start();
  window.Mood.firstVisit = false;
})();

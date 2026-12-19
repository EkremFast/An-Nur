/* An-Nur moods: animated backgrounds and ambient sound.
   Three moods: "rain", "cafe" and "calm". Everything is drawn and synthesized
   in the browser, so there are no image or audio files to load. */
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

  /* ---------------- Rain: night city rain with puddles ---------------- */
  const rain = {
    init() {
      const drops = Array.from({ length: Math.round(W * H / 5200) }, () => rain.drop(true));
      const lights = Array.from({ length: 14 }, () => ({ x: rand(0, W), y: rand(H * .15, H * .6), r: rand(30, 90), h: rand(190, 230), a: rand(.05, .14) }));
      return { drops, ripples: [], lights, t: 0 };
    },
    drop(anyY) {
      const z = Math.random();               // depth: far drops are thin and slow
      return { x: rand(-50, W + 50), y: anyY ? rand(-H, H) : rand(-120, -10), z, len: 10 + z * 22, v: 520 + z * 700 };
    },
    frame(s, dt) {
      s.t += dt;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#060a14"); g.addColorStop(.6, "#0b1424"); g.addColorStop(1, "#0f1b2e");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // blurred city lights behind the rain
      for (const l of s.lights) {
        const r = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        r.addColorStop(0, `hsla(${l.h},80%,70%,${l.a * (0.85 + 0.15 * Math.sin(s.t * .7 + l.x))})`);
        r.addColorStop(1, "hsla(210,80%,60%,0)");
        ctx.fillStyle = r; ctx.fillRect(l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
      }
      // wet ground with soft reflections
      const ground = H - Math.min(140, H * .16);
      const gg = ctx.createLinearGradient(0, ground, 0, H);
      gg.addColorStop(0, "rgba(40,70,110,0)"); gg.addColorStop(1, "rgba(60,100,150,.22)");
      ctx.fillStyle = gg; ctx.fillRect(0, ground, W, H - ground);
      // drops
      ctx.lineCap = "round";
      const wind = 0.12;
      for (const d of s.drops) {
        d.y += d.v * dt; d.x += d.v * wind * dt;
        const floor = ground + d.z * (H - ground);
        if (d.y > floor) {
          if (d.z > .35 && s.ripples.length < 140) s.ripples.push({ x: d.x, y: floor, r: 1, max: 6 + d.z * 18, a: .5 });
          Object.assign(d, rain.drop(false));
        }
        ctx.strokeStyle = `rgba(170,200,235,${0.12 + d.z * 0.35})`;
        ctx.lineWidth = 0.6 + d.z * 1.1;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * wind, d.y - d.len); ctx.stroke();
      }
      // puddle ripples
      for (let i = s.ripples.length - 1; i >= 0; i--) {
        const p = s.ripples[i];
        p.r += 26 * dt; p.a -= 0.7 * dt;
        if (p.a <= 0 || p.r > p.max) { s.ripples.splice(i, 1); continue; }
        ctx.strokeStyle = `rgba(180,210,240,${p.a})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * .32, 0, 0, Math.PI * 2); ctx.stroke();
      }
    },
  };

  /* ---------------- Cafe: warm lights, string bulbs, steam ---------------- */
  const cafe = {
    init() {
      const bokeh = Array.from({ length: 26 }, () => ({ x: rand(0, W), y: rand(0, H * .8), r: rand(18, 70), a: rand(.05, .16), s: rand(.2, .7), p: rand(0, 6), h: rand(25, 42) }));
      const n = Math.max(8, Math.round(W / 90));
      const bulbs = Array.from({ length: n }, (_, i) => ({ i, n }));
      const steam = [];
      return { bokeh, bulbs, steam, t: 0, nextSteam: 0 };
    },
    cups() { // two cups resting at the bottom corners, outside the video
      const s = Math.min(1, W / 1200) * 0.9 + 0.35;
      return [{ x: W * .09, y: H - 30, s }, { x: W * .91, y: H - 30, s }];
    },
    frame(s, dt) {
      s.t += dt;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#1a100b"); g.addColorStop(.55, "#2a1810"); g.addColorStop(1, "#3a2216");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // warm glow from the counter
      const glow = ctx.createRadialGradient(W / 2, H * 1.05, 0, W / 2, H * 1.05, Math.max(W, H) * .8);
      glow.addColorStop(0, "rgba(255,170,90,.22)"); glow.addColorStop(1, "rgba(255,170,90,0)");
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
      // soft out-of-focus lights
      for (const b of s.bokeh) {
        b.y -= b.s * 6 * dt; if (b.y < -b.r) { b.y = H * .8 + b.r; b.x = rand(0, W); }
        const a = b.a * (0.75 + 0.25 * Math.sin(s.t * b.s * 2 + b.p));
        const r = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        r.addColorStop(0, `hsla(${b.h},90%,70%,${a})`); r.addColorStop(.7, `hsla(${b.h},90%,60%,${a * .5})`); r.addColorStop(1, "hsla(30,90%,60%,0)");
        ctx.fillStyle = r; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      }
      // string of bulbs across the top, swaying a little
      const sway = Math.sin(s.t * .6) * 4;
      ctx.strokeStyle = "rgba(20,12,8,.9)"; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = -10; x <= W + 10; x += 10) { const y = 34 + Math.sin(x / W * Math.PI * 3) * 14 + sway * Math.sin(x / 200); x === -10 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
      for (const b of s.bulbs) {
        const x = (b.i + .5) / b.n * W, y = 34 + Math.sin(x / W * Math.PI * 3) * 14 + sway * Math.sin(x / 200) + 10;
        const fl = 0.85 + 0.15 * Math.sin(s.t * 3 + b.i * 1.7);
        const r = ctx.createRadialGradient(x, y, 0, x, y, 38);
        r.addColorStop(0, `rgba(255,200,120,${.55 * fl})`); r.addColorStop(1, "rgba(255,180,100,0)");
        ctx.fillStyle = r; ctx.fillRect(x - 38, y - 38, 76, 76);
        ctx.fillStyle = `rgba(255,226,170,${fl})`; ctx.beginPath(); ctx.ellipse(x, y, 4, 6, 0, 0, Math.PI * 2); ctx.fill();
      }
      // wooden counter
      const top = H - 46;
      const wood = ctx.createLinearGradient(0, top, 0, H);
      wood.addColorStop(0, "#5a3622"); wood.addColorStop(1, "#2e1a10");
      ctx.fillStyle = wood; ctx.fillRect(0, top, W, H - top);
      ctx.fillStyle = "rgba(255,200,150,.12)"; ctx.fillRect(0, top, W, 2);
      // cups and steam
      for (const c of cafe.cups()) {
        const w = 46 * c.s, h = 36 * c.s;
        ctx.fillStyle = "#efe6dc";
        ctx.beginPath(); ctx.moveTo(c.x - w / 2, c.y - h); ctx.lineTo(c.x + w / 2, c.y - h); ctx.lineTo(c.x + w * .38, c.y); ctx.lineTo(c.x - w * .38, c.y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#efe6dc"; ctx.lineWidth = 4 * c.s;
        ctx.beginPath(); ctx.arc(c.x + w * .52, c.y - h * .55, h * .24, -Math.PI / 2, Math.PI / 2); ctx.stroke();
        ctx.fillStyle = "#6b3f24"; ctx.beginPath(); ctx.ellipse(c.x, c.y - h, w / 2, 4 * c.s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(c.x, c.y + 2, w * .55, 4 * c.s, 0, 0, Math.PI * 2); ctx.fill();
        if (s.t > s.nextSteam) s.steam.push({ x: c.x + rand(-w * .2, w * .2), y: c.y - h - 4, a: .22, r: 6 * c.s, p: rand(0, 6) });
      }
      if (s.t > s.nextSteam) s.nextSteam = s.t + .12;
      for (let i = s.steam.length - 1; i >= 0; i--) {
        const p = s.steam[i];
        p.y -= 22 * dt; p.r += 7 * dt; p.a -= .07 * dt; p.x += Math.sin(s.t * 1.5 + p.p) * 10 * dt;
        if (p.a <= 0) { s.steam.splice(i, 1); continue; }
        const r = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        r.addColorStop(0, `rgba(255,245,235,${p.a})`); r.addColorStop(1, "rgba(255,245,235,0)");
        ctx.fillStyle = r; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    },
  };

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

  const scenes = { rain, cafe, calm };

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
      mood = m; document.documentElement.dataset.mood = m;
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
  mood = scenes[saved] ? saved : "calm";
  document.documentElement.dataset.mood = mood;
  resize();
  if (reduceMotion) scenes[mood].frame(state, 0); else start();
  window.Mood.firstVisit = !saved;
})();

import { audio, noiseBuffer } from '../audio/index.js';

// Uy mediasi: televizor (5 kanal — ekranda harakatlanuvchi tasvir va ovoz) va musiqa markazi
// (3 ta kuy). Hamma tasvir va ovoz shu yerda yaratiladi (protsedural): tashqi fayl va litsenziya
// muammosi yo'q. Ovoz "xona akustikasi"dan o'tadi: kichik xona aks-sadosi (ConvolverNode).

// ---------------------------------------------------------------- xona akustikasi
let room = null;
/** Uy ovozlari uchun chiqish: quruq + aks-sado (0.7 s, kichik xona) → sfx kanali */
function roomBus() {
  const ctx = audio.ctx;
  if (!ctx) return null;
  if (room) return room;
  const input = ctx.createGain();
  const dry = ctx.createGain();
  dry.gain.value = 0.85;
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  const conv = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 0.7);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // erta aks-sadolar (devorlar) + eksponensial so'nish
      const early = i < ctx.sampleRate * 0.03 && i % 97 === 0 ? 0.6 : 0;
      d[i] = ((Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) + early) * 0.6;
    }
  }
  conv.buffer = ir;
  input.connect(dry);
  input.connect(conv);
  conv.connect(wet);
  const out = audio.bus('sfx');
  dry.connect(out);
  wet.connect(out);
  room = { input, wet, dry };
  return room;
}

// ---------------------------------------------------------------- televizor
export const CHANNELS = [
  { id: 'news', label: 'Sevgi TV · Yangiliklar' },
  { id: 'nature', label: "O'zbekiston tabiati" },
  { id: 'cartoon', label: 'Multfilm' },
  { id: 'movie', label: 'Kino: "Toshkent tunlari"' },
  { id: 'music', label: 'Musiqa' },
];

export function createTvMedia(canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  let t = 0;
  let acc = 0;
  let ch = 0;
  let sound = null; // {gain, stop()}
  let volume = 0;
  const birds = Array.from({ length: 6 }, (_, i) => ({ x: Math.random() * W, y: 40 + i * 12, s: 20 + Math.random() * 20 }));
  const city = Array.from({ length: 40 }, (_, i) => ({ x: i * 34, w: 24 + Math.random() * 20, h: 50 + Math.random() * 120, lit: Math.random() }));
  const toons = Array.from({ length: 4 }, (_, i) => ({ x: 60 + i * 110, y: 200, vy: 0, c: ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff'][i], ph: i }));
  let ticker = 0;

  const draw = {
    news() {
      const grd = g.createLinearGradient(0, 0, W, H);
      grd.addColorStop(0, '#0d2a5c');
      grd.addColorStop(1, '#173f7a');
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);
      // studiya fonidagi shahar
      g.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 14; i++) g.fillRect(i * 38, 120 - (i % 4) * 22, 30, 200);
      // boshlovchi (stol ortida)
      const bob = Math.sin(t * 2.2) * 2;
      g.fillStyle = '#1c1f2a';
      g.beginPath();
      g.ellipse(W * 0.38, 250 + bob, 78, 60, 0, Math.PI, 0);
      g.fill();
      g.fillStyle = '#e8b896';
      g.beginPath();
      g.arc(W * 0.38, 150 + bob, 34, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#2a1a12';
      g.beginPath();
      g.arc(W * 0.38, 138 + bob, 35, Math.PI * 1.05, Math.PI * 1.95);
      g.fill();
      // gapirayotgan og'iz
      g.fillStyle = '#7a3a3a';
      const mo = Math.abs(Math.sin(t * 11)) * 5 + 1;
      g.fillRect(W * 0.38 - 7, 162 + bob, 14, mo);
      g.fillStyle = '#8a6a3a';
      g.fillRect(0, 238, W, 50);
      // ekran-oyna
      g.fillStyle = '#0a1a33';
      g.fillRect(W * 0.62, 70, 160, 100);
      g.fillStyle = `hsl(${(t * 30) % 360},55%,55%)`;
      g.beginPath();
      g.arc(W * 0.62 + 80 + Math.sin(t) * 40, 120, 22, 0, Math.PI * 2);
      g.fill();
      // pastki yugurma qator
      ticker = (ticker + 1.6) % 900;
      g.fillStyle = '#c8102e';
      g.fillRect(0, 252, 110, 36);
      g.fillStyle = '#fff';
      g.font = 'bold 20px system-ui';
      g.fillText('YANGILIK', 8, 277);
      g.fillStyle = '#f2f2f2';
      g.fillRect(110, 252, W, 36);
      g.fillStyle = '#111';
      g.font = '18px system-ui';
      g.fillText("Toshkentda bugun havo iliq · Chorvoqda dam olish mavsumi ochildi · Kechqurun Amir Temur xiyobonida konsert", 520 - ticker, 277);
      g.fillStyle = '#fff';
      g.font = 'bold 22px system-ui';
      g.fillText('Sevgi TV', 16, 34);
    },
    nature() {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#6fa8dc');
      sky.addColorStop(0.6, '#cfe8f7');
      sky.addColorStop(1, '#cfe8f7');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff6c8';
      g.beginPath();
      g.arc(400, 60, 26, 0, Math.PI * 2);
      g.fill();
      // bulutlar
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 4; i++) {
        const x = ((t * 8 + i * 160) % (W + 200)) - 100;
        g.beginPath();
        g.ellipse(x, 50 + i * 14, 60, 16, 0, 0, Math.PI * 2);
        g.fill();
      }
      // tog'lar
      g.fillStyle = '#5b6f7e';
      g.beginPath();
      g.moveTo(0, 200);
      for (let x = 0; x <= W; x += 32) g.lineTo(x, 130 + Math.sin(x * 0.02) * 35 + (x % 64 ? 15 : -12));
      g.lineTo(W, 210);
      g.lineTo(0, 210);
      g.fill();
      g.fillStyle = '#3f7a43';
      g.fillRect(0, 196, W, 30);
      // ko'l (yaltiraydi)
      g.fillStyle = '#2f7f9f';
      g.fillRect(0, 222, W, 66);
      g.fillStyle = 'rgba(255,255,255,0.4)';
      for (let i = 0; i < 18; i++) g.fillRect((i * 53 + t * 20) % W, 232 + (i % 5) * 11, 22, 2);
      // qushlar
      g.strokeStyle = '#222';
      g.lineWidth = 2;
      for (const b of birds) {
        b.x = (b.x + b.s * 0.05) % (W + 40);
        const f = Math.sin(t * 9 + b.y) * 5;
        g.beginPath();
        g.moveTo(b.x - 8, b.y - f);
        g.lineTo(b.x, b.y);
        g.lineTo(b.x + 8, b.y - f);
        g.stroke();
      }
    },
    cartoon() {
      g.fillStyle = '#ffe9a8';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#8fd694';
      g.fillRect(0, 230, W, 58);
      for (const o of toons) {
        o.vy += 0.9;
        o.y += o.vy;
        if (o.y > 205) {
          o.y = 205;
          o.vy = -12 - Math.random() * 6;
        }
        o.x = (o.x + 2.2) % (W + 60);
        const sq = o.y > 200 ? 1.25 : 1;
        g.fillStyle = o.c;
        g.beginPath();
        g.ellipse(o.x, o.y, 28 * sq, 28 / sq, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(o.x - 9, o.y - 6, 7, 0, Math.PI * 2);
        g.arc(o.x + 9, o.y - 6, 7, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#222';
        g.beginPath();
        g.arc(o.x - 7, o.y - 5, 3, 0, Math.PI * 2);
        g.arc(o.x + 11, o.y - 5, 3, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#d2453a';
      g.font = 'bold 26px system-ui';
      g.fillText('Quvnoq dumaloqlar', 16, 36);
    },
    movie() {
      // tungi shahar bo'ylab mashinada: parallaks qatlamlar
      g.fillStyle = '#070a18';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#e8e4d0';
      g.beginPath();
      g.arc(90, 70, 16, 0, Math.PI * 2);
      g.fill();
      for (const [layer, speed, dark] of [[0.6, 18, '#121a33'], [1, 46, '#1b2546']]) {
        for (const b of city) {
          const x = ((b.x - t * speed) % (W + 200) + W + 200) % (W + 200) - 100;
          const h = b.h * layer;
          g.fillStyle = dark;
          g.fillRect(x, 230 - h, b.w, h);
          if (layer === 1) {
            g.fillStyle = '#ffd27a';
            for (let wy = 230 - h + 8; wy < 222; wy += 14) for (let wx = x + 4; wx < x + b.w - 4; wx += 8) if ((wx * 7 + wy * 3 + Math.floor(b.lit * 10)) % 5 === 0) g.fillRect(wx, wy, 3, 5);
          }
        }
      }
      g.fillStyle = '#16161c';
      g.fillRect(0, 230, W, 58);
      g.fillStyle = '#d8d8d8';
      for (let i = 0; i < 8; i++) g.fillRect(((i * 90 - t * 160) % (W + 90) + W + 90) % (W + 90) - 45, 258, 40, 4);
      // oldindagi mashina orqa chiroqlari
      g.fillStyle = '#ff2a2a';
      g.shadowColor = '#ff2a2a';
      g.shadowBlur = 14;
      g.fillRect(W / 2 - 50, 236 + Math.sin(t * 3) * 1.5, 16, 8);
      g.fillRect(W / 2 + 34, 236 + Math.sin(t * 3) * 1.5, 16, 8);
      g.shadowBlur = 0;
      // kino formati (qora chiziqlar) va titr
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, 26);
      g.fillRect(0, H - 26, W, 26);
      if (t % 40 < 6) {
        g.fillStyle = 'rgba(255,255,255,0.9)';
        g.font = 'italic 22px Georgia, serif';
        g.fillText('Toshkent tunlari', W / 2 - 80, 60);
      }
    },
    music() {
      g.fillStyle = '#12061f';
      g.fillRect(0, 0, W, H);
      const n = 24;
      for (let i = 0; i < n; i++) {
        const h = (Math.sin(t * 6 + i * 0.7) * 0.5 + 0.5) * (Math.sin(t * 2.3 + i * 0.3) * 0.5 + 0.6) * 180;
        g.fillStyle = `hsl(${(i * 12 + t * 40) % 360},80%,60%)`;
        g.fillRect(20 + i * 20, 240 - h, 14, h);
      }
      g.fillStyle = '#fff';
      g.font = 'bold 22px system-ui';
      g.fillText('♪ Sevgi FM — jonli efir', 16, 34);
    },
  };

  // ---------------- TV ovozi (har kanal o'z tovushi)
  function startSound(id) {
    stopSound();
    const ctx = audio.ctx;
    const bus = roomBus();
    if (!ctx || !bus) return;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.connect(bus.input);
    const nodes = [];
    const timers = [];
    const noise = () => {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuffer();
      s.loop = true;
      nodes.push(s);
      return s;
    };
    const tone = (freq, type, at, dur, vol) => {
      const o = ctx.createOscillator();
      const e = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, at);
      e.gain.setValueAtTime(0, at);
      e.gain.linearRampToValueAtTime(vol, at + 0.02);
      e.gain.exponentialRampToValueAtTime(0.001, at + dur);
      o.connect(e).connect(out);
      o.start(at);
      o.stop(at + dur + 0.05);
      return o;
    };
    if (id === 'news') {
      // "nutq": tasmali shovqin, so'z ritmida modulyatsiya
      const s = noise();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 2.2;
      const env = ctx.createGain();
      env.gain.value = 0;
      s.connect(bp).connect(env).connect(out);
      s.start();
      const speak = () => {
        const now = ctx.currentTime;
        for (let i = 0; i < 8; i++) {
          const a = now + i * 0.16;
          env.gain.setValueAtTime(0.02, a);
          env.gain.linearRampToValueAtTime(0.35 + Math.random() * 0.25, a + 0.04);
          env.gain.linearRampToValueAtTime(0.05, a + 0.13);
          bp.frequency.setValueAtTime(600 + Math.random() * 900, a);
        }
      };
      speak();
      timers.push(setInterval(speak, 1500));
      tone(523, 'sine', ctx.currentTime + 0.05, 0.6, 0.08);
    } else if (id === 'nature') {
      const s = noise();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      const wg = ctx.createGain();
      wg.gain.value = 0.12;
      s.connect(lp).connect(wg).connect(out);
      s.start();
      timers.push(setInterval(() => {
        const a = ctx.currentTime;
        for (let i = 0; i < 3; i++) {
          const o = ctx.createOscillator();
          const e = ctx.createGain();
          o.frequency.setValueAtTime(2600 + Math.random() * 1400, a + i * 0.12);
          o.frequency.exponentialRampToValueAtTime(1800 + Math.random() * 800, a + i * 0.12 + 0.09);
          e.gain.setValueAtTime(0, a + i * 0.12);
          e.gain.linearRampToValueAtTime(0.06, a + i * 0.12 + 0.02);
          e.gain.exponentialRampToValueAtTime(0.001, a + i * 0.12 + 0.1);
          o.connect(e).connect(out);
          o.start(a + i * 0.12);
          o.stop(a + i * 0.12 + 0.15);
        }
      }, 1700));
    } else if (id === 'cartoon') {
      const notes = [392, 440, 494, 523, 587, 659];
      timers.push(setInterval(() => {
        const a = ctx.currentTime;
        const o = ctx.createOscillator();
        const e = ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(220, a);
        o.frequency.exponentialRampToValueAtTime(660, a + 0.12);
        e.gain.setValueAtTime(0.18, a);
        e.gain.exponentialRampToValueAtTime(0.001, a + 0.25);
        o.connect(e).connect(out);
        o.start(a);
        o.stop(a + 0.3);
        tone(notes[(Math.random() * notes.length) | 0], 'square', a + 0.15, 0.18, 0.04);
      }, 520));
    } else if (id === 'movie') {
      // sekin akkordlar (pad) va past dron
      const chord = [[220, 277, 330], [196, 247, 294], [175, 220, 262], [196, 247, 311]];
      let k = 0;
      const pad = () => {
        const a = ctx.currentTime;
        for (const f of chord[k++ % chord.length]) {
          const o = ctx.createOscillator();
          const e = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.value = f;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 800;
          e.gain.setValueAtTime(0, a);
          e.gain.linearRampToValueAtTime(0.035, a + 1.2);
          e.gain.linearRampToValueAtTime(0, a + 3.9);
          o.connect(lp).connect(e).connect(out);
          o.start(a);
          o.stop(a + 4);
        }
      };
      pad();
      timers.push(setInterval(pad, 3800));
      const d = ctx.createOscillator();
      d.frequency.value = 55;
      const dg = ctx.createGain();
      dg.gain.value = 0.05;
      d.connect(dg).connect(out);
      d.start();
      nodes.push(d);
    } else if (id === 'music') {
      const m = createMusicPlayer(out);
      m.play(0);
      nodes.push({ stop: () => m.stop() });
    }
    sound = {
      out,
      stop() {
        timers.forEach(clearInterval);
        for (const n of nodes) {
          try {
            n.stop();
          } catch {}
        }
        out.disconnect();
      },
    };
  }
  function stopSound() {
    sound?.stop();
    sound = null;
  }

  return {
    get channel() { return ch; },
    setChannel(i) {
      ch = ((i % CHANNELS.length) + CHANNELS.length) % CHANNELS.length;
      t = 0;
      startSound(CHANNELS[ch].id);
    },
    start() {
      startSound(CHANNELS[ch].id);
      audio.onReady(() => !sound && startSound(CHANNELS[ch].id));
    },
    stop() {
      stopSound();
      g.fillStyle = '#05070a';
      g.fillRect(0, 0, W, H);
    },
    /** Tasvir (20 kadr/s) va ovoz balandligi (televizorgacha masofa bo'yicha) */
    update(dt, vol) {
      t += dt;
      acc += dt;
      volume += (vol - volume) * Math.min(1, dt * 4);
      if (sound) sound.out.gain.value = volume * 0.9;
      if (acc < 0.05) return false;
      acc = 0;
      draw[CHANNELS[ch].id]();
      return true;
    },
    /** Kadrning o'rtacha rangi (xonadagi TV nuri uchun) */
    glow: () => ['#3a62b0', '#8fc4e0', '#ffd36b', '#ff7a5a', '#b05aff'][ch],
  };
}

// ---------------------------------------------------------------- musiqa markazi
export const TRACKS = [
  { label: 'Toshkent oqshomi', sub: 'lo-fi, sokin', bpm: 82 },
  { label: 'Bahor raqsi', sub: 'raqsbop', bpm: 118 },
  { label: 'Sevgi valsi', sub: 'vals, 3/4', bpm: 96 },
];

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
// Har kuy: akkordlar (MIDI), bas, ohang (null — pauza), urg'u (k: baraban, h: hi-hat)
const SONGS = [
  {
    beats: 4,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]],
    melody: [69, null, 72, 71, 69, null, 67, null, 65, null, 67, 69, 64, null, null, null],
    drums: 'k.h.s.h.k.h.s.hh',
  },
  {
    beats: 4,
    chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    melody: [72, 72, 74, 76, null, 76, 74, 72, 69, null, 72, 74, 72, null, 67, null],
    drums: 'khkhkhkhkhkhkhkh',
  },
  {
    beats: 3,
    chords: [[62, 65, 69], [55, 59, 62], [57, 61, 64], [62, 65, 69]],
    melody: [74, 72, 74, 77, null, 76, 74, null, 72, 69, null, null],
    drums: 'k..k..k..k..',
  },
];

export function createMusicPlayer(dest = null) {
  let timer = 0;
  let playing = -1;
  let out = null;
  let step = 0;
  let next = 0;
  let boshi = 0;

  function sched(song, bpm) {
    const ctx = audio.ctx;
    const spb = 60 / bpm / 2; // 8-taliklar
    while (next < ctx.currentTime + 0.2) {
      const bar = Math.floor(step / (song.beats * 2)) % song.chords.length;
      const inBar = step % (song.beats * 2);
      const at = next;
      if (inBar === 0) {
        for (const n of song.chords[bar]) voice(NOTE(n), 'triangle', at, spb * song.beats * 2 * 0.95, 0.045);
        voice(NOTE(song.chords[bar][0] - 24), 'sine', at, spb * 2.5, 0.16);
      } else if (inBar === song.beats) voice(NOTE(song.chords[bar][0] - 24), 'sine', at, spb * 2, 0.12);
      const m = song.melody[step % song.melody.length];
      if (m != null) voice(NOTE(m), 'square', at, spb * 0.9, 0.035);
      const d = song.drums[step % song.drums.length];
      if (d === 'k') kick(at);
      else if (d === 'h') hat(at);
      else if (d === 's') snare(at);
      step++;
      next += spb;
    }
  }
  function voice(f, type, at, dur, vol) {
    const ctx = audio.ctx;
    const o = ctx.createOscillator();
    const e = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    e.gain.setValueAtTime(0, at);
    e.gain.linearRampToValueAtTime(vol, at + 0.015);
    e.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    o.connect(e).connect(out);
    o.start(at);
    o.stop(at + dur + 0.05);
  }
  function kick(at) {
    const ctx = audio.ctx;
    const o = ctx.createOscillator();
    const e = ctx.createGain();
    o.frequency.setValueAtTime(140, at);
    o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
    e.gain.setValueAtTime(0.5, at);
    e.gain.exponentialRampToValueAtTime(0.001, at + 0.18);
    o.connect(e).connect(out);
    o.start(at);
    o.stop(at + 0.2);
  }
  function noiseHit(at, freq, dur, vol) {
    const ctx = audio.ctx;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const e = ctx.createGain();
    e.gain.setValueAtTime(vol, at);
    e.gain.exponentialRampToValueAtTime(0.001, at + dur);
    s.connect(f).connect(e).connect(out);
    s.start(at, Math.random());
    s.stop(at + dur + 0.02);
  }
  const hat = (at) => noiseHit(at, 7000, 0.05, 0.08);
  const snare = (at) => noiseHit(at, 1500, 0.14, 0.16);

  return {
    get playing() { return playing; },
    /** Kuyning hozir yangrayotgan joyi (soniya) */
    position: () => (out ? audio.ctx.currentTime - boshi : null),
    play(i, elapsed=0) {
      const ctx = audio.ctx;
      if (!ctx) return false;
      this.stop();
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(dest || roomBus().input);
      playing = i;
      boshi = ctx.currentTime - Math.max(0, elapsed);
      const interval=30/TRACKS[i].bpm;
      step=Math.ceil((Math.max(0,elapsed)+.02)/interval);
      next=ctx.currentTime+step*interval-Math.max(0,elapsed);
      const song = SONGS[i];
      const bpm = TRACKS[i].bpm;
      timer = setInterval(() => sched(song, bpm), 50);
      sched(song, bpm);
      return true;
    },
    stop() {
      clearInterval(timer);
      timer = 0;
      if (out) {
        const o = out;
        o.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.05);
        setTimeout(() => o.disconnect(), 300);
      }
      out = null;
      playing = -1;
    },
    setVolume(v) {
      if (out) out.gain.value = 0.9 * v;
    },
  };
}

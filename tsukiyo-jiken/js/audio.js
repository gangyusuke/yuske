// 音のエンジン：嵐の環境音、伝声管のひびき、声、効果音、曲。すべて WebAudio で合成する（ぽこぽこリズムの音のエンジンを元にしている）。
(function (global) {
  const A = {
    ctx: null,
    master: null,
    music: null,
    sfx: null,
    noiseBuf: null,
    muted: false,

    ensure() {
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return false;
        this.ctx = new C({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.music = this.ctx.createGain();
        this.music.gain.value = 0.55;
        this.music.connect(this.master);
        this.sfx = this.ctx.createGain();
        this.sfx.gain.value = 1;
        this.sfx.connect(this.master);
        const len = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') this.ctx.resume();
      this.unlock();
      return true;
    },

    // iPhone のマナーモード（消音スイッチ）でも鳴るようにする
    unlock() {
      if (this.unlocked) return;
      this.unlocked = true;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* 未対応 */ }
      // 無音の <audio> を流すと、iOS が「再生」扱いになり、消音スイッチの影響を受けなくなる
      try {
        const rate = 8000, n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
        const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
        v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
        v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
        const tag = document.createElement('audio');
        tag.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
        tag.loop = true;
        tag.setAttribute('playsinline', '');
        const p = tag.play();
        if (p && p.catch) p.catch(() => { this.unlocked = false; });
        this.silentTag = tag;
      } catch (e) { /* 鳴らせなくても続ける */ }
      // 1サンプルだけ鳴らして、音の出口を起こす
      const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      const src = this.ctx.createBufferSource();
      src.buffer = b; src.connect(this.ctx.destination); src.start(0);
    },
    now() { return this.ctx ? this.ctx.currentTime : 0; },
    // 実際に耳に届くまでの遅れ（端末による）
    latency() { return this.ctx ? (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0) : 0; },
    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.03);
    },

    // ---------- 部品 ----------
    osc(type, freq, t, dur, vol, dest, opt = {}) {
      const c = this.ctx;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + (opt.glide || dur));
      if (opt.detune) o.detune.value = opt.detune;
      const a = opt.attack || 0.005;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = o;
      if (opt.lp) {
        const f = c.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = opt.lp; f.Q.value = opt.q || 0.7;
        o.connect(f); node = f;
      }
      node.connect(g).connect(dest || this.sfx);
      o.start(t); o.stop(t + dur + 0.05);
    },
    noise(t, dur, vol, type, freq, dest, opt = {}) {
      const c = this.ctx;
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.setValueAtTime(freq, t);
      if (opt.to) f.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
      f.Q.value = opt.q || 1;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + (opt.attack || 0.003));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(g).connect(dest || this.sfx);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },

    // ---------- ドラム ----------
    kick(t, v = 0.9) { this.osc('sine', 150, t, 0.32, v, this.music, { to: 42, glide: 0.12 }); },
    snare(t, v = 0.45) { this.noise(t, 0.16, v, 'bandpass', 1900, this.music, { q: 0.8 }); this.osc('triangle', 210, t, 0.09, v * 0.6, this.music, { to: 160 }); },
    hat(t, v = 0.14, open) { this.noise(t, open ? 0.18 : 0.045, v, 'highpass', 8000, this.music); },
    clap(t, v = 0.4) { [0, 0.012, 0.024].forEach((d) => this.noise(t + d, 0.09, v, 'bandpass', 1400, this.music, { q: 1.4 })); },
    tom(t, f = 140, v = 0.6) { this.osc('sine', f, t, 0.28, v, this.music, { to: f * 0.6, glide: 0.2 }); },
    rim(t, v = 0.22) { this.osc('square', 1700, t, 0.03, v, this.music, { lp: 3000 }); },
    shaker(t, v = 0.08) { this.noise(t, 0.07, v, 'highpass', 6000, this.music, { attack: 0.02 }); },
    stick(t, hi) { this.osc('square', hi ? 1500 : 1100, t, 0.05, 0.25, this.sfx, { lp: 2600 }); },

    // ---------- 音程のあるもの ----------
    bass(t, f, dur, v = 0.32) { this.osc('sawtooth', f, t, dur, v, this.music, { lp: 420, attack: 0.01 }); },
    pad(t, freqs, dur, v = 0.05) { freqs.forEach((f) => { this.osc('triangle', f, t, dur, v, this.music, { attack: 0.08 }); this.osc('triangle', f, t, dur, v * 0.7, this.music, { attack: 0.08, detune: 9 }); }); },
    bell(t, f, v = 0.12, dest) { this.osc('sine', f, t, 0.5, v, dest || this.music); this.osc('sine', f * 2.01, t, 0.25, v * 0.35, dest || this.music); },

    // ---------- 嵐と灯台 ----------
    // 伝声管を通った音：短いやまびこと、金属っぽいひびき
    tubeBus() {
      if (this._tube) return this._tube;
      const c = this.ctx;
      const input = c.createGain();
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.2;
      const dly = c.createDelay(); dly.delayTime.value = 0.085;
      const fb = c.createGain(); fb.gain.value = 0.45;
      const wet = c.createGain(); wet.gain.value = 0.8;
      input.connect(bp); bp.connect(this.sfx);
      bp.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(this.sfx);
      this._tube = input;
      return input;
    },
    rain(on) {
      if (!this.ctx) return;
      if (on && !this._rain) {
        const c = this.ctx;
        const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400;
        const g = c.createGain(); g.gain.value = 0.0001;
        g.gain.exponentialRampToValueAtTime(0.11, c.currentTime + 1.5);
        s.connect(f).connect(g).connect(this.master);
        s.start();
        // ときどき強くなる風
        const lfo = c.createOscillator(); lfo.frequency.value = 0.09;
        const lg = c.createGain(); lg.gain.value = 900;
        lfo.connect(lg).connect(f.frequency); lfo.start();
        this._rain = { s, g, lfo };
      } else if (!on && this._rain) {
        const r = this._rain; this._rain = null;
        r.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.6);
        setTimeout(() => { r.s.stop(); r.lfo.stop(); }, 3000);
      }
    },
    // 話すときの「ぽこぽこ」声
    voice(who, len) {
      if (!this.ctx || !who) return;
      const base = { piyo: 1250, shiromochi: 640, puku: 760, gorori: 230, heart: 980, yoru: 520, tanumaru: 600, me: 420 }[who] || 500;
      const dest = arguments[2] ? this.tubeBus() : this.sfx;
      const n = Math.min(7, Math.max(2, Math.round(len / 5)));
      const t0 = this.ctx.currentTime;
      const gap = who === 'gorori' ? 0.2 : 0.075;
      for (let i = 0; i < n; i++) {
        if (who === 'gorori' && i % 2) continue; // ごろりは音が抜ける
        const f = base * (1 + ((i * 7) % 5) * 0.06);
        this.osc('triangle', f, t0 + i * gap, 0.06, 0.09, dest, { to: f * 0.92 });
      }
    },
    // 曲：張りつめた低い音（調べるとき）と、オルゴール（おわり）
    bgm(name) {
      if (!this.ctx || this._bgmName === name) return;
      this._bgmName = name;
      clearInterval(this._bgmT);
      if (!name) return;
      const c = this.ctx;
      let k = 0;
      const tick = () => {
        const t = c.currentTime + 0.05;
        if (name === 'tension') {
          if (k % 4 === 0) this.pad(t, [110, 130.8, 164.8].map((f) => f * (k % 16 < 8 ? 1 : 0.94)), 3.8, 0.03);
          if (k % 2 === 0) this.osc('sine', 55, t, 1.6, 0.12, this.music, { attack: 0.3 });
          if (k % 8 === 6) this.bell(t, 659, 0.025);
        } else if (name === 'heart') {
          this.osc('sine', 60, t, 0.18, 0.35, this.music, { to: 40 });
          this.osc('sine', 58, t + 0.24, 0.16, 0.25, this.music, { to: 40 });
        } else if (name === 'musicbox') {
          const mel = [523, 659, 784, 659, 587, 523, 494, 523, 440, 523, 587, 659, 587, 523, 494, 392];
          this.bell(t, mel[k % mel.length], 0.08);
          if (k % 4 === 0) this.pad(t, [261.6, 329.6, 392].map((f) => f * (k % 8 < 4 ? 1 : 0.89)), 2, 0.02);
        } else if (name === 'calm') {
          if (k % 4 === 0) this.pad(t, [220, 277, 329.6].map((f) => f * (k % 8 < 4 ? 1 : 0.89)), 3.8, 0.025);
          if (k % 2 === 1) this.bell(t, [880, 740, 659, 554][(k >> 1) % 4], 0.03);
        }
        k++;
      };
      const ms = { tension: 1000, heart: 1100, musicbox: 450, calm: 1000 }[name];
      tick();
      this._bgmT = setInterval(tick, ms);
    },

    // ---------- 合図とアクションの効果音 ----------
    play(name, t, p = {}) {
      if (!this.ctx) return;
      t = t || this.ctx.currentTime;
      const f = p.f || 1;
      switch (name) {
        case 'chirp': // ぴよの歌
          this.osc('sine', 1300 * f, t, 0.13, 0.32, this.sfx, { to: 1800 * f, glide: 0.05 });
          this.osc('sine', 2600 * f, t, 0.05, 0.06);
          break;
        case 'pon': // しろもちのまね
          this.osc('triangle', 620 * f, t, 0.16, 0.42, this.sfx, { to: 520 * f, glide: 0.1 });
          this.osc('sine', 1240 * f, t, 0.05, 0.1);
          break;
        case 'toss':
          this.noise(t, 0.12, 0.22, 'bandpass', 1200, this.sfx, { to: 3200 });
          this.osc('triangle', 500, t, 0.1, 0.3, this.sfx, { to: 900 });
          break;
        case 'lob':
          this.osc('sine', 400, t, 0.38, 0.32, this.sfx, { to: 1300, glide: 0.3 });
          this.noise(t, 0.25, 0.12, 'bandpass', 900, this.sfx, { to: 2600 });
          break;
        case 'chomp':
          this.osc('square', 180, t, 0.07, 0.3, this.sfx, { to: 90, lp: 1200 });
          this.noise(t, 0.04, 0.3, 'highpass', 3000);
          break;
        case 'splash':
          this.noise(t, 0.25, 0.32, 'bandpass', 1600, this.sfx, { to: 600, q: 0.8 });
          break;
        case 'bigwave':
          this.noise(t, 0.9, 0.35, 'lowpass', 1800, this.sfx, { to: 300, attack: 0.08 });
          this.osc('sine', 220, t, 0.6, 0.25, this.sfx, { to: 130, attack: 0.05 });
          break;
        case 'jump':
          this.osc('sine', 300, t, 0.2, 0.4, this.sfx, { to: 900, glide: 0.12 });
          break;
        case 'dive':
          for (let i = 0; i < 4; i++) this.osc('sine', 500 + i * 140, t + i * 0.04, 0.05, 0.18);
          break;
        case 'surface':
          this.osc('sine', 700, t, 0.12, 0.35, this.sfx, { to: 1400, glide: 0.06 });
          this.noise(t, 0.06, 0.2, 'highpass', 4000);
          break;
        case 'throw':
          this.osc('square', 900, t, 0.06, 0.25, this.sfx, { lp: 2400 });
          this.osc('sine', 1100, t + 0.03, 0.2, 0.22, this.sfx, { to: 1700 });
          break;
        case 'fake':
          this.osc('square', 900, t, 0.06, 0.22, this.sfx, { lp: 1400 });
          this.osc('sine', 700, t + 0.04, 0.22, 0.18, this.sfx, { to: 420 });
          break;
        case 'swat':
          this.noise(t, 0.08, 0.35, 'bandpass', 2500, this.sfx, { to: 5000 });
          this.osc('triangle', 260, t, 0.08, 0.35, this.sfx, { to: 140 });
          break;
        case 'whiff':
          this.noise(t, 0.12, 0.18, 'bandpass', 900, this.sfx, { to: 400 });
          break;
        case 'bad':
          this.osc('square', 110, t, 0.18, 0.18, this.sfx, { lp: 600 });
          break;
        case 'sparkle':
          [1568, 2093].forEach((fr, i) => this.osc('sine', fr, t + i * 0.035, 0.18, 0.06));
          break;
        case 'laugh':
          [520, 480, 440].forEach((fr, i) => this.osc('square', fr, t + i * 0.08, 0.06, 0.12, this.sfx, { lp: 1800 }));
          break;
        case 'thunder':
          this.noise(t, 2.2, 0.5, 'lowpass', 900, this.sfx, { to: 120, attack: 0.01 });
          this.noise(t + 0.05, 0.25, 0.35, 'highpass', 2500, this.sfx);
          this.osc('sine', 48, t, 1.6, 0.35, this.sfx, { to: 30, attack: 0.02 });
          break;
        case 'off': // 灯りが消える
          this.osc('sawtooth', 240, t, 0.35, 0.12, this.sfx, { to: 40, lp: 900 });
          break;
        case 'drip':
          this.osc('sine', 1400, t, 0.12, 0.18, this.sfx, { to: 700, glide: 0.05 });
          break;
        case 'steps':
          for (let i = 0; i < 6; i++) this.noise(t + i * 0.22, 0.06, 0.12, 'bandpass', 500 + (i % 2) * 200, this.sfx);
          break;
        case 'door':
          this.osc('sawtooth', 160, t, 0.6, 0.06, this.sfx, { to: 110, lp: 700 });
          break;
        case 'shock': // 発見
          [146.8, 155.6, 207.7].forEach((f) => this.osc('sawtooth', f, t, 1.6, 0.06, this.sfx, { lp: 1200, attack: 0.01 }));
          this.noise(t, 0.6, 0.15, 'lowpass', 500);
          break;
        case 'get':
          [784, 988].forEach((f, i) => this.osc('sine', f, t + i * 0.07, 0.25, 0.12));
          break;
        case 'memo':
          this.noise(t, 0.12, 0.08, 'highpass', 5000, this.sfx, { attack: 0.03 });
          break;
        case 'wrong':
          this.osc('triangle', 330, t, 0.15, 0.15); this.osc('triangle', 311, t + 0.12, 0.25, 0.15);
          break;
        case 'right':
          [659, 880, 1319].forEach((f, i) => this.osc('triangle', f, t + i * 0.06, 0.3, 0.12));
          break;
        case 'pop':
          this.osc('sine', 500, t, 0.1, 0.3, this.sfx, { to: 1100 });
          break;
        case 'tubechirp':
          this.osc('sine', 1300 * f, t, 0.16, 0.3, this.tubeBus(), { to: 1800 * f, glide: 0.05 });
          break;
        case 'fanfare':
          [523, 659, 784, 1047].forEach((fr, i) => this.osc('triangle', fr, t + i * 0.11, 0.45, 0.18));
          break;
        case 'tryagain':
          [392, 349, 311].forEach((fr, i) => this.osc('triangle', fr, t + i * 0.16, 0.4, 0.16));
          break;
        default:
          break;
      }
    },
  };

  // 画面にさわったら、いつでも音を起こす（iPhone は touchend でないと起きないことがある）
  ['pointerdown', 'touchend', 'keydown'].forEach((t) => document.addEventListener(t, () => A.ensure(), { capture: true, passive: true }));

  global.Audio2 = A;
})(window);

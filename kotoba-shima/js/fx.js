// 演出：音（おしゃべり音・効果音・BGM）、背景、解読のきらきら。
(function (global) {
  // ---------- 音 ----------
  const Sound = {
    on: true,
    ctx: null,
    master: null,
    bgmGain: null,
    bgmScene: null,
    bgmTimer: null,
    nextT: 0,
    beat: 0,

    ensure() {
      if (!this.ctx) {
        try {
          this.ctx = new (window.AudioContext || window.webkitAudioContext)();
          this.master = this.ctx.createGain();
          this.master.connect(this.ctx.destination);
          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = 0.5;
          this.bgmGain.connect(this.master);
        } catch (e) { this.ctx = null; }
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return !!this.ctx;
    },

    toggle() {
      this.on = !this.on;
      this.ensure();
      if (this.master) this.master.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.05);
      return this.on;
    },

    tone(freq, t0, dur, opt) {
      const o = Object.assign({ type: 'triangle', vol: 0.18, bend: 1.15, dest: this.master }, opt);
      const c = this.ctx;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = o.type;
      osc.frequency.setValueAtTime(freq, t0);
      if (o.bend !== 1) osc.frequency.exponentialRampToValueAtTime(freq * o.bend, t0 + dur * 0.7);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.vol, t0 + Math.min(0.02, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(o.dest);
      osc.start(t0); osc.stop(t0 + dur + 0.05);
    },

    // 同じ音節は同じ高さで鳴る。戻り値は話している時間（ミリ秒）
    babble(text, base, hash) {
      const syl = [...text].filter((ch) => !/[ゃゅょぅー\s]/.test(ch));
      if (!this.on || !this.ensure()) return syl.length * 100;
      let t = this.ctx.currentTime + 0.02;
      for (const ch of syl) {
        this.tone(base * Math.pow(2, ((hash(ch) % 9) - 4) / 12), t, 0.09);
        t += 0.1;
      }
      return syl.length * 100;
    },

    sfx(kind) {
      if (!this.on || !this.ensure()) return;
      const t = this.ctx.currentTime + 0.01;
      if (kind === 'pop') this.tone(660, t, 0.07, { type: 'sine', vol: 0.12, bend: 1.6 });
      else if (kind === 'pick') this.tone(990, t, 0.08, { type: 'sine', vol: 0.12, bend: 1.3 });
      else if (kind === 'page') this.tone(420, t, 0.12, { type: 'sine', vol: 0.08, bend: 0.8 });
      else if (kind === 'decode') {
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, t + i * 0.07, 0.35, { type: 'sine', vol: 0.14, bend: 1 }));
        this.tone(2093, t + 0.3, 0.6, { type: 'sine', vol: 0.06, bend: 1 });
      } else if (kind === 'fanfare') {
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, t + i * 0.12, 0.3, { type: 'triangle', vol: 0.12, bend: 1 }));
      }
    },

    // ---------- BGM：場面ごとに調とテンポを変えた、ゆるい自動演奏 ----------
    SCORES: {
      title: { root: 293.66, bpm: 84, density: 0.45 },
      s1: { root: 261.63, bpm: 80, density: 0.4 },
      s2: { root: 329.63, bpm: 100, density: 0.6 },
      s3: { root: 246.94, bpm: 108, density: 0.55 },
      s4: { root: 220.0, bpm: 64, density: 0.3 },
      s5: { root: 392.0, bpm: 88, density: 0.4 },
      s6: { root: 207.65, bpm: 72, density: 0.35 },
      s7: { root: 293.66, bpm: 124, density: 0.7 },
      finale: { root: 349.23, bpm: 112, density: 0.7 },
    },
    bgm(scene) {
      if (scene === this.bgmScene) return;
      this.bgmScene = scene;
      if (!this.ensure()) return;
      if (!this.bgmTimer) {
        this.nextT = this.ctx.currentTime + 0.1;
        this.bgmTimer = setInterval(() => this.tick(), 120);
      }
    },
    tick() {
      const sc = this.SCORES[this.bgmScene];
      if (!sc || !this.ctx) return;
      const step = 60 / sc.bpm / 2; // 8分音符
      const scale = [0, 2, 4, 7, 9, 12, 14, 16];
      const prog = [0, 5, -3, 7]; // 1小節ごとの低音
      while (this.nextT < this.ctx.currentTime + 0.4) {
        const b = this.beat++;
        const bar = Math.floor(b / 8) % prog.length;
        const semi = (s) => sc.root * Math.pow(2, s / 12);
        if (b % 8 === 0) this.tone(semi(prog[bar] - 12), this.nextT, step * 7, { type: 'sine', vol: 0.09, bend: 1, dest: this.bgmGain });
        if (b % 8 === 4) this.tone(semi(prog[bar] - 5), this.nextT, step * 3, { type: 'sine', vol: 0.05, bend: 1, dest: this.bgmGain });
        // メロディ：決まった確率で、五音音階からやさしく鳴らす
        const r = Math.abs(Math.sin(b * 12.9898) * 43758.5453) % 1;
        if (r < sc.density) {
          const n = scale[Math.floor(((r * 997) % 1) * scale.length)];
          this.tone(semi(n + prog[bar] % 5), this.nextT, step * 1.6, { type: 'triangle', vol: 0.035, bend: 1, dest: this.bgmGain });
        }
        this.nextT += step;
      }
    },
  };

  // ---------- 背景 ----------
  function div(cls, style) {
    const d = document.createElement('div');
    d.className = cls;
    if (style) d.setAttribute('style', style);
    return d;
  }

  const SCENE_LOOK = { s1: 'beach', s2: 'hill', s3: 'forest', s4: 'cove', s5: 'garden', s6: 'night', s7: 'meadow', finale: 'festival' };

  function scenery(scene) {
    const look = SCENE_LOOK[scene] || 'beach';
    const s = div('scenery sc-' + look);
    const add = (...xs) => xs.forEach((x) => s.append(x));
    const flowers = (n, colors, top) => {
      for (let i = 0; i < n; i++) {
        add(div('flower', `left:${(i * 37) % 96 + 2}%;bottom:${(i * 23) % top + 4}%;--c:${colors[i % colors.length]};--dl:${(i % 5) * 0.4}s`));
      }
    };
    const stars = (n, top) => {
      for (let i = 0; i < n; i++) add(div('star', `left:${(i * 41) % 94 + 3}%;top:${(i * 17) % top + 3}%;--dl:${(i % 4) * 0.7}s`));
    };
    if (look === 'hill') {
      add(div('sun', 'top:30%;right:10%'),
        div('cloud', 'top:34%;--d:46s;--o:-10s'), div('cloud small', 'top:44%;--d:60s;--o:-35s'),
        div('hill back'), div('hill front'));
      flowers(14, ['#ff9fb7', '#fff', '#ffd56b', '#b9a2ff'], 26);
    } else if (look === 'forest') {
      add(div('beam', 'left:20%'), div('beam', 'left:62%;--dl:2s'));
      for (let i = 0; i < 6; i++) add(div('tree', `left:${i * 18 - 6}%;--s:${0.8 + (i % 3) * 0.2};--c:${['#6fbf73', '#5aa863', '#7fcf85'][i % 3]}`));
      add(div('ground forest-floor'));
      for (let i = 0; i < 6; i++) add(div('leaf', `left:${(i * 29) % 90 + 4}%;--d:${7 + (i % 3) * 2}s;--dl:${i * 1.3}s`));
    } else if (look === 'cove') {
      stars(12, 30);
      add(div('moon', 'top:30%;right:14%'), div('sea night'), div('sand'));
    } else if (look === 'garden') {
      add(div('sun soft', 'top:30%;left:12%'), div('cloud', 'top:38%;--d:55s;--o:-20s'), div('hill back pink'), div('hill front pink'));
      flowers(22, ['#ff9fb7', '#ffc4d6', '#fff', '#ffb0e0', '#ffd56b'], 34);
      for (let i = 0; i < 3; i++) add(div('butterfly', `top:${40 + i * 12}%;--d:${9 + i * 3}s;--dl:${-i * 3}s`));
    } else if (look === 'night') {
      stars(22, 50);
      add(div('moon big', 'top:28%;left:12%'), div('rock'));
    } else if (look === 'meadow') {
      add(div('sun', 'top:30%;right:12%'),
        div('cloud', 'top:34%;--d:40s;--o:-12s'), div('cloud small', 'top:42%;--d:52s;--o:-30s'),
        div('ground grass'), div('stump', 'left:10%'), div('stump', 'right:8%;--s:.8'));
      flowers(8, ['#fff', '#ffd56b'], 20);
    } else if (look === 'festival') {
      add(div('sun setting'));
      stars(10, 28);
      add(div('sea dusk'), div('sand'), div('bunting'));
      for (let i = 0; i < 4; i++) add(div('lantern', `left:${12 + i * 25}%;--dl:${i * 0.5}s`));
    } else {
      add(div('sun', 'top:30%;right:12%'),
        div('cloud', 'top:36%;--d:50s;--o:-5s'), div('cloud small', 'top:46%;--d:70s;--o:-40s'),
        div('sea'), div('sand'),
        div('shell', 'left:14%;bottom:12%'), div('shell', 'left:78%;bottom:20%;--c:#ffd3a8'), div('shell', 'left:60%;bottom:6%'));
    }
    return s;
  }

  // ---------- 解読のきらきら ----------
  function burst(target) {
    const r = (target || document.body).getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height * 0.45;
    const marks = ['✦', '✧', '★', '♪', '✦'];
    for (let i = 0; i < 16; i++) {
      const p = document.createElement('div');
      p.className = 'spark';
      p.textContent = marks[i % marks.length];
      const a = (i / 16) * Math.PI * 2;
      const dist = 90 + (i % 3) * 40;
      p.style.left = cx + 'px';
      p.style.top = cy + 'px';
      p.style.setProperty('--x', Math.cos(a) * dist + 'px');
      p.style.setProperty('--y', Math.sin(a) * dist + 'px');
      p.style.color = ['#f2b632', '#ff8a5c', '#ff6f91', '#6aa8f0'][i % 4];
      document.body.append(p);
      setTimeout(() => p.remove(), 1100);
    }
    try { if (navigator.vibrate) navigator.vibrate(30); } catch (e) { /* ignore */ }
  }

  global.FX = { Sound, scenery, burst };
})(window);

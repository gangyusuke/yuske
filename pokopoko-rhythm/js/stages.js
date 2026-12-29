// ステージ定義：曲（16分音符ごとの演奏）、譜面（合図と、プレイヤーが叩くタイミング）、見た目（モジュール）。
// 拍（beat）は 0 から数える。譜面の note.kind は tap（叩く）／hold（押して離す）／fake（叩いてはいけない）。
(function (global) {
  const A = global.Audio2;
  const PENTA = [1, 1.1225, 1.2599, 1.4983, 1.6818, 2]; // ド レ ミ ソ ラ ド

  const semi = (root, s) => root * Math.pow(2, s / 12);
  const MAJ = [0, 4, 7];
  const MIN = [0, 3, 7];

  // ---------- 譜面づくりの部品 ----------
  function Chart() {
    return { cues: [], notes: [], end: 0 };
  }
  function addNote(ch, n) { ch.notes.push(n); return n; }
  function addCue(ch, c) { ch.cues.push(c); return c; }

  // 1. まねっこチュン：ぴよが1小節歌い、次の1小節で同じリズムをまねする
  const ECHO_PATTERNS = [[0, 2, 4], [0, 2, 4, 6], [0, 4], [0, 1, 2], [0, 2, 3, 4], [0, 1, 2, 4], [0, 3, 4], [0, 2, 5, 6], [0, 1, 2, 3, 4], [0, 2, 4, 5, 6], [0, 3, 6], [0, 1, 3, 4, 6]];
  function echo(ch, base, pattern, r) {
    pattern.forEach((p, i) => {
      const f = PENTA[(i * 2 + r) % 5];
      const n = addNote(ch, { b: base + 4 + p / 2, kind: 'tap', mod: 'echo', f });
      addCue(ch, { b: base + p / 2, type: 'chirp', mod: 'echo', f, note: n });
    });
  }

  // 2. たねパクパク：toss は1拍後、lob は2拍後、triple は8分で3つ
  const SEED_BARS = {
    A: [['toss', 0], ['toss', 2]],
    B: [['lob', 0], ['toss', 2]],
    C: [['toss', 0], ['toss', 1], ['toss', 2]],
    D: [['triple', 0]],
    E: [['lob', 0], ['lob', 2]],
    F: [['toss', 0], ['triple', 2]],
  };
  function seed(ch, base, name) {
    for (const [type, off] of SEED_BARS[name]) {
      const b = base + off;
      if (type === 'triple') {
        [0, 0.5, 1].forEach((d) => {
          const n = addNote(ch, { b: b + d + 1, kind: 'tap', mod: 'seed' });
          addCue(ch, { b: b + d, type: 'toss', mod: 'seed', note: n, quick: true });
        });
      } else {
        const n = addNote(ch, { b: b + (type === 'lob' ? 2 : 1), kind: 'tap', mod: 'seed' });
        addCue(ch, { b, type, mod: 'seed', note: n });
      }
    }
  }

  // 3. なみくぐり：小さい波は2拍後にタップ、大きい波は2拍後から長押し（len 拍）
  const WAVE_PHRASES = {
    P1: [['small', 0], ['small', 4]],
    P2: [['small', 0], ['small', 2], ['small', 4]],
    P3: [['big', 0, 2], ['small', 4]],
    P4: [['small', 0], ['small', 1], ['big', 4, 2]],
    P5: [['big', 0, 3], ['small', 5]],
    P6: [['small', 0], ['small', 1], ['small', 2], ['small', 3]],
  };
  function wave(ch, base, name) {
    for (const [type, off, len] of WAVE_PHRASES[name]) {
      const b = base + off;
      const n = type === 'big'
        ? addNote(ch, { b: b + 2, end: b + 2 + len, kind: 'hold', mod: 'wave' })
        : addNote(ch, { b: b + 2, kind: 'tap', mod: 'wave' });
      addCue(ch, { b, type, mod: 'wave', note: n });
    }
  }

  // 4. フェイントナイト：throw は1拍後にはたく、fake は叩かない、double は8分で2つ
  const FEINT_BARS = {
    TT: [['T', 0], ['T', 2]], TF: [['T', 0], ['F', 2]], FT: [['F', 0], ['T', 2]],
    DT: [['D', 0], ['T', 2]], TTT: [['T', 0], ['T', 1], ['T', 2]], FF: [['F', 0], ['F', 2]],
    DD: [['D', 0], ['D', 2]], TFT: [['T', 0], ['F', 1], ['T', 2]],
  };
  function feint(ch, base, name) {
    for (const [type, off] of FEINT_BARS[name]) {
      const b = base + off;
      if (type === 'D') {
        [0, 0.5].forEach((d) => {
          const n = addNote(ch, { b: b + d + 1, kind: 'tap', mod: 'feint' });
          addCue(ch, { b: b + d, type: 'throw', mod: 'feint', note: n });
        });
      } else if (type === 'F') {
        const n = addNote(ch, { b: b + 1, kind: 'fake', mod: 'feint' });
        addCue(ch, { b, type: 'fake', mod: 'feint', note: n });
      } else {
        const n = addNote(ch, { b: b + 1, kind: 'tap', mod: 'feint' });
        addCue(ch, { b, type: 'throw', mod: 'feint', note: n });
      }
    }
  }

  function finish(ch, lastBeat) {
    ch.cues.sort((a, b) => a.b - b.b);
    ch.notes.sort((a, b) => a.b - b.b);
    ch.end = lastBeat;
    return ch;
  }

  // ---------- 見た目のモジュール ----------
  // api: actor(id) / pop(text, x, y, cls) / proj({...}) / act(el, cls, ms) / stage
  const img = (id) => `assets/${id}.png`;

  const MODS = {
    echo: {
      bg: 'bg-meadow',
      setup(api) {
        api.addActor('piyo', { x: 8, y: 24, h: 24 });
        api.addActor('shiromochi', { x: 50, y: 20, h: 26 });
        api.addProp('notes-line', 'notes-line');
      },
      sound(ev, t) { A.play('chirp', t, { f: ev.f }); },
      cue(ev, api) {
        api.act(api.actor('piyo'), 'sing', 180);
        api.pop('♪', 18 + Math.random() * 10, 44 + Math.random() * 6, 'note');
      },
      onInput(note, res, phase, api) {
        A.play('pon', 0, { f: note ? note.f : 1 });
        api.act(api.actor('shiromochi'), res === 'miss' || res === 'bad' ? 'oops' : 'pon', 200);
        api.pop('ぽん', 71, 48, res === 'perfect' ? 'gold' : '');
      },
      onMiss(note, api) { api.act(api.actor('shiromochi'), 'oops', 400); },
    },

    seed: {
      bg: 'bg-forest',
      setup(api) {
        api.addActor('heart', { x: 6, y: 18, h: 30 });
        api.addActor('puku', { x: 58, y: 20, h: 20 });
      },
      sound(ev, t) { A.play(ev.type === 'lob' ? 'lob' : 'toss', t); },
      cue(ev, api) {
        api.act(api.actor('heart'), 'throw', 200);
        ev.note.proj = api.proj({ cls: 'seed', from: [36, 62], to: [72, 70], b0: ev.b, b1: ev.note.b, arc: ev.type === 'lob' ? 34 : ev.quick ? 8 : 16, html: '🌰' });
      },
      onInput(note, res, phase, api) {
        A.play('chomp');
        api.act(api.actor('puku'), res === 'miss' || res === 'bad' ? 'oops' : 'chomp', 160);
        if (note && note.proj && res !== 'miss') { api.burstProj(note.proj, 'パク'); }
      },
      onMiss(note, api) { api.act(api.actor('puku'), 'angry', 500); if (note.proj) note.proj.dropping = true; },
    },

    wave: {
      bg: 'bg-sea',
      setup(api) {
        api.addActor('gorori', { x: 10, y: 26, h: 13 });
        api.addProp('waterline', 'waterline');
      },
      sound(ev, t) { A.play(ev.type === 'big' ? 'bigwave' : 'splash', t); },
      cue(ev, api) {
        const n = ev.note;
        const len = n.kind === 'hold' ? n.end - n.b : 0.25;
        n.wave = api.wave({ hit: n.b, len, big: n.kind === 'hold' });
      },
      onInput(note, res, phase, api) {
        const g = api.actor('gorori');
        if (phase === 'press' && note && note.kind === 'hold') {
          A.play('dive');
          g.classList.add('diving');
        } else if (phase === 'release') {
          A.play('surface');
          g.classList.remove('diving');
          if (res === 'perfect') api.pop('ぷはっ', 26, 56, 'gold');
        } else {
          A.play('jump');
          api.act(g, res === 'miss' || res === 'bad' ? 'oops' : 'jump', 380);
        }
      },
      onMiss(note, api) {
        const g = api.actor('gorori');
        g.classList.remove('diving');
        api.act(g, 'splashed', 500);
      },
    },

    feint: {
      bg: 'bg-night',
      setup(api) {
        api.addProp('bush', 'bush');
        api.addActor('tanumaru', { x: 4, y: 20, h: 26, cls: 'hiding' });
        api.addProp('rock', 'rock');
        api.addActor('yoru', { x: 62, y: 24, h: 26 });
      },
      sound(ev, t) { A.play(ev.type === 'fake' ? 'fake' : 'throw', t); },
      cue(ev, api) {
        const t = api.actor('tanumaru');
        if (ev.type === 'fake') {
          api.act(t, 'peek-fake', 420);
          api.pop('…べー', 22, 50, 'fake');
        } else {
          api.act(t, 'peek', 320);
          ev.note.proj = api.proj({ cls: 'ball', from: [30, 62], to: [74, 62], b0: ev.b, b1: ev.note.b, arc: 10, html: '' });
        }
      },
      onInput(note, res, phase, api) {
        A.play('swat');
        api.act(api.actor('yoru'), 'swat', 200);
        if (note && note.kind === 'fake') {
          A.play('laugh', A.now() + 0.15);
          api.pop('ニシシ', 20, 52, 'fake');
          api.act(api.actor('yoru'), 'oops', 400);
        } else if (note && note.proj && res !== 'miss') {
          note.proj.flyAway = true;
          api.pop(res === 'perfect' ? 'ぺしっ！' : 'ぺし', 78, 50, res === 'perfect' ? 'gold' : '');
        }
      },
      onMiss(note, api) { api.act(api.actor('yoru'), 'dizzy', 500); if (note.proj) note.proj.dropping = true; },
    },
  };

  // ---------- 曲 ----------
  // music(step16, bar, t, spb)：1小節＝16ステップ
  function makeMusic(cfg) {
    return function (step, bar, t, spb) {
      const ch = cfg.chords[bar % cfg.chords.length];
      const root = cfg.root;
      cfg.drums(step, bar, t);
      if (cfg.bass) cfg.bass(step, bar, t, spb, (s) => semi(root / 2, ch[0] + s));
      if (step === 0 && cfg.pad !== false) A.pad(t, ch[1].map((s) => semi(root, ch[0] + s)), spb * 4 * 0.95, cfg.padVol || 0.035);
      if (cfg.lead) cfg.lead(step, bar, t, spb, (s) => semi(root * 2, ch[0] + s));
    };
  }

  const MUSIC = {
    echo: makeMusic({
      root: 261.63,
      chords: [[0, MAJ], [9, MIN], [5, MAJ], [7, MAJ]],
      drums(s, bar, t) {
        if (s === 0 || s === 8) A.kick(t);
        if (s === 4 || s === 12) A.snare(t, 0.32);
        if (s % 2 === 0) A.hat(t, 0.08);
      },
      bass(s, bar, t, spb, n) {
        if (s === 0) A.bass(t, n(0), spb * 0.9);
        if (s === 6) A.bass(t, n(7), spb * 0.4);
        if (s === 8) A.bass(t, n(0), spb * 0.9);
        if (s === 14) A.bass(t, n(12), spb * 0.4);
      },
    }),
    seed: makeMusic({
      root: 349.23,
      chords: [[0, MAJ], [5, MAJ], [2, MIN], [7, MAJ]],
      drums(s, bar, t) {
        if (s === 0 || s === 6 || s === 8) A.kick(t, 0.8);
        if (s === 4 || s === 12) { A.snare(t, 0.3); A.clap(t, 0.22); }
        if (s % 2 === 0) A.hat(t, s === 14 ? 0.12 : 0.07, s === 14);
      },
      bass(s, bar, t, spb, n) {
        if (s % 4 === 0) A.bass(t, n(s === 8 ? 7 : 0), spb * 0.5);
        if (s === 10) A.bass(t, n(12), spb * 0.3);
      },
    }),
    wave: makeMusic({
      root: 220,
      chords: [[0, MIN], [-4, MAJ], [-2, MAJ], [-5, MIN]],
      padVol: 0.045,
      drums(s, bar, t) {
        if (s === 0 || s === 10) A.kick(t, 0.55);
        if (s === 4 || s === 12) A.rim(t, 0.16);
        if (s % 2 === 0) A.shaker(t, 0.06);
      },
      bass(s, bar, t, spb, n) {
        if (s === 0) A.bass(t, n(0), spb * 1.9, 0.26);
        if (s === 8) A.bass(t, n(7), spb * 1.9, 0.22);
      },
    }),
    feint: makeMusic({
      root: 293.66,
      chords: [[0, MIN], [5, MIN], [-2, MAJ], [7, MAJ]],
      padVol: 0.028,
      drums(s, bar, t) {
        if (s === 0 || s === 10) A.kick(t, 0.7);
        if (s === 4 || s === 12) A.clap(t, 0.25);
        if (s % 4 === 0 || s % 4 === 3) A.hat(t, 0.07); // はねるリズム
      },
      bass(s, bar, t, spb, n) {
        const walk = [0, 3, 7, 9];
        if (s % 4 === 0) A.bass(t, n(walk[s / 4]), spb * 0.8, 0.28);
      },
    }),
    festival: makeMusic({
      root: 392,
      chords: [[0, MAJ], [5, MAJ], [7, MAJ], [0, MAJ]],
      padVol: 0.03,
      drums(s, bar, t) {
        if (s === 0 || s === 8) A.kick(t, 0.85);
        if ([0, 3, 6, 11, 14].includes(s)) A.tom(t, s % 2 ? 170 : 120, 0.4);
        if (s === 4 || s === 12) A.clap(t, 0.3);
        A.hat(t, s % 4 === 2 ? 0.08 : 0.04);
      },
      bass(s, bar, t, spb, n) {
        if (s % 2 === 0) A.bass(t, n(s % 4 === 0 ? 0 : 12), spb * 0.4, 0.22);
      },
      lead(s, bar, t, spb, n) {
        const mel = [0, -1, -1, -1, 4, -1, 7, -1, 9, -1, 7, -1, 4, -1, 2, -1];
        if (bar % 2 === 1 && mel[s] >= 0) A.bell(t, n(mel[s]), 0.05);
      },
    }),
  };

  // ---------- ステージ ----------
  const STAGES = [
    {
      id: 1, title: 'まねっこチュン', who: 'ぴよ＆しろもち', mod: 'echo', music: 'echo', bpm: 100, icon: 'piyo',
      how: ['ぴよが歌ったリズムを、つぎの小節で しろもちが まねするよ。', 'ぴよと同じタイミングで タップ！'],
      demoBars: 2,
      chart() {
        const ch = Chart();
        ECHO_PATTERNS.forEach((p, r) => echo(ch, r * 8, p, r));
        return finish(ch, ECHO_PATTERNS.length * 8);
      },
      comments: { great: 'ぴよ「チュチュン！（まねっこ名人！）」', ok: 'しろもち「ぽん！（だいたい、まねできた！）」', retry: 'ぴよ「チュ…？（もういっかい歌うね）」' },
    },
    {
      id: 2, title: 'たねパクパク', who: 'はーと＆ぷく', mod: 'seed', music: 'seed', bpm: 108, icon: 'puku',
      how: ['はーとが投げた たねを、ぷくが パクッ！', 'ふつう投げは1拍あと、山なり（ぽ〜ん）は2拍あと、3連投げもあるよ。'],
      demoBars: 2,
      chart() {
        const ch = Chart();
        const seq = 'A A B A C A B D A E C B D F B A E C D F A B C D'.split(' ');
        seq.forEach((n, i) => seed(ch, i * 4, n));
        return finish(ch, seq.length * 4 + 4);
      },
      comments: { great: 'ぷく「むぐむぐ…♪（ほっぺ、ぱんぱん！）」', ok: 'はーと「…（ちょっと落としちゃったね）」', retry: 'ぷく「プンプン！（たねが落ちてる！）」' },
    },
    {
      id: 3, title: 'なみくぐり', who: 'ごろり', mod: 'wave', music: 'wave', bpm: 90, icon: 'gorori',
      how: ['小さい波（ちゃぷ）は、2拍あとに タップでジャンプ。', '大きい波（ざぶ〜ん）は、2拍あとに 長押しでもぐって、波が通りすぎたら はなす！'],
      demoBars: 4,
      chart() {
        const ch = Chart();
        const seq = 'P1 P2 P3 P1 P4 P2 P5 P6 P3 P4'.split(' ');
        seq.forEach((n, i) => wave(ch, i * 8, n));
        return finish(ch, seq.length * 8 + 2);
      },
      comments: { great: 'ごろり「すぴー…（ぐっすり泳げた）」', ok: 'ごろり「…ぷはっ（ちょっと水を飲んだ）」', retry: 'ごろり「ごぼごぼ…（流された…）」' },
    },
    {
      id: 4, title: 'フェイントナイト', who: 'たぬまる＆よる', mod: 'feint', music: 'feint', bpm: 116, icon: 'tanumaru',
      how: ['たぬまるが投げた ボールを、1拍あとに よるが はたく！', '「…べー」は投げるふり。叩いちゃダメ！'],
      demoBars: 2,
      chart() {
        const ch = Chart();
        const seq = 'TT TT TF FT DT TF TTT FF DT FT TFT DD TF DT FT TTT FF DD TFT TT TF FT DT TT'.split(' ');
        seq.forEach((n, i) => feint(ch, i * 4, n));
        return finish(ch, seq.length * 4 + 2);
      },
      comments: { great: 'よる「…（しっぽで、ハイタッチしてくれた）」', ok: 'たぬまる「ニシシ、ちょっとだまされたね！」', retry: 'たぬまる「ニシシシ！ ぜんぶウソだよ〜ん」' },
    },
    {
      id: 5, title: 'おまつりリミックス', who: 'みんな', mod: 'echo', music: 'festival', bpm: 120, icon: 'shiromochi', festival: true,
      how: ['これまでの4つが、お祭りの曲で つぎつぎに出てくるよ。', '合図をよく聞いて、きりかえよう！'],
      demoBars: 2,
      chart() {
        const ch = Chart();
        let b = 0;
        const seg = (mod, fn) => { addCue(ch, { b: b - 0.01, type: 'switch', mod }); fn(); b += 16; };
        seg('echo', () => { echo(ch, b, ECHO_PATTERNS[0], 0); echo(ch, b + 8, ECHO_PATTERNS[4], 1); });
        seg('seed', () => ['A', 'B', 'C', 'D'].forEach((n, i) => seed(ch, b + i * 4, n)));
        seg('wave', () => { wave(ch, b, 'P1'); wave(ch, b + 8, 'P3'); });
        seg('feint', () => ['TT', 'TF', 'DT', 'FT'].forEach((n, i) => feint(ch, b + i * 4, n)));
        seg('echo', () => { echo(ch, b, ECHO_PATTERNS[7], 2); echo(ch, b + 8, ECHO_PATTERNS[11], 3); });
        seg('seed', () => ['E', 'C', 'A', 'D'].forEach((n, i) => seed(ch, b + i * 4, n)));
        seg('wave', () => { wave(ch, b, 'P2'); wave(ch, b + 8, 'P6'); });
        seg('feint', () => ['TFT', 'DD', 'FF', 'TT'].forEach((n, i) => feint(ch, b + i * 4, n)));
        return finish(ch, b + 2);
      },
      comments: { great: 'みんな「（7匹そろって、ぴょんぴょん跳ねている！）」', ok: 'しろもち「ぽん！（たのしかったね！）」', retry: 'みんな「（もういっかい踊ろう、と言っているみたい）」' },
    },
  ];

  global.Rhythm = { STAGES, MODS, MUSIC };
})(window);

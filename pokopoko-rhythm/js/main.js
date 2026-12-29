// ぽこぽこリズム：画面の切りかえ、タイミング判定、演出の進行。
(function () {
  const A = window.Audio2;
  const { STAGES, MODS, MUSIC } = window.Rhythm;
  const SAVE_KEY = 'pokopoko-rhythm-v1';
  const WIN = { perfect: 0.055, good: 0.11, bad: 0.2, fake: 0.14 };
  const RANKS = [
    { min: 85, id: 'great', label: 'すごい！', medal: '🥇' },
    { min: 60, id: 'ok', label: 'OK', medal: '🥈' },
    { min: 0, id: 'retry', label: 'もういっかい', medal: '' },
  ];
  const MOD_NAME = { echo: 'まねっこ！', seed: 'パクパク！', wave: 'なみくぐり！', feint: 'フェイント！' };
  const ALL = ['shiromochi', 'piyo', 'puku', 'gorori', 'heart', 'yoru', 'tanumaru'];

  const app = document.getElementById('app');
  let save = load();
  let run = null; // 遊んでいるステージの状態

  function load() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || { best: {} }; } catch (e) { return { best: {} }; }
  }
  function store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 保存できなくても遊べる */ } }

  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
    return e;
  }
  const charImg = (id, cls) => el('img', { src: `assets/${id}.png`, alt: '', class: cls || '', draggable: 'false' });
  const unlocked = (i) => i === 0 || !!(save.best[STAGES[i - 1].id] && save.best[STAGES[i - 1].id].rank !== 'retry');
  const rankOf = (score) => RANKS.find((r) => score >= r.min);

  function soundBtn() {
    return el('button', { class: 'icon-btn', 'aria-label': '音のオン・オフ', onclick: (e) => { A.ensure(); A.setMuted(!A.muted); e.currentTarget.textContent = A.muted ? '🔇' : '🔊'; } }, A.muted ? '🔇' : '🔊');
  }

  // ---------- タイトル／ステージ選択 ----------
  function showTitle() {
    stopRun();
    app.className = 'screen title';
    app.replaceChildren(
      el('div', { class: 'top-bar' }, el('span'), soundBtn()),
      el('h1', null, el('span', { class: 'logo-a' }, 'ぽこぽこ'), el('span', { class: 'logo-b' }, 'リズム')),
      el('div', { class: 'parade' }, ALL.map((id, i) => el('div', { class: 'parade-c', style: `animation-delay:${i * 0.09}s` }, charImg(id)))),
      el('p', { class: 'lead' }, '音をよく聞いて、タイミングよくタップ！'),
      el('div', { class: 'stage-list' }, STAGES.map((s, i) => {
        const best = save.best[s.id];
        const open = unlocked(i);
        return el('button', {
          class: 'stage-btn' + (open ? '' : ' locked'),
          disabled: open ? null : 'disabled',
          onclick: () => { A.ensure(); A.play('pon'); showHow(i); },
        },
        el('span', { class: 'num' }, s.id),
        el('span', { class: 'face' }, charImg(s.icon)),
        el('span', { class: 'name' }, el('b', null, open ? s.title : '？？？'), el('small', null, open ? s.who : '前のステージで OK 以上をとろう')),
        el('span', { class: 'medal' }, best ? (rankOf(best.score).medal || '') : open ? '' : '🔒'));
      })),
      el('div', { class: 'sound-check' },
        el('button', { class: 'btn', onclick: () => { A.ensure(); A.setMuted(false); A.play('fanfare'); } }, '🔈 音のテスト'),
        el('small', null, '音が出ないときは、端末の音量を上げてね。iPhone は、マナーモードを切ると確実です。')),
      el('p', { class: 'foot' }, '🎧 イヤホンや音ありで遊んでね。スペースキーでもタップできるよ。'),
    );
  }

  // ---------- あそびかた ----------
  function showHow(i) {
    const s = STAGES[i];
    app.className = 'screen how';
    const demo = el('div', { class: 'how-cast' }, castOf(s).map((id) => charImg(id)));
    app.replaceChildren(
      el('div', { class: 'top-bar' }, el('button', { class: 'icon-btn', 'aria-label': 'もどる', onclick: showTitle }, '←'), soundBtn()),
      el('div', { class: 'how-card' },
        el('div', { class: 'how-num' }, `ステージ ${s.id}`),
        el('h2', null, s.title),
        demo,
        el('ul', null, s.how.map((t) => el('li', null, t))),
        el('div', { class: 'how-keys' }, keyHints(s)),
        el('button', { class: 'btn primary big', onclick: () => startStage(i) }, '▶ スタート'),
      ),
    );
  }
  function castOf(s) {
    return s.festival ? ALL : { echo: ['piyo', 'shiromochi'], seed: ['heart', 'puku'], wave: ['gorori'], feint: ['tanumaru', 'yoru'] }[s.mod];
  }
  function keyHints(s) {
    const items = {
      echo: [['♪', 'ぴよの歌'], ['👆', 'おなじリズムでタップ']],
      seed: [['🌰', 'ふつう投げ → 1拍あと'], ['🌰⤴', '山なり → 2拍あと']],
      wave: [['🌊', 'ちゃぷ → タップ'], ['🌊🌊', 'ざぶ〜ん → 長押し→はなす']],
      feint: [['⚾', '投げた → 1拍あとタップ'], ['🙅', '…べー → 叩かない']],
    };
    const list = s.festival ? ['echo', 'seed', 'wave', 'feint'].map((m) => items[m][1]) : items[s.mod];
    return list.map(([a, b]) => el('div', { class: 'key' }, el('span', null, a), b));
  }

  // ---------- プレイ ----------
  function startStage(i) {
    A.ensure();
    stopRun();
    const s = STAGES[i];
    const chart = s.chart();
    chart.notes.forEach((n) => { n.state = null; n.score = 0; });
    const spb = 60 / s.bpm;
    const T0 = A.now() + 0.6 + 4 * spb; // 4拍の「カウント」のあと、0拍目
    const layer = el('div', { class: 'layer' });
    const stageEl = el('div', { class: 'stage' }, layer);
    const fb = el('div', { class: 'feedback' });
    const count = el('div', { class: 'count' });
    const bar = el('div', { class: 'progress' }, el('i'));
    app.className = 'screen play';
    app.replaceChildren(
      el('div', { class: 'top-bar' }, el('button', { class: 'icon-btn', 'aria-label': 'やめる', onclick: () => showHow(i) }, '✕'), el('b', { class: 'play-title' }, s.title), soundBtn()),
      bar,
      stageEl,
      fb,
      count,
      el('div', { class: 'tap-hint' }, s.mod === 'wave' || s.festival ? 'タップ ／ 長押し' : 'タップ'),
    );
    run = {
      i, s, chart, spb, T0, stageEl, layer, fb, count, bar,
      actors: {}, projs: [], waves: [], crowd: null,
      cueIdx: 0, soundIdx: 0, step: -16, mod: s.mod, holding: null, lastBeat: -99,
      stats: { perfect: 0, good: 0, bad: 0, miss: 0 }, done: false,
    };
    run.api = makeApi(run);
    setupMod(run, s.mod);
    run.timer = setInterval(() => schedule(run), 25);
    schedule(run);
    run.raf = requestAnimationFrame(() => frame(run));
    // 入力：画面のどこをタップしてもいい
    run.onDown = (e) => {
      if (e.target.closest && e.target.closest('.top-bar')) return;
      e.preventDefault();
      press(run);
    };
    run.onUp = () => release(run);
    run.onKey = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); press(run); } };
    run.onKeyUp = (e) => { if (e.code === 'Space' || e.code === 'Enter') release(run); };
    run.onHide = () => { if (document.hidden) showHow(i); };
    app.addEventListener('pointerdown', run.onDown);
    window.addEventListener('pointerup', run.onUp);
    window.addEventListener('pointercancel', run.onUp);
    window.addEventListener('keydown', run.onKey);
    window.addEventListener('keyup', run.onKeyUp);
    document.addEventListener('visibilitychange', run.onHide);
  }

  function stopRun() {
    if (!run) return;
    clearInterval(run.timer);
    cancelAnimationFrame(run.raf);
    app.removeEventListener('pointerdown', run.onDown);
    window.removeEventListener('pointerup', run.onUp);
    window.removeEventListener('pointercancel', run.onUp);
    window.removeEventListener('keydown', run.onKey);
    window.removeEventListener('keyup', run.onKeyUp);
    document.removeEventListener('visibilitychange', run.onHide);
    run = null;
  }

  function setupMod(r, mod) {
    r.mod = mod;
    r.layer.replaceChildren();
    r.actors = {};
    r.projs = [];
    r.waves = [];
    r.stageEl.className = 'stage ' + (r.s.festival ? 'bg-festival' : MODS[mod].bg) + ' mod-' + mod;
    if (r.s.festival) {
      r.crowd = el('div', { class: 'crowd' }, ALL.map((id) => el('div', { class: 'crowd-c' }, charImg(id))));
      r.layer.append(r.crowd);
    }
    MODS[mod].setup(r.api);
  }

  function makeApi(r) {
    const api = {
      addActor(id, o) {
        const d = el('div', { class: 'actor ' + (o.cls || ''), 'data-id': id }, el('div', { class: 'b' }, charImg(id)));
        d.style.left = o.x + '%'; d.style.bottom = o.y + '%'; d.style.height = o.h + '%';
        r.layer.append(d); r.actors[id] = d; return d;
      },
      addProp(name, cls) { const d = el('div', { class: 'prop ' + cls }); r.layer.append(d); return d; },
      actor(id) { return r.actors[id]; },
      act(e, cls, ms) {
        if (!e) return;
        e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls);
        clearTimeout(e['_t' + cls]);
        e['_t' + cls] = setTimeout(() => e.classList.remove(cls), ms);
      },
      pop(text, x, y, cls) {
        const d = el('div', { class: 'pop ' + (cls || '') }, text);
        d.style.left = x + '%'; d.style.top = y + '%';
        r.layer.append(d);
        setTimeout(() => d.remove(), 800);
      },
      proj(o) {
        const d = el('div', { class: 'proj ' + o.cls });
        d.innerHTML = o.html;
        d.style.visibility = 'hidden';
        r.layer.append(d);
        const p = Object.assign({ el: d }, o);
        r.projs.push(p);
        return p;
      },
      burstProj(p, text) {
        p.hit = true; p.el.remove();
        api.pop(text, p.to[0], p.to[1] - 8, 'small');
      },
      wave(o) {
        const d = el('div', { class: 'wave ' + (o.big ? 'big' : 'small') });
        r.layer.append(d);
        const w = Object.assign({ el: d }, o);
        r.waves.push(w);
        return w;
      },
    };
    return api;
  }

  const beatTime = (r, b) => r.T0 + b * r.spb;
  // 耳に届く遅れを差し引いた「いま」
  const heardNow = () => A.now() - A.latency();

  // 先読みして、音を予約する
  function schedule(r) {
    if (!r || r.done) return;
    const ahead = A.now() + 0.15;
    const st = r.spb / 4;
    // 曲（カウント1小節＋本編）
    while (r.T0 + r.step * st < ahead) {
      const t = r.T0 + r.step * st;
      if (r.step < 0) {
        if (r.step % 4 === 0) A.stick(t, r.step === -16);
      } else if (r.step <= (r.chart.end + 1) * 4) {
        const bar = Math.floor(r.step / 16);
        MUSIC[r.s.music](r.step % 16, bar, t, r.spb);
      }
      r.step++;
    }
    // 合図の音
    const cues = r.chart.cues;
    while (r.soundIdx < cues.length && beatTime(r, cues[r.soundIdx].b) < ahead) {
      const c = cues[r.soundIdx++];
      if (c.type !== 'switch') MODS[c.mod].sound(c, Math.max(A.now(), beatTime(r, c.b)));
    }
  }

  function frame(r) {
    if (run !== r) return;
    const now = heardNow();
    const beat = (now - r.T0) / r.spb;

    // カウント表示
    if (beat < 0) {
      const k = Math.floor(beat + 4);
      r.count.textContent = k >= 0 ? ['3', '2', '1', 'GO!'][k] || '' : '';
      r.count.classList.toggle('show', k >= 0);
    } else if (r.count.classList.contains('show')) {
      r.count.classList.remove('show');
    }

    // 拍にあわせて体をゆらす
    const fl = Math.floor(beat);
    if (fl !== r.lastBeat) {
      r.lastBeat = fl;
      Object.values(r.actors).forEach((a) => r.api.act(a, 'beat', 160));
      if (r.crowd) r.api.act(r.crowd, 'beat', 160);
    }

    // 合図の見た目
    const cues = r.chart.cues;
    while (r.cueIdx < cues.length && cues[r.cueIdx].b <= beat) {
      const c = cues[r.cueIdx++];
      if (c.type === 'switch') {
        setupMod(r, c.mod);
        banner(r, MOD_NAME[c.mod]);
      } else {
        MODS[c.mod].cue(c, r.api);
      }
    }

    // 見のがし
    for (const n of r.chart.notes) {
      if (n.state) {
        if (n.state === 'holding' && now > beatTime(r, n.end) + WIN.bad) finishHold(r, n, 'bad', true);
        continue;
      }
      const t = beatTime(r, n.b);
      if (t > now + 1) break;
      if (now > t + WIN.bad) {
        if (n.kind === 'fake') { n.state = 'done'; n.score = 100; }
        else {
          n.state = 'done'; n.score = 0; r.stats.miss++;
          if (n.kind === 'hold') r.stats.miss++;
          MODS[n.mod].onMiss(n, r.api);
          A.play('bad');
          feedback(r, 'miss');
        }
      }
    }

    drawProjs(r, beat);
    drawWaves(r, beat);
    const total = r.chart.end;
    r.bar.firstChild.style.width = Math.max(0, Math.min(100, (beat / total) * 100)) + '%';

    if (beat > r.chart.end + 1.5 && !r.done) { r.done = true; setTimeout(() => showResult(r), 300); }
    r.raf = requestAnimationFrame(() => frame(r));
  }

  function drawProjs(r, beat) {
    r.projs = r.projs.filter((p) => {
      if (p.hit) return false;
      const u = (beat - p.b0) / (p.b1 - p.b0);
      if (u < 0) return true;
      p.el.style.visibility = 'visible';
      let x, y;
      if (p.flyAway || p.dropping) {
        if (p.jb == null) p.jb = beat;
        const k = (beat - p.jb) * 2.5;
        const bx = p.from[0] + (p.to[0] - p.from[0]) * Math.min(u, 1.05);
        const by = p.to[1];
        x = p.flyAway ? bx + k * 30 : bx + k * 6;
        y = p.flyAway ? by - k * 50 + k * k * 10 : by + k * k * 40;
        if (k > 2) { p.el.remove(); return false; }
      } else {
        x = p.from[0] + (p.to[0] - p.from[0]) * u;
        y = p.from[1] + (p.to[1] - p.from[1]) * u - p.arc * 4 * u * (1 - u);
        if (u > 2) { p.el.remove(); return false; }
      }
      p.el.style.left = x + '%';
      p.el.style.top = y + '%';
      p.el.style.transform = `translate(-50%,-50%) rotate(${beat * 360}deg)`;
      return true;
    });
  }

  const WAVE_X = 25; // ごろりの位置
  const WAVE_SPEED = 30; // 1拍で進む距離（％）
  function drawWaves(r, beat) {
    r.waves = r.waves.filter((w) => {
      const left = WAVE_X + (w.hit - beat) * WAVE_SPEED - (w.big ? 0 : 6);
      const width = w.big ? w.len * WAVE_SPEED : 12;
      if (left + width < -12) { w.el.remove(); return false; }
      w.el.style.left = left + '%';
      w.el.style.width = width + '%';
      return true;
    });
  }

  // ---------- 判定 ----------
  function press(r) {
    if (!r || r.done) return;
    const now = heardNow();
    let best = null; let bd = Infinity;
    for (const n of r.chart.notes) {
      if (n.state) continue;
      const d = now - beatTime(r, n.b);
      if (d < -0.5) break;
      const win = n.kind === 'fake' ? WIN.fake : WIN.bad;
      if (Math.abs(d) <= win && Math.abs(d) < bd) { best = n; bd = Math.abs(d); }
    }
    const mod = best ? best.mod : r.mod;
    if (!best) { MODS[mod].onInput(null, 'none', 'tap', r.api); return; }
    if (best.kind === 'fake') {
      best.state = 'done'; best.score = 0; r.stats.miss++;
      MODS[mod].onInput(best, 'miss', 'tap', r.api);
      feedback(r, 'fake');
      return;
    }
    const res = bd <= WIN.perfect ? 'perfect' : bd <= WIN.good ? 'good' : 'bad';
    const pts = { perfect: 100, good: 70, bad: 30 }[res];
    r.stats[res]++;
    if (best.kind === 'hold') {
      best.state = 'holding'; best.score = pts; r.holding = best;
      MODS[mod].onInput(best, res, 'press', r.api);
    } else {
      best.state = 'done'; best.score = pts;
      MODS[mod].onInput(best, res, 'tap', r.api);
    }
    if (res === 'perfect') A.play('sparkle');
    feedback(r, res);
  }

  function release(r) {
    if (!r || !r.holding) return;
    const n = r.holding;
    const d = heardNow() - beatTime(r, n.end);
    if (d < -WIN.bad) { finishHold(r, n, 'miss'); return; }
    finishHold(r, n, Math.abs(d) <= WIN.perfect ? 'perfect' : Math.abs(d) <= WIN.good ? 'good' : 'bad');
  }

  function finishHold(r, n, res, auto) {
    n.state = 'done';
    r.holding = null;
    n.score += { perfect: 100, good: 70, bad: 30, miss: 0 }[res];
    r.stats[res]++;
    if (res === 'miss') { MODS[n.mod].onMiss(n, r.api); A.play('bad'); }
    else MODS[n.mod].onInput(n, res, 'release', r.api);
    feedback(r, auto ? 'late' : res);
  }

  function feedback(r, res) {
    const txt = { perfect: 'ぴったり！', good: 'OK', bad: 'おしい', miss: 'ミス', fake: 'だまされた！', late: 'はなすのがおそい' }[res];
    r.fb.textContent = txt;
    r.fb.className = 'feedback show ' + res;
    clearTimeout(r.fbT);
    r.fbT = setTimeout(() => { r.fb.className = 'feedback'; }, 420);
  }

  function banner(r, text) {
    const b = el('div', { class: 'banner' }, text);
    r.stageEl.append(b);
    setTimeout(() => b.remove(), 1100);
  }

  // ---------- 結果 ----------
  function scoreOf(chart) {
    let got = 0, max = 0;
    for (const n of chart.notes) { got += n.score; max += n.kind === 'hold' ? 200 : 100; }
    return Math.round((got / max) * 100);
  }

  function showResult(r) {
    const score = scoreOf(r.chart);
    const rank = rankOf(score);
    const s = r.s;
    const prev = save.best[s.id];
    const newBest = !prev || score > prev.score;
    if (newBest) { save.best[s.id] = { score, rank: rank.id }; store(); }
    stopRun();
    A.play(rank.id === 'retry' ? 'tryagain' : 'fanfare');
    const next = r.i + 1 < STAGES.length && unlocked(r.i + 1) ? r.i + 1 : null;
    app.className = 'screen result rank-' + rank.id;
    app.replaceChildren(
      el('div', { class: 'top-bar' }, el('span'), soundBtn()),
      el('div', { class: 'result-card' },
        el('div', { class: 'how-num' }, `ステージ ${s.id}　${s.title}`),
        el('div', { class: 'rank' }, rank.medal ? el('span', { class: 'medal-big' }, rank.medal) : null, rank.label),
        el('div', { class: 'cast-row ' + rank.id }, castOf(s).map((id) => charImg(id))),
        el('p', { class: 'comment' }, s.comments[rank.id]),
        el('div', { class: 'score' }, el('b', null, score), ' てん', newBest && prev ? el('span', { class: 'best' }, 'ベスト更新！') : null),
        el('div', { class: 'stats' },
          el('span', null, 'ぴったり ', el('b', null, r.stats.perfect)),
          el('span', null, 'OK ', el('b', null, r.stats.good)),
          el('span', null, 'おしい ', el('b', null, r.stats.bad)),
          el('span', null, 'ミス ', el('b', null, r.stats.miss))),
        el('div', { class: 'result-btns' },
          next != null ? el('button', { class: 'btn primary big', onclick: () => showHow(next) }, 'つぎのステージへ ▶') : null,
          el('button', { class: 'btn' + (next == null ? ' primary big' : ''), onclick: () => startStage(r.i) }, '🔁 もういっかい'),
          el('button', { class: 'btn ghost', onclick: showTitle }, 'ステージをえらぶ')),
        r.i === STAGES.length - 1 && rank.id !== 'retry' ? el('p', { class: 'clear' }, '🎉 ぜんぶのステージをクリア！ 🥇 をねらってみてね。') : null,
      ),
    );
  }

  // テスト用
  window.__rhythm = () => run;
  showTitle();
})();

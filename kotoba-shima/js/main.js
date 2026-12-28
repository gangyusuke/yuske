// ことばのしま（試作） メインロジック
(function () {
  const { MEANINGS, SUFFIXES, CARDS, CHARS, SCENES, FINALE, CONFIRM_LINES } = window.GameData;
  const SAVE_KEY = 'kotoba-shima-save-v2'; // 7匹版で進行が変わったので v2
  const CARD = Object.fromEntries(CARDS.map((c) => [c.id, c]));
  const EMO_FX = { happy: '♪', love: '💗', surprised: '！', curious: '？', sing: '🎵', confused: '？', neutral: '', angry: '💢', sleepy: '💤', shy: '///', sad: '💧' };

  let S = null; // 保存する状態
  let lang = null; // { meaningId: 'ぽこ語' }
  let flow = []; // ステップの並び
  let lastStep = null; // 画面切り替えの演出用

  // ---------- DOM ヘルパー ----------
  const $app = document.getElementById('app');
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const k of kids.flat()) {
      if (k == null || k === false) continue;
      e.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
    return e;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- 状態 ----------
  function newState(code) {
    return { v: 1, code, screen: 'game', step: 0, talk: {}, heard: {}, guess: {}, confirmed: {}, taught: {}, resolved: {}, judged: {}, seen: {}, memo: '', ending: null, tut: tutorialDone() ? -1 : 0 };
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
  }
  function loadSave() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; }
  }
  function startWith(state) {
    S = state;
    lang = Pokogo.generate(S.code, MEANINGS);
    flow = buildFlow();
    try { history.replaceState(null, '', '?island=' + S.code); } catch (e) { /* 埋め込み表示などでは無視 */ }
    save();
    render();
  }

  function buildFlow() {
    const f = [];
    SCENES.forEach((sc) => {
      sc.intro.forEach((t) => f.push({ type: 'narr', text: t, scene: sc.id }));
      f.push({ type: 'talk', scene: sc.id });
      f.push({ type: 'teach', scene: sc.id });
      f.push({ type: 'say', scene: sc.id, char: sc.char, line: sc.teach.reply, key: sc.id + ':reply' });
    });
    FINALE.intro.forEach((t) => f.push({ type: 'narr', text: t, scene: 'finale' }));
    FINALE.lines.forEach((ln, i) => f.push({ type: 'say', scene: 'finale', char: ln.char, line: ln, key: 'f:' + i }));
    f.push({ type: 'build', scene: 'finale' });
    return f;
  }
  const sceneById = (id) => SCENES.find((s) => s.id === id);

  // ---------- 解読ロジック ----------
  function hear(line, key) {
    for (const w of line.w) {
      if (typeof w !== 'string') continue;
      const arr = (S.heard[w] = S.heard[w] || []);
      if (!arr.includes(key)) arr.push(key);
    }
    checkConfirm();
  }
  function statusOf(id) {
    if (S.confirmed[id]) return 'ok';
    const g = S.guess[id];
    if (!g) return 'none';
    const n = (S.heard[id] || []).length;
    if (n >= CONFIRM_LINES && g !== id) return 'bad';
    return 'maybe';
  }
  let decoded = []; // まとめて演出する
  function checkConfirm() {
    for (const id of Object.keys(S.heard)) {
      if (S.confirmed[id]) continue;
      if (S.guess[id] === id && S.heard[id].length >= CONFIRM_LINES) {
        S.confirmed[id] = true;
        const c = CARD[id];
        decoded.push({ snd: lang[id], icon: c.icon, label: c.label });
      }
    }
    save();
    if (decoded.length) setTimeout(celebrate, 60);
  }
  function celebrate() {
    const list = decoded; decoded = [];
    if (!list.length) return;
    Snd.sfx('decode');
    FX.burst(document.querySelector('.stage'));
    if (tutOn() && S.tut < 3) {
      setTut(3);
      const step = flow[S.step];
      if (step && step.type === 'talk') tutorialTalk(sceneById(step.scene), sceneDone(sceneById(step.scene)));
    }
    list.forEach((d, i) => setTimeout(() => decodeBanner(d), i * 500));
  }
  function decodeBanner(d) {
    const b = el('div', { class: 'decode-banner' },
      el('div', { class: 'db-icon' }, d.icon),
      el('div', null, el('div', { class: 'db-snd' }, `「${d.snd}」`), el('div', { class: 'db-mean' }, `＝ ${d.label}`)),
      el('div', { class: 'db-tag' }, '解読！'));
    document.body.append(b);
    setTimeout(() => b.classList.add('out'), 1800);
    setTimeout(() => b.remove(), 2300);
  }
  const confirmedCount = () => Object.keys(S.confirmed).length;

  // ---------- 音（fx.js の Sound を使う） ----------
  const Snd = FX.Sound;
  const ensureAudio = () => Snd.ensure();
  function babble(text, base) { return Snd.babble(text, base, Pokogo.hashStr); }

  // ---------- 共通UI ----------
  function toast(msg, kind) {
    const t = el('div', { class: 'toast ' + (kind || '') }, msg);
    document.body.append(t);
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2700);
  }

  // ---------- チュートリアル ----------
  // S.tut：-1 = なし／0 = 単語をタップ／1 = カードを選ぶ／2 = 話しかける／3 = 手帳／4 = メーター／5 = 先へ進む／6 = 教えたあと
  const TUT_KEY = 'kotoba-shima-tutorial-done';
  function tutorialDone() { try { return localStorage.getItem(TUT_KEY) === '1'; } catch (e) { return false; } }
  function markTutorialDone(flag) { try { if (flag === false) localStorage.removeItem(TUT_KEY); else localStorage.setItem(TUT_KEY, '1'); } catch (e) { /* ignore */ } }
  const tutOn = () => S && S.tut != null && S.tut >= 0;

  let coachEl = null; let coachRing = null; let coachToken = 0;
  function clearCoach() {
    coachToken++;
    if (coachEl) coachEl.remove();
    if (coachRing) coachRing.classList.remove('coach-ring');
    coachEl = null; coachRing = null;
  }
  function skipTutorial() {
    S.tut = -1; markTutorialDone(); save(); clearCoach();
    toast('チュートリアルをとばしました。「？」でいつでも、あそびかたを見られます');
  }
  // sel の場所を光らせて、吹き出しで説明する。ok を渡すと「わかった」ボタンが出る
  function coach(sel, text, opts = {}) {
    clearCoach();
    const token = coachToken;
    setTimeout(() => {
      if (token !== coachToken) return;
      const t = document.querySelector(sel);
      if (!t) return;
      t.classList.add('coach-ring');
      coachRing = t;
      const r = t.getBoundingClientRect();
      const below = r.top + r.height / 2 < innerHeight * 0.5;
      const bw = Math.min(320, innerWidth - 24);
      const left = Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2));
      const b = el('div', { class: 'coach ' + (below ? 'below' : 'above'), role: 'dialog', 'aria-live': 'polite' },
        el('p', null, text),
        el('div', { class: 'coach-row' },
          el('button', { class: 'coach-skip', onclick: skipTutorial }, 'チュートリアルをとばす'),
          opts.ok ? el('button', { class: 'btn small primary', onclick: () => { clearCoach(); opts.ok(); } }, 'わかった') : null));
      b.style.width = bw + 'px';
      b.style.left = left + 'px';
      b.style.setProperty('--ax', Math.max(18, Math.min(bw - 18, r.left + r.width / 2 - left)) + 'px');
      if (below) b.style.top = (r.bottom + 14) + 'px';
      else b.style.bottom = (innerHeight - r.top + 14) + 'px';
      document.body.append(b);
      coachEl = b;
    }, opts.delay != null ? opts.delay : 450);
  }
  function setTut(n) { S.tut = n; save(); }

  // しろもちの場面での案内
  function tutorialTalk(sc, done) {
    if (!tutOn() || sc.id !== 's1') return;
    if (S.tut <= 1) {
      coach('.speech .chip:not(.taught)', 'しろもちがしゃべった！ これは「ぽこ語」。まずは、ことばをタップしてみよう。');
    } else if (S.tut === 2) {
      coach('.actions .btn.primary', 'メモできた！ 同じことばを、ちがう場面でも聞いてみよう。つじつまが合えば「解読」になるよ。「話しかける」をタップ！');
    } else if (S.tut === 3) {
      coach('.book-btn', '解読できた！ 解読したことばは金色になって、手帳にたまるよ。まちがったメモには「？」がつくので、手帳で直そう。',
        { ok: () => { setTut(4); tutorialTalk(sc, sceneDone(sc)); }, delay: 2300 });
    } else if (S.tut === 4) {
      coach('.meter', 'この子のことばを全部解読すると、先に進めるよ。わからないことばは、何度でも話しかけて手がかりを集めよう。',
        { ok: () => { setTut(5); tutorialTalk(sc, sceneDone(sc)); } });
    } else if (S.tut === 5 && done) {
      coach('.actions .btn.pulse', 'ぜんぶ解読できた！ しろもちが、何か言いたそうにしているよ。');
    }
  }

  function openHowto() {
    const steps = [
      ['👂', '聞く', 'キャラは「ぽこ語」でしゃべる。しぐさや💭（思いうかべているもの）が手がかり。'],
      ['👆', 'メモする', 'ことばをタップして、意味だと思う絵カードを選ぶ。'],
      ['✨', '解読する', 'ちがう場面で2回つじつまが合うと、金色になって「解読」。合わないと「？」がつく。'],
      ['💬', '教える', 'ことばを全部解読すると、こんどはあなたが言葉を教える番。あとでキャラが使ってくれる。'],
      ['🔍', 'ルールに気づく', 'キャラごとに、しゃべり方のクセ（文法）がちがう。気づいたことは手帳にメモしよう。'],
      ['📣', '伝える', '最後は、覚えたぽこ語を並べて、みんなに気持ちを伝えよう。'],
    ];
    modal(el('div', { class: 'howto' },
      el('h2', null, 'あそびかた'),
      el('ol', { class: 'howto-list' }, steps.map(([ic, t, d]) => el('li', null,
        el('span', { class: 'hw-ic' }, ic),
        el('div', null, el('b', null, t), el('p', null, d))))),
      el('p', { class: 'sub2' }, 'ぽこ語の音は、島ごとにちがう。島コードを友だちに送ると、同じ島で遊べるよ。'),
      el('button', { class: 'btn small', onclick: (e) => { markTutorialDone(false); if (S && S.screen === 'game') { S.tut = 0; save(); } e.currentTarget.textContent = '次からチュートリアルが出ます'; e.currentTarget.disabled = true; } }, 'チュートリアルをもう一度見る')),
    () => { if (S && S.screen === 'game') refreshAfterModal(); });
  }

  function header() {
    return el('header', { class: 'hud' },
      el('div', { class: 'code' }, '島コード ', el('b', null, S.code)),
      el('button', { class: 'icon-btn', 'aria-label': 'あそびかた', onclick: () => { clearCoach(); openHowto(); } }, '？'),
      el('button', { class: 'icon-btn', 'aria-label': Snd.on ? '音を消す' : '音を出す', onclick: (e) => { const on = Snd.toggle(); e.currentTarget.textContent = on ? '🔊' : '🔇'; e.currentTarget.setAttribute('aria-label', on ? '音を消す' : '音を出す'); } }, Snd.on ? '🔊' : '🔇'),
      el('button', { class: 'book-btn', onclick: openNotebook }, '📖 手帳 ', el('span', { class: 'pill' }, `${confirmedCount()}/${MEANINGS.length}`)));
  }

  // 表示用の音。感情の語尾は「〜む」のように見せる
  const snd = (id) => (SUFFIXES.has(id) ? '〜' + lang[id] : lang[id]);
  // ごろりの「音が抜けた」単語。1音の単語は抜けない
  function partial(id) {
    const syl = lang._syl[id];
    return syl && syl.length >= 2 ? syl[0] + '…' : null;
  }

  // 単語チップ（タップで手帳に意味をメモ）。key と idx は、音が抜けた単語の聞き取り記録に使う
  function chip(w, key, idx) {
    if (typeof w !== 'string' && w.t) {
      return el('span', { class: 'chip taught', title: 'あなたが教えた言葉' }, S.taught[w.t] || '……');
    }
    if (typeof w !== 'string' && w.d) {
      const p = partial(w.d);
      const rkey = `${key}#${idx}`;
      if (!p || S.resolved[rkey]) return chip(w.d, key, idx);
      return el('button', { class: 'chip dropped', onclick: (e) => { e.stopPropagation(); Snd.sfx('pop'); openDropPicker(w.d, rkey); } },
        el('span', { class: 'snd' }, p), el('span', { class: 'gs' }, '？'));
    }
    const st = statusOf(w);
    const g = S.guess[w];
    const mark = st === 'ok' ? CARD[w].icon : st === 'bad' ? '？' : g ? CARD[g].icon : '・';
    return el('button', { class: 'chip st-' + st + (SUFFIXES.has(w) ? ' suffix' : ''), onclick: (e) => { e.stopPropagation(); Snd.sfx('pop'); openPicker(w); } },
      el('span', { class: 'snd' }, snd(w)),
      el('span', { class: 'gs' }, mark));
  }

  function lineText(line, key) {
    let out = '';
    line.w.forEach((w, i) => {
      let t;
      if (typeof w === 'string') t = lang[w];
      else if (w.t) t = S.taught[w.t] || '';
      else t = (key && S.resolved[`${key}#${i}`]) || !partial(w.d) ? lang[w.d] : partial(w.d);
      out += (out && !(typeof w === 'string' && SUFFIXES.has(w)) ? ' ' : '') + t;
    });
    return out;
  }

  // ステージ（キャラ・吹き出し・手がかり）
  function stage(opts) {
    const { chars, speaker, line, emo } = opts;
    const key = opts.lineKey || S._curKey;
    const crowd = chars.length > 3;
    const st = el('div', { class: 'stage scene-' + (opts.sceneId || '') });
    st.append(FX.scenery(opts.sceneId));
    if (line) {
      const speech = el('div', { class: 'speech' },
        el('div', { class: 'who' }, CHARS[speaker].name),
        el('div', { class: 'words' }, line.w.map((w, i) => chip(w, key, i)), line.q ? el('span', { class: 'q' }, '？') : null));
      st.append(speech);
    }
    const row = el('div', { class: 'chars' + (crowd ? ' crowd' : '') });
    for (const id of chars) {
      const c = CHARS[id];
      const active = id === speaker;
      const e = active ? emo || (line && line.emo) || 'neutral' : 'neutral';
      const wrap = el('div', { class: `char emo-${e} ${active ? 'active' : 'idle'}${active && line && line.truth === false ? ' tell' : ''}`, style: `--h:${crowd ? c.fh : c.height}%` },
        line && active && line.bubble ? el('div', { class: 'thought' }, line.bubble) : null,
        el('div', { class: 'fx' }, active ? EMO_FX[e] || '' : ''),
        el('img', { src: c.img, alt: c.name, draggable: 'false' }),
        el('div', { class: 'shadow' }));
      row.append(wrap);
    }
    st.append(row);
    if (line && line.gesture) st.append(el('div', { class: 'gesture' }, `（${CHARS[speaker].name}は、${line.gesture}）`));
    return st;
  }

  function charsFor(sceneId) {
    if (sceneId === 'finale') return Object.keys(CHARS);
    const sc = sceneById(sceneId);
    return sc ? [sc.char] : [];
  }

  function speak(line, speaker) {
    hear(line, S._curKey || 'x');
    talk(line, speaker);
  }
  // 口パク：話している間、キャラがぷにぷに動く
  function talk(line, speaker) {
    const ms = babble(lineText(line, S._curKey), CHARS[speaker].voice);
    setTimeout(() => {
      const img = document.querySelector(`.char.active img[alt="${CHARS[speaker].name}"]`);
      if (!img) return;
      img.classList.add('talking');
      setTimeout(() => img.classList.remove('talking'), Math.max(ms, 300));
    }, 0);
  }

  // ---------- 画面 ----------
  function render() {
    clearCoach();
    $app.innerHTML = '';
    if (!S || S.screen === 'title') return renderTitle();
    if (S.screen === 'result') return renderResult();
    const step = flow[S.step];
    if (!step) { S.screen = 'result'; save(); return renderResult(); }
    Snd.bgm(step.scene);
    const fn = { narr: renderNarr, talk: renderTalk, teach: renderTeach, say: renderSay, build: renderBuild }[step.type];
    fn(step);
    if (lastStep !== S.step) {
      const scr = $app.querySelector('.screen');
      const prev = flow[lastStep];
      if (scr) scr.classList.add(prev && prev.scene !== step.scene ? 'enter-scene' : 'enter');
      lastStep = S.step;
    }
  }

  function next() {
    Snd.sfx('page');
    S.step++;
    save();
    render();
  }

  function renderTitle() {
    Snd.bgm('title');
    const saved = loadSave();
    const params = new URLSearchParams(location.search);
    const urlCode = Pokogo.normalizeCode(params.get('island'));
    const input = el('input', { class: 'code-input', maxlength: '6', placeholder: '島コード', value: urlCode || '', 'aria-label': '島コード' });
    $app.append(el('div', { class: 'title-screen' },
      el('h1', null, 'ことばのしま'),
      el('p', { class: 'sub' }, 'ことばの通じない島で、\nなかよくなろう'),
      el('div', { class: 'lineup all' }, Object.keys(CHARS).map((id) => el('img', { src: CHARS[id].img, alt: CHARS[id].name }))),
      el('div', { class: 'menu' },
        saved && saved.screen !== 'title'
          ? el('button', { class: 'btn primary', onclick: () => { ensureAudio(); startWith(saved); } }, `つづきから（島 ${saved.code}）`)
          : null,
        el('button', { class: saved ? 'btn' : 'btn primary', onclick: () => { ensureAudio(); startWith(newState(Pokogo.randomCode())); } }, 'あたらしい島へ'),
        el('div', { class: 'code-row' }, input,
          el('button', { class: 'btn small', onclick: () => {
            const c = Pokogo.normalizeCode(input.value);
            if (!c) return toast('島コードは6文字です（数字の0・1、英字のI・Oは使いません）');
            ensureAudio(); startWith(newState(c));
          } }, 'この島で遊ぶ')),
        el('button', { class: 'btn small ghost', onclick: openHowto }, '？ あそびかた')),
      el('p', { class: 'note' }, '7匹の島をめぐる、約15分のおはなし')));
  }

  function renderNarr(step) {
    const text = el('p', { class: 'narr-text' });
    const tap = el('div', { class: 'tap', style: 'visibility:hidden' }, 'タップしてすすむ ▼');
    const chars = [...step.text];
    let n = 0;
    const timer = setInterval(() => {
      n++;
      text.textContent = chars.slice(0, n).join('');
      if (n >= chars.length) finish();
    }, 45);
    function finish() { clearInterval(timer); text.textContent = step.text; n = chars.length; tap.style.visibility = ''; }
    const scr = el('div', { class: 'screen' }, header(),
      el('div', { class: 'stage narr-stage scene-' + step.scene }, FX.scenery(step.scene), el('div', { class: 'chars' })),
      el('div', { class: 'panel narr', onclick: () => { if (n < chars.length) finish(); else { clearInterval(timer); next(); } } },
        text, tap));
    $app.append(scr);
  }

  // ---------- 場面ごとのしかけ ----------
  const dropsResolved = (sc) => Object.keys(S.resolved).filter((k) => k.startsWith(sc.id + ':')).length;
  const caught = (sc) => Object.entries(S.judged).filter(([k, v]) => k.startsWith(sc.id + ':') && v === 'caught').length;
  function sceneDone(sc) {
    return sc.keys.every((k) => S.confirmed[k])
      && (!sc.needDrops || dropsResolved(sc) >= sc.needDrops)
      && (!sc.judge || caught(sc) >= sc.needCatch);
  }
  // まだ聞く意味があるセリフか
  function lineUseful(sc, idx) {
    const ln = sc.lines[idx];
    const key = sc.id + ':' + idx;
    if (ln.w.some((w) => typeof w === 'string' && sc.keys.includes(w) && !S.confirmed[w])) return true;
    if (sc.needDrops && dropsResolved(sc) < sc.needDrops && ln.w.some((w, i) => w.d && partial(w.d) && !S.resolved[`${key}#${i}`])) return true;
    if (sc.judge && caught(sc) < sc.needCatch && ln.truth === false && S.judged[key] !== 'caught') return true;
    return false;
  }

  // 次のセリフ：まだ聞いていない「役に立つ」セリフを順番どおりに。役に立たないセリフは飛ばす
  function pickTalkLine(sc) {
    const n = S.talk[sc.id] || 0;
    S.talk[sc.id] = n + 1;
    S.seen = S.seen || {};
    const seen = (S.seen[sc.id] = S.seen[sc.id] || []);
    const all = sc.lines.map((l, idx) => idx);
    const useful = all.filter((idx) => lineUseful(sc, idx));
    let pick = n === 0 ? 0 : useful.find((idx) => !seen.includes(idx));
    if (pick == null) {
      const pool = (useful.length ? useful : all).filter((x) => x !== S._lastLine);
      const from = pool.length ? pool : all;
      pick = from[Math.floor(Math.random() * from.length)];
    }
    if (!seen.includes(pick)) seen.push(pick);
    return pick;
  }

  function renderTalk(step, keepLine) {
    const sc = sceneById(step.scene);
    if (!keepLine) {
      S._react = null;
      const idx = pickTalkLine(sc);
      S._lastLine = idx;
      S._curKey = sc.id + ':' + idx;
      speak(sc.lines[idx], sc.char);
    }
    const react = S._react && S._react.scene === sc.id ? S._react : null;
    const lineKey = react ? react.key : sc.id + ':' + S._lastLine;
    const line = react ? sc.reactions[react.kind] : sc.lines[S._lastLine];
    const done = sceneDone(sc);
    const progress = sc.keys.filter((k) => S.confirmed[k]).length;
    const visits = S.talk[sc.id] || 0;
    const hint = visits <= 1 && !react
      ? (sc.id === 's1' ? (tutOn() ? null : '💡 ことばをタップすると、手帳に意味をメモできるよ。ちがう場面で2回つじつまが合うと「解読」できる！') : sc.hintText)
      : null;
    const extras = [];
    if (sc.needDrops) extras.push(`聞きとり ${Math.min(dropsResolved(sc), sc.needDrops)} / ${sc.needDrops}`);
    if (sc.judge) extras.push(`ウソを見やぶった ${Math.min(caught(sc), sc.needCatch)} / ${sc.needCatch}`);
    const total = sc.keys.length + (sc.needDrops || 0) + (sc.needCatch || 0);
    const got = progress + Math.min(dropsResolved(sc), sc.needDrops || 0) + Math.min(caught(sc), sc.needCatch || 0);

    // まちがえた判定は、もう一度聞いたときにやり直せる
    const judging = sc.judge && !react && !['caught', 'trusted'].includes(S.judged[lineKey]);
    const judge = (sayLie) => {
      const truth = sc.lines[S._lastLine].truth;
      const kind = truth === false ? (sayLie ? 'caught' : 'fooled') : (sayLie ? 'accused' : 'trusted');
      S.judged[lineKey] = kind;
      S._react = { scene: sc.id, kind, key: `${sc.id}:r-${kind}-${S._lastLine}` };
      S._curKey = S._react.key;
      if (kind === 'caught') { Snd.sfx('decode'); FX.burst(document.querySelector('.stage')); toast('ウソを見やぶった！', 'gold'); }
      $app.innerHTML = '';
      renderTalk(step, true);
      speak(sc.reactions[kind], sc.char);
    };

    $app.append(el('div', { class: 'screen' }, header(),
      stage({ chars: charsFor(sc.id), speaker: sc.char, line, lineKey, sceneId: sc.id }),
      el('div', { class: 'panel' },
        hint ? el('p', { class: 'hint' }, hint) : null,
        el('div', { class: 'meter' }, `この子のことば：${progress} / ${sc.keys.length} 解読`, extras.length ? '　・　' + extras.join('　・　') : '',
          el('div', { class: 'bar' }, el('i', { style: `width:${(got / total) * 100}%` }))),
        judging
          ? el('div', { class: 'actions judge' },
            el('button', { class: 'btn', onclick: () => talk(line, sc.char) }, '🔁'),
            el('button', { class: 'btn truth', onclick: () => judge(false) }, '⭕ ほんと'),
            el('button', { class: 'btn primary lie', onclick: () => judge(true) }, '❌ ウソだ！'))
          : el('div', { class: 'actions' },
            el('button', { class: 'btn', onclick: () => { clearCoach(); $app.innerHTML = ''; renderTalk(step, true); talk(line, sc.char); } }, '🔁 もう一回聞く'),
            done
              ? el('button', { class: 'btn primary pulse', onclick: next }, `${CHARS[sc.char].name}が、なにか言いたそう…`)
              : el('button', { class: 'btn primary', onclick: () => { clearCoach(); $app.innerHTML = ''; renderTalk(step); } }, '💬 話しかける')))));
    tutorialTalk(sc, done);
  }

  function renderTeach(step) {
    const sc = sceneById(step.scene);
    const t = sc.teach;
    S._curKey = sc.id + ':ask';
    speak(t.ask, sc.char);
    const input = el('input', { class: 'teach-input', maxlength: '12', placeholder: t.placeholder, 'aria-label': t.placeholder });
    const submit = () => {
      const v = input.value.trim().replace(/\s+/g, '');
      if (!v) return toast('ことばを入れてね');
      S.taught[t.store] = v.slice(0, 12);
      if (tutOn() && sc.id === 's1') S.tut = 6;
      S._curKey = step.key;
      next();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) submit(); });
    $app.append(el('div', { class: 'screen' }, header(),
      stage({ chars: charsFor(sc.id), speaker: sc.char, line: t.ask, sceneId: sc.id }),
      el('div', { class: 'panel' },
        el('p', { class: 'hint' }, t.hint),
        el('div', { class: 'teach-row' }, input, el('button', { class: 'btn primary', onclick: submit }, '教える')))));
    setTimeout(() => input.focus({ preventScroll: true }), 50);
    if (tutOn() && sc.id === 's1') coach('.teach-row', `こんどは、あなたがことばを教える番！ ${t.hint.replace('教えてあげよう。', '')}思いついたことばを入れて「教える」をタップ。`);
  }

  function renderSay(step) {
    S._curKey = step.key;
    speak(step.line, step.char);
    $app.append(el('div', { class: 'screen' }, header(),
      stage({ chars: charsFor(step.scene), speaker: step.char, line: step.line, sceneId: step.scene }),
      el('div', { class: 'panel' },
        el('div', { class: 'actions' },
          el('button', { class: 'btn', onclick: () => { talk(step.line, step.char); } }, '🔁 もう一回聞く'),
          el('button', { class: 'btn primary', onclick: next }, 'つぎへ ▶')))));
  }

  // フィナーレ：ぽこ語で一文を組み立てる
  function renderBuild(step, state) {
    const st = state || { seq: [], result: null };
    const tiles = Object.keys(S.heard).filter((id) => S.guess[id] || S.confirmed[id]);
    const resp = st.result;
    const line = resp ? resp.line : null;
    const speaker = resp ? resp.speaker : 'shiromochi';
    const stg = stage({ chars: charsFor('finale'), speaker, line, emo: resp ? resp.emo : 'curious', sceneId: 'finale' });
    if (resp && resp.emo === 'love') stg.querySelectorAll('.char').forEach((c) => { c.className = c.className.replace(/emo-\w+/, 'emo-love') + ' active'; c.querySelector('.fx').textContent = '💗'; });

    const seqView = el('div', { class: 'seq' }, st.seq.length
      ? st.seq.map((id, i) => el('button', { class: 'chip st-' + statusOf(id), onclick: () => { st.seq.splice(i, 1); st.result = null; rerender(); } },
        el('span', { class: 'snd' }, snd(id)), el('span', { class: 'gs' }, S.guess[id] ? CARD[S.guess[id]].icon : '・')))
      : el('span', { class: 'placeholder' }, '下のことばをタップして、文をつくろう'));
    const tileView = el('div', { class: 'tiles' }, tiles.map((id) => el('button', { class: 'chip st-' + statusOf(id), onclick: () => { if (st.seq.length < 8) { st.seq.push(id); st.result = null; rerender(); } } },
      el('span', { class: 'snd' }, snd(id)), el('span', { class: 'gs' }, CARD[S.guess[id]].icon))));

    function rerender() { $app.innerHTML = ''; renderBuild(step, st); }
    function say() {
      if (!st.seq.length) return toast('ことばを選んでね');
      ensureAudio();
      babble(st.seq.map((id) => lang[id]).join(''), 440);
      const s = st.seq;
      let likeRun = false;
      for (let i = 0; i + 1 < s.length; i++) if (s[i] === 'like' && s[i + 1] === 'like') likeRun = true;
      const kind = likeRun ? (s.includes('friend') ? 'best' : 'great') : s.includes('like') ? 'good' : 'confused';
      setTimeout(() => {
        const r = FINALE.replies[kind];
        st.result = { kind, speaker: r.speaker, emo: r.line.emo, line: r.line };
        if (r.line.w.length) babble(lineText(r.line), CHARS[r.speaker].voice);
        if (kind === 'best' || kind === 'great') { Snd.sfx('fanfare'); setTimeout(() => FX.burst(document.querySelector('.stage')), 80); }
        hear(st.result.line, 'f:resp');
        rerender();
      }, 500);
    }
    const finish = (kind) => { if (tutOn()) { S.tut = -1; markTutorialDone(); } S.ending = { kind, seq: st.seq.slice() }; S.screen = 'result'; save(); render(); };

    $app.append(el('div', { class: 'screen' }, header(), stg,
      el('div', { class: 'panel build' },
        el('p', { class: 'hint' }, FINALE.prompt),
        seqView,
        resp
          ? el('div', { class: 'actions' },
            resp.kind === 'great' || resp.kind === 'best'
              ? el('button', { class: 'btn primary pulse', onclick: () => finish(resp.kind) }, 'エンディングへ ▶')
              : [el('button', { class: 'btn', onclick: () => { st.result = null; rerender(); } }, 'もう一度言う'),
                resp.kind === 'good' ? el('button', { class: 'btn primary', onclick: () => finish('good') }, 'これでおわる') : null])
          : [tileView, el('div', { class: 'actions' },
            el('button', { class: 'btn', onclick: () => { st.seq = []; rerender(); } }, 'けす'),
            el('button', { class: 'btn primary', onclick: say }, '📣 伝える'))])));
    if (tutOn() && !resp && !st.seq.length) coach('.tiles', '覚えたぽこ語をタップして並べ、「📣 伝える」で伝えよう。何を伝えたいかは、上に書いてあるよ。');
  }

  function renderResult() {
    Snd.bgm('finale');
    const kind = S.ending && S.ending.kind;
    const great = kind === 'great' || kind === 'best';
    const tw = (k) => S.taught[k] || '？';
    const rows = MEANINGS.filter((m) => S.heard[m.id]).map((m) => el('tr', { class: S.confirmed[m.id] ? 'ok' : '' },
      el('td', { class: 'snd' }, snd(m.id)),
      el('td', null, `${CARD[m.id].icon} ${CARD[m.id].label}`),
      el('td', null, S.confirmed[m.id] ? '解読！' : S.guess[m.id] ? (S.guess[m.id] === m.id ? 'おしい' : `${CARD[S.guess[m.id]].icon}と思ってた`) : '—')));
    $app.append(el('div', { class: 'result-screen' },
      el('h1', null, kind === 'best' ? 'みんな、ともだち！' : great ? 'だいすき、伝わった！' : 'おしまい'),
      el('div', { class: 'lineup all' }, Object.keys(CHARS).map((id) => el('img', { class: great ? 'hop' : '', src: CHARS[id].img, alt: CHARS[id].name }))),
      el('p', { class: 'ending' }, great
        ? `それから島では、「${tw('t1')}」を食べて、「${tw('t2')}」をだいすきと言い、「${tw('t3')}」をほっぺにしまい、「${tw('t4')}」の夢を見て、「${tw('t5')}」をいやがり、「${tw('t6')}」をながめ、「${tw('t7')}」で遊ぶのがはやっているらしい。`
          + (kind === 'best' ? '\nみんなは、あなたのことを「ともだち」とよんでいる。' : '')
        : '気持ちは、ちょっとだけ伝わったみたい。みんなは、あなたにまた会いたそうにしている。'),
      el('div', { class: 'stats' }, el('b', null, `${confirmedCount()} / ${MEANINGS.length}`), ' 語を解読'),
      el('table', { class: 'dict' }, el('thead', null, el('tr', null, el('th', null, 'ぽこ語'), el('th', null, 'いみ'), el('th', null, 'あなた'))), el('tbody', null, rows)),
      el('p', { class: 'note' }, `この島のコード：${S.code}（友だちに送ると、同じぽこ語で遊べるよ）`),
      el('div', { class: 'menu' },
        el('button', { class: 'btn', onclick: () => { try { navigator.clipboard.writeText(`ことばのしま 島コード ${S.code}`).then(() => toast('島コードをコピーしました'), () => toast('コピーできませんでした')); } catch (e) { toast('コピーできませんでした'); } } }, '📋 島コードをコピー'),
        el('button', { class: 'btn', onclick: () => startWith(newState(S.code)) }, '同じ島でもう一度'),
        el('button', { class: 'btn primary', onclick: () => startWith(newState(Pokogo.randomCode())) }, 'あたらしい島へ'))));
  }

  // ---------- 手帳 ----------
  function modal(content, onClose) {
    clearCoach();
    const m = el('div', { class: 'modal', onclick: (e) => { if (e.target === m) close(); } },
      el('div', { class: 'sheet' }, el('button', { class: 'close', 'aria-label': 'とじる', onclick: () => close() }, '×'), content));
    function close() { m.remove(); if (onClose) onClose(); }
    document.body.append(m);
    return close;
  }

  function refreshAfterModal() {
    // 表示中の画面の状態（チップの印など）だけ更新する。セリフは引かない
    const step = flow[S.step];
    if (S.screen !== 'game' || !step) return;
    if (step.type === 'talk') { $app.innerHTML = ''; renderTalk(step, true); }
    else if (step.type === 'build') { /* 組み立て中の状態を保つため再描画しない */ }
    else {
      // チップだけ差し替える
      document.querySelectorAll('.speech .words').forEach((w) => {
        const line = step.type === 'teach' ? sceneById(step.scene).teach.ask : step.line;
        if (!line) return;
        w.innerHTML = '';
        line.w.forEach((x, i) => w.append(chip(x, S._curKey, i)));
        if (line.q) w.append(el('span', { class: 'q' }, '？'));
      });
      const hud = document.querySelector('.hud');
      if (hud) hud.replaceWith(header());
    }
  }

  function contextsFor(id) {
    // その単語を聞いた場面を、手がかりとして一覧にする
    const out = [];
    for (const key of S.heard[id] || []) {
      const [sid, idx0] = key.split(':');
      const idx = (idx0 || '').split('#')[0];
      let line = null; let who = null;
      const sc = sceneById(sid);
      if (sc) {
        if (idx === 'ask') line = sc.teach.ask;
        else if (idx === 'reply') line = sc.teach.reply;
        else if (idx.startsWith('r-')) line = sc.reactions[idx.split('-')[1]];
        else line = sc.lines[+idx];
        who = CHARS[sc.char].name;
      } else if (sid === 'f' && idx !== 'resp') {
        line = FINALE.lines[+idx];
        who = line && CHARS[line.char].name;
      }
      if (line) out.push({ text: lineText(line, key.split('#')[0]), gesture: line.gesture, bubble: line.bubble, who });
    }
    return out;
  }

  function openPicker(id, fromBook) {
    const confirmed = S.confirmed[id];
    const usedByConfirmed = new Set(Object.keys(S.confirmed));
    const ctx = contextsFor(id);
    const st = statusOf(id);
    let close;
    // 解読ずみの単語のカードは候補から外す（選ぶ枚数がだんだん減っていく）
    const grid = el('div', { class: 'cards' }, CARDS.filter((c) => !usedByConfirmed.has(c.id) || c.id === id).map((c) => el('button', {
      class: 'card' + (S.guess[id] === c.id ? ' sel' : ''),
      onclick: () => { Snd.sfx('pick'); S.guess[id] = c.id; if (tutOn() && S.tut <= 1) S.tut = 2; checkConfirm(); close(); },
    }, el('span', { class: 'ic' }, c.icon), el('span', { class: 'lb' }, c.label))));
    close = modal(el('div', null,
      el('h2', null, `「${snd(id)}」って、どういう意味？`),
      tutOn() && S.tut <= 1 && !confirmed ? el('p', { class: 'tip' }, '💡 このことばを聞いた場面が下に出るよ。しぐさや💭が手がかり。意味だと思う絵カードを選ぼう。') : null,
      confirmed ? el('p', { class: 'ok-note' }, `解読ずみ：${CARD[id].icon} ${CARD[id].label}`) : null,
      st === 'bad' ? el('p', { class: 'bad-note' }, '？ この意味だと、つじつまが合わない場面があるみたい…') : null,
      el('div', { class: 'ctx' }, el('h3', null, `聞いた場面（${ctx.length}）`),
        ctx.map((c) => el('div', { class: 'ctx-item' },
          el('div', { class: 'ctx-line' }, `${c.who}：「${c.text}」`, c.bubble ? ` 💭${c.bubble}` : ''),
          c.gesture ? el('div', { class: 'ctx-g' }, `（${c.gesture}）`) : null))),
      confirmed ? null : [grid, el('button', { class: 'btn small', onclick: () => { delete S.guess[id]; save(); close(); } }, 'わからない（メモを消す）')]),
    () => { clearCoach(); if (fromBook) openNotebook(); else refreshAfterModal(); });
    if (tutOn() && S.tut <= 1 && !confirmed) S.tut = 1;
  }

  // ごろりの「…」の単語：知っている言葉のどれかを当てる
  function openDropPicker(id, rkey) {
    const ids = MEANINGS.map((m) => m.id).filter((x) => S.heard[x] && !SUFFIXES.has(x));
    let close;
    close = modal(el('div', null,
      el('h2', null, `「${partial(id)}」は、どの言葉？`),
      el('p', { class: 'sub2' }, '声がとぎれて、最初の音しか聞こえなかった。知っている言葉から選ぼう。'),
      el('div', { class: 'tiles drop-pick' }, ids.map((x) => el('button', {
        class: 'chip st-' + statusOf(x),
        onclick: () => {
          if (x === id) {
            S.resolved[rkey] = true;
            const arr = (S.heard[id] = S.heard[id] || []);
            if (!arr.includes(rkey)) arr.push(rkey);
            Snd.sfx('pick');
            toast(`聞きとれた！「${lang[id]}」だ`, 'gold');
            checkConfirm();
            close();
          } else {
            Snd.sfx('page');
            toast('ちがうみたい…');
          }
        },
      }, el('span', { class: 'snd' }, lang[x]), el('span', { class: 'gs' }, S.guess[x] ? CARD[S.guess[x]].icon : '・'))))),
    refreshAfterModal);
  }

  function openNotebook() {
    const ids = MEANINGS.map((m) => m.id).filter((id) => S.heard[id]);
    const memo = el('textarea', { class: 'memo', placeholder: '気づいたルールを、自由にメモしよう（例：同じことばを2回言うと…？）' });
    memo.value = S.memo || '';
    memo.addEventListener('input', () => { S.memo = memo.value; save(); });
    let close;
    close = modal(el('div', null,
      el('h2', null, '📖 ことば手帳'),
      el('p', { class: 'sub2' }, `解読 ${confirmedCount()} / ${MEANINGS.length}　・　タップしてメモ`),
      ids.length ? el('div', { class: 'book' }, ids.map((id) => {
        const st = statusOf(id);
        const g = S.guess[id];
        return el('button', { class: 'book-row st-' + st, onclick: () => { close(); openPicker(id, true); } },
          el('span', { class: 'snd' }, snd(id)),
          el('span', { class: 'mean' }, st === 'ok' ? `${CARD[id].icon} ${CARD[id].label}` : g ? `${CARD[g].icon} ${CARD[g].label}？` : '……'),
          el('span', { class: 'badge' }, st === 'ok' ? '解読' : st === 'bad' ? '？' : `${(S.heard[id] || []).length}回`));
      })) : el('p', null, 'まだ、なにも聞いていない。'),
      Object.keys(S.taught).length ? el('div', { class: 'taught-list' }, el('h3', null, 'あなたが教えた言葉'),
        Object.values(S.taught).map((t) => el('span', { class: 'chip taught' }, t))) : null,
      el('h3', null, '気づいたルール'), memo),
    refreshAfterModal);
  }

  // ---------- 起動 ----------
  window.__kotoba = () => ({ S, lang, flow });
  S = { screen: 'title' };
  render();
})();

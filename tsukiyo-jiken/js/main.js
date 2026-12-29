// 嵐の灯台と、ウソつきの最後のことば：進行エンジン
(function () {
  const A = window.Audio2;
  const { NAMES, MEMOS, EVIDENCE, SCENES, PLACES, NEED_EVIDENCE, TESTIMONY, DEDUCE } = window.Story;
  const SAVE_KEY = 'tsukiyo-jiken-v1';
  const ORDER = ['prologue', 'blackout', 'landing', 'investigate', 'testimony', 'deduce', 'hatoff', 'last'];
  const DHINT = [
    'たぬまるくんの字って、どんな字だったっけ？ なんで「よる」は、ちがう字なの？',
    'よるちゃんとはーとちゃんの証言、ならべてみたら？ 伝声管って、どこから声が聞こえるんだっけ？',
    '4階に落ちてた葉っぱとくらべたら？ ごろりくんが見た「あたまにふたつ」って、なんだったっけ？',
    '葉っぱ、歌の場所、黄色い羽根。ぜんぶ、ひとりをさしてない？',
    'かめじいの日誌、なんて書いてあった？ プロローグで、だれかが「てっぺん」って言ってなかった？',
  ];

  const app = document.getElementById('app');
  let S = null;
  let queue = null;
  let typing = null;
  let view = { bg: 'hall', cast: [], rain: 0, bgm: null };

  // ---------- 保存 ----------
  const fresh = () => ({ v: 1, scene: 'prologue', i: 0, ev: [], memo: [], spots: {}, tdone: {}, tnotes: [], dq: 0, log: [], view: null, ended: null });
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(Object.assign({}, S, { view }))); } catch (e) { /* 保存できなくても遊べる */ } }
  function load() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === 1 ? d : null; } catch (e) { return null; } }

  // ---------- 部品 ----------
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
  // null を「null」という文字にしないで、子をまとめて入れかえる
  const rc = (node, ...kids) => node.replaceChildren(...kids.flat().filter((k) => k != null && k !== false));
  const baseId = (id) => id.split('_')[0];
  function portrait(id, speaking) {
    const b = baseId(id);
    const src = id === 'piyo_one' ? 'assets/piyo_one.png' : `assets/${b}.png`;
    const img = el('img', { src, alt: NAMES[b], draggable: 'false' });
    const box = el('div', { class: `por por-${b} ${id}` + (speaking ? ' speaking' : '') }, img);
    if (id === 'piyo_hat') {
      // 帽子は、画像の実際の大きさにあわせて、芽（ふたば）をすっぽりかくす
      const hat = el('div', { class: 'hat' });
      box.append(hat);
      const place = () => {
        if (!img.offsetWidth) return;
        hat.style.left = img.offsetLeft + img.offsetWidth * 0.5 + 'px';
        hat.style.top = img.offsetTop - img.offsetHeight * 0.05 + 'px';
        hat.style.width = img.offsetWidth * 0.98 + 'px';
        hat.style.height = img.offsetHeight * 0.4 + 'px';
      };
      img.addEventListener('load', place);
      requestAnimationFrame(place);
      setTimeout(place, 50);
      window.addEventListener('resize', place);
    }
    return box;
  }
  function toast(text, cls) {
    const t = el('div', { class: 'toast ' + (cls || '') }, text);
    app.append(t);
    setTimeout(() => t.remove(), 2200);
  }

  // ---------- 画面のわく ----------
  let ui = null;
  function buildGame() {
    app.className = 'screen game';
    ui = {};
    ui.stage = el('div', { class: 'stage' });
    ui.cast = el('div', { class: 'cast' });
    ui.rain = el('div', { class: 'rain' });
    ui.flash = el('div', { class: 'flash' });
    ui.stage.append(el('div', { class: 'bg-deco' }), ui.cast, ui.rain, ui.flash);
    ui.chapter = el('div', { class: 'chapter' });
    ui.box = el('div', { class: 'box', onclick: tap });
    ui.panel = el('div', { class: 'panel' });
    rc(app, 
      el('div', { class: 'top-bar' },
        ui.chapter,
        el('div', { class: 'tools' },
          el('button', { class: 'tool', onclick: openLog }, '📜 ログ'),
          el('button', { class: 'tool', onclick: () => openNotebook() }, '📓 手帳'),
          el('button', { class: 'tool icon', 'aria-label': '音のオン・オフ', onclick: (e) => { A.ensure(); A.setMuted(!A.muted); e.currentTarget.textContent = A.muted ? '🔇' : '🔊'; } }, A.muted ? '🔇' : '🔊'))),
      ui.stage, ui.box, ui.panel);
    ui.stage.addEventListener('click', tap);
    applyView();
  }
  function applyView() {
    ui.stage.className = 'stage bg-' + view.bg;
    ui.rain.classList.toggle('on', !!view.rain && view.bg !== 'sea');
    renderCast(null);
  }
  function renderCast(who) {
    rc(ui.cast, ...view.cast.map((id) => portrait(id, who && (id === who || baseId(id) === who))));
    ui.cast.dataset.n = view.cast.length;
  }

  // ---------- 台本の実行 ----------
  function play(steps, done, sceneId, start) {
    queue = { steps, i: start || 0, done, sceneId };
    next();
  }
  function next() {
    while (queue && queue.i < queue.steps.length) {
      const q = queue;
      const st = q.steps[q.i++];
      if (q.sceneId) { S.scene = q.sceneId; S.i = q.i - 1; }
      if (exec(st)) { save(); return; }
    }
    if (queue) { const d = queue.done; queue = null; if (d) d(); }
  }
  function exec(st) {
    const [t, a, b] = st;
    switch (t) {
      case 'bg': view.bg = a; applyView(); return false;
      case 'cast': view.cast = a.slice(); renderCast(null); return false;
      case 'rain': view.rain = a; A.rain(!!a); applyView(); return false;
      case 'bgm': view.bgm = a; A.bgm(a); return false;
      case 'sfx': A.play(a); return false;
      case 'flash': ui.flash.classList.remove('go'); void ui.flash.offsetWidth; ui.flash.classList.add('go'); return false;
      case 'memo':
        if (!S.memo.includes(a)) { S.memo.push(a); A.play('memo'); toast('📓 手帳にメモ：' + NAMES[a] + 'のしゃべり方', 'memo'); }
        return false;
      case 'get':
        if (!S.ev.includes(a)) { S.ev.push(a); A.play('get'); toast(`${EVIDENCE[a].icon} 証拠品「${EVIDENCE[a].name}」を手帳に記録した`, 'get'); }
        return false;
      case 'title':
        ui.chapter.textContent = a;
        showLine('chapter', null, a);
        return true;
      case 'go': startScene(a); return true;
      case 'n': showLine('n', null, a); return true;
      case 'me': showLine('me', 'me', a); return true;
      case 's': showLine('s', a, b); return true;
      case 'tube': showLine('s', a, b, true); return true;
      case 'letter': showLetter(a); return true;
      case 'echo': echoGame(); return true;
      case 'end': showEnd(a); return true;
      default: return false;
    }
  }

  function showLine(kind, who, text, tube) {
    const b = who ? baseId(who) : null;
    if (kind !== 'chapter') {
      S.log.push([b ? NAMES[b] : '', text]);
      if (S.log.length > 200) S.log.shift();
    }
    renderCast(b);
    ui.box.className = 'box ' + kind + (kind === 'n' && view.bg === 'dark' ? ' dark' : '');
    const body = el('p', { class: 'text' });
    rc(ui.box, 
      b ? el('div', { class: 'name' }, NAMES[b]) : null,
      body,
      el('div', { class: 'more' }, '▼'));
    if (kind === 'chapter') { body.textContent = text; ui.box.classList.add('done'); A.play('memo'); return; }
    if (b) A.voice(b === 'me' ? 'me' : b, text.length, tube);
    let k = 0;
    clearInterval(typing);
    typing = setInterval(() => {
      k += 1;
      body.textContent = text.slice(0, k);
      if (k >= text.length) { clearInterval(typing); typing = null; ui.box.classList.add('done'); }
    }, 26);
    ui.box._full = () => { clearInterval(typing); typing = null; body.textContent = text; ui.box.classList.add('done'); };
  }

  function tap(e) {
    if (e) e.stopPropagation();
    A.ensure();
    if (ui.box.classList.contains('locked')) return;
    if (typing) { ui.box._full(); return; }
    if (!queue) return;
    next();
  }

  function showLetter(text) {
    ui.box.className = 'box n';
    const card = el('div', { class: 'letter' }, el('pre', null, text), el('small', null, 'タップでつづける'));
    const ov = el('div', { class: 'overlay', onclick: () => { ov.remove(); next(); } }, card);
    app.append(ov);
    A.play('memo');
  }

  // ---------- まねっこ歌（ミニゲーム） ----------
  function echoGame() {
    A.ensure();
    const PH = [[0, 1, 2], [0, 1, 2, 3], [0, 0.5, 1, 2]];
    const spb = 0.55;
    const dots = el('div', { class: 'echo-dots' });
    const msg = el('p', null, 'ぴよの歌を聞いて、おなじリズムでタップ');
    const ov = el('div', { class: 'overlay echo' }, el('div', { class: 'echo-card' }, msg, dots, el('div', { class: 'echo-tap' }, '♪')));
    app.append(ov);
    let phase = 0;
    let taps = 0;
    let listening = false;
    ov.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!listening) return;
      taps++;
      A.play('pon');
      const d = dots.children[taps - 1];
      if (d) d.classList.add('me');
      ov.querySelector('.echo-tap').classList.remove('hit'); void ov.offsetWidth; ov.querySelector('.echo-tap').classList.add('hit');
    });
    const run = () => {
      if (phase >= PH.length) { ov.remove(); next(); return; }
      const p = PH[phase];
      rc(dots, ...p.map(() => el('i')));
      msg.textContent = 'ぴよの歌（' + (phase + 1) + '/3）…';
      listening = false;
      taps = 0;
      const t0 = A.now() + 0.4;
      p.forEach((b, i) => {
        A.play('tubechirp', t0 + b * spb, { f: [1, 1.12, 1.26, 1.5][i % 4] });
        setTimeout(() => dots.children[i] && dots.children[i].classList.add('on'), (0.4 + b * spb) * 1000);
      });
      const end = (0.4 + (p[p.length - 1] + 1) * spb) * 1000;
      setTimeout(() => {
        msg.textContent = 'まねして！ タップ ♪';
        dots.querySelectorAll('i').forEach((d) => d.classList.remove('on'));
        listening = true;
        setTimeout(() => { listening = false; phase++; run(); }, (p[p.length - 1] + 1.6) * spb * 1000);
      }, end);
    };
    setTimeout(run, 300);
  }

  // ---------- 場面 ----------
  function startScene(id) {
    S.scene = id;
    S.i = 0;
    save();
    if (id === 'investigate') return showInvestigate();
    if (id === 'testimony') return showTestimony();
    if (id === 'deduce') return showDeduce();
    play(SCENES[id], null, id, 0);
  }

  function clearPanel() { rc(ui.panel, ); ui.panel.className = 'panel'; ui.box.classList.remove('locked'); }
  function lockBox(text) {
    ui.box.className = 'box n done locked';
    rc(ui.box, el('p', { class: 'text' }, text));
  }
  function sub(steps, back) {
    clearPanel();
    play(steps, back);
  }

  // 第3章：捜査
  function showInvestigate(placeId) {
    ui.chapter.textContent = '第3章　捜査';
    A.bgm('tension'); view.bgm = 'tension';
    const place = PLACES.find((p) => p.id === (placeId || S.place)) || PLACES[0];
    S.place = place.id;
    view.bg = place.bg; view.cast = place.cast.slice(); applyView();
    save();
    const got = NEED_EVIDENCE.filter((id) => S.ev.includes(id)).length;
    lockBox(`調べたい場所をえらんでね。証拠品 ${got} / ${NEED_EVIDENCE.length}`);
    ui.panel.className = 'panel open';
    rc(ui.panel, 
      el('div', { class: 'tabs' }, PLACES.map((p) => el('button', { class: 'tab' + (p.id === place.id ? ' on' : ''), onclick: () => { A.play('memo'); showInvestigate(p.id); } }, p.name))),
      el('div', { class: 'spots' }, place.spots.map((sp) => el('button', {
        class: 'spot' + (S.spots[sp.id] ? ' seen' : ''),
        onclick: () => { S.spots[sp.id] = 1; sub(sp.steps, () => showInvestigate(place.id)); },
      }, sp.label, S.spots[sp.id] ? el('span', null, '✓') : null))),
      got === NEED_EVIDENCE.length ? el('button', { class: 'btn primary', onclick: () => { clearPanel(); startScene('testimony'); } }, '証言を聞く ▶') : null,
    );
  }

  // 第4章：証言
  function showTestimony() {
    ui.chapter.textContent = '第4章　証言';
    A.bgm('tension'); view.bgm = 'tension';
    view.bg = 'landing'; view.cast = ['piyo_hat']; applyView();
    save();
    const left = TESTIMONY.filter((t) => !S.tdone[t.id]).length;
    lockBox(left ? 'しゃべり方のクセに気をつけて、証言を読み解こう。' : 'ぜんぶの証言を読み解いた。');
    ui.panel.className = 'panel open';
    rc(ui.panel, 
      el('div', { class: 'spots who' }, TESTIMONY.map((t) => el('button', {
        class: 'spot' + (S.tdone[t.id] ? ' seen' : ''),
        onclick: () => openTestimony(t),
      }, el('img', { src: `assets/${t.who}.png`, alt: '' }), NAMES[t.who], S.tdone[t.id] ? el('span', null, '✓') : null))),
      !left ? el('button', { class: 'btn primary', onclick: () => { clearPanel(); startScene('deduce'); } }, '推理する ▶') : null,
    );
  }
  function openTestimony(t) {
    view.cast = [t.who, 'piyo_hat']; renderCast(null);
    const steps = [...t.intro, ['s', t.who, t.say], ['s', 'piyo_hat', t.help]];
    sub(steps, () => askTestimony(t, 0));
  }
  function askTestimony(t, misses) {
    lockBox(t.q);
    ui.panel.className = 'panel open';
    const after = (ok) => {
      if (ok) {
        A.play('right');
        S.tdone[t.id] = 1;
        S.tnotes.push(t.note);
        sub([...t.right, ['n', '📓 ' + t.note]], showTestimony);
      } else {
        A.play('wrong');
        const steps = [...t.wrong, ['s', 'piyo_hat', 'ほらね、ほらね。']];
        if (misses + 1 >= 2) steps.push(['s', 'shiromochi', t.hint]);
        sub(steps, () => askTestimony(t, misses + 1));
      }
    };
    if (t.present) {
      rc(ui.panel, el('p', { class: 'q' }, `「${t.say}」`), evidenceGrid((id) => after(id === t.present)));
    } else {
      rc(ui.panel, 
        el('p', { class: 'q' }, `「${t.say}」`),
        el('div', { class: 'opts' }, t.options.map((o) => el('button', { class: 'opt', onclick: () => after(o.ok) }, o.text))));
    }
  }
  function evidenceGrid(onPick) {
    return el('div', { class: 'evs' }, S.ev.map((id) => el('button', { class: 'ev', onclick: () => onPick(id) },
      EVIDENCE[id].img ? el('img', { src: EVIDENCE[id].img, alt: '' }) : el('span', { class: 'evi' }, EVIDENCE[id].icon),
      el('b', null, EVIDENCE[id].name))));
  }

  // 第5章：推理
  function showDeduce(misses) {
    ui.chapter.textContent = '第5章　推理';
    A.bgm('heart'); view.bgm = 'heart';
    view.bg = 'landing'; view.cast = []; applyView();
    save();
    const q = DEDUCE[S.dq];
    if (!q) { clearPanel(); startScene('hatoff'); return; }
    misses = misses || 0;
    lockBox(`問${S.dq + 1}／${DEDUCE.length}　${q.q}`);
    ui.panel.className = 'panel open';
    const answer = (v) => {
      if (v === q.answer) {
        A.play('right');
        S.dq++;
        const steps = q.why ? [['n', q.why]] : [['n', '……ぴよの帽子が、小さくふるえた。']];
        sub(steps, () => showDeduce(0));
      } else if (q.bad && v === q.bad) {
        clearPanel();
        startScene('bad');
      } else {
        A.play('wrong');
        const steps = [['s', 'piyo_hat', 'ちがうかもね、かもね。']];
        if (misses + 1 >= 2) steps.push(['s', 'shiromochi', DHINT[S.dq]]);
        sub(steps, () => showDeduce(misses + 1));
      }
    };
    let body;
    if (q.kind === 'evidence') body = evidenceGrid(answer);
    else if (q.kind === 'chara') body = el('div', { class: 'spots who' }, q.options.map((id) => el('button', { class: 'spot', onclick: () => answer(id) }, el('img', { src: `assets/${id}.png`, alt: '' }), NAMES[id])));
    else body = el('div', { class: 'opts' }, q.options.map((o, i) => el('button', { class: 'opt', onclick: () => answer(i) }, o)));
    rc(ui.panel, body, el('button', { class: 'btn ghost', onclick: () => openNotebook() }, '📓 手帳を見る'));
  }

  // ---------- 手帳とログ ----------
  function modal(title, body) {
    const ov = el('div', { class: 'overlay sheet-wrap', onclick: (e) => { if (e.target === ov) ov.remove(); } },
      el('div', { class: 'sheet' }, el('div', { class: 'sheet-head' }, el('h2', null, title), el('button', { class: 'tool', onclick: () => ov.remove() }, '✕')), body));
    app.append(ov);
  }
  function openNotebook() {
    const sec = (h, items) => el('section', null, el('h3', null, h), items.length ? items : el('p', { class: 'empty' }, 'まだない'));
    modal('📓 手帳', el('div', { class: 'nb' },
      sec('証拠品', S.ev.map((id) => el('div', { class: 'nb-ev' },
        EVIDENCE[id].img ? el('img', { src: EVIDENCE[id].img, alt: '' }) : el('span', { class: 'evi' }, EVIDENCE[id].icon),
        el('div', null, el('b', null, EVIDENCE[id].name), el('p', null, EVIDENCE[id].text))))),
      sec('読み解いた証言', S.tnotes.map((n) => el('p', { class: 'nb-t' }, n))),
      sec('しゃべり方のクセ', S.memo.map((m) => el('p', { class: 'nb-t' }, MEMOS[m]))),
    ));
  }
  function openLog() {
    modal('📜 ログ（これまでの会話）', el('div', { class: 'log' }, S.log.slice().reverse().map(([n, t]) => el('p', null, n ? el('b', null, n + '　') : null, t))));
  }

  // ---------- おわり ----------
  function showEnd(kind) {
    A.bgm(kind === 'good' ? 'calm' : null);
    S.ended = kind;
    save();
    lockBox(kind === 'good' ? 'おわり' : 'BAD END');
    ui.panel.className = 'panel open';
    rc(ui.panel, 
      el('div', { class: 'end' },
        el('h2', null, kind === 'good' ? '― おわり ―' : '― BAD END ―'),
        kind === 'good' ? el('p', null, '嵐の灯台と、ウソつきの最後のことば') : el('p', null, 'ほんとうに、よるだったのかな？'),
        kind === 'bad' ? el('button', { class: 'btn primary', onclick: () => { S.dq = 3; S.ended = null; view.rain = 1; A.rain(true); clearPanel(); startScene('deduce'); } }, 'もういちど推理する') : null,
        el('button', { class: 'btn' + (kind === 'good' ? ' primary' : ''), onclick: () => { clearPanel(); A.bgm(null); A.rain(false); showTitle(); } }, 'タイトルへ')));
  }

  // ---------- タイトル ----------
  function showTitle() {
    queue = null;
    const saved = load();
    app.className = 'screen title';
    rc(app, 
      el('div', { class: 'lighthouse' }, el('div', { class: 'beam' }), el('div', { class: 'tower' })),
      el('h1', null, el('small', null, '嵐の灯台と、'), 'ウソつきの', el('br'), '最後のことば'),
      el('p', { class: 'lead' }, '7匹のなかに、ウソをついている子がいる。'),
      el('div', { class: 'title-btns' },
        el('button', { class: 'btn primary', onclick: () => begin(null) }, 'はじめから'),
        saved && !saved.ended && !(saved.scene === 'prologue' && saved.i === 0) ? el('button', { class: 'btn', onclick: () => begin(saved) }, 'つづきから') : null,
        el('button', { class: 'btn ghost', onclick: () => { A.ensure(); A.setMuted(false); A.play('thunder'); } }, '🔈 音のテスト')),
      el('p', { class: 'warn' }, '⚠ キャラクターが亡くなる場面があります（こわい描写はありません）。約15分。音ありがおすすめ。'),
    );
  }
  function begin(saved) {
    A.ensure();
    S = saved || fresh();
    view = Object.assign({ bg: 'hall', cast: [], rain: 1, bgm: null }, saved ? saved.view : {});
    buildGame();
    A.rain(!!view.rain);
    if (view.bgm) A.bgm(view.bgm);
    const sc = S.scene;
    if (sc === 'investigate') showInvestigate();
    else if (sc === 'testimony') showTestimony();
    else if (sc === 'deduce') showDeduce();
    else { ui.chapter.textContent = ''; play(SCENES[sc], null, sc, S.i || 0); }
  }

  window.__jiken = () => ({ S, queue, view });
  showTitle();
})();

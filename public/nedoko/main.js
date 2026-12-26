// 描画・操作・音。主人公の見た目は drawHead() と drawHero()。
{
const $ = id => document.getElementById(id), cv = $('c'), g = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('nedoko-' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('nedoko-' + k, JSON.stringify(v)); } catch {} } };
let best = store.get('best', {}), muted = store.get('muted', false), stage = 0, sim = null, mode = 'title';
let W = 0, H = 0, T = 40, clock = 0, endT = 0, skin = null, hero = store.get('hero', 'dog') === 'cat' ? 'cat' : 'dog';
const keys = new Set(), stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
let dash = false;

// ---- 音 ----
let ac = null;
function tone(f, t = .1, type = 'sine', v = .12, to = f, at = 0) {
  if (muted || !ac) return;
  const o = ac.createOscillator(), a = ac.createGain(), s = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + t);
  a.gain.setValueAtTime(v, s); a.gain.exponentialRampToValueAtTime(.001, s + t);
  o.connect(a).connect(ac.destination); o.start(s); o.stop(s + t);
}
const SOUND = {
  step: () => tone(120, .05, 'sine', .04, 70), run: () => tone(170, .08, 'triangle', .13, 70),
  creak: () => tone(420, .22, 'sawtooth', .05, 260),
  knock: () => { tone(260, .07, 'triangle', .25, 130); tone(260, .07, 'triangle', .25, 130, .16); },
  hear: () => tone(500, .2, 'sine', .1, 760),
  alert: () => { tone(740, .12, 'square', .09); tone(1110, .5, 'square', .09, 1040, .1); },
  caught: () => tone(300, .9, 'sawtooth', .13, 45), pillow: () => { tone(660, .12); tone(990, .2, 'sine', .12, 990, .1); },
  clear: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .35, 'sine', .12, f, i * .13)),
};
const wake = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch {} };

// ---- 部品 ----
const ell = (x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); };
const box = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

// 主人公の2匹。(0,0)が足元、s が身長。
const INK = '#221a26', COAT = { dog: ['#f6f3ea', '#d9d2cd'], cat: ['#56555b', '#3f3e45'] };
const shape = (c, f, w = .035) => { g.beginPath(); f(); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = w; g.stroke(); g.fillStyle = c; g.fill(); };
const line = (w, ...p) => { g.strokeStyle = INK; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); p.length > 4 ? g.quadraticCurveTo(p[2], p[3], p[4], p[5]) : g.lineTo(p[2], p[3]); g.stroke(); };
// 頭。中心が(0,0)。eyes: open / sleep / wow
function drawHead(who, { look = 0, back = false, eyes = 'open' } = {}) {
  const [c, d] = COAT[who], k = look * .1, dog = who === 'dog';
  g.save(); if (back) g.scale(-1, 1); // 背面は左右が逆になる
  if (dog) {
    shape(c, () => { g.moveTo(.1, -.2); g.quadraticCurveTo(.2, -.47, .3, -.44); g.quadraticCurveTo(.37, -.36, .34, -.08); }); // 立ち耳
    shape(c, () => { g.moveTo(-.38, .02); g.bezierCurveTo(-.41, -.32, .41, -.32, .38, .02); g.bezierCurveTo(.37, .33, -.37, .33, -.38, .02); });
    shape(c, () => { g.moveTo(-.18, -.25); g.bezierCurveTo(-.4, -.34, -.46, -.12, -.43, -.02); g.bezierCurveTo(-.36, .03, -.27, -.1, -.18, -.25); }); // 垂れ耳
    line(.025, -.07, -.23, -.03, -.3, .01, -.31); line(.025, .01, -.31, .02, -.25, .05, -.22); line(.02, -.02, -.22, -.01, -.26, .01, -.27);
  } else {
    for (const m of [-1, 1]) shape(c, () => { g.moveTo(m * .37, -.02); g.quadraticCurveTo(m * .4, -.34, m * .33, -.46); g.quadraticCurveTo(m * .18, -.36, m * .06, -.2); });
    shape(c, () => { g.moveTo(-.38, .02); g.bezierCurveTo(-.4, -.3, .4, -.3, .38, .02); g.bezierCurveTo(.37, .31, -.37, .31, -.38, .02); });
    g.fillStyle = c; g.beginPath(); g.moveTo(-.33, -.4); g.lineTo(-.12, -.15); g.lineTo(-.34, -.06); g.moveTo(.33, -.4); g.lineTo(.12, -.15); g.lineTo(.34, -.06); g.fill();
  }
  g.save(); g.translate(.36, dog ? -.2 : -.24); g.rotate(dog ? .5 : -.1); // 値札
  shape(dog ? '#f58a4b' : '#27b3c9', () => { g.moveTo(-.07, 0); g.lineTo(-.01, -.07); g.lineTo(.2, -.07); g.lineTo(.2, .07); g.lineTo(-.01, .07); }, .025);
  if (!back) { g.fillStyle = INK; g.font = '900 1px sans-serif'; g.textAlign = 'center'; g.save(); g.translate(.095, .043); g.scale(.105, .12); g.fillText(dog ? '250' : '003', 0, 0); g.restore(); }
  g.restore();
  if (back) { g.restore(); return; }
  if (eyes === 'sleep') { line(.025, -.2 + k, .06, -.14 + k, .09, -.08 + k, .06); line(.025, .08 + k, .06, .14 + k, .09, .2 + k, .06); }
  else if (dog) { const r = eyes === 'wow' ? .046 : .038; ell(-.15 + k, .05, r, r * 1.1, INK); ell(.15 + k, .05, r, r * 1.1, INK); }
  else for (const m of [-1, 1]) { // 半目
    ell(m * .16 + k, .06, .075, eyes === 'wow' ? .05 : .034, '#18121b'); line(.032, m * .25 + k, .015, m * .06 + k, .045);
    line(.013, m * .3 + k, .12, m * .43 + k, .14); line(.013, m * .29 + k, .15, m * .41 + k, .2);
  }
  if (!dog) ell(.2 + k, .125, .012, .012, INK); // 目の下のほくろ
  ell(k, .09, .017, .012, INK);
  if (dog) {
    if (eyes !== 'sleep') { ell(k, .17, .05, eyes === 'wow' ? .06 : .05, INK); ell(k, .18, .036, .036, '#e79a97'); }
    line(.02, -.09 + k, .125, -.045 + k, .165, k, .125); line(.02, k, .125, .045 + k, .165, .09 + k, .125);
  } else if (eyes !== 'sleep') line(.018, -.03 + k, .135, .03 + k, .135);
  g.restore();
}
function drawHero(x, y, s, { who = hero, t = 0, moving = false, blanket = false, look = 0, back = false, scared = false, img = who === hero ? skin : null } = {}) {
  const [c] = COAT[who], dog = who === 'dog';
  g.save(); g.translate(x, y); g.scale(s, s);
  ell(0, 0, blanket ? .6 : .34, .1, '#1b102466');
  const hop = moving ? Math.abs(Math.sin(t * 9)) * .06 : 0, sq = moving ? 0 : Math.sin(t * 2.4) * .012, leg = moving ? Math.sin(t * 9) * .05 : 0;
  g.translate(0, -hop); g.scale(1 + sq, 1 - sq);
  if (blanket) { // 毛布。耳のかたちだけ出っぱる
    shape('#aeb9c6', () => { g.moveTo(-.68, .02); g.quadraticCurveTo(-.62, -.3, -.56, -.4); g.lineTo(-.5, -.62); g.lineTo(-.34, -.5); g.lineTo(-.22, -.5); g.lineTo(-.06, -.62); g.quadraticCurveTo(0, -.42, .06, -.42); g.quadraticCurveTo(.16, -.55, .38, -.5); g.lineTo(.52, -.66); g.quadraticCurveTo(.6, -.3, .7, .01); g.quadraticCurveTo(.5, .08, .35, .02); g.quadraticCurveTo(.1, .09, -.12, .02); g.quadraticCurveTo(-.4, .08, -.68, .02); });
    g.fillStyle = '#8794a6'; g.beginPath(); g.moveTo(.5, -.58); g.quadraticCurveTo(.56, -.3, .66, 0); g.quadraticCurveTo(.5, .03, .4, -.02); g.fill();
    line(.02, .02, -.02, -.02, -.16, .02, -.32); line(.02, -.4, -.02, -.42, -.12, -.36, -.22);
    if (moving) for (const e of [-.28, .28]) { box(e - .15, -.17, .3, .12, .06, INK); ell(e - .06 + look * .04, -.11, .025, .03, '#fff'); ell(e + .06 + look * .04, -.11, .025, .03, '#fff'); }
    g.restore(); return;
  }
  if (img) {
    const r = img.width / img.height, h = r > 1 ? 1 / r : 1;
    if (look < -.2) g.scale(-1, 1);
    g.rotate(moving ? Math.sin(t * 9) * .08 : 0); g.drawImage(img, -h * r * .5, -h, h * r, h); g.restore(); return;
  }
  const wag = Math.sin(t * (moving ? 12 : 4)) * .03, m = look > .3 ? -1 : 1; // しっぽは進む向きの反対
  if (dog) shape(c, () => { g.moveTo(m * .08, -.12); g.quadraticCurveTo(m * .24, -.08, m * .36, -.26 + wag); g.quadraticCurveTo(m * .38, -.12, m * .32, -.09); g.quadraticCurveTo(m * .22, .01, m * .08, -.05); });
  else { g.lineCap = 'round'; for (const [w, q] of [[.1, INK], [.065, c]]) { g.strokeStyle = q; g.lineWidth = w; g.beginPath(); g.moveTo(m * .08, -.09); g.bezierCurveTo(m * .24, -.02, m * .3, -.06, m * .33, -.2 + wag); g.stroke(); } }
  for (const [q, d] of [[-.08, leg], [.08, -leg]]) shape(c, () => g.ellipse(q, -.05 - Math.max(0, d), .065, .06, 0, 0, 7));
  shape(c, () => { g.moveTo(-.12, -.32); g.quadraticCurveTo(-.2, -.06, -.1, -.05); g.lineTo(.1, -.05); g.quadraticCurveTo(.2, -.06, .12, -.32); });
  for (const q of [-1, 1]) shape(c, () => g.ellipse(q * .14 + (scared ? -q * .05 : 0), -.2 + q * leg * .6, .05, .085, q * (scared ? .5 : -.35), 0, 7), .028);
  g.translate(0, -.53); g.rotate(moving ? Math.sin(t * 9) * .04 : 0); g.scale(.95, .95);
  drawHead(who, { look, back, eyes: scared ? 'wow' : 'open' });
  g.restore();
}

// もやの化け物
function drawMist(x, y, s, t, a, state = 'patrol', seed = 0) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const rage = state === 'chase', w = rage ? 2.2 : 1;
  for (const [n, r, c] of [[9, .52, '#1a0d2430'], [8, .4, '#1a0d2470'], [7, .3, '#1a0d24']]) {
    for (let i = 0; i < n; i++) {
      const q = i / n * 6.283 + t * .35 * (n % 2 ? 1 : -1) + seed, d = r * (.62 + .2 * Math.sin(t * 2.1 * w + i * 2.4 + seed));
      ell(Math.cos(q) * d, -.42 + Math.sin(q) * d * 1.1, r * .5, r * .5, c);
    }
  }
  ell(0, -.42, .32, .36, '#1a0d24');
  for (let i = 0; i < 4; i++) ell(-.27 + i * .18, -.05 + Math.sin(t * 3 + i * 1.7) * .05, .09, .17, '#1a0d24b0');
  const lx = Math.cos(a) * .13, ly = Math.sin(a) * .09, eye = rage ? '#ff4d5e' : state === 'search' ? '#f3d06b' : '#fff';
  if (Math.sin(a) > -.75) {
    for (const [ex, ey, r] of [[-.13, -.5, .085], [.12, -.47, .065], [.01, -.64, .04]]) {
      ell(ex + lx, ey + ly, r, r * (rage ? 1.2 : 1), eye); ell(ex + lx * 1.25, ey + ly * 1.3, r * .42, r * .42, '#1a0d24');
    }
    if (rage) { g.strokeStyle = eye; g.lineWidth = .035; g.beginPath(); for (let i = 0; i < 7; i++) g.lineTo(-.18 + i * .06 + lx, -.3 + ly + (i % 2) * .07); g.stroke(); }
  }
  g.restore();
}

function drawBed(x, y, s, asleep) { // 2人用のふとん
  g.save(); g.translate(x, y); g.scale(s, s);
  const gl = g.createRadialGradient(0, 0, .1, 0, 0, 1.7); gl.addColorStop(0, '#ffd9a0aa'); gl.addColorStop(1, '#ffd9a000'); g.fillStyle = gl; g.fillRect(-1.7, -1.7, 3.4, 3.4);
  box(-.68, -.47, 1.36, .98, .12, '#d9c3b0'); box(-.68, -.5, 1.36, .96, .12, '#fff8ea');
  for (const [who, q] of [['dog', -.33], ['cat', .33]]) {
    box(q - .28, -.44, .56, .26, .1, '#b8d0e4');
    if (asleep) { g.save(); g.translate(q, -.3); g.scale(.78, .78); drawHead(who, { eyes: 'sleep' }); g.restore(); }
  }
  box(-.71, -.12, 1.42, .6, .12, '#ff9e7d'); box(-.71, -.12, 1.42, .14, .07, '#ffd2ba'); g.restore();
}
function drawPillow(x, y, s, t) { g.save(); g.translate(x, y - s * (.1 + Math.sin(t * 3) * .05)); g.rotate(-.2); box(-s * .28, -s * .18, s * .56, s * .36, s * .13, '#b8d0e4'); box(-s * .22, -s * .14, s * .3, s * .09, s * .04, '#e9f3fa'); g.restore(); }

// ---- マップ ----
function tile(c, x, y, px, py) {
  if (c === '#') {
    box(px, py, T + 1, T + 1, 0, '#3a2645');
    const below = (sim.map[y + 1] || '')[x];
    if (below && below !== '#') { g.fillStyle = '#8c6d86'; g.fillRect(px, py + T * .42, T + 1, T * .58 + 1); g.fillStyle = '#a88a9d'; g.fillRect(px, py + T * .42, T + 1, T * .07); g.fillStyle = '#6b4c69'; g.fillRect(px, py + T * .92, T + 1, T * .08 + 1); }
    return;
  }
  g.fillStyle = (x + y) % 2 ? '#75628a' : '#6e5b83'; g.fillRect(px, py, T + 1, T + 1);
  g.fillStyle = '#ffffff0a'; for (let i = 1; i < 5; i++) (x + y) % 2 ? g.fillRect(px + T * i / 5, py, 1, T) : g.fillRect(px, py + T * i / 5, T, 1);
  if (sim.map[y - 1]?.[x] === '#') { g.fillStyle = '#2a1b3355'; g.fillRect(px, py, T + 1, T * .16); }
  if (c === '~') {
    box(px + T * .06, py + T * .1, T * .88, T * .8, 3, '#9a7467'); g.strokeStyle = '#4d3238'; g.lineWidth = Math.max(1.5, T * .045);
    g.beginPath(); g.moveTo(px + T * .06, py + T * .5); g.lineTo(px + T * .94, py + T * .5); g.moveTo(px + T * .25, py + T * .1); g.lineTo(px + T * .42, py + T * .33); g.lineTo(px + T * .34, py + T * .5); g.lineTo(px + T * .62, py + T * .72); g.lineTo(px + T * .56, py + T * .9); g.stroke();
  }
  if (c === 'o') {
    box(px + T * .05, py + T * .14, T * .95, T * .86, 4, '#2a1b3366');
    box(px + T * .05, py - T * .12, T * .9, T * 1.04, 5, '#a9744f'); box(px + T * .05, py - T * .12, T * .9, T * .46, 5, '#d6a071');
    if ((x * 7 + y * 3) % 3) { g.fillStyle = '#efd0a0'; g.fillRect(px + T * .42, py - T * .12, T * .16, T * .62); }
    else for (const k of [.46, .68]) { box(px + T * .13, py + T * k, T * .74, T * .16, 2, '#c08a5e'); ell(px + T * .5, py + T * (k + .08), T * .04, T * .04, '#fff1d8'); }
  }
}
function mark(x, y, ch, c) { g.font = `900 ${T * .85}px "M PLUS Rounded 1c",sans-serif`; g.textAlign = 'center'; g.lineWidth = T * .14; g.lineJoin = 'round'; g.strokeStyle = '#2a1b33'; g.strokeText(ch, x, y); g.fillStyle = c; g.fillText(ch, x, y); }

function drawGame() {
  T = Math.max(34, Math.min(W / 9.5, H / 11, 72));
  const s = sim, p = s.p, mw = s.w * T, mh = s.h * T, top = 60, bot = H > W ? 110 : 0;
  const cam = (size, view, at) => size <= view ? (size - view) / 2 : Math.max(0, Math.min(size - view, at - view / 2));
  const cx = cam(mw, W, p.x * T), cy = cam(mh, H - top - bot, p.y * T) - top;
  const X = v => v * T - cx, Y = v => v * T - cy;
  g.fillStyle = '#2a1b33'; g.fillRect(0, 0, W, H);
  s.map.forEach((r, y) => { if (Y(y) > H || Y(y) < -T) return; [...r].forEach((c, x) => { if (c !== 'o') tile(c, x, y, Math.floor(X(x)), Math.floor(Y(y))); else tile('.', x, y, Math.floor(X(x)), Math.floor(Y(y))); }); });
  const v = g.createRadialGradient(X(p.x), Y(p.y), T * 3, X(p.x), Y(p.y), T * 10); v.addColorStop(0, '#2a1b3300'); v.addColorStop(1, '#2a1b33b0'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  drawBed(X(s.goal.x), Y(s.goal.y), T * 1.1, s.result === 'clear');
  if (!s.pillow && s.pillowAt) drawPillow(X(s.pillowAt.x), Y(s.pillowAt.y), T, clock);
  for (const m of s.guards) { // 視界
    const range = m.state === 'chase' ? RANGE * 1.5 : RANGE;
    g.beginPath(); g.moveTo(X(m.x), Y(m.y));
    for (let i = 0; i <= 36; i++) { const a = m.a + (i / 18 - 1) * HALF_FOV, d = s.ray(m.x, m.y, a, range); g.lineTo(X(m.x + Math.cos(a) * d), Y(m.y + Math.sin(a) * d)); }
    g.closePath(); g.fillStyle = m.state === 'chase' ? '#ff405a77' : m.state === 'search' || m.meter > 0 ? '#ffd86077' : '#ffe9f05c'; g.fill();
    g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.stroke();
  }
  for (const r of s.rings) { g.strokeStyle = `rgba(255,241,216,${.8 * (1 - r.t / .7)})`; g.lineWidth = 2; g.beginPath(); g.arc(X(r.x), Y(r.y), r.r * T * Math.min(1, r.t / .5), 0, 7); g.stroke(); }
  // 奥から順に
  const list = [];
  s.map.forEach((r, y) => [...r].forEach((c, x) => c === 'o' && list.push([y + .9, () => tile('o', x, y, Math.floor(X(x)), Math.floor(Y(y)))])));
  const scared = s.guards.some(m => m.state === 'chase'), mate = hero === 'dog' ? 'cat' : 'dog', tucked = p.blanket && Math.hypot(p.x - s.q.x, p.y - s.q.y) < .3;
  if (s.result !== 'clear') for (const [o, who] of tucked ? [[p, hero]] : [[p, hero], [s.q, mate]]) list.push([o.y + .3, () => drawHero(X(o.x), Y(o.y + .3), T * 1.2, { who, t: clock + (o === p ? 0 : .17), moving: o.moving, blanket: tucked, look: Math.cos(o.a), back: Math.sin(o.a) < -.8 && o.moving, scared })]);
  s.guards.forEach((m, i) => list.push([m.y + .3, () => drawMist(X(m.x), Y(m.y + .3), T * 1.25, clock, m.a, m.state, i * 2)]));
  list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]());
  for (const m of s.guards) {
    const x = X(m.x), y = Y(m.y) - T * 1.05;
    if (m.state === 'chase') mark(x, y, '!', '#ff5468'); else if (m.state === 'search') mark(x, y, '?', '#ffd860');
    else if (m.meter > 0) { box(x - T * .35, y, T * .7, T * .13, 3, '#2a1b33'); box(x - T * .35, y, T * .7 * m.meter, T * .13, 3, '#ffd860'); }
  }
  if (stick.id !== null) { ell(stick.ox, stick.oy, 52, 52, '#fff1d826'); ell(stick.ox + stick.x * 44, stick.oy + stick.y * 44, 24, 24, '#fff1d8b0'); }
}

function drawTitle() { // 表紙の絵
  const q = calm ? 0 : clock, fl = H * .38, u = Math.min(W * .5, H * .27), mx = W / 2;
  g.fillStyle = '#75557f'; g.fillRect(0, 0, W, fl);
  for (let x = mx % 74 - 74; x < W; x += 74) { g.fillStyle = '#6a4b75'; g.fillRect(x, 0, 4, fl); }
  const win = u * .8, wx = Math.max(mx, win * 1.6 + 8); box(wx - win * 1.55, fl * .08, win, win * .8, 4, '#3d2849'); // 窓と月
  box(wx - win * 1.5, fl * .08 + 5, win * .9, win * .8 - 10, 2, '#a98bb8'); ell(wx - win * 1.02, fl * .08 + win * .35, win * .2, win * .2, '#fff1d8'); g.fillStyle = '#3d2849'; g.fillRect(wx - win * 1.07, fl * .08, 4, win * .8);
  const f = g.createLinearGradient(0, fl, 0, H); f.addColorStop(0, '#5c4266'); f.addColorStop(.35, '#2a1b33'); g.fillStyle = f; g.fillRect(0, fl, W, H - fl);
  g.fillStyle = '#3d2849'; g.fillRect(0, fl - 5, W, 8);
  drawMist(mx + u * .5, fl + u * .1, u * 1.35, q, 2.4, 'patrol', 1);
  drawHero(mx - u * .7, fl + u * .22, u * .7, { who: hero === 'dog' ? 'cat' : 'dog', t: q + 1, look: .4 });
  drawHero(mx - u * .1, fl + u * .24, u * .7, { t: q, look: -.3 });
}

// ---- 進行 ----
function show() {
  $('title').hidden = mode !== 'title'; $('hud').hidden = $('pad').hidden = mode === 'title'; $('end').hidden = mode !== 'end';
  const open = Math.max(0, ...Object.keys(best).map(k => +k + 1));
  $('stages').innerHTML = LEVELS.map((l, i) => `<button class="quiet" data-i="${i}" aria-label="ステージ${i + 1} ${l.name}" ${i > open ? 'disabled' : ''}>${i + 1}<small>${best[i] ? best[i].toFixed(1) + '秒' : i > open ? '鍵' : '未'}</small></button>`).join('');
  $('start').textContent = open && open < LEVELS.length ? `ステージ${open + 1}から` : 'はじめる'; $('start').dataset.i = open % LEVELS.length;
  $('mute').textContent = muted ? '音 切' : '音 入'; $('unskin').hidden = !skin;
  for (const w of ['dog', 'cat']) { $(w).setAttribute('aria-pressed', !skin && hero === w); $(w).classList.toggle('quiet', !!skin || hero !== w); }
}
function play(i) {
  wake(); stage = i; sim = new Sim(i); mode = 'play'; stick.id = null; stick.x = stick.y = 0; dash = false; keys.clear();
  $('place').textContent = `${i + 1}. ${LEVELS[i].name}`; $('hint').textContent = LEVELS[i].hint; $('hint').style.opacity = 1; show(); document.activeElement?.blur();
}
function finish() {
  mode = 'end'; const ok = sim.result === 'clear', last = stage === LEVELS.length - 1, t = sim.time;
  if (ok) { if (!best[stage] || t < best[stage]) best[stage] = t; store.set('best', best); }
  $('endT').textContent = ok ? (last ? 'ふたりでおやすみ' : 'ステージクリア') : 'つかまった';
  $('endP').textContent = ok ? `${t.toFixed(1)}秒 / 見つかった回数 ${sim.alerts} / まくら ${sim.pillow ? 'ひろった' : 'なし'}` : 'もやは音にも寄ってくる。毛布で止まってやりすごそう。';
  $('again').textContent = ok ? (last ? 'もう一度' : 'つぎへ') : 'やりなおす'; $('again').dataset.i = ok && !last ? stage + 1 : stage; show(); $('hint').style.opacity = 0; $('again').focus({ preventScroll: true });
}
const home = () => { mode = 'title'; sim = null; $('hint').textContent = ''; show(); };
const blanket = () => { if (mode === 'play') { sim.p.blanket = !sim.p.blanket; tone(200, .12, 'triangle', .08, 320); } };
const knock = () => mode === 'play' && sim.knock();

let lastT = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - lastT) / 1000); lastT = now; clock += dt;
  if (mode === 'play') {
    const on = (...k) => k.some(c => keys.has(c));
    const input = { x: stick.x + on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), y: stick.y + on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW'), run: dash || on('ShiftLeft', 'ShiftRight') };
    for (acc += dt; acc >= 1 / 60; acc -= 1 / 60) sim.update(1 / 60, input);
    for (const e of new Set(sim.events)) SOUND[e]?.(); sim.events = [];
    const bad = sim.guards.some(m => m.state === 'chase'), warn = sim.guards.some(m => m.state === 'search' || m.meter > 0);
    const text = bad ? '見つかった' : warn ? '警戒' : sim.p.blanket && !sim.p.moving ? '隠れ中' : '安全';
    if ($('mood').textContent !== text) { $('mood').textContent = text; $('mood').className = bad ? 'bad' : warn ? 'warn' : ''; }
    $('blanket').className = sim.p.blanket ? 'on' : ''; $('dash').className = input.run ? 'on' : '';
    if (sim.time > 5) $('hint').style.opacity = 0;
    if (sim.result) { mode = 'over'; endT = clock; }
  }
  if (mode === 'over' && clock - endT > .7) finish();
  sim ? drawGame() : drawTitle();
}
const fit = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };

// ---- 操作 ----
addEventListener('resize', fit);
addEventListener('keydown', e => {
  if (mode !== 'play') return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (!e.repeat) { if (e.code === 'Space') blanket(); if (e.code === 'KeyE') knock(); if (e.code === 'Escape') return home(); }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); dash = false; stick.id = null; stick.x = stick.y = 0; });
cv.addEventListener('pointerdown', e => { if (mode !== 'play' || stick.id !== null) return; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (e.pointerId !== stick.id) return; const x = (e.clientX - stick.ox) / 44, y = (e.clientY - stick.oy) / 44, m = Math.max(1, Math.hypot(x, y)); stick.x = x / m; stick.y = y / m; });
for (const n of ['pointerup', 'pointercancel']) {
  cv.addEventListener(n, e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; } });
  $('dash').addEventListener(n, () => dash = false);
}
$('dash').addEventListener('pointerdown', e => { dash = true; $('dash').setPointerCapture(e.pointerId); });
$('blanket').addEventListener('pointerdown', blanket); $('knock').addEventListener('pointerdown', knock);
for (const b of $('pad').children) { b.tabIndex = -1; b.addEventListener('contextmenu', e => e.preventDefault()); }
$('start').onclick = $('again').onclick = e => play(+e.currentTarget.dataset.i);
$('stages').onclick = e => { const b = e.target.closest('button'); if (b) play(+b.dataset.i); };
$('quit').onclick = $('home').onclick = home;
$('mute').onclick = e => { muted = !muted; store.set('muted', muted); e.currentTarget.blur(); show(); };

// ---- キャラ画像(この端末の中だけに保存) ----
const loadSkin = src => { const i = new Image(); i.onload = () => { skin = i; show(); }; i.src = src; };
// 背景が単色なら、ふちからつながった同系色を透明にして余白を切る
function cutout(img) {
  const k = Math.min(1, 320 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const im = x.getImageData(0, 0, w, h), d = im.data;
  if (d[3] > 250) {
    const bg = [d[0], d[1], d[2]], seen = new Uint8Array(w * h), q = [];
    const add = i => { if (!seen[i] && Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]) < 42) { seen[i] = 1; q.push(i); } };
    for (let i = 0; i < w; i++) { add(i); add((h - 1) * w + i); } for (let i = 0; i < h; i++) { add(i * w); add(i * w + w - 1); }
    while (q.length) { const i = q.pop(), a = i % w; d[i * 4 + 3] = 0; if (a) add(i - 1); if (a < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); }
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 20) { const a = i % w, b = i / w | 0; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  if (x1 < 0) return c.toDataURL('image/png');
  x.putImageData(im, 0, 0); const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return o.toDataURL('image/png');
}
$('skin').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const r = new FileReader(); r.onload = () => { const i = new Image(); i.onload = () => { const s = cutout(i); store.set('skin', s); loadSkin(s); }; i.src = r.result; }; r.readAsDataURL(f); };
for (const w of ['dog', 'cat']) $(w).onclick = () => { hero = w; skin = null; store.set('hero', w); store.set('skin', null); show(); };
$('unskin').onclick = () => { skin = null; store.set('skin', null); show(); };
const saved = store.get('skin', null); if (saved) loadSkin(saved);
fit(); show(); requestAnimationFrame(frame);
}

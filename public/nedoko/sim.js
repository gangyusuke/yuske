// ゲームのルール部分(描画なし)。座標の単位はタイル。
const LEVELS = [
  { name: 'ろうか', hint: 'もやの視界に入らないように、ふとんまで進もう',
    map: [
      '#############', '#####.G.#####', '#####...#####', '#...........#', '#.##.###.##.#',
      '#.#..#o#..#.#', '#.#.......#.#', '#...........#', '#.##.oo..##.#', '#.#.......#.#',
      '#.#..##...#.#', '#.p..##.....#', '#.##....##..#', '#.....S.....#', '#############'],
    guards: [{ path: [[1, 3], [11, 3], [11, 7], [1, 7]], loop: true }] },
  { name: 'おしいれ', hint: '毛布をかぶって止まれば、もやは素通りする',
    map: [
      '#############', '#.....G.....#', '#.###...###.#', '#.#p......#.#', '#.#.#####.#.#',
      '#...........#', '###.##.##.###', '#...#...#...#', '#.o.#.o.#.o.#', '#...........#',
      '#.o.#.o.#.o.#', '#...#...#...#', '###.##.##.###', '#...........#', '#.##.o.o.##.#',
      '#.....S.....#', '#############'],
    guards: [{ path: [[1, 5], [11, 5]] }, { path: [[11, 9], [1, 9]] }] },
  { name: 'きしむ床', hint: 'ひび割れた床は、歩くだけで音が鳴る',
    map: [
      '#############', '#G..#....p..#', '#...#.oo.##.#', '#.#...oo.#..#', '#.####.###.##',
      '#..~...~~...#', '##.###.####.#', '#....#.#....#', '#.oo.~.~.oo.#', '#.oo.#.#.oo.#',
      '#....#.#....#', '####.#.#.####', '#..~.....~..#', '#.##.###.##.#', '#.#...S...#.#',
      '#.....o.....#', '#############'],
    guards: [{ path: [[1, 5], [11, 5]] },
      { path: [[1, 7], [4, 7], [4, 10], [1, 10]], loop: true },
      { path: [[11, 10], [8, 10], [8, 7], [11, 7]], loop: true }] },
  { name: 'みはり', hint: '壁をトントンして、もやを別の場所へ呼びよせよう',
    map: [
      '#############', '#.....#..G..#', '#.ooo.#.....#', '#.......###.#', '#.ooo.#.#p..#',
      '#.....#.#.o.#', '###.###.###.#', '#...........#', '#.o.o.#.o.o.#', '#.....#.....#',
      '#.o.o...o.o.#', '#.....#.....#', '#.###.#.###.#', '#.#.......#.#', '#...o.S.o...#',
      '#############'],
    guards: [{ path: [[6, 10]], dirs: [0, 1, 2, 3] }, { path: [[1, 7], [11, 7]] },
      { path: [[7, 1], [11, 1], [11, 7], [7, 7]], loop: true }] },
  { name: 'さいごの寝室', hint: 'あと少し。ふとんはすぐそこ',
    map: [
      '###############', '#......G......#', '#.####...####.#', '#.#..#...#..#.#', '#.#..~...~..#.#',
      '#.#.###.###.#.#', '#.............#', '##.###.#.###.##', '#..#...#...#..#', '#.o#.o.#.o.#o.#',
      '#......~......#', '#.o#.o.#.o.#o.#', '#..#...#...#..#', '##.##.###.##.##', '#......p......#',
      '#.oo.oo.oo.oo.#', '#.............#', '#.####~#~####.#', '#.#.........#.#', '#...o..S..o...#',
      '###############'],
    guards: [{ path: [[1, 14], [13, 14], [13, 16], [1, 16]], loop: true },
      { path: [[1, 10], [13, 10]] },
      { path: [[13, 6], [1, 6], [1, 1], [13, 1]], loop: true, speed: 1.7 },
      { path: [[7, 3]], dirs: [1, 2, 3, 0] }] },
];

const SPEED = { walk: 2.3, run: 3.9, blanket: 1, patrol: 1.25, search: 1.9, chase: 3.4 };
const RANGE = 4.6, HALF_FOV = 0.55, R = 0.28;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

class Sim {
  constructor(i) {
    const L = this.level = LEVELS[i];
    this.map = L.map; this.w = L.map[0].length; this.h = L.map.length;
    this.time = 0; this.result = null; this.pillow = false; this.pillowAt = null;
    this.rings = []; this.events = []; this.alerts = 0; this.stepT = 0; this.knockT = 0;
    L.map.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === 'S') this.p = { x: x + .5, y: y + .5, a: -Math.PI / 2, blanket: false, moving: false, run: false };
      if (c === 'G') this.goal = { x: x + .5, y: y + .5 };
      if (c === 'p') this.pillowAt = { x: x + .5, y: y + .5 };
    }));
    this.guards = L.guards.map(g => {
      const n = g.path[1] || g.path[0];
      return { def: g, x: g.path[0][0] + .5, y: g.path[0][1] + .5, speed: g.speed || SPEED.patrol,
        a: g.dirs ? g.dirs[0] * Math.PI / 2 : Math.atan2(n[1] - g.path[0][1], n[0] - g.path[0][0]),
        state: 'patrol', wp: g.dirs ? 0 : 1, step: 1, wait: 0, dir: 0, meter: 0, sees: false, lost: 0, target: null };
    });
  }
  solid(x, y) { const c = (this.map[Math.floor(y)] || '')[Math.floor(x)]; return !c || c === '#' || c === 'o'; }
  // 視線:壁までの距離(最大 max)
  ray(x, y, a, max) {
    const dx = Math.cos(a), dy = Math.sin(a);
    let mx = Math.floor(x), my = Math.floor(y);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    const ix = Math.abs(1 / dx), iy = Math.abs(1 / dy);
    let tx = (dx > 0 ? mx + 1 - x : x - mx) * ix, ty = (dy > 0 ? my + 1 - y : y - my) * iy;
    for (;;) {
      let t;
      if (tx < ty) { t = tx; tx += ix; mx += sx; } else { t = ty; ty += iy; my += sy; }
      if (t >= max) return max;
      if (this.solid(mx, my)) return t;
    }
  }
  inView(g, x, y, range = RANGE) {
    const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    if (d > range || (d > 0.95 && Math.abs(angDiff(a, g.a)) > HALF_FOV)) return false;
    return d < 0.01 || this.ray(g.x, g.y, a, d) >= d - 1e-6;
  }
  // 次に向かうタイル(幅優先探索)
  next(fx, fy, tx, ty) {
    fx = Math.floor(fx); fy = Math.floor(fy); tx = Math.floor(tx); ty = Math.floor(ty);
    if (this.solid(tx, ty)) return null;
    if (fx === tx && fy === ty) return [tx, ty];
    const seen = new Uint8Array(this.w * this.h), q = [[tx, ty]]; seen[ty * this.w + tx] = 1;
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X === fx && Y === fy) return [x, y];
        if (!this.solid(X, Y) && !seen[Y * this.w + X]) { seen[Y * this.w + X] = 1; q.push([X, Y]); }
      }
    }
    return null;
  }
  noise(x, y, r, from) {
    this.rings.push({ x, y, r, t: 0 });
    for (const g of this.guards) {
      if (g === from || g.state === 'chase' || Math.hypot(g.x - x, g.y - y) > r) continue;
      if (g.state === 'patrol') this.events.push('hear');
      g.state = 'search'; g.target = { x, y }; g.lost = 3; g.wait = .45;
    }
  }
  knock() {
    if (this.knockT > 0 || this.result) return false;
    this.knockT = 1.2; this.events.push('knock'); this.noise(this.p.x, this.p.y, 5.5); return true;
  }
  turn(g, a, rate, dt) { const d = angDiff(a, g.a); g.a += Math.sign(d) * Math.min(Math.abs(d), rate * dt); return Math.abs(d); }
  // 目標へ進む。着いたら true
  go(g, x, y, speed, dt) {
    const straight = (Math.abs(g.x - x) < .02 || Math.abs(g.y - y) < .02) || Math.hypot(g.x - x, g.y - y) < 1;
    let tx = x, ty = y;
    const D = Math.hypot(x - g.x, y - g.y);
    if (!(straight && this.ray(g.x, g.y, Math.atan2(y - g.y, x - g.x), D) >= D - 1e-6)) {
      const fx = Math.floor(g.x), fy = Math.floor(g.y);
      if (!g.node || g.node.k !== [fx, fy, Math.floor(x), Math.floor(y)].join()) {
        const n = this.next(g.x, g.y, x, y); if (!n) return true;
        g.node = { x: n[0] + .5, y: n[1] + .5, k: [fx, fy, Math.floor(x), Math.floor(y)].join() };
      }
      tx = g.node.x; ty = g.node.y;
    } else g.node = null;
    const d = Math.hypot(tx - g.x, ty - g.y);
    if (d < .03) { if (Math.hypot(x - g.x, y - g.y) < .05) return true; g.node = null; return false; }
    const off = this.turn(g, Math.atan2(ty - g.y, tx - g.x), g.state === 'chase' ? 12 : 4.5, dt);
    if (off > .7 && g.state !== 'chase') return false;
    const s = Math.min(d, speed * dt); g.x += (tx - g.x) / d * s; g.y += (ty - g.y) / d * s;
    return false;
  }
  updateGuard(g, dt) {
    const p = this.p, hidden = p.blanket && !p.moving;
    // かぶる瞬間を見ていた追跡中のもやは、だまされない
    const fooled = hidden && !(g.state === 'chase' && g.sees);
    g.sees = !fooled && this.inView(g, p.x, p.y, g.state === 'chase' ? RANGE * 1.5 : p.blanket ? RANGE * .5 : RANGE);
    const d = Math.hypot(p.x - g.x, p.y - g.y);
    if (d < .55) { this.result = 'caught'; this.events.push('caught'); return; }
    if (g.state === 'chase') {
      if (g.sees) { g.lost = 2.5; g.target = { x: p.x, y: p.y }; }
      else if ((g.lost -= dt) <= 0) { g.state = 'search'; g.lost = 3; g.wait = 0; g.meter = .3; return; }
      this.go(g, g.target.x, g.target.y, SPEED.chase, dt); return;
    }
    if (g.sees) {
      g.meter += dt * (d < 1.6 ? 6 : d < 3 ? 2.8 : 1.7) * (g.state === 'search' ? 1.4 : 1);
      if (g.meter >= 1) {
        g.meter = 1; g.state = 'chase'; g.lost = 2.5; g.target = { x: p.x, y: p.y };
        this.alerts++; this.events.push('alert'); this.noise(g.x, g.y, 5, g); return;
      }
      if (g.meter > .25) { this.turn(g, Math.atan2(p.y - g.y, p.x - g.x), 3, dt); return; }
    } else g.meter = Math.max(0, g.meter - dt * .5);
    if (g.state === 'search') {
      if (g.wait > 0) { g.wait -= dt; this.turn(g, Math.atan2(g.target.y - g.y, g.target.x - g.x), 5, dt); return; }
      if (this.go(g, g.target.x, g.target.y, SPEED.search, dt)) {
        g.a += Math.sin(g.lost * 3) * 2.4 * dt;
        if ((g.lost -= dt) <= 0) { g.state = 'patrol'; g.node = null; }
      }
      return;
    }
    const path = g.def.path, t = path[g.wp];
    if (!this.go(g, t[0] + .5, t[1] + .5, g.speed, dt)) return;
    g.x = t[0] + .5; g.y = t[1] + .5; g.wait += dt;
    if (g.def.dirs) {
      this.turn(g, g.def.dirs[g.dir] * Math.PI / 2, 2.2, dt);
      if (g.wait > 2.3) { g.wait = 0; g.dir = (g.dir + 1) % g.def.dirs.length; }
    } else if (g.wait > .5) {
      g.wait = 0;
      if (g.def.loop) g.wp = (g.wp + 1) % path.length;
      else { if (!path[g.wp + g.step]) g.step *= -1; g.wp += g.step; }
    }
  }
  // input: {x, y, run}
  update(dt, input) {
    if (this.result) return;
    this.time += dt; this.knockT -= dt;
    const p = this.p, m = Math.hypot(input.x, input.y);
    p.moving = m > .15; p.run = p.moving && input.run && !p.blanket;
    if (p.moving) {
      const s = (p.blanket ? SPEED.blanket : p.run ? SPEED.run : SPEED.walk) * Math.min(1, Math.max(.5, m)) * dt;
      const dx = input.x / m * s, dy = input.y / m * s;
      p.a = Math.atan2(dy, dx);
      const free = (x, y) => ![[-R, -R], [R, -R], [-R, R], [R, R]].some(([a, b]) => this.solid(x + a, y + b));
      if (free(p.x + dx, p.y)) p.x += dx;
      else if (Math.abs(dx) > Math.abs(dy) * 2) this.slip(p, 'y', s, free, dx, 0);
      if (free(p.x, p.y + dy)) p.y += dy;
      else if (Math.abs(dy) > Math.abs(dx) * 2) this.slip(p, 'x', s, free, 0, dy);
      const creaky = this.map[Math.floor(p.y)][Math.floor(p.x)] === '~';
      if ((this.stepT -= dt * (p.run ? 1.6 : 1)) <= 0) {
        this.stepT = .5; this.events.push(creaky ? 'creak' : p.run ? 'run' : 'step');
        if (creaky) this.noise(p.x, p.y, 3.6); else if (p.run) this.noise(p.x, p.y, 3);
      }
    }
    for (const g of this.guards) { this.updateGuard(g, dt); if (this.result) return; }
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < .7);
    const near = o => o && Math.hypot(o.x - p.x, o.y - p.y) < .6;
    if (!this.pillow && near(this.pillowAt)) { this.pillow = true; this.events.push('pillow'); }
    if (near(this.goal)) { this.result = 'clear'; this.events.push('clear'); }
  }
  // 角にひっかかったら、通路の中央へ寄せる
  slip(p, axis, s, free, dx, dy) {
    const c = Math.floor(p[axis]) + .5, d = c - p[axis];
    const ok = axis === 'y' ? free(p.x + dx, c) : free(c, p.y + dy);
    if (ok) p[axis] += Math.sign(d) * Math.min(Math.abs(d), s);
  }
}
if (typeof module !== 'undefined') module.exports = { LEVELS, Sim, SPEED, RANGE };

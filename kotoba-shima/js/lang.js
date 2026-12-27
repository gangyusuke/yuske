// ぽこ語ジェネレーター：島コード（シード）から、単語の「音」だけを毎回作る。
// 意味・文法は固定。仕様書 4.1 を参照。
(function (global) {
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  // かわいく聞こえる音節セット
  const SYL = ['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ', 'ま', 'み', 'む', 'め', 'も',
    'な', 'に', 'ぬ', 'の', 'ら', 'り', 'ろ', 'ふ', 'ほ', 'ぴゅ', 'みゅ', 'にゅ', 'ぷぅ', 'ぽん', 'みん'];
  const VERB_END = ['る', 'ぬ', 'りゅ'];
  const SUFFIX = ['ぴ', 'む', 'ふ', 'ぽ', 'に', 'りゅ', 'みゅ', 'ぺ', 'ぱ', 'の'];

  // 実在する日本語・まぎらわしい言葉（完全一致で除外）
  const NG = new Set(['まま', 'ぱぱ', 'もも', 'なに', 'みみ', 'のむ', 'ふむ', 'まめ', 'なみ', 'ぬの', 'もり',
    'まり', 'のり', 'ほね', 'むね', 'ぷり', 'ふぬ', 'まる', 'ぬる', 'なる', 'のる', 'ふる', 'ほる', 'もる',
    'みる', 'にる', 'へる', 'める', 'ぺろ', 'ぽろ', 'ほろ', 'のろ', 'もろ', 'ぴぴ', 'ぷぷ', 'むむ', 'にに',
    'ふふ', 'ほほ', 'ままま', 'なな', 'ぬぬ', 'のの', 'りり', 'らら', 'みな', 'まな', 'にら', 'ほら',
    'ぽん', 'ぴん', 'みん', 'ぱん', 'まん', 'ふん', 'ぷん']);

  function hashStr(s) {
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomCode() {
    let s = '';
    for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return s;
  }

  function normalizeCode(c) {
    if (!c) return null;
    const s = String(c).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length !== 6) return null;
    for (const ch of s) if (!CODE_CHARS.includes(ch)) return null;
    return s;
  }

  // 同じ長さで1音節しか違わない（または同一）ならまぎらわしい
  function tooSimilar(a, b) {
    if (a.join('') === b.join('')) return true;
    if (a.length !== b.length || a.length < 2) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    return diff <= 1;
  }

  // shape: 品詞ごとの傾向（手がかりにはなるが、答えにはならない程度）
  function makeWord(rand, shape) {
    const pick = (arr) => arr[Math.floor(rand() * arr.length)];
    switch (shape) {
      case 'greet': return [pick(SYL), pick(SYL), pick(SYL)];
      case 'func': return [pick(SYL)];
      case 'suffix': return [pick(SUFFIX)]; // 語尾（感情）
      case 'verb': return [pick(SYL), pick(VERB_END)];
      default: return [pick(SYL), pick(SYL)]; // noun / adj
    }
  }

  // meanings: [{id, shape}] → { id: 'ぱむに', ... }
  function generate(code, meanings) {
    const rand = mulberry32(hashStr('pokogo:' + code));
    const made = [];
    const dict = { _syl: {} };
    for (const m of meanings) {
      let w;
      for (let tries = 0; tries < 500; tries++) {
        const cand = makeWord(rand, m.shape);
        const str = cand.join('');
        if (NG.has(str)) continue;
        if (cand.some((x, i) => i > 0 && x === cand[i - 1])) continue; // 繰り返し（強調）と紛れないように
        // 動詞どうしは語尾がそろう（品詞の手がかり）ので、頭の音がちがえばよい
        if (made.some((x, k) => (m.shape === 'verb' && meanings[k].shape === 'verb' ? x[0] === cand[0] : tooSimilar(x, cand)))) continue;
        w = cand; break;
      }
      if (!w) throw new Error('ぽこ語を作れませんでした: ' + m.id);
      made.push(w);
      dict[m.id] = w.join('');
      dict._syl[m.id] = w;
    }
    return dict;
  }

  global.Pokogo = { generate, randomCode, normalizeCode, hashStr };
})(window);

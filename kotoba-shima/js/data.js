// ゲームデータ：意味（絵カード）、キャラ、場面。
// 意味と文法は固定で、音だけを lang.js が島コードから生成する。
(function (global) {
  // 実際にぽこ語の単語になる意味
  const MEANINGS = [
    { id: 'hello', shape: 'greet' },
    { id: 'me', shape: 'func' },
    { id: 'you', shape: 'func' },
    { id: 'apple', shape: 'noun' },
    { id: 'food', shape: 'noun' },
    { id: 'eat', shape: 'verb' },
    { id: 'like', shape: 'adj' },
    { id: 'sun', shape: 'noun' },
    { id: 'song', shape: 'noun' },
    { id: 'sing', shape: 'verb' },
  ];

  // 手帳で選ぶ絵カード（ダミーを含む）
  const CARDS = [
    { id: 'hello', icon: '👋', label: 'あいさつ' },
    { id: 'me', icon: '🙋', label: 'わたし' },
    { id: 'you', icon: '🫵', label: 'あなた' },
    { id: 'apple', icon: '🍎', label: 'りんご' },
    { id: 'food', icon: '🍙', label: 'たべもの' },
    { id: 'eat', icon: '😋', label: 'たべる' },
    { id: 'like', icon: '💗', label: 'すき' },
    { id: 'sun', icon: '☀️', label: 'おひさま' },
    { id: 'song', icon: '🎵', label: 'うた' },
    { id: 'sing', icon: '🎤', label: 'うたう' },
    { id: 'water', icon: '💧', label: 'みず' },
    { id: 'sleep', icon: '😴', label: 'ねる' },
    { id: 'moon', icon: '🌙', label: 'つき' },
    { id: 'play', icon: '⚽', label: 'あそぶ' },
    { id: 'friend', icon: '🤝', label: 'ともだち' },
    { id: 'flower', icon: '🌸', label: 'はな' },
    { id: 'bye', icon: '🌅', label: 'さようなら' },
    { id: 'give', icon: '🎁', label: 'あげる' },
  ];

  const CHARS = {
    shiromochi: { name: 'しろもち', img: 'assets/shiromochi.png', voice: 520, height: 46 },
    piyo: { name: 'ぴよ', img: 'assets/piyo.png', voice: 780, height: 40 },
  };

  // 単語の書き方：'apple' = ぽこ語の単語、{ t: 't1' } = プレイヤーが教えた言葉
  // emo: neutral / happy / love / surprised / curious / sing
  const SCENES = [
    {
      id: 's1',
      char: 'shiromochi',
      intro: [
        '……波の音。',
        '気がつくと、知らない島の浜辺にいた。',
        'なにか白くて、ふわふわしたものが近づいてくる。',
      ],
      keys: ['hello', 'me', 'you', 'apple', 'food', 'eat'],
      lines: [
        { w: ['hello'], emo: 'surprised', gesture: 'あなたを見つけて、手をふっている' },
        { w: ['hello', 'you'], emo: 'happy', gesture: 'あなたを指さしている' },
        { w: ['me', 'apple', 'eat'], emo: 'happy', bubble: '🍎', gesture: '自分を指さしてから、りんごをかじった' },
        { w: ['apple', 'food'], emo: 'curious', bubble: '🍎 → 🍙🍞🍰', gesture: 'りんごを見せたあと、いろんな食べ物を思いうかべている' },
        { w: ['you', 'food', 'eat'], q: true, emo: 'curious', bubble: '🍞', gesture: 'あなたにパンを差し出している' },
        { w: ['me', 'food', 'eat'], emo: 'love', bubble: '🍰', gesture: '自分の胸に手をあてて、ケーキを思いうかべ、うっとりしている' },
        { w: ['you', 'apple'], q: true, emo: 'curious', bubble: '🍎', gesture: 'あなたに、りんごを差し出している' },
      ],
      teach: {
        ask: { w: ['you', 'like', 'food'], q: true, emo: 'curious', bubble: '🍙❓', gesture: '首をかしげて、なにか聞いている' },
        hint: 'しろもちは、あなたの「すきな食べ物」を知りたいみたい。教えてあげよう。',
        placeholder: 'すきな食べ物',
        store: 't1',
        reply: { w: [{ t: 't1' }, { t: 't1' }], emo: 'happy', gesture: '何度もくり返して、覚えようとしている' },
      },
    },
    {
      id: 's2',
      char: 'piyo',
      intro: [
        'しろもちに手をひかれて、丘の上へ。',
        '黄色い子が、ひなたぼっこをしている。',
      ],
      keys: ['like', 'sun', 'song', 'sing'],
      lines: [
        { w: ['hello'], emo: 'happy', gesture: 'ぴょんと跳ねて、あいさつ' },
        { w: ['sun', 'like'], emo: 'happy', bubble: '☀️', gesture: 'おひさまを見上げて、にこにこしている' },
        { w: ['me', 'song', 'like'], emo: 'happy', bubble: '🎵', gesture: '体をゆらして、ごきげん' },
        { w: ['me', 'song', 'sing'], emo: 'sing', bubble: '🎵🎵', gesture: '歌いはじめた' },
        { w: ['me', 'sun', 'like', 'like'], emo: 'love', bubble: '☀️', gesture: 'おひさまに向かって、ぴょんぴょん！ さっきより、ずっとうれしそう' },
        { w: ['you', 'song', 'sing'], q: true, emo: 'curious', bubble: '🎵', gesture: 'あなたにも歌ってほしそう' },
        { w: ['me', 'apple', 'like', 'like'], emo: 'love', bubble: '🍎', gesture: 'りんごにほおずりしている' },
        { w: [{ t: 't1' }, 'like', 'like'], emo: 'love', gesture: 'しろもちから、あなたのすきな食べ物を聞いたらしい' },
      ],
      teach: {
        ask: { w: ['you', 'like', 'like'], q: true, emo: 'curious', bubble: '❓', gesture: '目をきらきらさせて、あなたを見つめている' },
        hint: 'ぴよは、あなたの「だいすきなもの」を知りたいみたい。教えてあげよう。',
        placeholder: 'だいすきなもの',
        store: 't2',
        reply: { w: [{ t: 't2' }, 'like', 'like'], emo: 'love', gesture: 'うれしくて、くるくる回っている' },
      },
    },
  ];

  const FINALE = {
    intro: [
      '夕方。',
      'しろもちとぴよが、浜辺でお祭りをひらいてくれた。',
    ],
    lines: [
      { char: 'shiromochi', w: ['me', { t: 't1' }, 'eat'], emo: 'happy', gesture: 'あなたに教わった食べ物を、まねして食べている' },
      { char: 'piyo', w: ['me', { t: 't2' }, 'like', 'like'], emo: 'love', gesture: 'あなたのだいすきなものを、もうだいすきになったみたい' },
      { char: 'shiromochi', w: ['you', 'me', 'like'], q: true, emo: 'curious', gesture: 'もじもじしながら、あなたを見ている' },
    ],
    prompt: 'ふたりに、ぽこ語で気持ちを伝えよう。（伝えたいこと：「だいすき！」）',
  };

  global.GameData = { MEANINGS, CARDS, CHARS, SCENES, FINALE, CONFIRM_LINES: 2 };
})(window);

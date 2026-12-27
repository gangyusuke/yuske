// ゲームデータ：意味（絵カード）、キャラ、場面。
// 意味と文法は固定で、音だけを lang.js が島コードから生成する。
// ※ MEANINGS の順番を変えると、同じ島コードでも音が変わる。新しい意味は末尾に足すこと。
(function (global) {
  const MEANINGS = [
    // しろもち・ぴよ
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
    // ぷく
    { id: 'seed', shape: 'noun' },
    { id: 'give', shape: 'verb' },
    { id: 'happy', shape: 'suffix' },
    { id: 'angry', shape: 'suffix' },
    // ごろり
    { id: 'sleep', shape: 'verb' },
    { id: 'sleepy', shape: 'suffix' },
    { id: 'moon', shape: 'noun' },
    { id: 'water', shape: 'noun' },
    // はーと
    { id: 'neg', shape: 'func' },
    { id: 'flower', shape: 'noun' },
    { id: 'friend', shape: 'noun' },
    // よる
    { id: 'star', shape: 'noun' },
    { id: 'see', shape: 'verb' },
    { id: 'bye', shape: 'greet' },
    // たぬまる
    { id: 'lie', shape: 'noun' },
    { id: 'play', shape: 'verb' },
  ];
  const SUFFIXES = new Set(MEANINGS.filter((m) => m.shape === 'suffix').map((m) => m.id));

  // 手帳で選ぶ絵カード（ダミーを含む）
  const CARDS = [
    { id: 'hello', icon: '👋', label: 'あいさつ' },
    { id: 'bye', icon: '🌅', label: 'さようなら' },
    { id: 'me', icon: '🙋', label: 'わたし' },
    { id: 'you', icon: '🫵', label: 'あなた' },
    { id: 'friend', icon: '🤝', label: 'ともだち' },
    { id: 'apple', icon: '🍎', label: 'りんご' },
    { id: 'food', icon: '🍙', label: 'たべもの' },
    { id: 'seed', icon: '🌰', label: 'たね' },
    { id: 'water', icon: '💧', label: 'みず' },
    { id: 'flower', icon: '🌸', label: 'はな' },
    { id: 'sun', icon: '☀️', label: 'おひさま' },
    { id: 'moon', icon: '🌙', label: 'つき' },
    { id: 'star', icon: '⭐', label: 'ほし' },
    { id: 'song', icon: '🎵', label: 'うた' },
    { id: 'lie', icon: '🤥', label: 'うそ' },
    { id: 'home', icon: '🏠', label: 'いえ' },
    { id: 'rain', icon: '☔', label: 'あめ' },
    { id: 'eat', icon: '😋', label: 'たべる' },
    { id: 'sing', icon: '🎤', label: 'うたう' },
    { id: 'give', icon: '🎁', label: 'あげる' },
    { id: 'sleep', icon: '🛌', label: 'ねる' },
    { id: 'see', icon: '👀', label: 'みる' },
    { id: 'play', icon: '⚽', label: 'あそぶ' },
    { id: 'run', icon: '🏃', label: 'はしる' },
    { id: 'like', icon: '💗', label: 'すき' },
    { id: 'big', icon: '🐘', label: 'おおきい' },
    { id: 'neg', icon: '🙅', label: '〜ない（打ち消し）' },
    { id: 'happy', icon: '😊', label: '〜（うれしい気持ち）' },
    { id: 'angry', icon: '😠', label: '〜（おこってる気持ち）' },
    { id: 'sleepy', icon: '😪', label: '〜（ねむい気持ち）' },
    { id: 'sad', icon: '😢', label: '〜（かなしい気持ち）' },
  ];

  // height：ひとりで出るときの大きさ（ステージに対する％）／fh：フィナーレで全員そろうときの大きさ
  const CHARS = {
    shiromochi: { name: 'しろもち', img: 'assets/shiromochi.png', voice: 520, height: 46, fh: 24 },
    piyo: { name: 'ぴよ', img: 'assets/piyo.png', voice: 780, height: 40, fh: 20 },
    puku: { name: 'ぷく', img: 'assets/puku.png', voice: 600, height: 32, fh: 15 },
    gorori: { name: 'ごろり', img: 'assets/gorori.png', voice: 300, height: 26, fh: 11 },
    heart: { name: 'はーと', img: 'assets/heart.png', voice: 690, height: 46, fh: 24 },
    yoru: { name: 'よる', img: 'assets/yoru.png', voice: 420, height: 42, fh: 21 },
    tanumaru: { name: 'たぬまる', img: 'assets/tanumaru.png', voice: 560, height: 42, fh: 21 },
  };

  // 単語の書き方：
  //   'apple'      … ぽこ語の単語（感情の語尾 happy / angry / sleepy は前の単語にくっついて表示）
  //   { t: 't1' }  … プレイヤーが教えた言葉
  //   { d: 'me' }  … ごろりの「音が抜けた」単語。どの単語か聞き取ると、手がかりになる
  // emo: neutral / happy / love / surprised / curious / sing / angry / sleepy / shy / sad
  // 文法：主語 → 目的語 → 動詞。打ち消しは動詞の前。2回くり返すと強調。よるだけ逆順でしゃべる。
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
        ask: { w: ['you', 'food', 'like'], q: true, emo: 'curious', bubble: '🍙❓', gesture: '首をかしげて、なにか聞いている' },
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
    {
      id: 's3',
      char: 'puku',
      intro: [
        'ぴよのあとについて、森のほうへ。',
        '木の根もとで、だれかがプンプンしている。',
      ],
      keys: ['seed', 'give', 'angry', 'happy'],
      hintText: '💡 ことばのおしりに、小さな音がくっついている…？',
      lines: [
        { w: ['hello', 'angry'], emo: 'angry', gesture: 'ほっぺをふくらませて、ぷいっとそっぽを向いた' },
        { w: ['me', 'seed', 'like', 'happy'], emo: 'happy', bubble: '🌰', gesture: 'ほっぺからたねを出して見せ、ちょっとにっこり' },
        { w: ['you', 'seed', 'eat', 'angry'], q: true, emo: 'angry', bubble: '🌰', gesture: 'たねを背中にかくして、あなたをにらんでいる' },
        { w: ['me', 'seed', 'eat', 'happy'], emo: 'happy', bubble: '🌰', gesture: 'たねをかじって、しっぽをふっている' },
        { w: ['sun', 'angry'], emo: 'angry', bubble: '☀️', gesture: 'まぶしそうに、おひさまをにらんでいる' },
        { w: ['you', 'me', 'seed', 'give'], q: true, emo: 'curious', bubble: '🌰', gesture: '両手を出して、たねをねだっている' },
        { w: ['song', 'angry'], emo: 'angry', bubble: '🎵', gesture: '遠くから聞こえるぴよの歌に、耳をふさいだ' },
        { w: ['me', 'you', 'apple', 'give', 'happy'], emo: 'happy', bubble: '🍎', gesture: 'もじもじしながら、あなたにりんごを1こくれた' },
      ],
      teach: {
        ask: { w: ['you', 'seed', 'like', 'happy'], q: true, emo: 'curious', bubble: '🌰💎❓', gesture: 'ほっぺをぽんとたたいて、あなたに何か聞いている' },
        hint: 'ぷくは、あなたの「たからもの」を知りたいみたい。教えてあげよう。',
        placeholder: 'たからもの',
        store: 't3',
        reply: { w: [{ t: 't3' }, 'like', 'happy'], emo: 'happy', gesture: 'ほっぺにしまうふりをして、ごきげんになった' },
      },
    },
    {
      id: 's4',
      char: 'gorori',
      intro: [
        '日がしずんで、入り江の浜へ。',
        '青くて大きな子が、ごろんと寝そべっている。',
      ],
      keys: ['sleep', 'sleepy', 'moon', 'water'],
      needDrops: 2,
      hintText: '💡 ねむそうで、声がとぎれとぎれ。「…」の単語をタップして、どの言葉か聞きとってみよう。',
      lines: [
        { w: [{ d: 'hello' }, 'sleepy'], emo: 'sleepy', gesture: '寝ころんだまま、目だけでこっちを見た' },
        { w: ['me', 'sleep', 'sleepy'], emo: 'sleepy', bubble: '💤', gesture: '大きなあくびをした' },
        { w: ['moon', 'like'], emo: 'sleepy', bubble: '🌙', gesture: 'のぼってきた月を、ぼんやり見上げている' },
        { w: ['me', 'water', 'like', 'happy'], emo: 'happy', bubble: '💧', gesture: 'しっぽで、ぱしゃっと水をはねた' },
        { w: ['you', 'sleep', 'sleepy'], q: true, emo: 'sleepy', bubble: '💤', gesture: 'となりの砂を、ぽんぽんとたたいた' },
        { w: ['moon', 'water', 'sleep'], emo: 'sleepy', bubble: '🌙💧', gesture: '水にぷかぷか浮かんで、月を見ながら目をとじた' },
        { w: [{ d: 'me' }, { d: 'apple' }, { d: 'eat' }, 'sleepy'], emo: 'sleepy', bubble: '🍎', gesture: 'ねぼけながら、りんごをかじっている' },
        { w: [{ d: 'you' }, { d: 'like' }, { d: 'like' }], emo: 'love', bubble: '💗', gesture: 'うとうとしながら、あなたにすり寄ってきた' },
      ],
      teach: {
        ask: { w: ['you', 'water', 'like'], q: true, emo: 'curious', bubble: '🥤❓', gesture: '水をすくって、あなたに差し出しながら首をかしげた' },
        hint: 'ごろりは、あなたの「すきな飲み物」を知りたいみたい。教えてあげよう。',
        placeholder: 'すきな飲み物',
        store: 't4',
        reply: { w: [{ t: 't4' }, 'like', 'sleepy'], emo: 'sleepy', gesture: '飲むまねをして、そのまますやすや寝てしまった' },
      },
    },
    {
      id: 's5',
      char: 'heart',
      intro: [
        '夜が明けた。花ばたけを歩いていると、',
        'ピンクの耳が、花のかげからのぞいている。',
      ],
      keys: ['neg', 'flower', 'friend'],
      hintText: '💡 はずかしがりやで、少ししかしゃべらない。話しかけるうちに、だんだん長くしゃべってくれるかも。',
      lines: [
        { w: ['hello'], emo: 'shy', gesture: '花のかげから、ちらっと顔を出した' },
        { w: ['flower'], emo: 'shy', bubble: '🌸', gesture: '花を一輪、そっと見せてくれた' },
        { w: ['me', 'flower', 'like'], emo: 'shy', bubble: '🌸', gesture: '花をだきしめて、ほっぺが赤くなった' },
        { w: ['me', 'sun', 'neg', 'like'], emo: 'sad', bubble: '☀️', gesture: 'まぶしそうに、日かげにかくれた' },
        { w: ['me', 'song', 'neg', 'sing'], emo: 'shy', bubble: '🎵', gesture: '歌ってとたのまれたみたいに、首をぶんぶん横にふった' },
        { w: ['you', 'friend'], q: true, emo: 'shy', bubble: '🤝', gesture: 'もじもじしながら、手を差し出した' },
        { w: ['me', 'friend', 'flower', 'give'], emo: 'happy', bubble: '🤝🌸', gesture: 'ともだちに花をわたすところを、身ぶりでやってみせた' },
        { w: ['flower', 'neg', 'eat'], emo: 'curious', bubble: '🌸🚫', gesture: '花を食べるふりをしてから、首を横にふった' },
      ],
      teach: {
        ask: { w: ['you', 'neg', 'like'], q: true, emo: 'shy', bubble: '❓🙅', gesture: '小さな声で、あなたに何か聞いている' },
        hint: 'はーとは、あなたの「にがてなもの」を知りたいみたい。教えてあげよう。',
        placeholder: 'にがてなもの',
        store: 't5',
        reply: { w: [{ t: 't5' }, 'neg', 'like'], emo: 'shy', gesture: 'いっしょに、いやいやと首をふってくれた' },
      },
    },
    {
      id: 's6',
      char: 'yoru',
      intro: [
        'その夜。岩の上に、月のしっぽの黒ねこがいた。',
        '昼間には、どこをさがしても見つからなかった子だ。',
      ],
      keys: ['star', 'see', 'bye'],
      hintText: '💡 知っている言葉なのに、なんだか意味がとりにくい…。ならび方をよく見てみよう。',
      // よるは、ほかの子と逆の順番でしゃべる（動詞 → 目的語 → 主語）
      lines: [
        { w: ['hello'], emo: 'neutral', gesture: 'ちらりとこっちを見て、すぐに目をそらした' },
        { w: ['see', 'moon', 'me'], emo: 'neutral', bubble: '🌙', gesture: '月をじっと見つめている' },
        { w: ['like', 'star', 'me'], emo: 'happy', bubble: '⭐', gesture: 'しっぽの月を、ゆらりとゆらした' },
        { w: ['see', 'star', 'you'], q: true, emo: 'curious', bubble: '⭐', gesture: 'あなたに、空を見るよう首でうながした' },
        { w: ['like', 'neg', 'song', 'me'], emo: 'neutral', bubble: '🎵', gesture: 'ぴよの歌が聞こえて、耳をぺたんとふせた' },
        { w: ['bye'], emo: 'neutral', gesture: 'くるりと背を向けて、どこかへ行ってしまいそう…' },
        { w: ['see', 'you', 'me'], emo: 'neutral', gesture: 'あなたを、じっと見つめている' },
        { w: ['like', 'neg', 'bye', 'me'], emo: 'sad', bubble: '🌅', gesture: '行きかけて、ふりかえった' },
      ],
      teach: {
        ask: { w: ['like', 'see', 'you'], q: true, emo: 'curious', bubble: '👀❓', gesture: '目を細めて、あなたに何か聞いている' },
        hint: 'よるは、あなたの「見るのがすきなもの」を知りたいみたい。教えてあげよう。',
        placeholder: '見るのがすきなもの',
        store: 't6',
        reply: { w: ['see', { t: 't6' }, 'me'], emo: 'happy', gesture: 'あなたの言葉をつぶやいて、空を見上げた' },
      },
    },
    {
      id: 's7',
      char: 'tanumaru',
      intro: [
        '朝。原っぱに出ると、',
        '緑の子が、ものすごいいきおいで走ってきた！',
      ],
      keys: ['lie', 'play'],
      judge: true,
      needCatch: 3,
      hintText: '💡 たぬまるは、ときどきウソをつくらしい。言っていることと、していることを見くらべよう。',
      lines: [
        { w: ['hello', 'me', 'friend'], truth: true, emo: 'happy', gesture: 'にかっと笑って、肩を組んできた' },
        { w: ['me', 'apple', 'neg', 'like'], truth: false, emo: 'happy', bubble: '🍎', gesture: 'りんごを両手に3つもかかえている' },
        { w: ['me', 'sleep', 'sleepy'], truth: false, emo: 'happy', gesture: '目をぱっちり開けて、ぴょんぴょん跳ねている' },
        { w: ['you', 'me', 'play'], q: true, truth: true, emo: 'curious', bubble: '⚽', gesture: 'ボールを持って、あなたをさそっている' },
        { w: ['me', 'song', 'sing', 'happy'], truth: false, emo: 'happy', bubble: '🎵', gesture: '口をぎゅっと閉じたまま、だまっている' },
        { w: ['me', 'play', 'like', 'like'], truth: true, emo: 'love', bubble: '⚽', gesture: 'ボールでくるくる遊んでいる' },
        { w: ['me', 'water', 'like'], truth: false, emo: 'happy', bubble: '💧', gesture: '水たまりを、ぴょんとよけた' },
      ],
      reactions: {
        caught: { w: ['lie', 'happy'], emo: 'happy', gesture: '「ばれたか！」という顔で、頭をかいている' },
        fooled: { w: ['me', 'play', 'like', 'happy'], emo: 'happy', gesture: 'しめしめ、という顔でにやにやしている…あやしい' },
        trusted: { w: ['you', 'friend', 'happy'], emo: 'happy', gesture: 'うれしそうに、うんうんとうなずいた' },
        accused: { w: ['neg', 'lie', 'angry'], emo: 'angry', gesture: '「ほんとだってば！」と、むくれている' },
      },
      teach: {
        ask: { w: ['you', 'play', 'like'], q: true, emo: 'curious', bubble: '⚽❓', gesture: 'ボールを放りなげて、あなたに何か聞いている' },
        hint: 'たぬまるは、あなたの「すきな遊び」を知りたいみたい。教えてあげよう。',
        placeholder: 'すきな遊び',
        store: 't7',
        reply: { w: ['me', { t: 't7' }, 'play', 'happy'], emo: 'happy', gesture: 'さっそく、まねして遊びはじめた' },
      },
    },
  ];

  const FINALE = {
    intro: [
      '夕方。',
      '浜辺に、島のみんながあつまってきた。',
      'あなたのために、お祭りをひらいてくれるらしい。',
    ],
    lines: [
      { char: 'shiromochi', w: ['me', { t: 't1' }, 'eat', 'happy'], emo: 'happy', gesture: 'あなたに教わった食べ物を、まねして食べている' },
      { char: 'piyo', w: ['me', { t: 't2' }, 'like', 'like'], emo: 'love', gesture: 'あなたのだいすきなものを、もうだいすきになったみたい' },
      { char: 'puku', w: ['me', { t: 't3' }, 'like', 'happy'], emo: 'happy', gesture: 'ほっぺをぱんぱんにして、ごきげん' },
      { char: 'gorori', w: [{ t: 't4' }, 'water', 'sleepy'], emo: 'sleepy', gesture: 'あなたのすきな飲み物の夢を見ているらしい' },
      { char: 'heart', w: ['me', { t: 't5' }, 'neg', 'like'], emo: 'shy', gesture: 'あなたとおそろいの「にがて」を、ちょっとうれしそうに言った' },
      { char: 'yoru', w: ['see', { t: 't6' }, 'me'], emo: 'happy', gesture: 'すこしだけ、しっぽをふった' },
      { char: 'tanumaru', w: ['me', { t: 't7' }, 'play', 'neg', 'like'], emo: 'happy', gesture: '口ではそう言いながら、いちばん楽しそうに遊んでいる' },
      { char: 'shiromochi', w: ['you', 'me', 'like'], q: true, emo: 'curious', gesture: 'みんなといっしょに、あなたをじっと見ている' },
    ],
    prompt: 'みんなに、ぽこ語で気持ちを伝えよう。（伝えたいこと：「みんな、だいすき！」）',
    replies: {
      best: { speaker: 'heart', line: { w: ['you', 'friend', 'like', 'like', 'happy'], emo: 'love', gesture: 'みんなと声をそろえて、あなたにとびついてきた！' } },
      great: { speaker: 'piyo', line: { w: ['you', 'like', 'like'], emo: 'love', gesture: 'みんなといっしょに、あなたにとびついてきた！' } },
      good: { speaker: 'shiromochi', line: { w: ['me', 'you', 'like', 'happy'], emo: 'happy', gesture: 'うれしそう。でも、もっと気持ちをこめられる気がする…' } },
      confused: { speaker: 'shiromochi', line: { w: [], emo: 'confused', gesture: 'みんなそろって、首をかしげている' } },
    },
  };

  global.GameData = { MEANINGS, SUFFIXES, CARDS, CHARS, SCENES, FINALE, CONFIRM_LINES: 2 };
})(window);

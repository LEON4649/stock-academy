/*
 * 保存のしくみ（学習の進み具合・履歴・仮想資金など）
 * ------------------------------------------------------------
 * データはサーバーではなく、見ている人のブラウザの中（localStorage）に保存されます。
 * 別のスマホやパソコンには引き継がれません。
 *
 * 保存するデータの形（今後の機能で使う場所もあらかじめ用意しています）：
 * {
 *   version: 1,
 *   createdAt: "作成日時",
 *   progress: { "3": { lecture: true, quiz: { score: 4, total: 5 }, practice: true, completedAt: "..." } },
 *   history:  [ { type: "lesson", lessonId: 3, at: "日時" }, ... ],   ← 学習履歴
 *   portfolio: { cash: 1000000, holdings: {}, trades: [], day: 0 },   ← 売買シミュレーション（day＝何日目か）
 *   analysis:  [],                                                     ← 企業分析練習の記録
 *   glossary:  { bookmarks: [] }                                       ← 用語辞典のお気に入り
 * }
 */
window.SA = window.SA || {};

SA.storage = (function () {
  const KEY = "stockAcademy";
  const VERSION = 1;
  const INITIAL_CASH = 1000000; // 仮想資金 100万円

  function createDefault() {
    return {
      version: VERSION,
      createdAt: new Date().toISOString(),
      progress: {},
      history: [],
      portfolio: { cash: INITIAL_CASH, holdings: {}, trades: [], day: 0 },
      analysis: [],
      glossary: { bookmarks: [] }
    };
  }

  let state = null;

  /* 判定用の小さな道具 */
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const isNumber = (v) => typeof v === "number" && Number.isFinite(v);

  /*
   * 保存データを点検して、欠けている項目・おかしな値を初期値で補う。
   * 古い版のデータや途中で壊れたデータでも、画面に「NaN円」などが出ないようにする。
   */
  function normalize(saved) {
    const base = createDefault();
    if (!isObject(saved)) return base;

    const p = isObject(saved.portfolio) ? saved.portfolio : {};
    const g = isObject(saved.glossary) ? saved.glossary : {};

    return Object.assign({}, saved, {
      version: VERSION,
      createdAt: typeof saved.createdAt === "string" ? saved.createdAt : base.createdAt,
      progress: isObject(saved.progress) ? saved.progress : base.progress,
      history: Array.isArray(saved.history) ? saved.history : base.history,
      portfolio: Object.assign({}, p, {
        cash: isNumber(p.cash) ? p.cash : base.portfolio.cash,
        holdings: isObject(p.holdings) ? p.holdings : base.portfolio.holdings,
        trades: Array.isArray(p.trades) ? p.trades : base.portfolio.trades,
        day: isNumber(p.day) && p.day >= 0 ? Math.floor(p.day) : 0
      }),
      analysis: Array.isArray(saved.analysis) ? saved.analysis : base.analysis,
      glossary: Object.assign({}, g, {
        bookmarks: Array.isArray(g.bookmarks) ? g.bookmarks : base.glossary.bookmarks
      })
    });
  }

  /* 保存されているデータを読み込む（なければ初期データを作る） */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        state = normalize(JSON.parse(raw));
        return state;
      }
    } catch (e) {
      console.warn("保存データを読み込めませんでした。初期状態で始めます。", e);
    }
    state = createDefault();
    return state;
  }

  /* 今のデータを保存する */
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      // プライベートブラウズなどで保存できない場合でも、アプリ自体は動かす
      console.warn("データを保存できませんでした。", e);
    }
  }

  function get() {
    return state || load();
  }

  /* データを変更して保存する。例：SA.storage.update(s => { s.portfolio.cash -= 1000; }) */
  function update(changeFn) {
    changeFn(get());
    save();
  }

  /* すべてのデータを消して最初からやり直す */
  function reset() {
    state = createDefault();
    save();
  }

  /* 完了した講義の数 */
  function completedCount() {
    const progress = get().progress;
    return Object.keys(progress).filter((id) => progress[id] && progress[id].completedAt).length;
  }

  return { load, get, save, update, reset, completedCount, INITIAL_CASH };
})();

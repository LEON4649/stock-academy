/*
 * 共通の小さな道具（どのページからも使う）
 */
window.SA = window.SA || {};

SA.utils = {
  /* 文字をHTMLとして安全に表示するための変換（< や > をそのまま表示する） */
  esc(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  /* 金額を「1,000,000円」の形にする */
  yen(amount) {
    // 万一、数字でない値が来ても「NaN円」と出さない
    if (typeof amount !== "number" || !Number.isFinite(amount)) return "—円";
    return Math.round(amount).toLocaleString("ja-JP") + "円";
  },

  /* 割合を「12.3%」の形にする */
  percent(ratio, digits = 0) {
    return (ratio * 100).toFixed(digits) + "%";
  },

  /* 章番号から章の情報を取り出す */
  chapter(id) {
    return SA.CHAPTERS.find((c) => c.id === id);
  },

  /* 講義番号から講義の情報を取り出す */
  lesson(id) {
    return SA.LESSONS.find((l) => l.id === id);
  }
};

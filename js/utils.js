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

  /* 日時を「2026/12/20 14:05」の形にする */
  dateTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "—";
    const two = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
  },

  /* 「**太字**」を<strong>にして表示する（それ以外の記号はそのまま安全に表示） */
  fmt(text) {
    return SA.utils.esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  },

  /* 入力された文字を数字にする（全角数字・カンマ・単位・全角マイナスにも対応）。数字でなければ null */
  parseNumber(v) {
    const n = Number(String(v).replace(/[,，円%％倍株\s]/g, "").replace(/[０-９．－]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/[−ー]/g, "-"));
    return Number.isFinite(n) && String(v).trim() !== "" ? n : null;
  },

  /* 検索用に文字をそろえる（全角・半角、大文字・小文字、カタカナ・ひらがなの違いをなくす） */
  searchKey(v) {
    return String(v).normalize("NFKC").toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
      .replace(/[\s・（）()「」、。]/g, "");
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

/*
 * ページ切り替えのしくみ（ルーター）
 * ------------------------------------------------------------
 * URLの「#」より後ろを見て、表示するページを決めます。
 *   例）#/            → ホーム
 *       #/lessons     → 講義一覧
 *       #/lessons/3   → 第3講
 * 「#」を使う方式は、GitHub Pages でもページが見つからない（404）エラーになりません。
 */
window.SA = window.SA || {};

SA.router = (function () {
  const routes = []; // { pattern: /正規表現/, page: "ページ名" }

  /* ページを登録する。path の ":id" の部分は数字として受け取れる */
  function add(path, page) {
    const pattern = new RegExp("^" + path.replace(/:id/g, "(\\d+)") + "/?$");
    routes.push({ pattern, page });
  }

  /* 今のURLに合うページを探す */
  function resolve() {
    const path = (location.hash || "#/").slice(1) || "/";
    for (const route of routes) {
      const match = path.match(route.pattern);
      if (match) {
        return { page: route.page, params: match.slice(1).map(Number), path };
      }
    }
    return { page: "notFound", params: [], path };
  }

  function start(onChange) {
    window.addEventListener("hashchange", () => onChange(resolve()));
    onChange(resolve());
  }

  return { add, start };
})();

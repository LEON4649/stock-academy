/*
 * アプリの起動と全体の動き
 * ------------------------------------------------------------
 * ・メニュー（ナビゲーション）の項目を決める
 * ・URLとページの対応表（ルート）を登録する
 * ・ページを切り替えて表示する
 */
window.SA = window.SA || {};

/* メニューの項目
 *   tab:     スマホの下タブに出すときの短い名前（なければ下タブに出さない）
 *   sidebar: PCの左メニューに出すか
 *   feature: ホームの「メニュー」に機能として並べるか
 */
SA.NAV = [
  { id: "home",      label: "ホーム",             tab: "ホーム", sidebar: true,  href: "#/",          icon: "home" },
  { id: "lessons",   label: "講義一覧",           tab: "講義",   sidebar: true,  href: "#/lessons",   icon: "book",   feature: true, desc: "全30講義を自由に閲覧" },
  { id: "trade",     label: "売買シミュレーション", tab: "売買",   sidebar: true,  href: "#/trade",     icon: "chart",  feature: true, desc: "仮想資金100万円で体験" },
  { id: "glossary",  label: "投資用語辞典",       tab: "辞典",   sidebar: true,  href: "#/glossary",  icon: "dict",   feature: true, desc: "用語をやさしく解説" },
  { id: "analysis",  label: "企業分析練習",                      sidebar: true,  href: "#/analysis",  icon: "search", feature: true, desc: "架空企業の決算を読み解く" },
  { id: "dashboard", label: "学習ダッシュボード",                sidebar: true,  href: "#/dashboard", icon: "gauge",  feature: true, desc: "進み具合をふり返る" },
  { id: "menu",      label: "設定・その他",       tab: "メニュー", sidebar: true,  href: "#/menu",      icon: "menu" }
];

/* URLとページの対応表。nav は「どのメニュー項目を選択中にするか」 */
const ROUTES = [
  { path: "/",            page: "home",         nav: "home" },
  { path: "/lessons",     page: "lessons",      nav: "lessons" },
  { path: "/lessons/:id", page: "lessonDetail", nav: "lessons" },
  { path: "/trade",       page: "trade",        nav: "trade" },
  { path: "/glossary",    page: "glossary",     nav: "glossary" },
  { path: "/glossary/:id", page: "glossaryDetail", nav: "glossary" },
  { path: "/analysis",    page: "analysis",     nav: "analysis" },
  { path: "/analysis/:id", page: "analysisDetail", nav: "analysis" },
  { path: "/dashboard",   page: "dashboard",    nav: "dashboard" },
  { path: "/menu",        page: "menu",         nav: "menu" }
];

/* アイコン（SVG画像） */
SA.icon = function (name) {
  const paths = {
    home:   '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    book:   '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 21V5"/><path d="M8 7h7"/>',
    chart:  '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    dict:   '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 115 0c0 2-2.5 2-2.5 4"/><path d="M12 17h.01"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    gauge:  '<path d="M4 18a8 8 0 1116 0"/><path d="M12 18l4-6"/>',
    menu:   '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>'
  };
  return `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name] || ""}</svg>`;
};

SA.app = (function () {
  const view = document.getElementById("view");
  const pageTitle = document.getElementById("page-title");
  const topbarCash = document.getElementById("topbar-cash");
  let current = null;
  let firstRender = true;

  /* メニューを作る（PCの左メニューとスマホの下タブ） */
  function buildNav() {
    document.getElementById("sidebar-nav").innerHTML = SA.NAV.filter((n) => n.sidebar).map((n) => `
      <li><a class="sidebar__link" href="${n.href}" data-nav="${n.id}">
        ${SA.icon(n.icon)}<span>${n.label}</span>
      </a></li>`).join("");

    document.getElementById("tabbar-nav").innerHTML = SA.NAV.filter((n) => n.tab).map((n) => `
      <li><a class="tabbar__link" href="${n.href}" data-nav="${n.id}">
        ${SA.icon(n.icon)}<span>${n.tab}</span>
      </a></li>`).join("");
  }

  /* 今いるページのメニューを光らせる */
  function highlightNav(navId) {
    const inTabbar = SA.NAV.some((n) => n.id === navId && n.tab);
    document.querySelectorAll("[data-nav]").forEach((a) => {
      const isTab = a.classList.contains("tabbar__link");
      // 下タブにないページ（企業分析など）は「メニュー」タブを選択中にする
      const on = a.dataset.nav === navId || (isTab && navId && !inTabbar && a.dataset.nav === "menu");
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function render(match) {
    current = match;
    const route = ROUTES.find((r) => r.page === match.page);
    const result = (SA.pages[match.page] || SA.pages.notFound)(match.params);

    view.innerHTML = result.html;
    if (result.mount) result.mount(view);

    pageTitle.textContent = result.title;
    document.title = (match.page === "home" ? "" : result.title + " | ") + "STOCK ACADEMY";
    topbarCash.textContent = SA.utils.yen(SA.storage.get().portfolio.cash);
    highlightNav(route ? route.nav : null);

    // ページを切り替えたら一番上から表示する
    window.scrollTo(0, 0);
    if (!firstRender) view.focus({ preventScroll: true });
    firstRender = false;
  }

  /* 今のページを描き直す（データを変えた後などに使う） */
  function refresh() {
    if (current) render(current);
  }

  function start() {
    SA.storage.load();
    buildNav();
    ROUTES.forEach((r) => SA.router.add(r.path, r.page));
    SA.router.start(render);
  }

  return { start, refresh };
})();

SA.app.start();

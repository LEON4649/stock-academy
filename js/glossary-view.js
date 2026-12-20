/*
 * 投資用語辞典の画面
 * ------------------------------------------------------------
 *   #/glossary      … 用語の一覧（検索・分類で絞り込み）
 *   #/glossary/番号 … 1つの用語のページ（講義の「解説」からのリンク先）
 */
window.SA = window.SA || {};

SA.glossaryView = (function () {
  const { esc, fmt, searchKey, lesson } = SA.utils;

  const catLabel = (key) => (SA.GLOSSARY_CATS.find((c) => c.key === key) || {}).label || "";
  const byId = (id) => SA.GLOSSARY.find((g) => g.id === Number(id));

  // 用語名（別名も含む）→ 番号。講義の「解説」から辞典へリンクするときに使う
  const nameToId = new Map();
  SA.GLOSSARY.forEach((g) => [g.t].concat(g.a || []).forEach((n) => nameToId.set(n, g.id)));
  function idOf(name) {
    return nameToId.get(name) || null;
  }

  // 検索用の文字を先に作っておく
  const keys = new Map(SA.GLOSSARY.map((g) => [g.id, { name: searchKey(g.t + g.y + (g.a || []).join("")), body: searchKey(g.s + g.d) }]));

  // 読みがなの順（あいうえお順）に並べる
  const sorted = SA.GLOSSARY.slice().sort((a, b) => a.y.localeCompare(b.y, "ja"));

  function lessonLinks(g) {
    return g.l.map((n) => {
      const l = lesson(n);
      return l ? `<a class="gl-lesson" href="#/lessons/${n}"><span class="gl-lesson__no">第${n}講</span><span class="gl-lesson__title">${esc(l.title)}</span></a>` : "";
    }).join("");
  }

  function item(g) {
    return `
      <li class="gl-item" data-gid="${g.id}">
        <details class="gl">
          <summary class="gl__sum">
            <span class="gl__term">${esc(g.t)}</span>
            <span class="gl__short">${esc(g.s)}</span>
          </summary>
          <div class="gl__body">
            <p>${fmt(g.d)}</p>
            <p class="gl__label">関連する講義</p>
            <div class="gl-lessons">${lessonLinks(g)}</div>
            <a class="link gl__more" href="#/glossary/${g.id}">この用語のページを開く</a>
          </div>
        </details>
      </li>`;
  }

  /* 絞り込み：分類と検索語の両方に合うものを返す */
  function filter(cat, q) {
    const k = searchKey(q || "");
    const inCat = sorted.filter((g) => cat === "all" || g.c === cat);
    if (!k) return inCat;
    // 並び順：用語名・読みが検索語で始まる → 用語名・読みに含む → 説明文に含む
    const first = [], head = [], body = [];
    inCat.forEach((g) => {
      const x = keys.get(g.id);
      if (searchKey(g.t).startsWith(k) || searchKey(g.y).startsWith(k)) first.push(g);
      else if (x.name.includes(k)) head.push(g);
      else if (x.body.includes(k)) body.push(g);
    });
    return first.concat(head, body);
  }

  function list() {
    const chips = [`<button class="chip is-active" type="button" data-cat="all" aria-pressed="true">すべて</button>`]
      .concat(SA.GLOSSARY_CATS.map((c) => `<button class="chip" type="button" data-cat="${c.key}" aria-pressed="false">${esc(c.label)}</button>`))
      .join("");
    return {
      title: "投資用語辞典",
      html: `
        <p class="page-lead">講義に出てくる用語を、やさしい言葉で説明しています。用語を押すと、くわしい説明と関連する講義が見られます。</p>
        <div class="gl-search">
          <label class="field">
            <span class="field__label">用語をさがす</span>
            <input class="field__input" id="gl-q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="例：配当、PER、そんぎり">
          </label>
        </div>
        <div class="chips" role="group" aria-label="分類で絞り込む">${chips}</div>
        <p class="gl-count text-muted" id="gl-count" aria-live="polite"></p>
        <ul class="gl-list" id="gl-list"></ul>
        <p class="note">全${SA.GLOSSARY.length}語。説明は学習用にやさしく言いかえています。税金や制度の最新の内容は、各講義の「参考にした公式情報」で確認してください。</p>`,
      mount(view) {
        const input = view.querySelector("#gl-q");
        const ul = view.querySelector("#gl-list");
        const count = view.querySelector("#gl-count");
        let cat = "all";

        function draw() {
          const hits = filter(cat, input.value);
          ul.innerHTML = hits.length ? hits.map(item).join("") : `<li class="gl-empty">見つかりませんでした。別の言葉や、ひらがなで試してみてください。</li>`;
          count.textContent = `${hits.length}語`;
        }

        input.addEventListener("input", draw);
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); }); // iPhoneでキーボードを閉じる
        view.querySelector(".chips").addEventListener("click", (e) => {
          const btn = e.target.closest(".chip");
          if (!btn) return;
          cat = btn.dataset.cat;
          view.querySelectorAll(".chip").forEach((c) => {
            const on = c === btn;
            c.classList.toggle("is-active", on);
            c.setAttribute("aria-pressed", String(on));
          });
          draw();
        });
        draw();
      }
    };
  }

  function detail(params) {
    const g = byId(params[0]);
    if (!g) return SA.pages.notFound();
    const same = sorted.filter((x) => x.c === g.c && x.id !== g.id).slice(0, 6);
    return {
      title: "投資用語辞典",
      html: `
        <a class="back-link" href="#/glossary">‹ 用語辞典の一覧へ</a>
        <section class="card gl-detail">
          <p class="gl-detail__cat"><span class="badge badge--level">${esc(catLabel(g.c))}</span></p>
          <h2 class="gl-detail__term">${esc(g.t)}</h2>
          <p class="gl-detail__short">${fmt(g.s)}</p>
          <p>${fmt(g.d)}</p>
        </section>
        <section class="card">
          <div class="card__head"><h2 class="card__title">関連する講義</h2></div>
          <div class="gl-lessons">${lessonLinks(g)}</div>
        </section>
        ${same.length ? `<section class="card">
          <div class="card__head"><h2 class="card__title">同じ分類の用語</h2></div>
          <ul class="gl-mini">${same.map((x) => `<li><a class="gl-mini__link" href="#/glossary/${x.id}">${esc(x.t)}</a></li>`).join("")}</ul>
        </section>` : ""}`
    };
  }

  return { list, detail, idOf };
})();

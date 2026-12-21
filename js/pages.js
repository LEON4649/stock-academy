/*
 * 各ページの中身
 * ------------------------------------------------------------
 * 1つのページ = 1つの関数です。関数は次の形のデータを返します。
 *   {
 *     title: "画面上部に出るページ名",
 *     html:  "ページの中身（HTML）",
 *     mount: function (viewElement) { … }   ← ボタンの動きなど（なくてもよい）
 *   }
 * 新しいページを作るときは、ここに関数を足して、app.js の ROUTES に登録します。
 */
window.SA = window.SA || {};

SA.pages = (function () {
  const { esc, yen, percent, chapter, lesson } = SA.utils;
  const store = SA.storage;
  const TOTAL = SA.LESSONS.length;

  /* ---------- 共通の部品 ---------- */

  function progressBar(ratio, label) {
    const pct = Math.round(ratio * 100);
    return `
      <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(label)}">
        <div class="progress__bar" style="width:${pct}%"></div>
      </div>`;
  }

  /* 講義の状態（完了・要復習・学習中・未学習）は progress.js で判定する */
  function lessonStatus(id) {
    return SA.progress.status(id);
  }

  function lessonRow(l) {
    const st = lessonStatus(l.id);
    return `
      <li>
        <a class="lesson-row" href="#/lessons/${l.id}">
          <span class="lesson-row__no num">${String(l.id).padStart(2, "0")}</span>
          <span class="lesson-row__body">
            <span class="lesson-row__title">${esc(l.title)}</span>
            <span class="lesson-row__meta">${esc(l.level)} ・ 約${l.minutes}分</span>
          </span>
          <span class="badge badge--${st.key}">${st.label}</span>
        </a>
      </li>`;
  }

  /* 次に学ぶ講義（まだ完了していない最初の講義） */
  function nextLesson() {
    return SA.LESSONS.find((l) => !SA.progress.get(l.id).completedAt) || SA.LESSONS[0];
  }

  function totalAssets() {
    // 現金＋保有株の評価額（売買シミュレーションの今の日の株価で計算）
    return SA.market.totalAssets();
  }

  /* ---------- ホーム ---------- */

  function home() {
    const done = SA.progress.completedCount();
    const assets = totalAssets();
    const profit = assets - store.INITIAL_CASH;
    const next = nextLesson();
    const nextCh = chapter(next.chapter);
    const days = SA.progress.studyDays().length;
    const streak = SA.progress.streak();
    const review = SA.progress.reviewList();

    return {
      title: "ホーム",
      html: `
        <section class="hero">
          <p class="hero__eyebrow">株式投資を基礎から学ぶ</p>
          <h2 class="hero__title">ようこそ、STOCK ACADEMY へ</h2>
          <p class="hero__text">全30講義で、株のしくみから企業分析・資産管理までを順番に学べます。どの講義からでも自由に始められます。</p>

        </section>

        <section class="card home-guide" aria-labelledby="home-guide-title">
          <div class="card__head">
            <h2 class="card__title" id="home-guide-title">はじめての方へ</h2>
            <span class="badge badge--info">3ステップ</span>
          </div>
          <ol class="home-guide__steps">
            <li>
              <span class="home-guide__number">1</span>
              <div><strong>まずは講義で基礎を学ぶ</strong><p>第1講から順番に進めるのがおすすめです。</p><a class="link" href="#/lessons/1">第1講を始める →</a></div>
            </li>
            <li>
              <span class="home-guide__number">2</span>
              <div><strong>分からない言葉を調べる</strong><p>投資用語辞典で意味を確認できます。</p><a class="link" href="#/glossary">用語辞典を開く →</a></div>
            </li>
            <li>
              <span class="home-guide__number">3</span>
              <div><strong>企業分析・仮想売買に挑戦</strong><p>学んだ知識を、サンプル企業で試してみましょう。</p><a class="link" href="#/analysis">企業分析を始める →</a></div>
            </li>
          </ol>
        </section>

        <section class="card home-roadmap" aria-labelledby="home-roadmap-title">
          <div class="card__head">
            <h2 class="card__title" id="home-roadmap-title">90日間の学習ロードマップ</h2>
            <a class="link" href="#/dashboard">進捗を見る →</a>
          </div>
          <p class="home-roadmap__intro">週に2〜3講義を目安に、約30分ずつ進める学習プランです。自分のペースで進めて大丈夫です。</p>
          <ol class="home-roadmap__phases">
            \${[
              { days: "1〜30日", title: "株式投資の基礎・準備", chapters: [1, 2] },
              { days: "31〜60日", title: "チャート分析・企業分析", chapters: [3, 4] },
              { days: "61〜90日", title: "株価指標・実践と資産管理", chapters: [5, 6] }
            ].map((phase) => {
              const list = SA.LESSONS.filter((l) => phase.chapters.includes(l.chapter));
              const completed = list.filter((l) => SA.progress.get(l.id).completedAt).length;
              return \`<li class="home-roadmap__phase">
                <div class="home-roadmap__phase-head"><span class="home-roadmap__days">\${phase.days}</span><strong>\${phase.title}</strong><span class="num">\${completed}/\${list.length}</span></div>
                \${progressBar(completed / list.length, \`\${phase.days}の学習進捗\`)}
              </li>\`;
            }).join("")}
          </ol>
          <p class="home-roadmap__note">※90日は目安です。期限や順番に縛られず、復習しながら進めましょう。</p>
        </section>

        <section class="kpi-grid" aria-label="学習状況の概要">
          <div class="kpi">
            <p class="kpi__label">講義の進み具合</p>
            <p class="kpi__value num">${done}<span class="kpi__unit"> / ${TOTAL}講義</span></p>
            ${progressBar(done / TOTAL, "講義の進み具合")}
          </div>
          <div class="kpi">
            <p class="kpi__label">仮想資金の総資産</p>
            <p class="kpi__value num">${yen(assets)}</p>
            <p class="kpi__sub num ${profit > 0 ? "up" : profit < 0 ? "down" : ""}">
              損益 ${profit >= 0 ? "+" : ""}${yen(profit)}
            </p>
          </div>
          <div class="kpi">
            <p class="kpi__label">学習した日数</p>
            <p class="kpi__value num">${days}<span class="kpi__unit"> 日</span></p>
            <p class="kpi__sub num">連続 ${streak}日 ・ <a class="link" href="#/dashboard">記録を見る</a></p>
          </div>
        </section>

        <section class="card card--accent">
          <div class="card__head">
            <h2 class="card__title">次に学ぶ講義</h2>
            <a class="link" href="#/lessons">講義一覧へ</a>
          </div>
          <a class="next-lesson" href="#/lessons/${next.id}">
            <span class="next-lesson__no">第${next.id}講</span>
            <span class="next-lesson__title">${esc(next.title)}</span>
            <span class="next-lesson__meta">第${nextCh.id}章 ${esc(nextCh.title)} ・ 約${next.minutes}分</span>
            <span class="btn btn--primary">学習をはじめる</span>
          </a>
        </section>

        ${review.length ? `<section class="card card--review">
          <div class="card__head">
            <h2 class="card__title">復習がおすすめの講義</h2>
            <span class="badge badge--review">${review.length}講義</span>
          </div>
          <ul class="lesson-list">${review.slice(0, 3).map(lessonRow).join("")}</ul>
        </section>` : ""}

        <section class="section">
          <h2 class="section__title">メニュー</h2>
          <div class="feature-grid">
            ${SA.NAV.filter((n) => n.feature).map((n) => `
              <a class="feature" href="${n.href}">
                <span class="feature__icon" aria-hidden="true">${SA.icon(n.icon)}</span>
                <span class="feature__label">${esc(n.label)}</span>
                <span class="feature__desc">${esc(n.desc)}</span>
              </a>`).join("")}
          </div>
        </section>
      `
    };
  }

  /* ---------- 講義一覧 ---------- */

  function lessons() {
    const chips = [`<button class="chip is-active" type="button" data-chapter="all" aria-pressed="true">すべて</button>`]
      .concat(SA.CHAPTERS.map((c) =>
        `<button class="chip" type="button" data-chapter="${c.id}" aria-pressed="false">第${c.id}章</button>`))
      .join("");

    const groups = SA.CHAPTERS.map((c) => {
      const list = SA.LESSONS.filter((l) => l.chapter === c.id);
      const doneInCh = list.filter((l) => lessonStatus(l.id).key === "done").length;
      return `
        <section class="card lesson-group" data-chapter="${c.id}">
          <div class="card__head">
            <h2 class="card__title"><span class="text-accent">第${c.id}章</span> ${esc(c.title)}</h2>
            <span class="text-muted num">${doneInCh} / ${list.length}</span>
          </div>
          <ul class="lesson-list">${list.map(lessonRow).join("")}</ul>
        </section>`;
    }).join("");

    return {
      title: "講義一覧",
      html: `
        <p class="page-lead">全30講義はすべて自由に閲覧できます。気になる講義から始めてみましょう。</p>
        <div class="chips" role="group" aria-label="章で絞り込む">${chips}</div>
        ${groups}
      `,
      mount(view) {
        // 章のボタンを押すと、その章だけを表示する
        view.querySelector(".chips").addEventListener("click", (e) => {
          const btn = e.target.closest(".chip");
          if (!btn) return;
          const target = btn.dataset.chapter;
          view.querySelectorAll(".chip").forEach((c) => {
            const on = c === btn;
            c.classList.toggle("is-active", on);
            c.setAttribute("aria-pressed", String(on));
          });
          view.querySelectorAll(".lesson-group").forEach((g) => {
            g.hidden = target !== "all" && g.dataset.chapter !== target;
          });
        });
      }
    };
  }

  /* ---------- 講義の詳細 ---------- */

  /* 講義の詳細ページは lesson-view.js で作る */
  function lessonDetail(params) {
    return SA.lessonView.page(params);
  }

  /* ---------- 売買シミュレーション・用語辞典・企業分析練習 ---------- */
  /* 中身はそれぞれ trade-view.js / glossary-view.js / analysis-view.js で作る */

  function trade() {
    return SA.tradeView.page();
  }

  function glossary() {
    return SA.glossaryView.list();
  }

  function glossaryDetail(params) {
    return SA.glossaryView.detail(params);
  }

  function analysis() {
    return SA.analysisView.list();
  }

  function analysisDetail(params) {
    return SA.analysisView.detail(params);
  }

  /* ---------- 学習ダッシュボード ---------- */

  const HISTORY_LABEL = { lecture: "授業を読んだ", quiz: "確認テスト", practice: "実践演習", complete: "講義を完了", lesson: "学習" };

  function dashboard() {
    const P = SA.progress;
    const done = P.completedCount();
    const avg = P.averageScore();
    const days = P.studyDays();
    const review = P.reviewList();
    const hist = P.history().slice(0, 15);
    const quizCount = P.history((h) => h.type === "quiz").length;

    const rows = SA.CHAPTERS.map((c) => {
      const list = SA.LESSONS.filter((l) => l.chapter === c.id);
      const d = list.filter((l) => P.get(l.id).completedAt).length;
      return `
        <li class="chapter-progress">
          <div class="chapter-progress__head">
            <span>第${c.id}章 ${esc(c.title)}</span>
            <span class="num text-muted">${d} / ${list.length}</span>
          </div>
          ${progressBar(d / list.length, `第${c.id}章の進み具合`)}
        </li>`;
    }).join("");

    // 講義ごとの成績表
    const scoreRows = SA.LESSONS.map((l) => {
      const b = P.best(l.id), last = P.last(l.id), st = P.status(l.id), p = P.get(l.id);
      return `<tr>
        <th scope="row"><a class="tbl-link" href="#/lessons/${l.id}">第${l.id}講 ${esc(l.title)}</a></th>
        <td class="num">${p.lecture ? "✓" : "—"}</td>
        <td class="num">${b ? `${b.score}/${b.total}` : "—"}</td>
        <td class="num">${last ? `${last.score}/${last.total}` : "—"}</td>
        <td class="num">${p.practice ? "✓" : "—"}</td>
        <td><span class="badge badge--${st.key}">${st.label}</span></td>
      </tr>`;
    }).join("");

    return {
      title: "学習ダッシュボード",
      html: `
        <section class="kpi-grid kpi-grid--4">
          <div class="kpi">
            <p class="kpi__label">完了した講義</p>
            <p class="kpi__value num">${done}<span class="kpi__unit"> / ${TOTAL}</span></p>
            ${progressBar(done / TOTAL, "完了した講義")}
          </div>
          <div class="kpi">
            <p class="kpi__label">テスト平均正答率</p>
            <p class="kpi__value num">${avg === null ? "—" : percent(avg)}</p>
            <p class="kpi__sub num">受験 ${quizCount}回</p>
          </div>
          <div class="kpi">
            <p class="kpi__label">学習した日数</p>
            <p class="kpi__value num">${days.length}<span class="kpi__unit"> 日</span></p>
            <p class="kpi__sub num">連続 ${P.streak()}日</p>
          </div>
          <div class="kpi">
            <p class="kpi__label">要復習の講義</p>
            <p class="kpi__value num ${review.length ? "up" : ""}">${review.length}<span class="kpi__unit"> 講義</span></p>
            <p class="kpi__sub">最新のテストが80%未満</p>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">復習が必要な講義</h2></div>
          ${review.length
            ? `<ul class="lesson-list">${review.map(lessonRow).join("")}</ul>`
            : `<p class="text-muted">今のところありません。確認テストの最新の得点が80%未満の講義がここに表示されます。</p>`}
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">章ごとの進み具合</h2></div>
          <ul class="chapter-progress-list">${rows}</ul>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">学習履歴（最近15件）</h2></div>
          ${hist.length ? `<ul class="hist">${hist.map((h) => {
            const l = lesson(h.lessonId);
            return `<li>
              <span class="hist__when num">${SA.utils.dateTime(h.at)}</span>
              <span class="hist__what">${l ? `<a class="tbl-link" href="#/lessons/${l.id}">第${l.id}講</a> ` : ""}${HISTORY_LABEL[h.type] || "学習"}${h.type === "quiz" ? ` <span class="num ${P.ratio(h) >= P.PASS_RATIO ? "down" : "up"}">${h.score}/${h.total}問</span>` : ""}</span>
            </li>`;
          }).join("")}</ul>` : `<p class="text-muted">まだ記録がありません。講義を始めると、ここに履歴が表示されます。</p>`}
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">講義ごとの成績</h2></div>
          <div class="tbl__scroll" tabindex="0">
            <table class="score-table">
              <thead><tr><th scope="col">講義</th><th scope="col">授業</th><th scope="col">最高</th><th scope="col">最新</th><th scope="col">演習</th><th scope="col">状態</th></tr></thead>
              <tbody>${scoreRows}</tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">学習した日</h2></div>
          ${days.length ? `<p class="days num">${days.slice(-30).reverse().map((d) => `<span class="days__item">${d.slice(5).replace("-", "/")}</span>`).join("")}</p>` : `<p class="text-muted">まだ記録がありません。</p>`}
        </section>
      `
    };
  }

  /* ---------- メニュー（スマホ用） ---------- */

  function menu() {
    return {
      title: "メニュー",
      html: `
        <section class="card card--flush">
          <ul class="menu-list">
            ${SA.NAV.filter((n) => n.id !== "menu").map((n) => `
              <li><a class="menu-list__item" href="${n.href}">
                <span class="menu-list__icon" aria-hidden="true">${SA.icon(n.icon)}</span>
                <span>${esc(n.label)}</span>
                <span class="menu-list__arrow" aria-hidden="true">›</span>
              </a></li>`).join("")}
          </ul>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">データの管理</h2></div>
          <p class="text-muted">学習の記録と仮想資金は、このブラウザの中に保存されています。別の端末には引き継がれません。</p>
          <button class="btn btn--danger" type="button" id="reset-data">すべての記録を消して最初から始める</button>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">ご利用にあたって</h2></div>
          <ul class="plain-list text-muted">
            <li>本アプリは株式投資の学習を目的としたものです。</li>
            <li>特定の金融商品・銘柄の売買を勧めるものではありません。</li>
            <li>表示される株価・企業・取引はすべて学習用のサンプルです。</li>
            <li>実際の投資は、ご自身の判断と責任で行ってください。</li>
          </ul>
        </section>
      `,
      mount(view) {
        view.querySelector("#reset-data").addEventListener("click", () => {
          if (confirm("学習の記録と仮想資金をすべて初期状態に戻します。よろしいですか？")) {
            store.reset();
            SA.app.refresh();
          }
        });
      }
    };
  }

  /* ---------- ページが見つからない ---------- */

  function notFound() {
    return {
      title: "ページが見つかりません",
      html: `
        <section class="card empty">
          <p class="empty__title">お探しのページは見つかりませんでした</p>
          <a class="btn btn--primary" href="#/">ホームへ戻る</a>
        </section>`
    };
  }

  return { home, lessons, lessonDetail, trade, glossary, glossaryDetail, analysis, analysisDetail, dashboard, menu, notFound };
})();

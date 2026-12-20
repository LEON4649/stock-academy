/*
 * 講義ページ（授業・確認テスト・解説・実践演習）
 * ------------------------------------------------------------
 * 教材の中身は data/content/chapter1.js 〜 chapter6.js に入っています。
 * このファイルは、その中身を画面に表示し、テストの採点や学習記録を行います。
 *
 * 教材の文章の中で **ことば** と書くと太字になります。
 */
window.SA = window.SA || {};
SA.CONTENT = SA.CONTENT || {};

SA.lessonView = (function () {
  const { esc, chapter, lesson } = SA.utils;
  const prog = SA.progress;

  /* 文章を安全に表示し、**太字** だけを有効にする */
  function fmt(text) {
    return esc(text).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  const TABS = [
    { key: "lecture", label: "授業" },
    { key: "quiz", label: "確認テスト" },
    { key: "review", label: "解説" },
    { key: "practice", label: "実践演習" }
  ];

  /* 講義ごとに、最後に開いていたタブを覚えておく（画面を描き直しても戻らないように） */
  const lastTab = {};

  /* ========== 授業などの文章ブロックを表示する ========== */

  const FICTION = '<span class="badge badge--fiction">学習用の架空データ</span>';

  /* 用語を投資用語辞典へのリンクにする（辞典にない用語はそのまま表示） */
  function glossId(name) {
    return SA.glossaryView ? SA.glossaryView.idOf(name) : null;
  }
  function glossLink(name) {
    const id = glossId(name);
    return id ? `<a class="term-link" href="#/glossary/${id}">${esc(name)}</a>` : esc(name);
  }

  function table(b) {
    return `
      <figure class="tbl">
        ${b.caption || b.fictional ? `<figcaption class="tbl__cap">${b.caption ? fmt(b.caption) : ""}${b.fictional ? " " + FICTION : ""}</figcaption>` : ""}
        <div class="tbl__scroll" tabindex="0">
          <table>
            <thead><tr>${b.head.map((h) => `<th scope="col">${fmt(h)}</th>`).join("")}</tr></thead>
            <tbody>${b.rows.map((r) => `<tr>${r.map((c, i) => i === 0 ? `<th scope="row">${fmt(c)}</th>` : `<td>${fmt(c)}</td>`).join("")}</tr>`).join("")}</tbody>
          </table>
        </div>
        ${b.note ? `<p class="tbl__note">${fmt(b.note)}</p>` : ""}
      </figure>`;
  }

  function box(kind, title, inner) {
    return `<div class="box box--${kind}"><p class="box__title">${esc(title)}</p>${inner}</div>`;
  }

  function block(b) {
    switch (b.type) {
      case "h": return `<h4 class="lec-h">${fmt(b.text)}</h4>`;
      case "p": return `<p class="lec-p">${fmt(b.text)}</p>`;
      case "list": return `<ul class="bullets">${b.items.map((i) => `<li>${fmt(i)}</li>`).join("")}</ul>`;
      case "steps": return `<ol class="steps">${b.items.map((i) => `<li>${fmt(i)}</li>`).join("")}</ol>`;
      case "table": return table(b);
      case "calc":
        return box("calc", b.title ? "計算例：" + b.title : "計算例",
          `${b.fictional ? `<p class="box__tag">${FICTION}</p>` : ""}
           <div class="calc">${b.lines.map((l) => `<p class="calc__line num">${fmt(l)}</p>`).join("")}</div>
           ${b.result ? `<p class="calc__result">${fmt(b.result)}</p>` : ""}`);
      case "example": return box("example", b.title ? "身近な例：" + b.title : "身近な例", `<p>${fmt(b.text)}</p>`);
      case "point": return box("point", b.title || "ポイント", `<p>${fmt(b.text)}</p>`);
      case "warn": return box("warn", b.title || "注意", `<p>${fmt(b.text)}</p>`);
      case "term": return box("term", "用語：" + b.term, `<p>${fmt(b.text)}</p>${glossId(b.term) ? `<p><a class="link" href="#/glossary/${glossId(b.term)}">投資用語辞典で見る</a></p>` : ""}`);
      default: return "";
    }
  }

  const blocks = (list) => (list || []).map(block).join("");

  /* 制度や税制など、変わりやすい情報の基準日 */
  function baseDate(c) {
    if (!c.baseDate) return "";
    return `<div class="box box--date"><p class="box__title">情報の基準日：${esc(c.baseDate)}</p><p>${fmt(c.baseDateNote || "制度や税制は変更されることがあります。実際に利用する前に、金融庁などの公的機関の最新情報を確認してください。")}</p></div>`;
  }

  /* ========== 授業 ========== */

  // 参考にした公式情報（制度・税金・取引ルールの出典）。https で始まるURLだけをリンクにする
  function sources(c) {
    if (!Array.isArray(c.sources) || !c.sources.length) return "";
    const items = c.sources.filter((x) => x && /^https:\/\//.test(x.url)).map((x) =>
      `<li><a class="src__link" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>` +
      `<span class="src__meta">${esc(x.org || "")}${x.checked ? `（${esc(x.checked)}に確認）` : ""}</span></li>`).join("");
    return `
      <section class="card card--sources">
        <h3 class="card__title">参考にした公式情報</h3>
        <p class="text-muted src__lead">制度やルールは変わることがあります。最新の内容はリンク先で確認してください（外部サイトが開きます）。</p>
        <ul class="src">${items}</ul>
      </section>`;
  }

  function lecturePanel(c, id) {
    const read = prog.get(id).lecture;
    return `
      ${baseDate(c)}
      <section class="card">
        <h3 class="card__title">この講義の学習目標</h3>
        <ul class="goals">${c.goals.map((g) => `<li>${fmt(g)}</li>`).join("")}</ul>
      </section>
      <section class="card lecture">${blocks(c.lecture)}</section>
      <section class="card card--summary">
        <h3 class="card__title">重要ポイントのまとめ</h3>
        <ul class="bullets">${c.summary.map((s) => `<li>${fmt(s)}</li>`).join("")}</ul>
      </section>
      ${sources(c)}
      <div class="action-row">
        <button class="btn ${read ? "btn--ghost" : "btn--primary"} btn--block" type="button" data-act="read">
          ${read ? "授業は読み終えています（もう一度記録する）" : "授業を読み終えた（記録する）"}
        </button>
        <button class="btn btn--ghost btn--block" type="button" data-go="quiz">確認テストへ進む</button>
      </div>`;
  }

  /* ========== 確認テスト ========== */

  function quizPanel() {
    // 中身は quiz.start() で描く
    return `<div class="quiz" data-quiz></div>`;
  }

  function createQuiz(root, c, id, onFinish) {
    const qs = c.quiz;
    let index = 0;
    let answers = [];   // 選んだ選択肢（元の番号）
    let orders = [];    // 各問題の選択肢の並び順（毎回シャッフルして、正解の位置を覚えられないようにする）

    function shuffle(list) {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }

    // 元の番号 → 画面上の記号（A〜D）
    const letter = (qi, orig) => "ABCD"[orders[qi].indexOf(orig)];

    function intro() {
      const b = prog.best(id);
      const p = prog.get(id);
      const hist = prog.history((h) => h.type === "quiz" && h.lessonId === id).slice(0, 5);
      root.innerHTML = `
        <section class="card">
          <h3 class="card__title">確認テスト（全${qs.length}問・4択）</h3>
          <p class="text-muted">授業の内容を理解できたか確認しましょう。1問ずつ答えると、すぐに正解と解説が表示されます。正答率80%以上で合格です。何度でも挑戦できます。</p>
          ${b ? `<div class="quiz-stats">
              <div><span class="quiz-stats__label">最高得点</span><span class="num">${b.score} / ${b.total}問</span></div>
              <div><span class="quiz-stats__label">受験回数</span><span class="num">${p.quizAttempts || 1}回</span></div>
            </div>` : ""}
          <button class="btn btn--primary btn--block" type="button" data-q="start">${b ? "もう一度挑戦する" : "テストを始める"}</button>
        </section>
        ${hist.length ? `<section class="card">
          <h3 class="card__title">受験履歴（最近5回）</h3>
          <ul class="hist">${hist.map((h) => `<li><span>${SA.utils.dateTime(h.at)}</span><span class="num ${prog.ratio(h) >= prog.PASS_RATIO ? "down" : "up"}">${h.score} / ${h.total}問（${Math.round(prog.ratio(h) * 100)}%）</span></li>`).join("")}</ul>
        </section>` : ""}`;
    }

    function question() {
      const q = qs[index];
      root.innerHTML = `
        <section class="card">
          <div class="quiz-head">
            <span class="quiz-head__no num">第${index + 1}問 / ${qs.length}</span>
            <div class="progress quiz-head__bar"><div class="progress__bar" style="width:${(index / qs.length) * 100}%"></div></div>
          </div>
          <p class="quiz-q">${fmt(q.q)}</p>
          <div class="choices" role="group" aria-label="選択肢">
            ${orders[index].map((orig, pos) => `
              <button class="choice" type="button" data-choice="${orig}">
                <span class="choice__mark">${"ABCD"[pos]}</span><span class="choice__text">${fmt(q.choices[orig])}</span>
              </button>`).join("")}
          </div>
          <div class="quiz-feedback" data-feedback aria-live="polite"></div>
        </section>`;
    }

    function answer(i) {
      const q = qs[index];
      if (answers[index] !== undefined) return;
      answers[index] = i;
      const correct = i === q.answer;
      root.querySelectorAll(".choice").forEach((btn) => {
        const n = Number(btn.dataset.choice);
        btn.disabled = true;
        if (n === q.answer) btn.classList.add("is-correct");
        else if (n === i) btn.classList.add("is-wrong");
      });
      const isLast = index === qs.length - 1;
      root.querySelector("[data-feedback]").innerHTML = `
        <p class="verdict ${correct ? "verdict--ok" : "verdict--ng"}">${correct ? "正解！" : "不正解"}</p>
        <p class="why"><strong>正解は ${letter(index, q.answer)}。</strong>${fmt(q.why)}</p>
        <ul class="choice-notes">
          ${orders[index].map((k) => `<li class="${k === q.answer ? "is-correct" : ""}"><span class="choice-notes__mark">${letter(index, k)}</span>${fmt(q.notes[k])}</li>`).join("")}
        </ul>
        <button class="btn btn--primary btn--block" type="button" data-q="next">${isLast ? "結果を見る" : "次の問題へ"}</button>`;
      root.querySelector("[data-q='next']").focus({ preventScroll: true });
    }

    function result() {
      const score = answers.filter((a, i) => a === qs[i].answer).length;
      const total = qs.length;
      prog.recordQuiz(id, score, total);
      const pct = Math.round((score / total) * 100);
      const pass = score / total >= prog.PASS_RATIO;
      root.innerHTML = `
        <section class="card result">
          <p class="result__label">あなたの得点</p>
          <p class="result__score num">${score}<span> / ${total}問</span></p>
          <p class="result__pct num ${pass ? "down" : "up"}">正答率 ${pct}%</p>
          <p class="result__msg">${pass ? "合格です！よく理解できています。" : "合格ライン（80%）まであと少し。授業と解説を読み直して、もう一度挑戦しましょう。"}</p>
          <button class="btn btn--primary btn--block" type="button" data-q="start">もう一度挑戦する</button>
          <button class="btn btn--ghost btn--block" type="button" data-go="${pass ? "review" : "lecture"}">${pass ? "解説を読む" : "授業を読み直す"}</button>
        </section>
        <section class="card">
          <h3 class="card__title">答え合わせ</h3>
          <ol class="recap">
            ${qs.map((q, i) => {
              const ok = answers[i] === q.answer;
              return `<li class="${ok ? "is-ok" : "is-ng"}">
                <p class="recap__q"><span class="recap__mark">${ok ? "○" : "×"}</span>${fmt(q.q)}</p>
                <p class="recap__a">あなたの答え：${letter(i, answers[i])}（${fmt(q.choices[answers[i]])}）<br>正解：${letter(i, q.answer)}（${fmt(q.choices[q.answer])}）</p>
              </li>`;
            }).join("")}
          </ol>
        </section>`;
      onFinish();
    }

    root.addEventListener("click", (e) => {
      const c1 = e.target.closest("[data-choice]");
      if (c1) return answer(Number(c1.dataset.choice));
      const btn = e.target.closest("[data-q]");
      if (!btn) return;
      if (btn.dataset.q === "start") { index = 0; answers = []; orders = qs.map((q) => shuffle(q.choices.map((_, k) => k))); question(); root.scrollIntoView({ block: "start" }); }
      if (btn.dataset.q === "next") {
        if (index < qs.length - 1) { index++; question(); } else { result(); }
        root.scrollIntoView({ block: "start" });
      }
    });

    intro();
  }

  /* ========== 解説 ========== */

  function reviewPanel(c) {
    const r = c.review;
    return `
      <section class="card">
        <h3 class="card__title">重要事項の整理</h3>
        <ul class="bullets">${r.keyPoints.map((x) => `<li>${fmt(x)}</li>`).join("")}</ul>
      </section>
      <section class="card">
        <h3 class="card__title">間違いやすいポイント</h3>
        <ul class="pitfalls">${r.pitfalls.map((x) => `<li><p class="pitfalls__ng">✕ ${fmt(x.wrong)}</p><p class="pitfalls__ok">○ ${fmt(x.right)}</p></li>`).join("")}</ul>
      </section>
      <section class="card">
        <h3 class="card__title">実際の投資で注意すること</h3>
        <ul class="bullets bullets--warn">${r.cautions.map((x) => `<li>${fmt(x)}</li>`).join("")}</ul>
      </section>
      <section class="card">
        <h3 class="card__title">覚えておきたい用語</h3>
        <dl class="terms">${r.terms.map((t) => `<div class="terms__item"><dt>${glossLink(t.term)}</dt><dd>${fmt(t.desc)}</dd></div>`).join("")}</dl>
        <p class="tbl__note">用語を押すと、投資用語辞典でくわしい説明が見られます。</p>
      </section>
      <div class="action-row">
        <button class="btn btn--primary btn--block" type="button" data-go="practice">実践演習へ進む</button>
      </div>`;
  }

  /* ========== 実践演習 ========== */

  function practicePanel(c, id) {
    const p = c.practice;
    const done = prog.get(id).practice;
    return `
      <section class="card">
        <div class="card__head">
          <h3 class="card__title">${fmt(p.title)}</h3>
          ${done ? '<span class="badge badge--done">取り組み済み</span>' : ""}
        </div>
        <p class="box__tag">${FICTION}</p>
        <div class="lecture">${blocks(p.scenario)}</div>
      </section>
      ${p.questions.map((q, i) => practiceQuestion(q, i)).join("")}
      <p class="note" data-practice-status>${done ? "この演習は取り組み済みです。何度でも解き直せます。" : "すべての問題で「模範解答」を確認すると、演習が記録されます。"}</p>`;
  }

  function practiceQuestion(q, i) {
    let input = "";
    if (q.type === "choice") {
      input = `<div class="choices" role="radiogroup" aria-label="選択肢">${q.choices.map((ch, k) => `
        <button class="choice" type="button" role="radio" aria-checked="false" data-pchoice="${k}">
          <span class="choice__mark">${"ABCD"[k]}</span><span class="choice__text">${fmt(ch)}</span>
        </button>`).join("")}</div>`;
    } else if (q.type === "number") {
      input = `<label class="field">
        <span class="field__label">答え${q.unit ? "（単位：" + esc(q.unit) + "）" : ""}</span>
        <span class="field__row"><input class="field__input num" type="text" inputmode="decimal" autocomplete="off" data-pnum placeholder="数字を入力">${q.unit ? `<span class="field__unit">${esc(q.unit)}</span>` : ""}</span>
      </label>`;
    } else {
      input = `<label class="field">
        <span class="field__label">あなたの考え（メモ）</span>
        <textarea class="field__input field__input--area" rows="4" data-ptext placeholder="${esc(q.placeholder || "自分の考えを書いてみましょう")}"></textarea>
      </label>`;
    }
    return `
      <section class="card pq" data-pq="${i}">
        <p class="pq__no">問題${i + 1}</p>
        <p class="quiz-q">${fmt(q.q)}</p>
        ${input}
        <button class="btn btn--primary btn--block" type="button" data-reveal>${q.type === "text" ? "模範解答を見る" : "回答して模範解答を見る"}</button>
        <div class="pq__answer" data-answer hidden></div>
      </section>`;
  }

  function parseNumber(v) {
    const n = Number(String(v).replace(/[,，円%％\s]/g, "").replace(/[０-９．－]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0)).replace(/[−ー]/g, "-"));
    return Number.isFinite(n) && String(v).trim() !== "" ? n : null;
  }

  function mountPractice(view, c, id, refresh) {
    const panel = view.querySelector("#panel-practice");
    const revealed = new Set();
    panel.addEventListener("click", (e) => {
      const pc = e.target.closest("[data-pchoice]");
      if (pc) {
        const card = pc.closest("[data-pq]");
        if (card.dataset.locked) return;
        card.querySelectorAll("[data-pchoice]").forEach((b) => {
          const on = b === pc;
          b.classList.toggle("is-selected", on);
          b.setAttribute("aria-checked", String(on));
        });
        return;
      }
      const rv = e.target.closest("[data-reveal]");
      if (!rv) return;
      const card = rv.closest("[data-pq]");
      const i = Number(card.dataset.pq);
      const q = c.practice.questions[i];
      let verdict = "";

      if (q.type === "choice") {
        const sel = card.querySelector(".choice.is-selected");
        if (!sel) { flash(card, "選択肢を1つ選んでください。"); return; }
        const k = Number(sel.dataset.pchoice);
        card.querySelectorAll("[data-pchoice]").forEach((b, n) => {
          b.disabled = true;
          if (n === q.answer) b.classList.add("is-correct");
          else if (n === k) b.classList.add("is-wrong");
        });
        verdict = k === q.answer ? ok("正解です") : ng(`正解は ${"ABCD"[q.answer]} です`);
      } else if (q.type === "number") {
        const input = card.querySelector("[data-pnum]");
        const v = parseNumber(input.value);
        if (v === null) { flash(card, "数字を入力してください。"); return; }
        const tol = q.tolerance || 0;
        input.readOnly = true;
        verdict = Math.abs(v - q.answer) <= tol ? ok("正解です") : ng(`正解は ${q.answer.toLocaleString("ja-JP")}${q.unit || ""} です`);
      }

      card.dataset.locked = "1";
      rv.hidden = true;
      const ans = card.querySelector("[data-answer]");
      ans.innerHTML = `
        ${verdict}
        <div class="box box--model"><p class="box__title">模範解答</p><p>${fmt(q.model)}</p></div>
        <p class="pq__think-title">考え方</p>
        <ol class="steps">${q.thinking.map((t) => `<li>${fmt(t)}</li>`).join("")}</ol>
        <button class="btn btn--ghost btn--block" type="button" data-retry>この問題を解き直す</button>`;
      ans.hidden = false;

      revealed.add(i);
      if (revealed.size === c.practice.questions.length) {
        prog.markPractice(id);
        panel.querySelector("[data-practice-status]").textContent = "実践演習を記録しました。お疲れさまでした！";
        refresh();
      }
    });

    // 解き直し
    panel.addEventListener("click", (e) => {
      const rt = e.target.closest("[data-retry]");
      if (!rt) return;
      const card = rt.closest("[data-pq]");
      const i = Number(card.dataset.pq);
      card.outerHTML = practiceQuestion(c.practice.questions[i], i);
    });

    function ok(t) { return `<p class="verdict verdict--ok">${t}</p>`; }
    function ng(t) { return `<p class="verdict verdict--ng">${t}</p>`; }
    function flash(card, msg) {
      let m = card.querySelector(".pq__msg");
      if (!m) { m = document.createElement("p"); m.className = "pq__msg"; m.setAttribute("role", "alert"); card.querySelector("[data-reveal]").before(m); }
      m.textContent = msg;
    }
  }

  /* ========== 講義ページ全体 ========== */

  function steps(id) {
    const p = prog.get(id);
    const b = prog.best(id);
    const st = prog.status(id);
    const item = (done, label, sub) => `<li class="step ${done ? "is-done" : ""}"><span class="step__dot" aria-hidden="true">${done ? "✓" : ""}</span><span class="step__label">${label}</span><span class="step__sub num">${sub}</span></li>`;
    return `
      <div class="step-head">
        <span class="step-head__title">学習の進み具合</span>
        <span class="badge badge--${st.key}">${st.label}</span>
      </div>
      <ol class="step-list">
        ${item(p.lecture, "授業", p.lecture ? "読了" : "未読")}
        ${item(b && prog.ratio(b) >= prog.PASS_RATIO, "確認テスト", b ? `最高 ${b.score}/${b.total}` : "未受験")}
        ${item(p.practice, "実践演習", p.practice ? "済み" : "未実施")}
      </ol>`;
  }

  function tabLabel(t, id) {
    const p = prog.get(id);
    const b = prog.best(id);
    const done = (t.key === "lecture" && p.lecture) || (t.key === "quiz" && b && prog.ratio(b) >= prog.PASS_RATIO) || (t.key === "practice" && p.practice);
    return `${t.label}${done ? '<span class="tab__check" aria-label="完了">✓</span>' : ""}`;
  }

  function page([id]) {
    const l = lesson(id);
    if (!l) return SA.pages.notFound();
    const c = SA.CONTENT[id];
    const ch = chapter(l.chapter);
    const prev = lesson(id - 1);
    const next = lesson(id + 1);
    const active = lastTab[id] || "lecture";

    const head = `
      <a class="back-link" href="#/lessons">‹ 講義一覧</a>
      <section class="lesson-head">
        <p class="lesson-head__chapter">第${ch.id}章 ${esc(ch.title)}</p>
        <h2 class="lesson-head__title"><span class="num">第${l.id}講</span> ${esc(l.title)}</h2>
        <p class="lesson-head__summary">${esc(l.summary)}</p>
        <div class="lesson-head__meta">
          <span class="badge badge--level">${esc(l.level)}</span>
          <span class="text-muted">約${l.minutes}分</span>
        </div>
      </section>`;

    const pager = `
      <nav class="pager" aria-label="前後の講義">
        ${prev ? `<a class="pager__link" href="#/lessons/${prev.id}"><span class="pager__dir">‹ 前の講義</span><span class="pager__title">第${prev.id}講 ${esc(prev.title)}</span></a>` : "<span></span>"}
        ${next ? `<a class="pager__link pager__link--next" href="#/lessons/${next.id}"><span class="pager__dir">次の講義 ›</span><span class="pager__title">第${next.id}講 ${esc(next.title)}</span></a>` : "<span></span>"}
      </nav>`;

    if (!c) {
      return { title: `第${l.id}講`, html: `${head}<section class="card"><p class="text-muted">この講義の教材は準備中です。</p></section>${pager}` };
    }

    const panels = {
      lecture: lecturePanel(c, id),
      quiz: quizPanel(),
      review: reviewPanel(c),
      practice: practicePanel(c, id)
    };

    return {
      title: `第${l.id}講`,
      html: `
        ${head}
        <section class="card steps-card" data-steps>${steps(id)}</section>
        <div class="tabs tabs--sticky" role="tablist" aria-label="講義の内容">
          ${TABS.map((t) => `<button class="tab ${t.key === active ? "is-active" : ""}" type="button" role="tab"
            id="tab-${t.key}" aria-controls="panel-${t.key}" aria-selected="${t.key === active}" data-tab="${t.key}">${tabLabel(t, id)}</button>`).join("")}
        </div>
        ${TABS.map((t) => `<div class="tab-panel" role="tabpanel" id="panel-${t.key}" aria-labelledby="tab-${t.key}" ${t.key === active ? "" : "hidden"}>${panels[t.key]}</div>`).join("")}
        ${pager}`,
      mount(view) {
        const tabsEl = view.querySelector(".tabs");

        // 記録が変わったら、進み具合とタブの✓だけを描き直す
        function refresh() {
          view.querySelector("[data-steps]").innerHTML = steps(id);
          TABS.forEach((t) => { view.querySelector("#tab-" + t.key).innerHTML = tabLabel(t, id); });
        }

        function show(key, scroll) {
          lastTab[id] = key;
          view.querySelectorAll(".tab").forEach((t) => {
            const on = t.dataset.tab === key;
            t.classList.toggle("is-active", on);
            t.setAttribute("aria-selected", String(on));
          });
          view.querySelectorAll(".tab-panel").forEach((p) => { p.hidden = p.id !== "panel-" + key; });
          if (scroll) {
            const top = tabsEl.getBoundingClientRect().top + window.scrollY - document.querySelector(".topbar").offsetHeight - 8;
            if (window.scrollY > top) window.scrollTo(0, top);
          }
        }

        tabsEl.addEventListener("click", (e) => {
          const btn = e.target.closest(".tab");
          if (btn) show(btn.dataset.tab, true);
        });

        // 「確認テストへ進む」などのボタン
        // ※ view（画面全体の入れ物）は講義を移っても同じ要素のまま残るため、
        //   そこに登録すると講義を開くたびに処理が重なってしまう。
        //   描き直しのたびに新しく作られる各タブの中身（.tab-panel）に登録する。
        const onPanelClick = (e) => {
          const go = e.target.closest("[data-go]");
          if (go) { show(go.dataset.go, true); return; }
          const act = e.target.closest("[data-act='read']");
          if (act) {
            prog.markLecture(id);
            act.textContent = "授業は読み終えています（記録しました）";
            act.classList.replace("btn--primary", "btn--ghost");
            refresh();
          }
        };
        view.querySelectorAll(".tab-panel").forEach((panel) => panel.addEventListener("click", onPanelClick));

        createQuiz(view.querySelector("[data-quiz]"), c, id, refresh);
        mountPractice(view, c, id, refresh);
      }
    };
  }

  return { page, fmt };
})();

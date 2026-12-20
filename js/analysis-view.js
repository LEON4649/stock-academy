/*
 * 企業分析練習の画面
 * ------------------------------------------------------------
 *   #/analysis      … 架空企業の一覧（どこまで正解したか）
 *   #/analysis/番号 … 1社の財務データ・指標・練習問題
 * 答えた結果は保存データの analysis に記録します（学習記録・テスト履歴とは別の場所）。
 */
window.SA = window.SA || {};

SA.analysisView = (function () {
  const { esc, fmt, yen, parseNumber, lesson } = SA.utils;
  const store = SA.storage;
  const M = SA.market;
  const FICTION = '<span class="badge badge--fiction">学習用の架空データ</span>';
  const YEARS = ["2年前", "前期", "今期"];

  /* 数字の見せ方 */
  const n0 = (v) => Math.round(v).toLocaleString("ja-JP");
  const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const n2 = (v) => (Math.round(v * 100) / 100).toLocaleString("ja-JP", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (v) => `${v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("ja-JP")}`;
  const oku = (v) => `${v < 0 ? "−" : ""}${Math.abs(v).toLocaleString("ja-JP")}億円`;

  /* 正解した問題（会社番号-問題番号）の一覧 */
  function solved() {
    const set = new Set();
    store.get().analysis.forEach((r) => { if (r && r.ok) set.add(`${r.cid}-${r.q}`); });
    return set;
  }
  function solvedCount(c, set) {
    return c.questions.filter((_, i) => set.has(`${c.id}-${i}`)).length;
  }

  /* ---------- 一覧 ---------- */
  function list() {
    const set = solved();
    const total = SA.COMPANIES.reduce((s, c) => s + c.questions.length, 0);
    const done = SA.COMPANIES.reduce((s, c) => s + solvedCount(c, set), 0);
    const clear = SA.COMPANIES.filter((c) => solvedCount(c, set) === c.questions.length).length;
    return {
      title: "企業分析練習",
      html: `
        <p class="page-lead">架空の会社の決算データを見て、売上・利益やPER・PBRなどを自分で計算・判断する練習です。会社を選んで始めましょう。</p>
        <section class="kpi-grid kpi-grid--2">
          <div class="kpi"><p class="kpi__label">クリアした会社</p><p class="kpi__value num">${clear}<span class="kpi__unit"> / ${SA.COMPANIES.length}社</span></p></div>
          <div class="kpi"><p class="kpi__label">正解した問題</p><p class="kpi__value num">${done}<span class="kpi__unit"> / ${total}問</span></p></div>
        </section>
        <section class="card card--flush">
          <ul class="co-list">
            ${SA.COMPANIES.map((c) => {
              const k = solvedCount(c, set);
              const st = k === c.questions.length ? ["done", "クリア"] : k ? ["doing", `${k}/${c.questions.length}問`] : ["todo", "未挑戦"];
              return `<li><a class="co-row" href="#/analysis/${c.id}">
                <span class="co-row__body">
                  <span class="co-row__name">${esc(c.name)}<span class="co-row__code num">${esc(c.code)}</span></span>
                  <span class="co-row__meta">${esc(c.sector)} ・ ${esc(c.feature.split("。")[0])}</span>
                </span>
                <span class="badge badge--${st[0]}">${st[1]}</span>
              </a></li>`;
            }).join("")}
          </ul>
        </section>
        <p class="note">登場する会社・数字はすべて学習用の架空のものです。実在の会社とは関係ありません。特定の銘柄の売買を勧めるものではありません。</p>`
    };
  }

  /* ---------- 1社のページ ---------- */

  function bars(c) {
    const max = Math.max(...c.years.sales);
    const row = (label, v, cls) => `<div class="bar"><span class="bar__label">${label}</span><span class="bar__track"><span class="bar__fill ${cls}" style="width:${Math.max(0, v) / max * 100}%"></span></span><span class="bar__val num">${oku(v)}</span></div>`;
    return YEARS.map((y, i) => `<div class="bars__year"><p class="bars__title">${y}</p>${row("売上高", c.years.sales[i], "bar__fill--sales")}${row("営業利益", c.years.op[i], c.years.op[i] < 0 ? "bar__fill--minus" : "bar__fill--op")}</div>`).join("");
  }

  function indicator(name, value, formula, read, lessonNo) {
    const l = lesson(lessonNo);
    return `<li class="ind">
      <div class="ind__head"><span class="ind__name">${name}</span><span class="ind__val num">${value}</span></div>
      <p class="ind__formula">${fmt(formula)}</p>
      <p class="ind__read">${fmt(read)}</p>
      ${l ? `<a class="link ind__lesson" href="#/lessons/${lessonNo}">第${lessonNo}講 ${esc(l.title)}</a>` : ""}
    </li>`;
  }

  function question(c, q, i, done) {
    const input = q.type === "choice"
      ? `<div class="choices" role="radiogroup" aria-label="選択肢">${q.choices.map((ch, k) => `
          <button class="choice" type="button" role="radio" aria-checked="false" data-achoice="${k}">
            <span class="choice__mark">${"ABCD"[k]}</span><span class="choice__text">${fmt(ch)}</span>
          </button>`).join("")}</div>`
      : `<label class="field">
          <span class="field__label">答え（単位：${esc(q.unit)}）</span>
          <span class="field__row"><input class="field__input num" type="text" inputmode="decimal" autocomplete="off" data-anum placeholder="数字を入力"><span class="field__unit">${esc(q.unit)}</span></span>
        </label>`;
    return `
      <section class="card pq" data-aq="${i}">
        <div class="card__head"><p class="pq__no">問題${i + 1}</p>${done ? '<span class="badge badge--done">正解済み</span>' : ""}</div>
        <p class="quiz-q">${fmt(q.q)}</p>
        ${input}
        <button class="btn btn--primary btn--block" type="button" data-acheck>答え合わせ</button>
        <div class="pq__answer" data-aanswer hidden></div>
      </section>`;
  }

  function detail(params) {
    const c = M.company(params[0]);
    if (!c) return SA.pages.notFound();
    const m = M.metrics(c);
    const set = solved();
    const idx = SA.COMPANIES.indexOf(c);
    const next = SA.COMPANIES[idx + 1];

    const finRows = [
      ["売上高", ...c.years.sales.map(num)],
      ["営業利益", ...c.years.op.map(num)],
      ["当期純利益", ...c.years.net.map(num)]
    ];

    return {
      title: "企業分析練習",
      html: `
        <a class="back-link" href="#/analysis">‹ 会社の一覧へ</a>
        <section class="card">
          <p class="co-head__tags">${FICTION} <span class="badge badge--level">${esc(c.sector)}</span></p>
          <h2 class="co-head__name">${esc(c.name)} <span class="co-row__code num">${esc(c.code)}</span></h2>
          <p class="text-muted">${esc(c.feature)}</p>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">株価と会社の基本データ</h2></div>
          <dl class="facts">
            <div><dt>株価</dt><dd class="num">${yen(c.price)}</dd></div>
            <div><dt>発行済み株式数</dt><dd class="num">${n0(c.shares)}万株</dd></div>
            <div><dt>総資産（今期末）</dt><dd class="num">${oku(c.assets)}</dd></div>
            <div><dt>純資産（今期末）</dt><dd class="num">${oku(c.equity)}</dd></div>
            <div><dt>1株あたり年間配当</dt><dd class="num">${yen(c.dps)}</dd></div>
            <div><dt>最低投資金額（100株）</dt><dd class="num">${yen(c.price * 100)}</dd></div>
          </dl>
          <p class="tbl__note">この教材では「純資産＝自己資本」として計算します。</p>
        </section>

        <section class="card">
          <div class="card__head"><h2 class="card__title">業績（3年分）</h2></div>
          <figure class="tbl">
            <figcaption class="tbl__cap">単位：億円（−はマイナス＝赤字）</figcaption>
            <div class="tbl__scroll" tabindex="0">
              <table>
                <thead><tr><th scope="col">項目</th>${YEARS.map((y) => `<th scope="col">${y}</th>`).join("")}</tr></thead>
                <tbody>${finRows.map((r) => `<tr><th scope="row">${r[0]}</th>${r.slice(1).map((v) => `<td class="num ${v.startsWith("−") ? "up" : ""}">${v}</td>`).join("")}</tr>`).join("")}</tbody>
              </table>
            </div>
          </figure>
          <div class="bars" aria-label="売上高と営業利益のグラフ">${bars(c)}</div>
        </section>

        <section class="card">
          <details class="ind-toggle">
            <summary class="ind-toggle__sum">指標の答えを見る（まず自分で計算してから開きましょう）</summary>
            <ul class="ind-list">
              ${indicator("EPS（1株あたり利益）", `${n1(m.eps)}円`, "当期純利益 ÷ 発行済み株式数", "株1株あたりの利益。PERの計算に使います。", 21)}
              ${indicator("PER（株価収益率）", m.per === null ? "計算できない（赤字）" : `${n1(m.per)}倍`, "株価 ÷ EPS", "利益の何倍の値段がついているか。低いほど利益に比べて割安とされますが、同じ業種どうしで比べます。", 21)}
              ${indicator("BPS（1株あたり純資産）", `${n0(m.bps)}円`, "純資産 ÷ 発行済み株式数", "株1株あたりの純資産。PBRの計算に使います。", 22)}
              ${indicator("PBR（株価純資産倍率）", `${n2(m.pbr)}倍`, "株価 ÷ BPS", "1倍より低いと、純資産より株価が安い状態。利益を生む力が弱いと見られていることもあります。", 22)}
              ${indicator("ROE（自己資本利益率）", `${n1(m.roe)}%`, "当期純利益 ÷ 自己資本 × 100", "株主のお金で効率よく稼げているか。8〜10%が一つの目安です。", 23)}
              ${indicator("自己資本比率", `${n1(m.equityRatio)}%`, "自己資本 ÷ 総資産 × 100", "返さなくてよいお金の割合。高いほど安全性が高いとされます。", 18)}
              ${indicator("営業利益率", `${n1(m.opMargin)}%`, "営業利益 ÷ 売上高 × 100", "本業でどれだけ効率よく稼げているか。", 17)}
              ${indicator("配当利回り", `${n2(m.dividendYield)}%`, "1株配当 ÷ 株価 × 100", "株価に対する配当の割合。高すぎるときは減配のおそれも確認します。", 24)}
              ${indicator("配当性向", m.payout === null ? "計算できない（赤字）" : `${n1(m.payout)}%`, "1株配当 ÷ EPS × 100", "利益のうち配当に回した割合。100%を超えると続けるのが難しくなります。", 24)}
              ${indicator("時価総額", `${n0(m.marketCap)}億円`, "株価 × 発行済み株式数", "市場が評価している会社の大きさ。", 2)}
            </ul>
          </details>
        </section>

        <h2 class="section__title">練習問題（${c.questions.length}問）</h2>
        <div id="aq-list">${c.questions.map((q, i) => question(c, q, i, set.has(`${c.id}-${i}`))).join("")}</div>

        <section class="card">
          <p class="text-muted">この会社の株は、売買シミュレーションでも売買を体験できます（銘柄コード ${esc(c.code)}）。</p>
          <div class="action-col">
            <a class="btn btn--ghost btn--block" href="#/trade">売買シミュレーションへ</a>
            ${next ? `<a class="btn btn--primary btn--block" href="#/analysis/${next.id}">次の会社（${esc(next.name)}）へ</a>` : `<a class="btn btn--primary btn--block" href="#/analysis">会社の一覧へ</a>`}
          </div>
        </section>`,
      mount(view) {
        const root = view.querySelector("#aq-list");
        root.addEventListener("click", (e) => {
          const ch = e.target.closest("[data-achoice]");
          if (ch) {
            const card = ch.closest("[data-aq]");
            if (card.dataset.locked) return;
            card.querySelectorAll("[data-achoice]").forEach((b) => {
              const on = b === ch;
              b.classList.toggle("is-selected", on);
              b.setAttribute("aria-checked", String(on));
            });
            return;
          }
          const retry = e.target.closest("[data-aretry]");
          if (retry) {
            const card = retry.closest("[data-aq]");
            const i = Number(card.dataset.aq);
            card.outerHTML = question(c, c.questions[i], i, solved().has(`${c.id}-${i}`));
            return;
          }
          const btn = e.target.closest("[data-acheck]");
          if (!btn) return;
          const card = btn.closest("[data-aq]");
          const i = Number(card.dataset.aq);
          const q = c.questions[i];
          let correct, verdict;
          if (q.type === "choice") {
            const sel = card.querySelector(".choice.is-selected");
            if (!sel) return message(card, "選択肢を1つ選んでください。");
            const k = Number(sel.dataset.achoice);
            correct = k === q.answer;
            card.querySelectorAll("[data-achoice]").forEach((b, n) => {
              b.disabled = true;
              if (n === q.answer) b.classList.add("is-correct");
              else if (n === k) b.classList.add("is-wrong");
            });
            verdict = correct ? "正解です" : `正解は ${"ABCD"[q.answer]} です`;
          } else {
            const input = card.querySelector("[data-anum]");
            const v = parseNumber(input.value);
            if (v === null) return message(card, "数字を入力してください。");
            correct = Math.abs(v - q.answer) <= (q.tolerance || 0);
            input.readOnly = true;
            verdict = correct ? "正解です" : `正解は ${q.answer.toLocaleString("ja-JP")}${q.unit} です`;
          }
          card.dataset.locked = "1";
          btn.hidden = true;
          const m0 = card.querySelector(".pq__msg");
          if (m0) m0.remove();
          const l = lesson(q.lesson);
          const ans = card.querySelector("[data-aanswer]");
          ans.innerHTML = `
            <p class="verdict ${correct ? "verdict--ok" : "verdict--ng"}">${verdict}</p>
            ${q.type === "choice"
              ? `<ul class="choice-notes">${q.notes.map((t, k) => `<li class="${k === q.answer ? "is-correct" : ""}"><span class="choice-notes__mark">${"ABCD"[k]}</span>${fmt(t)}</li>`).join("")}</ul>`
              : `<div class="box box--model"><p class="box__title">解説</p><p>${fmt(q.model)}</p></div>
                 <p class="pq__think-title">考え方</p><ol class="steps">${q.thinking.map((t) => `<li>${fmt(t)}</li>`).join("")}</ol>`}
            ${l ? `<p class="text-muted">復習：<a class="link" href="#/lessons/${q.lesson}">第${q.lesson}講 ${esc(l.title)}</a></p>` : ""}
            <button class="btn btn--ghost btn--block" type="button" data-aretry>この問題を解き直す</button>`;
          ans.hidden = false;
          store.update((s) => { s.analysis.push({ cid: c.id, q: i, ok: correct, at: new Date().toISOString() }); });
        });

        function message(card, text) {
          let m = card.querySelector(".pq__msg");
          if (!m) { m = document.createElement("p"); m.className = "pq__msg"; m.setAttribute("role", "alert"); card.querySelector("[data-acheck]").before(m); }
          m.textContent = text;
        }
      }
    };
  }

  return { list, detail, solved };
})();

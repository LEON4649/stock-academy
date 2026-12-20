/*
 * 売買シミュレーションの画面（#/trade）
 * ------------------------------------------------------------
 * ・架空の5銘柄を、仮想資金で100株単位で売買する
 * ・「次の日へ進む」を押すと、1日ぶん株価が動く
 * ・手数料と税金は0円（学習用のため）
 * 計算と保存は market.js が行い、この画面は表示とボタンの動きを担当します。
 */
window.SA = window.SA || {};

SA.tradeView = (function () {
  const { esc, yen } = SA.utils;
  const M = SA.market;

  const sign = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const signedYen = (v) => sign(v) + yen(Math.abs(v));
  const signedPct = (v) => sign(v) + Math.abs(v).toFixed(2) + "%";

  // 画面の状態（ページを開いている間だけ覚えておく）
  let selected = null;   // 選んでいる銘柄の番号
  let qty = 100;         // 入力中の株数
  let pending = null;    // 確認中の注文 { side, shares }
  let flash = null;      // 結果のメッセージ { ok, text }

  /* 小さな株価グラフ（直近20日） */
  function chart(id, day) {
    const s = M.series(id, day, 20);
    if (s.length < 2) return `<p class="mini-chart__empty text-muted">「次の日へ進む」を押すと、株価の動きがグラフで見られます。</p>`;
    const W = 300, H = 72, max = Math.max(...s), min = Math.min(...s), span = max - min || 1;
    const pts = s.map((v, i) => `${(i / (s.length - 1) * W).toFixed(1)},${(H - 4 - (v - min) / span * (H - 8)).toFixed(1)}`).join(" ");
    const up = s[s.length - 1] >= s[0];
    return `<svg class="mini-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="直近${s.length}日の株価の動き（${yen(s[0])}→${yen(s[s.length - 1])}）">
      <polyline points="${pts}" fill="none" stroke="var(${up ? "--up" : "--down"})" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <p class="mini-chart__cap text-muted num">直近${s.length}日：高値 ${yen(max)} ・ 安値 ${yen(min)}</p>`;
  }

  function summary(day) {
    const pf = SA.storage.get().portfolio;
    const stock = M.stockValue();
    const total = pf.cash + stock;
    const diff = total - SA.storage.INITIAL_CASH;
    return `
      <section class="card card--accent trade-sum">
        <div class="trade-sum__day">
          <span class="trade-sum__daylabel">シミュレーション</span>
          <span class="trade-sum__dayno num" data-day>${day + 1}日目</span>
        </div>
        <p class="kpi__label">資産合計（現金＋株の評価額）</p>
        <p class="trade-sum__total num">${yen(total)}</p>
        <p class="num ${cls(diff)}">はじめの100万円から ${signedYen(diff)}</p>
        <dl class="facts facts--2">
          <div><dt>現金（買付余力）</dt><dd class="num" data-cash>${yen(pf.cash)}</dd></div>
          <div><dt>株の評価額</dt><dd class="num">${yen(stock)}</dd></div>
        </dl>
        <button class="btn btn--primary btn--block" type="button" data-next>次の日へ進む</button>
      </section>`;
  }

  function stockList(day) {
    return `
      <section class="card card--flush">
        <div class="card__head card__head--pad"><h2 class="card__title">銘柄（${day + 1}日目の株価）</h2><span class="badge badge--fiction">架空の銘柄</span></div>
        <ul class="stock-list">
          ${SA.COMPANIES.map((c) => {
            const p = M.price(c.id, day);
            const prev = day > 0 ? M.price(c.id, day - 1) : p;
            const d = p - prev;
            const own = M.sharesOf(c.id);
            return `<li><button class="stock-row ${selected === c.id ? "is-selected" : ""}" type="button" data-pick="${c.id}" aria-pressed="${selected === c.id}">
              <span class="stock-row__body">
                <span class="stock-row__name">${esc(c.name)}<span class="co-row__code num">${esc(c.code)}</span></span>
                <span class="stock-row__meta">${esc(c.sector)}${own ? ` ・ <span class="text-accent">${own.toLocaleString("ja-JP")}株 保有</span>` : ""}</span>
              </span>
              <span class="stock-row__price">
                <span class="num stock-row__now">${yen(p)}</span>
                <span class="num stock-row__chg ${cls(d)}">${day > 0 ? `${sign(d)}${Math.abs(d).toLocaleString("ja-JP")}（${signedPct(d / prev * 100)}）` : "前日比 —"}</span>
              </span>
            </button></li>`;
          }).join("")}
        </ul>
      </section>`;
  }

  function orderPanel(day) {
    if (!selected) return `<section class="card order order--empty" id="order"><p class="text-muted">上の銘柄を押すと、ここで注文できます。</p></section>`;
    const c = M.company(selected);
    const p = M.price(c.id, day);
    const own = M.sharesOf(c.id);
    const cash = SA.storage.get().portfolio.cash;
    const amount = p * qty;
    let confirmBox = "";
    if (pending) {
      const r = M.check(pending.side, c.id, pending.shares);
      confirmBox = r.error ? "" : `
        <div class="confirm" role="alertdialog" aria-labelledby="confirm-title">
          <p class="confirm__title" id="confirm-title">${pending.side === "buy" ? "買い注文" : "売り注文"}の確認</p>
          <dl class="facts">
            <div><dt>銘柄</dt><dd>${esc(c.name)}</dd></div>
            <div><dt>株数</dt><dd class="num">${r.shares.toLocaleString("ja-JP")}株</dd></div>
            <div><dt>株価</dt><dd class="num">${yen(r.price)}</dd></div>
            <div><dt>${pending.side === "buy" ? "支払う金額" : "受け取る金額"}</dt><dd class="num">${yen(r.amount)}</dd></div>
            <div><dt>注文後の現金</dt><dd class="num">${yen(r.cashAfter)}</dd></div>
          </dl>
          <p class="tbl__note">手数料・税金は0円の設定です（学習用）。</p>
          <div class="action-col">
            <button class="btn ${pending.side === "buy" ? "btn--buy" : "btn--sell"} btn--block" type="button" data-confirm>注文を確定する</button>
            <button class="btn btn--ghost btn--block" type="button" data-cancel>やめる</button>
          </div>
        </div>`;
    }
    return `
      <section class="card order" id="order">
        <div class="card__head"><h2 class="card__title">注文：${esc(c.name)}</h2><span class="num order__price">${yen(p)}</span></div>
        ${chart(c.id, day)}
        <p class="order__own text-muted">保有：<span class="num">${own.toLocaleString("ja-JP")}株</span> ・ 現金：<span class="num">${yen(cash)}</span></p>
        <div class="field">
          <label class="field__label" for="qty">株数（100株単位）</label>
          <div class="stepper">
            <button class="btn btn--ghost stepper__btn" type="button" data-step="-100" aria-label="100株減らす">−100</button>
            <span class="field__row stepper__input"><input class="field__input num" id="qty" type="text" inputmode="numeric" autocomplete="off" value="${qty}" data-qty><span class="field__unit">株</span></span>
            <button class="btn btn--ghost stepper__btn" type="button" data-step="100" aria-label="100株増やす">＋100</button>
          </div>
        </div>
        <p class="order__est num" data-est>金額の目安：${yen(amount)}</p>
        ${pending ? confirmBox : `<div class="order__btns">
          <button class="btn btn--buy" type="button" data-order="buy">買う</button>
          <button class="btn btn--sell" type="button" data-order="sell" ${own ? "" : "disabled"}>売る</button>
        </div>`}
        ${flash ? `<p class="order__msg ${flash.ok ? "order__msg--ok" : "order__msg--ng"}" role="${flash.ok ? "status" : "alert"}">${esc(flash.text)}</p>` : ""}
      </section>`;
  }

  function holdingsPanel() {
    const hs = M.holdings();
    return `
      <section class="card">
        <div class="card__head"><h2 class="card__title">保有株</h2><span class="text-muted num">${hs.length}銘柄</span></div>
        ${hs.length ? `<ul class="hold-list">${hs.map((h) => `
          <li class="hold">
            <div class="hold__head">
              <span class="hold__name">${esc(h.company.name)}</span>
              <span class="num ${cls(h.pnl)}">${signedYen(h.pnl)}（${signedPct(h.pnlRate)}）</span>
            </div>
            <dl class="facts facts--2 facts--sm">
              <div><dt>株数</dt><dd class="num">${h.shares.toLocaleString("ja-JP")}株</dd></div>
              <div><dt>平均取得単価</dt><dd class="num">${yen(h.avg)}</dd></div>
              <div><dt>現在の株価</dt><dd class="num">${yen(h.price)}</dd></div>
              <div><dt>評価額</dt><dd class="num">${yen(h.value)}</dd></div>
            </dl>
          </li>`).join("")}</ul>
          <p class="tbl__note">損益は、まだ売っていない「含み益・含み損」です。売るまで確定しません。</p>`
          : `<p class="text-muted">まだ株を持っていません。銘柄を選んで「買う」を押してみましょう。</p>`}
      </section>`;
  }

  function historyPanel() {
    const trades = SA.storage.get().portfolio.trades.slice().reverse();
    const shown = trades.slice(0, 30);
    return `
      <section class="card">
        <div class="card__head"><h2 class="card__title">取引履歴</h2><span class="text-muted num">${trades.length}件</span></div>
        ${shown.length ? `<ul class="trade-hist">${shown.map((t) => {
          const c = M.company(t.id);
          return `<li class="trade-hist__item">
            <span class="badge ${t.side === "buy" ? "badge--buy" : "badge--sell"}">${t.side === "buy" ? "買" : "売"}</span>
            <span class="trade-hist__body">
              <span class="trade-hist__name">${esc(c ? c.name : "—")}<span class="trade-hist__day num">${(t.day || 0) + 1}日目</span></span>
              <span class="num text-muted">${yen(t.price)} × ${Number(t.shares).toLocaleString("ja-JP")}株 ＝ ${yen(t.amount)}</span>
              ${t.side === "sell" && typeof t.pnl === "number" ? `<span class="num ${cls(t.pnl)}">確定した損益 ${signedYen(t.pnl)}</span>` : ""}
            </span>
          </li>`;
        }).join("")}</ul>${trades.length > shown.length ? `<p class="tbl__note">新しい順に30件まで表示しています。</p>` : ""}`
          : `<p class="text-muted">まだ取引していません。</p>`}
      </section>`;
  }

  function body() {
    const day = M.day();
    return summary(day) + stockList(day) + orderPanel(day) + holdingsPanel() + historyPanel() + `
      <section class="card">
        <div class="card__head"><h2 class="card__title">ルールと注意</h2></div>
        <ul class="plain-list text-muted">
          <li>銘柄・株価はすべて学習用の架空のものです。値動きは決まった計算で作っています。</li>
          <li>売買は100株単位、その日の株価で必ず成立します（成行注文のイメージ）。</li>
          <li>手数料・税金は0円です。実際の取引ではかかります。</li>
          <li>銘柄のくわしい財務データは「<a class="link" href="#/analysis">企業分析練習</a>」で見られます。</li>
        </ul>
        <button class="btn btn--danger btn--block" type="button" data-reset>売買シミュレーションを最初からやり直す</button>
        <p class="tbl__note">現金を100万円に戻し、保有株・取引履歴・日付を消します。講義の学習記録やテストの履歴は消えません。</p>
      </section>`;
  }

  function page() {
    selected = selected && M.company(selected) ? selected : null;
    pending = null;
    flash = null;
    return {
      title: "売買シミュレーション",
      html: `<div id="trade-root">${body()}</div>`,
      mount(view) {
        const root = view.querySelector("#trade-root");

        // 画面の中身だけを描き直す（スクロール位置はそのまま）
        function redraw(focusOrder) {
          root.innerHTML = body();
          document.getElementById("topbar-cash").textContent = yen(SA.storage.get().portfolio.cash);
          if (focusOrder) {
            const o = root.querySelector("#order");
            if (o && o.getBoundingClientRect().top > window.innerHeight - 120) o.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }

        function readQty() {
          const input = root.querySelector("[data-qty]");
          const v = input ? SA.utils.parseNumber(input.value) : null;
          return v === null ? NaN : v;
        }

        root.addEventListener("input", (e) => {
          if (!e.target.matches("[data-qty]")) return;
          const v = readQty();
          qty = Number.isFinite(v) ? v : qty;
          const est = root.querySelector("[data-est]");
          const p = M.price(selected, M.day());
          est.textContent = Number.isInteger(v) && v > 0 ? `金額の目安：${yen(p * v)}` : "金額の目安：—";
        });

        root.addEventListener("click", (e) => {
          const t = e.target.closest("button");
          if (!t || t.disabled) return;

          if (t.dataset.pick) {
            selected = Number(t.dataset.pick);
            qty = 100; pending = null; flash = null;
            redraw(true);
          } else if (t.dataset.step) {
            const v = readQty();
            const base = Number.isFinite(v) ? Math.round(v / M.UNIT) * M.UNIT : 0;
            qty = Math.max(M.UNIT, base + Number(t.dataset.step));
            pending = null; flash = null;
            redraw();
          } else if (t.dataset.order) {
            const v = readQty();
            const r = M.check(t.dataset.order, selected, v);
            if (Number.isFinite(v)) qty = v;
            if (r.error) { pending = null; flash = { ok: false, text: r.error }; }
            else { pending = { side: t.dataset.order, shares: v }; flash = null; }
            redraw();
          } else if (t.hasAttribute("data-cancel")) {
            pending = null; flash = null;
            redraw();
          } else if (t.hasAttribute("data-confirm")) {
            const r = M.execute(pending.side, selected, pending.shares);
            if (r.error) flash = { ok: false, text: r.error };
            else flash = { ok: true, text: `${pending.side === "buy" ? "買い" : "売り"}注文が成立しました：${r.company.name} ${r.shares.toLocaleString("ja-JP")}株 × ${yen(r.price)} ＝ ${yen(r.amount)}${r.pnl !== null ? `（確定した損益 ${signedYen(r.pnl)}）` : ""}` };
            pending = null;
            redraw();
          } else if (t.hasAttribute("data-next")) {
            M.nextDay();
            pending = null;
            flash = selected ? { ok: true, text: `${M.day() + 1}日目になりました。株価が動きました。` } : null;
            redraw();
          } else if (t.hasAttribute("data-reset")) {
            if (confirm("売買シミュレーションを最初からやり直します。現金は100万円に戻り、保有株と取引履歴は消えます（講義の学習記録は消えません）。よろしいですか？")) {
              M.reset();
              selected = null; pending = null; flash = null; qty = 100;
              redraw();
              window.scrollTo(0, 0);
            }
          }
        });
      }
    };
  }

  return { page };
})();

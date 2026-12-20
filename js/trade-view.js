/*
 * 売買シミュレーションの画面（#/trade）
 * ------------------------------------------------------------
 * 上：資産のまとめと「時間を進める」ボタン（1日・1週間・1ヶ月・3ヶ月・半年）、イベント通知
 * 下：3つのタブ
 *   売買       … 銘柄の一覧・注文・保有株
 *   グラフ     … 銘柄ごとの株価の推移／資産全体の推移
 *   損益・履歴 … 資産と損益の分析・イベント履歴・取引履歴・やり直し
 * 計算と保存は market.js が行い、この画面は表示とボタンの動きを担当します。
 */
window.SA = window.SA || {};

SA.tradeView = (function () {
  const { esc, yen } = SA.utils;
  const M = SA.market;

  const sign = (v) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const signedYen = (v) => sign(v) + yen(Math.abs(v));
  const signedPct = (v, n = 2) => sign(v) + Math.abs(v).toFixed(n) + "%";
  const dayLabel = (d) => `${d + 1}日目（${M.dateOf(d)}）`;

  const PERIODS = [
    { days: 7, label: "1週間" },
    { days: 30, label: "1ヶ月" },
    { days: 90, label: "3ヶ月" },
    { days: 180, label: "半年" }
  ];
  const RANGES = [
    { days: 30, label: "1ヶ月" },
    { days: 90, label: "3ヶ月" },
    { days: 180, label: "半年" },
    { days: 0, label: "全期間" }
  ];

  // 画面の状態（ページを開いている間だけ覚えておく）
  let tab = "trade";       // trade / chart / pnl
  let selected = null;     // 注文する銘柄
  let orderHidden = false; // 注文パネルを閉じた状態
  let qty = 100;
  let pending = null;      // 確認中の注文 { side, shares }
  let flash = null;        // 注文の結果メッセージ
  let advanceAsk = null;   // 確認中の期間（日数）
  let result = null;       // 直前に時間を進めた結果
  let chartMode = "stock"; // stock / assets
  let chartId = 1;
  let range = 0;
  let chartData = null;    // グラフの数値（なぞって値を見るときに使う）

  /* ========== イベント通知 ========== */
  function eventItem(e) {
    const c = M.company(e.id);
    const crash = e.type === "crash";
    return `<li class="ev ${crash ? "ev--crash" : "ev--surge"}">
      <div class="ev__head"><span class="badge ${crash ? "badge--crash" : "badge--surge"}">${crash ? "暴落イベント" : "急騰イベント"}</span><span class="ev__date num">${dayLabel(e.day)}</span></div>
      <p class="ev__title">${esc(c.name)}の株価が大幅に${crash ? "下落" : "上昇"}しました</p>
      <p class="ev__nums num">${yen(e.before)} → ${yen(e.after)}　<strong class="${cls(e.rate)}">株価変動率：${signedPct(e.rate, 1)}</strong></p>
      ${e.held ? `<p class="ev__impact num">保有${e.held.toLocaleString("ja-JP")}株 → 評価損益への影響 <strong class="${cls(e.impact)}">${signedYen(e.impact)}</strong></p>` : `<p class="ev__impact text-muted">この銘柄は持っていなかったため、資産への影響はありません。</p>`}
    </li>`;
  }

  /* 通知に出す順番：持っている銘柄のイベントを先に、その中は新しい順 */
  function noticeOrder(list) {
    return list.slice().sort((a, b) => (b.held > 0) - (a.held > 0) || b.day - a.day || a.id - b.id);
  }

  /* ========== 上：まとめと時間を進める ========== */
  function top(d) {
    const s = M.summary();
    const atLimit = d >= M.MAX_DAYS;
    let advanceBox = "";
    if (advanceAsk) {
      advanceBox = `<div class="confirm" role="alertdialog" aria-labelledby="adv-title">
        <p class="confirm__title" id="adv-title">${PERIODS.find((p) => p.days === advanceAsk).label}（${advanceAsk}日）進めますか？</p>
        <p class="text-muted adv__note">${dayLabel(d)} → ${dayLabel(Math.min(d + advanceAsk, M.MAX_DAYS))}。途中の株価も1日ずつ動き、暴落・急騰が起こることがあります。進めた時間は元に戻せません。</p>
        <div class="action-col">
          <button class="btn btn--primary btn--block" type="button" data-adv-go>${advanceAsk}日進める</button>
          <button class="btn btn--ghost btn--block" type="button" data-adv-cancel>やめる</button>
        </div>
      </div>`;
    }
    let resultBox = "";
    if (result) {
      const diff = result.after - result.before;
      resultBox = `<div class="adv-result" role="status">
        <div class="adv-result__head"><p class="adv-result__title">${result.days}日進みました</p><button class="btn btn--ghost adv-result__close" type="button" data-result-close aria-label="閉じる">閉じる</button></div>
        <p class="text-muted num">${dayLabel(result.from)} → ${dayLabel(result.to)}</p>
        <p class="num">資産合計 ${yen(result.before)} → ${yen(result.after)}（<span class="${cls(diff)}">${signedYen(diff)}</span>）</p>
        ${result.events.length
          ? `<p class="adv-result__ev">この${result.days}日間に起きたイベント：${result.events.length}件</p><ul class="ev-list">${noticeOrder(result.events).slice(0, 5).map(eventItem).join("")}</ul>
             ${result.events.length > 5 ? `<p class="text-muted">ほか${result.events.length - 5}件。すべてのイベントは「損益・履歴」タブのイベント履歴で見られます。</p>` : ""}
             <button class="btn btn--ghost btn--block adv-result__more" type="button" data-tab="pnl" data-goto=".ev-history">イベント履歴を見る</button>`
          : `<p class="text-muted">この間に暴落・急騰のイベントは起きませんでした。</p>`}
        ${result.limit ? `<p class="order__msg order__msg--ng">シミュレーションは${M.MAX_DAYS.toLocaleString("ja-JP")}日（約10年）までです。続けるときは「損益・履歴」タブから最初からやり直してください。</p>` : ""}
      </div>`;
    }
    return `
      <section class="card card--accent trade-sum">
        <div class="trade-sum__day">
          <span class="trade-sum__daylabel">シミュレーション<br><span class="num">${M.dateOf(d)}</span></span>
          <span class="trade-sum__dayno num" data-day>${d + 1}日目</span>
        </div>
        <p class="kpi__label">資産合計（現金＋株の評価額）</p>
        <p class="trade-sum__total num" data-total>${yen(s.total)}</p>
        <p class="num ${cls(s.pnl)}" data-pnl>総合損益 ${signedYen(s.pnl)}（${signedPct(s.changeRate)}）</p>
        <dl class="facts facts--2">
          <div><dt>現金（買付余力）</dt><dd class="num" data-cash>${yen(s.cash)}</dd></div>
          <div><dt>株の評価額</dt><dd class="num">${yen(s.stock)}</dd></div>
        </dl>
        <p class="adv__label">時間を進める</p>
        <button class="btn btn--primary btn--block" type="button" data-next ${atLimit ? "disabled" : ""}>1日進める</button>
        <div class="adv-grid" role="group" aria-label="期間をまとめて進める">
          ${PERIODS.map((p) => `<button class="btn btn--ghost adv-grid__btn" type="button" data-adv="${p.days}" ${atLimit ? "disabled" : ""}>${p.label}</button>`).join("")}
        </div>
        ${advanceBox}${resultBox}
      </section>`;
  }

  /* ========== タブ：売買 ========== */
  function miniChart(id, d) {
    const s = M.series(id, d, 20);
    if (s.length < 2) return `<p class="mini-chart__empty text-muted">時間を進めると、株価の動きがグラフで見られます。</p>`;
    const W = 300, H = 72, max = Math.max(...s), min = Math.min(...s), span = max - min || 1;
    const pts = s.map((v, i) => `${(i / (s.length - 1) * W).toFixed(1)},${(H - 4 - (v - min) / span * (H - 8)).toFixed(1)}`).join(" ");
    const up = s[s.length - 1] >= s[0];
    return `<svg class="mini-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="直近${s.length}日の株価の動き（${yen(s[0])}→${yen(s[s.length - 1])}）">
      <polyline points="${pts}" fill="none" stroke="var(${up ? "--positive" : "--negative"})" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
      <p class="mini-chart__cap text-muted num">直近${s.length}日：高値 ${yen(max)} ・ 安値 ${yen(min)}</p>`;
  }

  function stockList(d) {
    const todayEv = M.events().filter((e) => e.day === d);
    return `
      <section class="card card--flush">
        <div class="card__head card__head--pad"><h2 class="card__title">銘柄（${d + 1}日目の株価）</h2><span class="badge badge--fiction">架空の銘柄</span></div>
        <ul class="stock-list">
          ${SA.COMPANIES.map((c) => {
            const p = M.price(c.id, d);
            const prev = d > 0 ? M.price(c.id, d - 1) : p;
            const diff = p - prev;
            const own = M.sharesOf(c.id);
            const ev = todayEv.find((e) => e.id === c.id);
            return `<li><button class="stock-row ${selected === c.id ? "is-selected" : ""}" type="button" data-pick="${c.id}" aria-pressed="${selected === c.id}">
              <span class="stock-row__body">
                <span class="stock-row__name">${esc(c.name)}<span class="co-row__code num">${esc(c.code)}</span></span>
                <span class="stock-row__meta">${esc(M.styleOf(c).label)}${own ? ` ・ <span class="text-accent">${own.toLocaleString("ja-JP")}株 保有</span>` : ""}${ev ? ` <span class="badge ${ev.type === "crash" ? "badge--crash" : "badge--surge"}">${ev.type === "crash" ? "暴落" : "急騰"}</span>` : ""}</span>
              </span>
              <span class="stock-row__price">
                <span class="num stock-row__now">${yen(p)}</span>
                <span class="num stock-row__chg ${cls(diff)}">${d > 0 ? `${sign(diff)}${Math.abs(diff).toLocaleString("ja-JP")}（${signedPct(diff / prev * 100)}）` : "前日比 —"}</span>
              </span>
            </button></li>`;
          }).join("")}
        </ul>
      </section>`;
  }

  function orderPanel(d) {
    if (!selected) {
      if (orderHidden) return flash ? `<p class="order__msg order__msg--ok" role="status">${esc(flash.text)}</p>` : "";
      return `<section class="card order order--empty" id="order"><p class="text-muted">上の銘柄を押すと、ここで注文できます。</p></section>`;
    }
    const c = M.company(selected);
    const p = M.price(c.id, d);
    const own = M.sharesOf(c.id);
    const cash = SA.storage.get().portfolio.cash;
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
        <div class="card__head"><h2 class="card__title">注文：${esc(c.name)}</h2><div class="order__head-actions"><span class="num order__price">${yen(p)}</span><button class="btn btn--ghost order__close" type="button" data-close-order aria-label="注文パネルを閉じる">×</button></div></div>
        ${miniChart(c.id, d)}
        <p class="order__own text-muted">保有：<span class="num">${own.toLocaleString("ja-JP")}株</span> ・ 現金：<span class="num">${yen(cash)}</span></p>
        <div class="field">
          <label class="field__label" for="qty">株数（100株単位）</label>
          <div class="stepper">
            <button class="btn btn--ghost stepper__btn" type="button" data-step="-100" aria-label="100株減らす">−100</button>
            <span class="field__row stepper__input"><input class="field__input num" id="qty" type="text" inputmode="numeric" autocomplete="off" value="${qty}" data-qty><span class="field__unit">株</span></span>
            <button class="btn btn--ghost stepper__btn" type="button" data-step="100" aria-label="100株増やす">＋100</button>
          </div>
        </div>
        <p class="order__est num" data-est>金額の目安：${yen(p * qty)}</p>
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
          <p class="tbl__note">損益は、まだ売っていない「含み損益」です。売るまで確定しません。</p>`
          : `<p class="text-muted">まだ株を持っていません。銘柄を選んで「買う」を押してみましょう。</p>`}
      </section>`;
  }

  /* ========== タブ：グラフ ========== */

  /* 点が多すぎるときは間引く（最高値・最安値・イベントの日は必ず残す） */
  function thin(idx, values, keep) {
    if (idx.length <= 240) return idx;
    const stepN = Math.ceil(idx.length / 240);
    const set = new Set(keep);
    let iMax = 0, iMin = 0;
    values.forEach((v, i) => { if (v > values[iMax]) iMax = i; if (v < values[iMin]) iMin = i; });
    set.add(idx[iMax]); set.add(idx[iMin]); set.add(idx[0]); set.add(idx[idx.length - 1]);
    idx.forEach((d, i) => { if (i % stepN === 0) set.add(d); });
    return [...set].sort((a, b) => a - b);
  }

  function chartPanel(d) {
    const from = range ? Math.max(0, d - range + 1) : 0;
    let values, ref = null, refLabel = "", evs = [], unit = "円", title;
    if (chartMode === "assets") {
      values = M.snaps().slice(from, d + 1).map((x) => x[0]);
      ref = SA.storage.INITIAL_CASH; refLabel = "はじめの100万円";
      title = "資産合計の推移";
    } else {
      const c = M.company(chartId);
      values = M.series(c.id, d, d - from + 1);
      const h = M.holdings().find((x) => x.company.id === c.id);
      if (h) { ref = h.avg; refLabel = "購入時の株価（平均取得単価）"; }
      evs = M.events().filter((e) => e.id === c.id && e.day >= from && e.day <= d);
      title = `${c.name}の株価の推移`;
    }
    const days = values.map((_, i) => from + i);
    const first = values[0], last = values[values.length - 1];
    let max = Math.max(...values), min = Math.min(...values);
    const iMax = values.indexOf(max), iMin = values.indexOf(min);
    const lo = Math.min(min, ref === null ? min : ref), hi = Math.max(max, ref === null ? max : ref);
    const pad = (hi - lo) * 0.08 || Math.max(1, hi * 0.02);
    const yMin = lo - pad, yMax = hi + pad;
    const W = 320, H = 190, L = 6, R = 314, T = 12, B = 162;
    const x = (i) => values.length < 2 ? (L + R) / 2 : L + (i / (values.length - 1)) * (R - L);
    const y = (v) => B - (v - yMin) / (yMax - yMin) * (B - T);
    const keep = evs.map((e) => e.day);
    const use = thin(days, values, keep);
    const pts = use.map((dd) => `${x(dd - from).toFixed(1)},${y(values[dd - from]).toFixed(1)}`).join(" ");
    const color = last >= first ? "var(--positive)" : "var(--negative)";
    chartData = { from, values, x, y, W, unit, mode: chartMode };
    const changeRate = (last - first) / first * 100;

    const svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}：${dayLabel(from)}の${yen(first)}から${dayLabel(d)}の${yen(last)}">
      <line x1="${L}" x2="${R}" y1="${y(max).toFixed(1)}" y2="${y(max).toFixed(1)}" class="chart__grid"/>
      <line x1="${L}" x2="${R}" y1="${y(min).toFixed(1)}" y2="${y(min).toFixed(1)}" class="chart__grid"/>
      ${ref !== null ? `<line x1="${L}" x2="${R}" y1="${y(ref).toFixed(1)}" y2="${y(ref).toFixed(1)}" class="chart__ref"/>` : ""}
      ${values.length > 1 ? `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>` : `<circle cx="${x(0)}" cy="${y(first)}" r="3" fill="${color}"/>`}
      ${evs.map((e) => `<circle cx="${x(e.day - from).toFixed(1)}" cy="${y(values[e.day - from]).toFixed(1)}" r="5" class="chart__ev chart__ev--${e.type}"/>`).join("")}
      <line class="chart__cursor" data-cursor x1="0" x2="0" y1="${T}" y2="${B}" visibility="hidden"/>
      <circle class="chart__dot" data-dot r="4" cx="0" cy="0" visibility="hidden"/>
      <text x="${L}" y="${H - 8}" class="chart__axis">${M.dateOf(from)}</text>
      <text x="${R}" y="${H - 8}" class="chart__axis" text-anchor="end">${M.dateOf(d)}</text>
      <rect class="chart__hit" data-hit x="0" y="0" width="${W}" height="${B + 6}" fill="transparent"/>
    </svg>`;

    const stats = chartMode === "assets" ? `
      <dl class="facts facts--2 facts--sm">
        <div><dt>現在の資産合計</dt><dd class="num">${yen(last)}</dd></div>
        <div><dt>期間の変化率</dt><dd class="num ${cls(changeRate)}">${signedPct(changeRate)}</dd></div>
        <div><dt>期間中の最高</dt><dd class="num">${yen(max)}<span class="facts__sub">${dayLabel(from + iMax)}</span></dd></div>
        <div><dt>期間中の最低</dt><dd class="num">${yen(min)}<span class="facts__sub">${dayLabel(from + iMin)}</span></dd></div>
      </dl>` : `
      <dl class="facts facts--2 facts--sm">
        <div><dt>現在の株価</dt><dd class="num">${yen(last)}</dd></div>
        <div><dt>購入時の株価</dt><dd class="num">${ref === null ? "—（保有なし）" : yen(ref)}${ref === null ? "" : `<span class="facts__sub">平均取得単価</span>`}</dd></div>
        <div><dt>期間中の最高値</dt><dd class="num">${yen(max)}<span class="facts__sub">${dayLabel(from + iMax)}</span></dd></div>
        <div><dt>期間中の最安値</dt><dd class="num">${yen(min)}<span class="facts__sub">${dayLabel(from + iMin)}</span></dd></div>
        <div><dt>期間の${changeRate >= 0 ? "上昇率" : "下落率"}</dt><dd class="num ${cls(changeRate)}">${signedPct(changeRate)}</dd></div>
        <div><dt>暴落・急騰</dt><dd class="num">${evs.filter((e) => e.type === "crash").length}回・${evs.filter((e) => e.type === "surge").length}回</dd></div>
      </dl>`;

    return `
      <section class="card">
        <div class="seg" role="group" aria-label="グラフの種類">
          <button class="seg__btn ${chartMode === "stock" ? "is-active" : ""}" type="button" data-cmode="stock" aria-pressed="${chartMode === "stock"}">銘柄ごと</button>
          <button class="seg__btn ${chartMode === "assets" ? "is-active" : ""}" type="button" data-cmode="assets" aria-pressed="${chartMode === "assets"}">資産全体</button>
        </div>
        ${chartMode === "stock" ? `<div class="chips chips--tight" role="group" aria-label="銘柄を選ぶ">${SA.COMPANIES.map((c) => `<button class="chip ${chartId === c.id ? "is-active" : ""}" type="button" data-cid="${c.id}" aria-pressed="${chartId === c.id}">${esc(c.name)}</button>`).join("")}</div>` : ""}
        <div class="chips chips--tight" role="group" aria-label="表示する期間">${RANGES.map((r) => `<button class="chip ${range === r.days ? "is-active" : ""}" type="button" data-range="${r.days}" aria-pressed="${range === r.days}">${r.label}</button>`).join("")}</div>
        <h2 class="card__title chart__title">${esc(title)}</h2>
        <p class="chart__read num" data-read aria-live="polite">${dayLabel(d)}：${yen(last)}</p>
        <div class="chart__wrap">${svg}</div>
        <p class="chart__legend text-muted">
          ${ref !== null ? `<span class="lg lg--ref"></span>${esc(refLabel)}　` : ""}
          ${chartMode === "stock" ? `<span class="lg lg--crash"></span>暴落　<span class="lg lg--surge"></span>急騰　` : ""}
          グラフを指でなぞると、その日の値が見られます。
        </p>
        ${stats}
      </section>`;
  }

  /* ========== タブ：損益・履歴 ========== */
  function pnlPanel() {
    const s = M.summary();
    const row = (label, v, note, color) => `<div><dt>${label}<span class="facts__sub">${note}</span></dt><dd class="num ${color ? cls(v) : ""}">${color ? signedYen(v) : yen(v)}</dd></div>`;
    return `
      <section class="card">
        <div class="card__head"><h2 class="card__title">資産と損益の分析</h2></div>
        <dl class="facts">
          ${row("現金残高", s.cash, "", false)}
          ${row("保有株評価額", s.stock, "現在の株価 × 保有株数", false)}
          ${row("総資産", s.total, "現金残高 ＋ 保有株評価額", false)}
          ${row("含み損益", s.unrealized, "保有株の評価額 − 取得原価（まだ確定していない）", true)}
          ${row("実現損益", s.realized, "売却で確定した損益の合計", true)}
          ${row("総合損益", s.pnl, "含み損益 ＋ 実現損益", true)}
          <div><dt>総資産の変化率<span class="facts__sub">はじめの100万円と比べて</span></dt><dd class="num ${cls(s.changeRate)}">${signedPct(s.changeRate)}</dd></div>
        </dl>
        <p class="tbl__note">保有株の取得原価の合計：${yen(s.cost)}。手数料・税金は0円の設定です。</p>
      </section>`;
  }

  function eventHistory() {
    const evs = M.events().slice().reverse();
    const shown = evs.slice(0, 50);
    return `
      <section class="card ev-history">
        <div class="card__head"><h2 class="card__title">イベント履歴</h2><span class="text-muted num">${evs.length}件</span></div>
        ${shown.length ? `<ul class="ev-list">${shown.map(eventItem).join("")}</ul>${evs.length > shown.length ? `<p class="tbl__note">新しい順に50件まで表示しています。</p>` : ""}`
          : `<p class="text-muted">まだ暴落・急騰のイベントは起きていません。時間を進めると、まれに起こります。</p>`}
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
              <span class="trade-hist__name">${esc(c ? c.name : "—")}<span class="trade-hist__day num">${dayLabel(t.day || 0)}</span></span>
              <span class="num text-muted">${yen(t.price)} × ${Number(t.shares).toLocaleString("ja-JP")}株 ＝ ${yen(t.amount)}</span>
              ${t.side === "sell" && typeof t.pnl === "number" ? `<span class="num ${cls(t.pnl)}">確定した損益 ${signedYen(t.pnl)}</span>` : ""}
            </span>
          </li>`;
        }).join("")}</ul>${trades.length > shown.length ? `<p class="tbl__note">新しい順に30件まで表示しています。</p>` : ""}`
          : `<p class="text-muted">まだ取引していません。</p>`}
      </section>`;
  }

  function rulesPanel() {
    return `
      <section class="card">
        <div class="card__head"><h2 class="card__title">ルールと注意</h2></div>
        <ul class="plain-list text-muted">
          <li>銘柄・株価はすべて学習用の架空のものです。値動きの大きさや暴落・急騰の起こりやすさは学習用の仮想シナリオで、実際の市場の統計や将来の予測ではありません。</li>
          <li>時間は「進める」ボタンを押したときだけ進みます。決まった株価は保存され、あとから変わりません。</li>
          <li>土日・祝日も1日として数えます。シミュレーションは${M.MAX_DAYS.toLocaleString("ja-JP")}日（約10年）まで進められます。</li>
          <li>売買は100株単位、その日の株価で必ず成立します（成行注文のイメージ）。手数料・税金は0円です。</li>
          <li>銘柄のくわしい財務データは「<a class="link" href="#/analysis">企業分析練習</a>」で見られます。</li>
        </ul>
        <button class="btn btn--danger btn--block" type="button" data-reset>売買シミュレーションを最初からやり直す</button>
        <p class="tbl__note">現金を100万円に戻し、保有株・取引履歴・株価の履歴・イベント履歴・日付を消します。講義の学習記録やテストの履歴は消えません。</p>
      </section>`;
  }

  function body() {
    const d = M.day();
    const tabs = [["trade", "売買"], ["chart", "グラフ"], ["pnl", "損益・履歴"]];
    let content;
    if (tab === "chart") content = chartPanel(d);
    else if (tab === "pnl") content = pnlPanel() + eventHistory() + historyPanel() + rulesPanel();
    else content = stockList(d) + orderPanel(d) + holdingsPanel();
    return `
      <div class="seg seg--tabs" role="tablist" aria-label="売買シミュレーションの表示">
        ${tabs.map(([k, l]) => `<button class="seg__btn ${tab === k ? "is-active" : ""}" type="button" role="tab" aria-selected="${tab === k}" data-tab="${k}">${l}</button>`).join("")}
      </div>
      ${top(d)}
      <div id="trade-tab">${content}</div>`;
  }

  function page() {
    selected = selected && M.company(selected) ? selected : null;
    pending = null; flash = null; advanceAsk = null; result = null;
    return {
      title: "売買シミュレーション",
      html: `<div id="trade-root">${body()}</div>`,
      mount(view) {
        const root = view.querySelector("#trade-root");

        // 画面の中身だけを描き直す（スクロール位置はそのまま）
        function redraw(scrollTo) {
          root.innerHTML = body();
          document.getElementById("topbar-cash").textContent = yen(SA.storage.get().portfolio.cash);
          if (scrollTo) {
            const el = root.querySelector(scrollTo);
            if (el) {
              const top = el.getBoundingClientRect().top;
              if (top < 60 || top > window.innerHeight - 120) el.scrollIntoView({ block: "start" });
            }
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
          est.textContent = Number.isInteger(v) && v > 0 ? `金額の目安：${yen(M.price(selected, M.day()) * v)}` : "金額の目安：—";
        });

        // グラフを指でなぞると、その日の値を表示する
        function readout(e) {
          const hit = e.target.closest && e.target.closest("[data-hit]");
          if (!hit || !chartData) return;
          const svg = hit.ownerSVGElement;
          const box = svg.getBoundingClientRect();
          const px = (e.clientX - box.left) / box.width * chartData.W;
          const n = chartData.values.length;
          let i = 0;
          for (let k = 0; k < n; k++) if (Math.abs(chartData.x(k) - px) < Math.abs(chartData.x(i) - px)) i = k;
          const v = chartData.values[i];
          const cur = svg.querySelector("[data-cursor]"), dot = svg.querySelector("[data-dot]");
          cur.setAttribute("x1", chartData.x(i)); cur.setAttribute("x2", chartData.x(i)); cur.setAttribute("visibility", "visible");
          dot.setAttribute("cx", chartData.x(i)); dot.setAttribute("cy", chartData.y(v)); dot.setAttribute("visibility", "visible");
          root.querySelector("[data-read]").textContent = `${dayLabel(chartData.from + i)}：${yen(v)}`;
        }
        root.addEventListener("pointerdown", readout);
        root.addEventListener("pointermove", readout);

        root.addEventListener("click", (e) => {
          const t = e.target.closest("button");
          if (!t || t.disabled) return;
          const ds = t.dataset;

          if (ds.tab) { tab = ds.tab; redraw(ds.goto || null); return; }
          if (ds.cmode) { chartMode = ds.cmode; redraw(); return; }
          if (ds.cid) { chartId = Number(ds.cid); redraw(); return; }
          if (ds.range !== undefined) { range = Number(ds.range); redraw(); return; }

          if (t.hasAttribute("data-next")) {
            result = M.advance(1); advanceAsk = null; pending = null; flash = null;
            redraw(".adv-result");
          } else if (ds.adv) {
            advanceAsk = Number(ds.adv); result = null;
            redraw(".confirm");
          } else if (t.hasAttribute("data-adv-cancel")) {
            advanceAsk = null; redraw();
          } else if (t.hasAttribute("data-adv-go")) {
            result = M.advance(advanceAsk); advanceAsk = null; pending = null; flash = null;
            redraw(".adv-result");
          } else if (t.hasAttribute("data-result-close")) {
            result = null; redraw();
          } else if (t.hasAttribute("data-close-order")) {
            selected = null; pending = null; flash = null; orderHidden = true;
            redraw();
          } else if (ds.pick) {
            selected = Number(ds.pick); qty = 100; pending = null; flash = null; orderHidden = false;
            redraw("#order");
          } else if (ds.step) {
            const v = readQty();
            const base = Number.isFinite(v) ? Math.round(v / M.UNIT) * M.UNIT : 0;
            qty = Math.max(M.UNIT, base + Number(ds.step));
            pending = null; flash = null;
            redraw();
          } else if (ds.order) {
            const v = readQty();
            const r = M.check(ds.order, selected, v);
            if (Number.isFinite(v)) qty = v;
            if (r.error) { pending = null; flash = { ok: false, text: r.error }; }
            else { pending = { side: ds.order, shares: v }; flash = null; }
            redraw();
          } else if (t.hasAttribute("data-cancel")) {
            pending = null; flash = null; redraw();
          } else if (t.hasAttribute("data-confirm")) {
            const r = M.execute(pending.side, selected, pending.shares);
            if (r.error) {
              flash = { ok: false, text: r.error };
            } else {
              flash = { ok: true, text: `${pending.side === "buy" ? "買い" : "売り"}注文が成立しました：${r.company.name} ${r.shares.toLocaleString("ja-JP")}株 × ${yen(r.price)} ＝ ${yen(r.amount)}${r.pnl !== null ? `（確定した損益 ${signedYen(r.pnl)}）` : ""}` };
              selected = null;
              orderHidden = true;
            }
            pending = null;
            redraw();
          } else if (t.hasAttribute("data-reset")) {
            if (confirm("売買シミュレーションを最初からやり直します。現金は100万円に戻り、保有株・取引履歴・株価とイベントの履歴は消えます（講義の学習記録やテストの履歴は消えません）。よろしいですか？")) {
              M.reset();
              selected = null; orderHidden = false; pending = null; flash = null; qty = 100; result = null; advanceAsk = null; tab = "trade";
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

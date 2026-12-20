/*
 * 架空企業の指標計算と、売買シミュレーションのしくみ
 * ------------------------------------------------------------
 * ・指標（EPS・PER・PBR・ROE など）を会社のデータから計算する
 * ・「次の日へ進む」で動く株価を作る（いつ開いても同じ動きになるよう、決まった計算で作る）
 * ・買う・売る・リセットの処理（保存データの portfolio を書きかえる）
 *
 * 外部の株価データやサービスは一切使いません。
 */
window.SA = window.SA || {};

SA.market = (function () {
  const UNIT = 100; // 売買単位（100株）
  const store = SA.storage;

  function company(id) {
    return SA.COMPANIES.find((c) => c.id === Number(id));
  }

  /* ---------- 指標の計算（億円・万株を円・株に直して計算） ---------- */
  function metrics(c) {
    const net = c.years.net[2] * 1e8;
    const shares = c.shares * 1e4;
    const eps = net / shares;
    const bps = c.equity * 1e8 / shares;
    return {
      eps,
      bps,
      per: eps > 0 ? c.price / eps : null,        // 赤字のときPERは計算しない
      pbr: c.price / bps,
      roe: c.years.net[2] / c.equity * 100,
      dividendYield: c.dps / c.price * 100,
      payout: eps > 0 ? c.dps / eps * 100 : null,
      equityRatio: c.equity / c.assets * 100,
      opMargin: c.years.op[2] / c.years.sales[2] * 100,
      marketCap: c.price * shares / 1e8           // 時価総額（億円）
    };
  }

  /* ---------- 株価の動き ---------- */

  // 決まった数（seed）から、毎回同じ順番の「でたらめな数」を作る
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const cache = {}; // 会社ごとに計算済みの株価を覚えておく

  /* day日目の株価（0日目＝分析に使う株価） */
  function price(id, day) {
    const c = company(id);
    if (!c) return 0;
    day = Math.max(0, Math.floor(day || 0));
    let e = cache[c.id];
    if (!e) e = cache[c.id] = { list: [c.price], next: rng(c.move.seed) };
    while (e.list.length <= day) {
      const prev = e.list[e.list.length - 1];
      const z = (e.next() + e.next() + e.next() - 1.5) * 2; // だいたい −3〜＋3
      let p = Math.round(prev * (1 + c.move.drift + c.move.vol * z));
      p = Math.max(p, Math.round(c.price * 0.2), 1);     // 下がりすぎないようにする
      e.list.push(p);
    }
    return e.list[day];
  }

  /* 直近 n 日分の株価（グラフ用） */
  function series(id, day, n) {
    const out = [];
    for (let d = Math.max(0, day - n + 1); d <= day; d++) out.push(price(id, d));
    return out;
  }

  /* ---------- 保有株と資産 ---------- */

  function portfolio() {
    return store.get().portfolio;
  }

  function day() {
    const d = portfolio().day;
    return typeof d === "number" && Number.isFinite(d) && d >= 0 ? Math.floor(d) : 0;
  }

  /* 保有株の一覧（株数が正しくないものや、存在しない会社は除く） */
  function holdings() {
    const h = portfolio().holdings || {};
    const d = day();
    return Object.keys(h).map((id) => {
      const c = company(id);
      const x = h[id];
      if (!c || !x || !(x.shares > 0) || !(x.cost >= 0)) return null;
      const now = price(c.id, d);
      const value = now * x.shares;
      return { company: c, shares: x.shares, cost: x.cost, avg: x.cost / x.shares, price: now, value, pnl: value - x.cost, pnlRate: x.cost ? (value - x.cost) / x.cost * 100 : 0 };
    }).filter(Boolean);
  }

  function stockValue() {
    return holdings().reduce((s, h) => s + h.value, 0);
  }

  function totalAssets() {
    return portfolio().cash + stockValue();
  }

  function sharesOf(id) {
    const x = (portfolio().holdings || {})[id];
    return x && x.shares > 0 ? x.shares : 0;
  }

  /* ---------- 注文 ---------- */

  /* 注文の内容を確認する。問題があれば error に理由を入れて返す */
  function check(side, id, shares) {
    const c = company(id);
    if (!c) return { error: "銘柄を選んでください。" };
    if (!Number.isInteger(shares) || shares <= 0) return { error: "株数を入力してください。" };
    if (shares % UNIT !== 0) return { error: "株数は100株単位で入力してください。" };
    const p = price(c.id, day());
    const amount = p * shares;
    const cash = portfolio().cash;
    if (side === "buy" && amount > cash) return { error: `現金が足りません（必要 ${SA.utils.yen(amount)}・現金 ${SA.utils.yen(cash)}）。` };
    if (side === "sell" && shares > sharesOf(c.id)) return { error: `持っている株数（${sharesOf(c.id).toLocaleString("ja-JP")}株）より多くは売れません。` };
    return { company: c, price: p, shares, amount, cashAfter: side === "buy" ? cash - amount : cash + amount };
  }

  /* 注文を実行する（手数料・税金は0円の設定） */
  function execute(side, id, shares) {
    const r = check(side, id, shares);
    if (r.error) return r;
    let pnl = null;
    store.update((s) => {
      const pf = s.portfolio;
      const key = String(r.company.id);
      const cur = pf.holdings[key] && pf.holdings[key].shares > 0 ? pf.holdings[key] : { shares: 0, cost: 0 };
      if (side === "buy") {
        pf.cash -= r.amount;
        pf.holdings[key] = { shares: cur.shares + shares, cost: cur.cost + r.amount };
      } else {
        const costPart = Math.round(cur.cost * shares / cur.shares); // 売った株数ぶんの取得金額
        pnl = r.amount - costPart;
        pf.cash += r.amount;
        const left = cur.shares - shares;
        if (left > 0) pf.holdings[key] = { shares: left, cost: cur.cost - costPart };
        else delete pf.holdings[key];
      }
      pf.trades.push({ at: new Date().toISOString(), day: day(), id: r.company.id, side, shares, price: r.price, amount: r.amount, pnl });
    });
    return Object.assign(r, { pnl });
  }

  function nextDay() {
    store.update((s) => { s.portfolio.day = day() + 1; });
  }

  /* 売買シミュレーションだけを最初に戻す（学習記録は消さない） */
  function reset() {
    store.update((s) => { s.portfolio = { cash: store.INITIAL_CASH, holdings: {}, trades: [], day: 0 }; });
  }

  return { UNIT, company, metrics, price, series, day, holdings, stockValue, totalAssets, sharesOf, check, execute, nextDay, reset };
})();

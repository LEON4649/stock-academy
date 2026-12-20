/*
 * 架空企業の指標計算と、売買シミュレーションのしくみ
 * ------------------------------------------------------------
 * ・指標（EPS・PER・PBR・ROE など）を会社のデータから計算する
 * ・時間を進めると、1日ずつ株価を動かす（暴落・急騰のイベントもまれに起こる）
 * ・買う・売る・リセットの処理
 *
 * 【保存場所】
 *   stockAcademy        … 学習記録など（既存）。売買の portfolio（現金・保有株・取引履歴・何日目か）もここ（段階③から変更なし）
 *   stockAcademyMarket  … 段階④で追加。株価の履歴・イベント履歴・日ごとの資産など、シミュレーション専用のデータ
 *   2つを分けているので、シミュレーションのデータを消しても学習記録には影響しません。
 *
 * 【株価の決め方】
 *   乱数で決めた結果はその場で保存します。再読み込みしても、過去の株価が変わることはありません。
 *   値動きの数値は学習用の仮想シナリオで、実際の市場の統計や将来の予測ではありません。
 *
 * 外部の株価データやサービスは一切使いません。
 */
window.SA = window.SA || {};

SA.market = (function () {
  const UNIT = 100;          // 売買単位（100株）
  const MAX_DAYS = 3650;     // 進められるのは10年（3,650日）まで（保存データが増えすぎないように）
  const KEY = "stockAcademyMarket";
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

  /* ========== 値動きのエンジン ========== */

  /*
   * 値動きのタイプ（学習用の仮想シナリオ）
   *   up / down … 通常の日に上がる・下がる確率（残りは「停滞」）
   *   scale     … 通常の動きの大きさ（1なら最大3%、0.5なら最大1.5%）
   *   event     … 1日あたりの暴落・急騰イベントの確率
   *   crash     … イベントのうち暴落になる割合
   *   cycle     … 景気の良し悪しで上がりやすさが変わる度合い（景気敏感型だけ）
   */
  const STYLES = {
    stable:   { label: "安定型",     up: 0.47, down: 0.40, scale: 0.5,  event: 0.002, crash: 0.5,  cycle: 0 },
    growth:   { label: "成長型",     up: 0.52, down: 0.38, scale: 0.8,  event: 0.005, crash: 0.4,  cycle: 0 },
    balanced: { label: "バランス型", up: 0.48, down: 0.42, scale: 0.65, event: 0.004, crash: 0.5,  cycle: 0 },
    cyclical: { label: "景気敏感型", up: 0.46, down: 0.42, scale: 0.8,  event: 0.006, crash: 0.5,  cycle: 0.08 },
    risky:    { label: "高リスク型", up: 0.45, down: 0.45, scale: 1.0,  event: 0.012, crash: 0.55, cycle: 0 }
  };
  const EVENT_MIN = 12, EVENT_MAX = 25;   // 暴落・急騰の大きさ（%）
  const FLOOR = 0.1, CEIL = 6;            // 株価は最初の株価の0.1倍〜6倍の範囲におさめる（暴走を防ぐ）

  function styleOf(c) {
    return STYLES[c.style] || STYLES.balanced;
  }

  /*
   * 1日分の値動きを決める（乱数 rnd は 0以上1未満の数を返す関数）
   *   prev: 前の日の株価 / base: 最初の株価 / cycle: 景気（+1＝好景気、−1＝不景気）
   *   戻り値 { price: 新しい株価, kind: "up" | "down" | "flat" | "crash" | "surge" }
   */
  function step(style, prev, base, cycle, rnd) {
    const s = STYLES[style] || STYLES.balanced;
    let kind, pct;
    if (rnd() < s.event) {
      kind = rnd() < s.crash ? "crash" : "surge";
      const size = EVENT_MIN + rnd() * (EVENT_MAX - EVENT_MIN);
      pct = kind === "crash" ? -size : size;
    } else {
      let up = s.up + s.cycle * (cycle || 0);
      let down = s.down - s.cycle * (cycle || 0);
      const ratio = prev / base;
      if (ratio > 3) { up -= 0.08; down += 0.08; }          // 上がりすぎたら下がりやすく
      if (ratio < 0.35) { up += 0.08; down -= 0.08; }       // 下がりすぎたら上がりやすく
      const r = rnd();
      const size = 0.1 + rnd() * (3 * s.scale - 0.1);       // 0.1%〜（最大3%）
      if (r < up) { kind = "up"; pct = size; }
      else if (r < up + down) { kind = "down"; pct = -size; }
      else { kind = "flat"; pct = (rnd() - 0.5) * 0.2; }   // 停滞：±0.1%未満
    }
    let price = Math.round(prev * (1 + pct / 100));
    price = Math.min(Math.max(price, Math.ceil(base * FLOOR), 1), Math.floor(base * CEIL));
    if (kind === "up" && price <= prev) price = Math.min(prev + 1, Math.floor(base * CEIL));
    if (kind === "down" && price >= prev) price = Math.max(prev - 1, Math.ceil(base * FLOOR), 1);
    return { price, kind };
  }

  /* 段階③の値動き（その時に進めた日の株価を、同じ値で復元するためだけに使う） */
  function legacyRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function legacyPath(c, days) {
    const out = [c.price];
    const next = legacyRng(c.move.seed);
    while (out.length <= days) {
      const prev = out[out.length - 1];
      const z = (next() + next() + next() - 1.5) * 2;
      let p = Math.round(prev * (1 + c.move.drift + c.move.vol * z));
      out.push(Math.max(p, Math.round(c.price * 0.2), 1));
    }
    return out;
  }

  /* ========== シミュレーション専用データ（stockAcademyMarket） ========== */
  /*
   * {
   *   v: 1,
   *   start: "2026-12-20",                 … シミュレーション開始日（1日目の日付）
   *   prices: { "1": [1560, 1575, …], … }, … 日ごとの各社の株価（添字＝何日目−1）
   *   snaps: [[総資産, 評価額, 含み損益, 実現損益], …]  … 日ごとの資産（その日の終わりの状態）
   *   events: [{ day, id, type, before, after, rate, held, impact }, …] … 暴落・急騰の履歴
   *   cycle: { s: 1 }                      … 景気（+1 好景気 / −1 不景気）
   * }
   */
  let md = null;

  const isArr = Array.isArray;
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  function fresh() {
    const prices = {};
    SA.COMPANIES.forEach((c) => { prices[c.id] = [c.price]; });
    return { v: 1, start: todayISO(), prices, snaps: [], events: [], cycle: { s: 1 } };
  }

  function readSaved() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const x = JSON.parse(raw);
      if (!x || typeof x !== "object" || !x.prices || typeof x.prices !== "object") return null;
      const ok = SA.COMPANIES.every((c) => isArr(x.prices[c.id]) && x.prices[c.id].length && x.prices[c.id].every((p) => Number.isFinite(p) && p > 0));
      if (!ok) return null;
      return {
        v: 1,
        start: /^\d{4}-\d{2}-\d{2}$/.test(x.start) ? x.start : todayISO(),
        prices: x.prices,
        snaps: isArr(x.snaps) ? x.snaps : [],
        events: isArr(x.events) ? x.events.filter((e) => e && Number.isFinite(e.day) && company(e.id)) : [],
        cycle: x.cycle && (x.cycle.s === 1 || x.cycle.s === -1) ? x.cycle : { s: 1 }
      };
    } catch (e) {
      console.warn("シミュレーションのデータを読み込めませんでした。", e);
      return null;
    }
  }

  function saveMarket() {
    try {
      localStorage.setItem(KEY, JSON.stringify(md));
    } catch (e) {
      console.warn("シミュレーションのデータを保存できませんでした。", e);
    }
  }

  function portfolio() {
    return store.get().portfolio;
  }

  function day() {
    const d = portfolio().day;
    return typeof d === "number" && Number.isFinite(d) && d >= 0 ? Math.min(Math.floor(d), MAX_DAYS) : 0;
  }

  /* 取引の記録を最初からたどり直して、日ごとの資産を作る（保存データが無い・合わないときだけ使う） */
  function replaySnaps(last) {
    const trades = portfolio().trades.filter((t) => t && company(t.id) && Number.isFinite(t.shares) && Number.isFinite(t.price));
    let cash = store.INITIAL_CASH, realized = 0, k = 0;
    const hold = {};
    const out = [];
    for (let d = 0; d <= last; d++) {
      while (k < trades.length && (trades[k].day || 0) <= d) {
        const t = trades[k++];
        const h = hold[t.id] || (hold[t.id] = { shares: 0, cost: 0 });
        if (t.side === "buy") { cash -= t.amount; h.shares += t.shares; h.cost += t.amount; }
        else if (h.shares > 0) {
          const part = Math.round(h.cost * Math.min(t.shares, h.shares) / h.shares);
          cash += t.amount; realized += t.amount - part; h.cost -= part; h.shares -= Math.min(t.shares, h.shares);
        }
      }
      let stock = 0, cost = 0;
      Object.keys(hold).forEach((id) => { if (hold[id].shares > 0) { stock += md.prices[id][d] * hold[id].shares; cost += hold[id].cost; } });
      out.push([cash + stock, stock, stock - cost, realized]);
    }
    return out;
  }

  /*
   * データをそろえる：portfolio の「何日目か」と、株価・資産の履歴の長さを合わせる。
   * ・段階③までのデータ（株価履歴なし）→ それまでの日の株価を段階③と同じ計算で復元
   * ・「すべての記録を消す」などで日付が戻った → 先の日の履歴を切りつめる
   */
  function ensure() {
    const d = day();
    if (md && md.prices[SA.COMPANIES[0].id].length === d + 1 && md.snaps.length === d + 1) return md;
    if (!md) md = readSaved() || fresh();
    let changed = false;
    SA.COMPANIES.forEach((c) => {
      const arr = md.prices[c.id];
      if (arr.length > d + 1) { arr.length = d + 1; changed = true; }
      if (arr.length < d + 1) {
        const old = legacyPath(c, d);
        for (let i = arr.length; i <= d; i++) arr.push(old[i]);
        changed = true;
      }
    });
    if (md.events.some((e) => e.day > d)) { md.events = md.events.filter((e) => e.day <= d); changed = true; }
    if (md.snaps.length !== d + 1) {
      md.snaps = md.snaps.length > d + 1 ? md.snaps.slice(0, d + 1) : replaySnaps(d);
      changed = true;
    }
    if (changed) { snapNow(); saveMarket(); }
    return md;
  }

  /* ---------- 株価 ---------- */

  /* day日目の株価（0日目＝分析に使う株価。画面では「1日目」と表示） */
  function price(id, d) {
    const c = company(id);
    if (!c) return 0;
    const arr = ensure().prices[c.id];
    const i = Math.max(0, Math.min(Math.floor(d || 0), arr.length - 1));
    return arr[i];
  }

  /* 直近 n 日分の株価 */
  function series(id, d, n) {
    const arr = ensure().prices[company(id).id];
    const end = Math.min(d, arr.length - 1);
    return arr.slice(Math.max(0, end - n + 1), end + 1);
  }

  /* 日付（シミュレーション開始日＋日数） */
  function dateOf(d) {
    const [y, m, dd] = ensure().start.split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, dd + d));
    return `${t.getUTCFullYear()}/${String(t.getUTCMonth() + 1).padStart(2, "0")}/${String(t.getUTCDate()).padStart(2, "0")}`;
  }

  /* ---------- 保有株と資産 ---------- */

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

  /* 実現損益：売却で確定した損益の合計 */
  function realized() {
    return portfolio().trades.reduce((s, t) => s + (t && t.side === "sell" && Number.isFinite(t.pnl) ? t.pnl : 0), 0);
  }

  /* 資産と損益のまとめ */
  function summary() {
    const hs = holdings();
    const cash = portfolio().cash;
    const stock = hs.reduce((s, h) => s + h.value, 0);
    const cost = hs.reduce((s, h) => s + h.cost, 0);
    const unrealized = stock - cost;
    const real = realized();
    const total = cash + stock;
    return { cash, stock, cost, total, unrealized, realized: real, pnl: unrealized + real, changeRate: (total - store.INITIAL_CASH) / store.INITIAL_CASH * 100 };
  }

  /* 今日の資産を履歴に書きこむ */
  function snapNow() {
    const s = summary();
    md.snaps[day()] = [s.total, s.stock, s.unrealized, s.realized];
  }

  /* ---------- 時間を進める ---------- */

  /*
   * n日進める。1日ずつ順番に株価を作り、その日ごとの資産とイベントを記録する。
   * 戻り値 { from, to, days, events, before, after }（before/after は資産合計）
   */
  function advance(n, rnd) {
    rnd = rnd || Math.random;
    ensure();
    const from = day();
    const days = Math.max(0, Math.min(Math.floor(n), MAX_DAYS - from));
    if (!days) return { from, to: from, days: 0, events: [], before: md.snaps[from][0], after: md.snaps[from][0], limit: true };
    const pf = portfolio();
    const hs = holdings().map((h) => ({ id: h.company.id, shares: h.shares, cost: h.cost }));
    const cost = hs.reduce((s, h) => s + h.cost, 0);
    const real = realized();
    const newEvents = [];

    for (let k = 1; k <= days; k++) {
      const d = from + k;
      if (rnd() < 1 / 60) md.cycle.s = -md.cycle.s;       // 景気はときどき入れかわる
      SA.COMPANIES.forEach((c) => {
        const arr = md.prices[c.id];
        const prev = arr[d - 1];
        const r = step(c.style, prev, c.price, md.cycle.s, rnd);
        arr.push(r.price);
        if (r.kind === "crash" || r.kind === "surge") {
          const held = (hs.find((h) => h.id === c.id) || {}).shares || 0;
          newEvents.push({ day: d, id: c.id, type: r.kind, before: prev, after: r.price, rate: Math.round((r.price - prev) / prev * 1000) / 10, held, impact: (r.price - prev) * held });
        }
      });
      let stock = 0;
      hs.forEach((h) => { stock += md.prices[h.id][d] * h.shares; });
      md.snaps[d] = [pf.cash + stock, stock, stock - cost, real];
    }
    md.events = md.events.concat(newEvents);
    saveMarket();
    store.update((s) => { s.portfolio.day = from + days; });
    return { from, to: from + days, days, events: newEvents, before: md.snaps[from][0], after: md.snaps[from + days][0], limit: from + days >= MAX_DAYS };
  }

  function nextDay() {
    return advance(1);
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
    ensure();
    snapNow();
    saveMarket();
    return Object.assign(r, { pnl });
  }

  /* 売買シミュレーションだけを最初に戻す（学習記録は消さない） */
  function reset() {
    store.update((s) => { s.portfolio = { cash: store.INITIAL_CASH, holdings: {}, trades: [], day: 0 }; });
    md = fresh();
    snapNow();
    saveMarket();
  }

  /* ---------- 画面用 ---------- */
  function events() { return ensure().events; }
  function snaps() { return ensure().snaps; }
  function startDate() { return dateOf(0); }

  return {
    UNIT, MAX_DAYS, KEY, STYLES, company, metrics, price, series, dateOf, startDate, day,
    holdings, stockValue, totalAssets, sharesOf, realized, summary, events, snaps,
    check, execute, advance, nextDay, reset, styleOf,
    engine: { step } // テスト用
  };
})();

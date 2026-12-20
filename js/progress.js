/*
 * 学習記録のしくみ
 * ------------------------------------------------------------
 * 授業を読んだ記録・確認テストの得点・実践演習・完了状況・学習履歴を扱います。
 * 保存そのものは storage.js（ブラウザの保存機能）に任せています。
 *
 * 1講義分の記録（progress["3"] など）の形：
 * {
 *   lecture: true,            授業を読んだ（第1段階からある項目）
 *   lectureAt: "日時",
 *   quiz: { score, total },   最後に受けたテストの得点（第1段階からある項目）
 *   quizBest: { score, total },  最高得点
 *   quizAttempts: 3,          受験回数
 *   practice: true,           実践演習を終えた（第1段階からある項目）
 *   practiceAt: "日時",
 *   completedAt: "日時",      講義を完了した日時
 *   lastAt: "日時"            最後に学習した日時
 * }
 *
 * 学習履歴（history）の1件の形：
 *   { type: "lecture" | "quiz" | "practice" | "complete", lessonId, at, score?, total? }
 *
 * 完了の条件：授業を読む ＋ 確認テストで80%以上（一度でも） ＋ 実践演習を終える
 * 復習が必要：最後に受けた確認テストが80%未満
 */
window.SA = window.SA || {};

SA.progress = (function () {
  const store = SA.storage;
  const PASS_RATIO = 0.8;   // 合格ライン（80%）
  const HISTORY_LIMIT = 1000; // 履歴が増えすぎないよう、古いものから消す上限

  const now = () => new Date().toISOString();
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const ratio = (q) => (q && q.total > 0 ? q.score / q.total : 0);
  const validQuiz = (q) => isObject(q) && Number.isFinite(q.score) && Number.isFinite(q.total) && q.total > 0;

  /* 1講義分の記録を取り出す（読むだけ。なければ空の記録） */
  function get(id) {
    const p = store.get().progress[id];
    return isObject(p) ? p : {};
  }

  /* 1講義分の記録を変更して保存する */
  function edit(id, fn) {
    store.update((s) => {
      if (!isObject(s.progress[id])) s.progress[id] = {};
      fn(s.progress[id], s);
      s.progress[id].lastAt = now();
    });
  }

  function addHistory(s, item) {
    if (!Array.isArray(s.history)) s.history = [];
    s.history.push(Object.assign({ at: now() }, item));
    if (s.history.length > HISTORY_LIMIT) s.history.splice(0, s.history.length - HISTORY_LIMIT);
  }

  /* 完了の条件を満たしたら完了にする */
  function checkComplete(p, s, id) {
    if (p.completedAt) return;
    const best = validQuiz(p.quizBest) ? p.quizBest : p.quiz;
    if (p.lecture && p.practice && validQuiz(best) && ratio(best) >= PASS_RATIO) {
      p.completedAt = now();
      addHistory(s, { type: "complete", lessonId: id });
    }
  }

  function markLecture(id) {
    edit(id, (p, s) => {
      p.lecture = true;
      p.lectureAt = now();
      addHistory(s, { type: "lecture", lessonId: id });
      checkComplete(p, s, id);
    });
  }

  function recordQuiz(id, score, total) {
    edit(id, (p, s) => {
      // これまでの最高得点（古い形式では quiz に最後の得点だけが入っている）
      const prevBest = validQuiz(p.quizBest) ? p.quizBest : validQuiz(p.quiz) ? p.quiz : null;
      p.quiz = { score, total };
      p.quizBest = !prevBest || ratio(p.quiz) >= ratio(prevBest) ? { score, total } : prevBest;
      p.quizAttempts = (Number.isFinite(p.quizAttempts) ? p.quizAttempts : 0) + 1;
      addHistory(s, { type: "quiz", lessonId: id, score, total });
      checkComplete(p, s, id);
    });
  }

  function markPractice(id) {
    edit(id, (p, s) => {
      const first = !p.practice;
      p.practice = true;
      p.practiceAt = now();
      if (first) addHistory(s, { type: "practice", lessonId: id });
      checkComplete(p, s, id);
    });
  }

  /* 最高得点（古い形式の記録にも対応） */
  function best(id) {
    const p = get(id);
    if (validQuiz(p.quizBest)) return p.quizBest;
    if (validQuiz(p.quiz)) return p.quiz;
    return null;
  }

  function last(id) {
    const p = get(id);
    return validQuiz(p.quiz) ? p.quiz : null;
  }

  function needsReview(id) {
    const l = last(id);
    return !!l && ratio(l) < PASS_RATIO;
  }

  /* 講義の状態：done（完了）/ review（復習が必要）/ doing（学習中）/ todo（未学習） */
  function status(id) {
    const p = get(id);
    if (needsReview(id)) return { key: "review", label: "要復習" };
    if (p.completedAt) return { key: "done", label: "完了" };
    if (p.lecture || p.quiz || p.practice || p.lastAt) return { key: "doing", label: "学習中" };
    return { key: "todo", label: "未学習" };
  }

  function completedCount() {
    return SA.LESSONS.filter((l) => get(l.id).completedAt).length;
  }

  function reviewList() {
    return SA.LESSONS.filter((l) => needsReview(l.id));
  }

  /* 学習した日（端末の日付で "2026-12-20" の形）の一覧 */
  function localDay(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function studyDays() {
    const days = new Set();
    (store.get().history || []).forEach((h) => { const d = h && localDay(h.at); if (d) days.add(d); });
    return [...days].sort();
  }

  /* 今日（または昨日）まで何日続けて学習しているか */
  function streak() {
    const days = new Set(studyDays());
    let count = 0;
    const d = new Date();
    if (!days.has(localDay(d.toISOString()))) d.setDate(d.getDate() - 1); // 今日まだなら昨日から数える
    while (days.has(localDay(d.toISOString()))) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }

  /* 確認テストの平均正答率（各講義の最高得点の平均） */
  function averageScore() {
    const list = SA.LESSONS.map((l) => best(l.id)).filter(Boolean);
    if (!list.length) return null;
    return list.reduce((sum, q) => sum + ratio(q), 0) / list.length;
  }

  /* 履歴（新しい順） */
  function history(filterFn) {
    const h = (store.get().history || []).filter((x) => x && typeof x === "object");
    return (filterFn ? h.filter(filterFn) : h).slice().reverse();
  }

  return {
    PASS_RATIO, get, markLecture, recordQuiz, markPractice, best, last, needsReview,
    status, completedCount, reviewList, studyDays, streak, averageScore, history, ratio
  };
})();

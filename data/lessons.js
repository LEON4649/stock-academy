/*
 * 講義データ（全30講義）
 * ------------------------------------------------------------
 * ここを書き換えれば、プログラムを触らずに講義の内容を増やせます。
 *
 * 各講義の項目：
 *   id       … 講義番号（1〜30）。URLにも使われます（例：#/lessons/3）
 *   chapter  … 何章に属するか（下の CHAPTERS の id）
 *   title    … 講義名
 *   summary  … 一覧に出す短い説明
 *   level    … 難しさ（"初級" / "中級" / "上級"）
 *   minutes  … 学習時間の目安（分）
 *   sections … 講義の中身（段階③以降で追加予定）
 *              lecture（授業）/ quiz（確認テスト）/ explanation（解説）/ practice（実践演習）
 */
window.SA = window.SA || {};

SA.CHAPTERS = [
  { id: 1, title: "株式投資の基礎" },
  { id: 2, title: "投資の準備と制度" },
  { id: 3, title: "チャート分析" },
  { id: 4, title: "企業分析と決算書" },
  { id: 5, title: "株価指標" },
  { id: 6, title: "実践と資産管理" }
];

SA.LESSONS = [
  // 第1章 株式投資の基礎
  { id: 1,  chapter: 1, level: "初級", minutes: 10, title: "株式とは何か", summary: "会社が株を発行する理由と、株を持つ人（株主）の権利を学びます。" },
  { id: 2,  chapter: 1, level: "初級", minutes: 10, title: "株式市場と証券取引所のしくみ", summary: "株がどこで、どのように売り買いされているのかを学びます。" },
  { id: 3,  chapter: 1, level: "初級", minutes: 12, title: "株価が動く理由", summary: "需要と供給、業績、ニュースなど、株価が上下する要因を学びます。" },
  { id: 4,  chapter: 1, level: "初級", minutes: 10, title: "証券口座の種類と選び方", summary: "株を買うために必要な口座の種類と、選ぶときのポイントを学びます。" },
  { id: 5,  chapter: 1, level: "初級", minutes: 12, title: "注文の基本（成行・指値）", summary: "株を買う・売るときの注文方法の違いを学びます。" },

  // 第2章 投資の準備と制度
  { id: 6,  chapter: 2, level: "初級", minutes: 12, title: "投資にかかる手数料と税金", summary: "売買手数料や利益にかかる税金のしくみを学びます。" },
  { id: 7,  chapter: 2, level: "初級", minutes: 12, title: "NISAのしくみ", summary: "利益が非課税になる制度「NISA」の基本を学びます。" },
  { id: 8,  chapter: 2, level: "初級", minutes: 10, title: "単元株と最低投資金額", summary: "株は何株から買えるのか、必要な金額の計算方法を学びます。" },
  { id: 9,  chapter: 2, level: "初級", minutes: 10, title: "配当金と株主優待", summary: "株を持っているともらえるお金や特典について学びます。" },
  { id: 10, chapter: 2, level: "初級", minutes: 12, title: "リスクとリターンの関係", summary: "儲けの大きさと損の可能性の関係を学びます。" },

  // 第3章 チャート分析
  { id: 11, chapter: 3, level: "中級", minutes: 15, title: "ローソク足の読み方", summary: "株価の動きを表すグラフ「ローソク足」の見方を学びます。" },
  { id: 12, chapter: 3, level: "中級", minutes: 15, title: "移動平均線", summary: "株価の流れ（トレンド）をつかむための線の使い方を学びます。" },
  { id: 13, chapter: 3, level: "中級", minutes: 12, title: "出来高の見方", summary: "どれだけ売買されたかを表す「出来高」の読み取り方を学びます。" },
  { id: 14, chapter: 3, level: "中級", minutes: 15, title: "トレンドと節目（サポート・レジスタンス）", summary: "株価が止まりやすい価格帯の見つけ方を学びます。" },
  { id: 15, chapter: 3, level: "中級", minutes: 15, title: "代表的なテクニカル指標", summary: "RSIやMACDなど、よく使われる分析ツールの基本を学びます。" },

  // 第4章 企業分析と決算書
  { id: 16, chapter: 4, level: "中級", minutes: 12, title: "決算書の全体像", summary: "会社の成績表「決算書」にどんな種類があるかを学びます。" },
  { id: 17, chapter: 4, level: "中級", minutes: 15, title: "損益計算書（PL）の読み方", summary: "会社がどれだけ儲けたかを示す表の見方を学びます。" },
  { id: 18, chapter: 4, level: "中級", minutes: 15, title: "貸借対照表（BS）の読み方", summary: "会社の財産と借金のバランスを示す表の見方を学びます。" },
  { id: 19, chapter: 4, level: "中級", minutes: 15, title: "キャッシュフロー計算書の読み方", summary: "会社のお金の出入りを示す表の見方を学びます。" },
  { id: 20, chapter: 4, level: "中級", minutes: 12, title: "決算発表とニュースの読み方", summary: "決算発表のどこを見れば良いか、ニュースの受け止め方を学びます。" },

  // 第5章 株価指標
  { id: 21, chapter: 5, level: "中級", minutes: 12, title: "PER（株価収益率）", summary: "株価が利益に対して割高か割安かを測る指標を学びます。" },
  { id: 22, chapter: 5, level: "中級", minutes: 12, title: "PBR（株価純資産倍率）", summary: "株価が会社の財産に対して割高か割安かを測る指標を学びます。" },
  { id: 23, chapter: 5, level: "中級", minutes: 12, title: "ROE・ROA", summary: "会社がお金をどれだけ効率よく使って稼いでいるかを学びます。" },
  { id: 24, chapter: 5, level: "中級", minutes: 12, title: "配当利回りと配当性向", summary: "配当金の多さを比べるための指標を学びます。" },
  { id: 25, chapter: 5, level: "上級", minutes: 15, title: "割安株と成長株", summary: "バリュー投資とグロース投資、2つの考え方の違いを学びます。" },

  // 第6章 実践と資産管理
  { id: 26, chapter: 6, level: "上級", minutes: 15, title: "分散投資とポートフォリオ", summary: "複数の銘柄に分けて投資する理由と組み合わせ方を学びます。" },
  { id: 27, chapter: 6, level: "上級", minutes: 12, title: "損切りと利益確定のルール", summary: "感情に流されずに売るタイミングを決める方法を学びます。" },
  { id: 28, chapter: 6, level: "上級", minutes: 12, title: "投資信託・ETFとの比較", summary: "個別株以外の投資方法と、それぞれの特徴を学びます。" },
  { id: 29, chapter: 6, level: "上級", minutes: 15, title: "経済指標と相場の関係", summary: "金利・為替・景気などが株価に与える影響を学びます。" },
  { id: 30, chapter: 6, level: "上級", minutes: 15, title: "自分の投資計画をつくる", summary: "これまでの学びを使って、自分に合った投資計画を立てます。" }
];

/** ============================================================
 * 集約スプシ書き出し.gs
 * アプリの全提出データを、人が読める1枚のスプレッドシート「世桜アプリ_集約データ」へ
 * 毎日自動で書き出す（2026-09-09 神田さんのご指示。増田さんの「アプリ入力→スプシ」要望＝MTG協議の案）。
 * 各チームはこのスプシから、フィルタ・ピボット・IMPORTRANGEで自由に情報を抜き取れる。
 *
 * ■ 使い方（1回だけ）
 *   ① このファイルを「世桜アプリバックエンド」プロジェクトに追加（ファイル＋ → スクリプト → 全文貼り付け）
 *   ② 関数 aggSetup を選んで実行（初回は権限承認）
 *      → 集約スプシが作成され、毎日朝6時の自動更新トリガーが入る。URLは実行ログに出る
 *   ③ ログのURLを開き、見たいメンバー・チームへ共有する（アプリ本体の権限とは無関係に共有できる）
 *
 * ■ 運用の決めごと
 *   ・集約スプシは毎回「全面上書き」。直接編集しない（加工はコピーを取るか、別シートからIMPORTRANGE）
 *   ・総括表Ver2.6など既存のスプシには一切書き込まない（読むのも reports シートだけ）
 *   ・元データ（reports）の保存方針に従う＝90日で消える種類は集約からも消える
 *     （総括表・月次・Google口コミ・お知らせ系は恒久保存＝残り続ける）
 *   ・すぐ最新にしたいときは aggRebuild を手動実行（数十秒）
 * ============================================================ */

var AGG_PROP = 'AGG_SPREADSHEET_ID';
var AGG_TITLE = '世桜アプリ_集約データ';

/* 初回セットアップ：スプシ作成＋初回書き出し＋毎日6時トリガー */
function aggSetup() {
  var ss = aggSs_();
  aggRebuild();
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'aggRebuild'; });
  if (!has) ScriptApp.newTrigger('aggRebuild').timeBased().everyDays(1).atHour(6).create();
  Logger.log('集約スプシ: ' + ss.getUrl());
}

function aggSs_() {
  var sp = PropertiesService.getScriptProperties();
  var id = sp.getProperty(AGG_PROP);
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) { /* 消されていたら作り直す */ } }
  var ss = SpreadsheetApp.create(AGG_TITLE);
  sp.setProperty(AGG_PROP, ss.getId());
  return ss;
}

/* ---------- 表示用の対応表 ---------- */
var AGG_KIND = {
  soukatsu: '総括表（アプリ入力）', soukatsu_imp: '総括表（総括表取込）', soukatsu_usen: '総括表（レジ取込）', survey: 'サーベイ回答', kizuki: '気づき',
  chukan: '中間報告', subrec: '写真等の提出', ckdone: 'チェックリスト操作', gsnap: 'Google口コミ取得', rvissue: '口コミ・盛付チェックの写し',
  video: '店内動画', kinshu: '金種別入力', handover: '店内伝言板', a: '食べ残し', b: '食べ残し',
  svfb: '巡回フィードバック', route: '来店経路', open: '開局記録（旧）', community: 'みんなの投稿',
  news: 'お知らせ', newslike: 'お知らせ・いいね', newsread: 'お知らせ・確認', newscmt: 'お知らせ・コメント',
  study: '勉強会アーカイブ', monthly: '月次締め', whistle: '通報・相談', hqack: '本部の確認・コメント'
};
var AGG_CTY = {
  jp: '日本', kr: '韓国', cn: '中国', hk: '香港', tw: '台湾', sea: '東南アジア', eu: 'ヨーロッパ',
  au: 'オーストラリア', us: 'アメリカ', ca: 'カナダ', mx: 'メキシコ', br: 'ブラジル', latam: '中南米',
  sasia: '南アジア', casia: '中央アジア', me: '中東', af: 'アフリカ', 'new': '新規', rep: 'リピート'
};
/* 総括表の列（アプリの入力項目と同じ並び・ここに無いキーが増えたら自動で右端に足される） */
var AGG_SK_COLS = [
  ['sales', '当日売上'], ['guests', '客数'], ['cash', '現金'], ['card', 'カード'], ['lunch', '昼のみ売上'],
  ['net', '純売上'], ['err', 'レジ誤差'], ['errnote', '過不足（現金）の理由'], ['mtd', '月累計売上'], ['goal', '売上目標（月）'],
  ['foodamt', 'フード金額'], ['drinkamt', 'ドリンク金額'], ['foodct', 'フード数'], ['drinkct', 'ドリンク数'], ['food', '原価率%（旧）'],
  ['labor', '人件費率%'], ['laborcost', '人件費額'], ['hours', '総労働時間'], ['buy', '仕入額'],
  ['rvt', '口コミ 当日'], ['rva', '口コミ 累計'], ['hear', 'ヒアリング 当日'], ['disc', '値引き'],
  ['tipt', 'チップ 当日'], ['tipa', 'チップ 累計'], ['cancelt', 'キャンセル 当日'], ['cancel', 'キャンセル 累計'],
  ['lstaff', '昼の人数'], ['lhours', '昼の時間'], ['nstaff', '夜の人数'], ['nhours', '夜の時間'], ['sand', '牛カツサンド個数'],
  ['staffct', 'スタッフ数'], ['closer', 'クローズ担当'], ['loss', 'ロス'], ['lossnote', 'ロスの内容'],
  ['bad', '課題'], ['action', '改善アクション'], ['hikin', '引き継ぎ（昼→夜）'], ['hikim', '引き継ぎ（夜→朝）'],
  ['order', '翌日の食材発注'], ['supply', '消耗品'], ['unagi', 'うなぎ'], ['memo', '清掃・特記事項'], ['by', '提出者']
];

/* ---------- 小道具 ---------- */
function aggFmtT_(t) { return Utilities.formatDate(new Date(Number(t) || 0), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm'); }
function aggDate_(v) { // 日付セル化（Dateオブジェクト）でも文字列でも yyyy-MM-dd に揃える
  if (v && v.getTime) return Utilities.formatDate(v, 'Asia/Tokyo', 'yyyy-MM-dd');
  var m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : String(v || '');
}
/* ---------- 世桜ブランドの配色（アプリと同じ和モダン＝墨×白×生成り） ---------- */
var AGG_INK = '#201D1C';    // 墨（見出し・タブ）
var AGG_PAPER = '#FFFFFF';  // 白
var AGG_KINARI = '#F7F5F1'; // 生成り（縞）
var AGG_GRAY = '#7C736D';   // 副次文字
var AGG_GOLD = '#8F8170';   // 差し色（グレージュ）
var AGG_C_APP = '#E4F0E2';   // 経路の色＝アプリ入力（緑）
var AGG_C_DRIVE = '#F1E7D0'; // 経路の色＝総括表取込（生成り・濃いめ）
var AGG_C_USEN = '#DCE7F3';  // 経路の色＝USENレジ（青）

function aggWrite_(ss, name, header, data) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var oldF = sh.getFilter(); if (oldF) oldF.remove(); // 書き換え前に既存フィルターを外す（残すと範囲がずれる）
  sh.getBandings().forEach(function (b) { b.remove(); }); // 縞も張り直す
  sh.clear();
  var w = header.length;
  var all = [header].concat(data.map(function (row) {
    var r = row.slice(0, w); while (r.length < w) r.push('');
    return r;
  }));
  sh.getRange(1, 1, all.length, w).setValues(all);
  sh.setFrozenRows(1);
  // ★見出し＝墨に白抜き（世桜トーン）
  sh.getRange(1, 1, 1, w).setFontWeight('bold').setBackground(AGG_INK).setFontColor(AGG_PAPER)
    .setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);
  // ★交互の縞（白×生成り）＝行を目で追いやすく
  if (all.length > 1) {
    var band = sh.getRange(2, 1, all.length - 1, w).applyRowBanding();
    band.setHeaderRowColor(null).setFirstRowColor(AGG_PAPER).setSecondRowColor(AGG_KINARI);
  }
  // ★金額・数の列は表示形式を整える（見出しの言葉から判定）
  if (all.length > 1) {
    for (var c = 0; c < w; c++) {
      var h = String(header[c]);
      if (/売上|金額|現金|カード|チップ|目標|誤差|仕入|値引|単価|費額/.test(h)) {
        sh.getRange(2, c + 1, all.length - 1, 1).setNumberFormat('¥#,##0');
      } else if (/客数|組数|人数|件数|総件数|前日比/.test(h)) {
        sh.getRange(2, c + 1, all.length - 1, 1).setNumberFormat('#,##0');
      }
    }
  }
  // ★列幅＝自動調整（長文の列だけ上限を設ける）
  try {
    sh.autoResizeColumns(1, w);
    for (var c2 = 1; c2 <= w; c2++) { if (sh.getColumnWidth(c2) > 320) sh.setColumnWidth(c2, 320); }
  } catch (e) {}
  // ★全タブに検索用フィルター（どの列でも絞り込み・並べ替えできる）
  if (all.length > 1) sh.getRange(1, 1, all.length, w).createFilter();
  sh.setTabColor(AGG_INK);
}

/* ---------- 表紙タブ「世桜データの全体像」＝保管箱でなく“何が詰まっているか”が一目で伝わる目次 ---------- */
function aggCover_(ss) {
  var name = '世桜データの全体像';
  var sh = ss.getSheetByName(name) || ss.insertSheet(name, 0);
  sh.clear();
  sh.getBandings().forEach(function (b) { b.remove(); });
  var upd = aggFmtT_(Date.now());
  var rows = [
    ['世　桜', '', '', ''],
    ['YOSAKURA APP ｜ アプリ集約データ', '', '', ''],
    ['全店舗の毎日の記録が、ここに集まっています。', '', '', ''],
    ['毎朝6時に自動更新（最終更新 ' + upd + '）', '', '', ''],
    ['', '', '', ''],
    ['見たいもの', 'タブ', '件数', 'ひとこと'],
    ['全店の日次数値（売上・客数・目標・チップ…）', '総括表_日別', '', '店舗×日付で1行。「経路」列の色＝緑：アプリ入力／生成り：総括表取込／青：USENレジ。「＋USENレジ」＝売上・客数だけレジの値で上書き。「売上・客数の出どころ」列で数字の出どころが分かる'],
    ['全レジの締めの数字（USEN・Airレジ・UMaT＝取り込んだ店×日）', 'レジ_日別', '', 'レジの値そのまま（売上・純売上・客数・支払方法別・値引き）。USENに載る7店だけ'],
    ['お客様の国別内訳（組数・人数）', '総括表_国別内訳', '', '総括表の「お客様の内訳」。1国1行でピボットしやすい形'],
    ['お客様アンケートの生の声', 'サーベイ', '', '満足度・来店経路・来店国・コメント'],
    ['現場からの気づき・提案', '気づき', '', '店舗スタッフの声を全文そのまま'],
    ['営業中の中間報告', '中間報告', '', '組数・売上の途中経過と営業の様子'],
    ['Google口コミの毎日の推移', 'Google口コミ', '', '店舗×日付の総件数・前日比・星（自動取得）'],
    ['どの店がいつ何を出したか', '提出ログ', '', '写真提出・報告の時系列ログ'],
    ['どの店が何をどれだけ使っているか', '店舗別サマリ', '', '店舗×機能の利用件数と最終利用日時'],
    ['', '', '', ''],
    ['使い方', '', '', ''],
    ['・各タブの見出し行のフィルターで、どの列でも絞り込み・並べ替えができます', '', '', ''],
    ['・このスプシは毎日上書きされます。加工はコピーを取るか、IMPORTRANGE で別シートへ', '', '', ''],
    ['・元データは世桜アプリ。この表を直しても元データは変わりません', '', '', ''],
    ['・総括表_日別の「経路」の色＝緑：アプリ入力／生成り：総括表取込／青：レジ', '', '', '']
  ];
  sh.getRange(1, 1, rows.length, 4).setValues(rows);
  // 件数＝自動計算（開いたときの実数が常に出る）
  var tabs = ['総括表_日別', 'レジ_日別', '総括表_国別内訳', 'サーベイ', '気づき', '中間報告', 'Google口コミ', '提出ログ', '店舗別サマリ'];
  for (var i = 0; i < tabs.length; i++) {
    sh.getRange(7 + i, 3).setFormula("=COUNTA('" + tabs[i] + "'!A2:A)&\" 件\"");
  }
  // 装いを整える（墨×白×生成り・HPと同じ和モダンのトーン）
  sh.setHiddenGridlines(true);
  sh.getRange(1, 1, rows.length + 10, 6).setBackground(AGG_PAPER);
  sh.getRange(1, 1, 1, 4).merge().setFontSize(30).setFontWeight('bold').setFontColor(AGG_INK)
    .setFontFamily('Shippori Mincho').setHorizontalAlignment('left');
  sh.getRange(2, 1, 1, 4).merge().setFontSize(11).setFontColor(AGG_GOLD).setFontWeight('bold');
  sh.getRange(3, 1, 1, 4).merge().setFontSize(12).setFontColor(AGG_INK);
  sh.getRange(4, 1, 1, 4).merge().setFontSize(10).setFontColor(AGG_GRAY);
  sh.getRange(6, 1, 1, 4).setFontWeight('bold').setBackground(AGG_INK).setFontColor(AGG_PAPER).setVerticalAlignment('middle');
  sh.setRowHeight(6, 34);
  var band = sh.getRange(7, 1, tabs.length, 4).applyRowBanding();
  band.setHeaderRowColor(null).setFirstRowColor(AGG_PAPER).setSecondRowColor(AGG_KINARI);
  sh.getRange(7, 2, tabs.length, 1).setFontWeight('bold');
  sh.getRange(7, 3, tabs.length, 1).setHorizontalAlignment('right');
  var howRow = 7 + tabs.length + 1;                                     // 「使い方」の行（タブの数で決まる）
  sh.getRange(howRow, 1).setFontWeight('bold').setFontColor(AGG_GOLD);
  sh.getRange(howRow + 1, 1, 4, 1).setFontColor(AGG_GRAY).setFontSize(10);
  sh.setColumnWidth(1, 340); sh.setColumnWidth(2, 150); sh.setColumnWidth(3, 90); sh.setColumnWidth(4, 420);
  sh.setTabColor(AGG_GOLD);
  // 表紙をいちばん左へ
  ss.setActiveSheet(sh); ss.moveActiveSheet(1);
}

/* ---------- 本体：reports を読み、タブごとに書き出す ---------- */
function aggRebuild() {
  var src = getSheet(); // Code.gs の reports シート
  var last = src.getLastRow();
  var vals = (typeof 数字_全値_ === 'function') ? 数字_全値_() : (last >= 2 ? src.getRange(2, 1, last - 1, HEADERS.length).getValues() : []);   // ★台帳だけにある数字も集約（2026-10-24）
  var recs = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    if (!r[2]) continue;
    var note = String(r[6] || ''); var p = {};
    if (note.charAt(0) === '{') { try { p = JSON.parse(note); } catch (e) { p = {}; } }
    recs.push({ t: Number(r[1]) || 0, kind: String(r[2]), store: String(r[3] || ''), item: r[4], level: r[5], p: p, note: note });
  }
  recs.sort(function (a, b) { return a.t - b.t; });
  var ss = aggSs_();

  /* --- ① 総括表_日別：店舗×日付で1行（アプリ入力を取込より優先・同種なら新しい方） --- */
  var byDay = {}, usenDay = {};
  recs.forEach(function (x) {
    if (x.kind !== 'soukatsu' || !x.p.date) return;
    var key = x.store + '|' + aggDate_(x.p.date);
    if (x.p.src === 'usen') { if (!usenDay[key] || x.t >= usenDay[key].t) usenDay[key] = x; return; }   // USENレジは別に持つ
    var cur = byDay[key];
    var isApp = !x.p.src;
    if (!cur || (isApp && cur.p.src) || (isApp === !cur.p.src && x.t >= cur.t)) byDay[key] = x;
  });
  /* ★出どころ（2026-09-30 神田さん「アプリ入力／USEN／総括表取込が分かるように」）
     行のもと＝アプリ入力＞総括表取込。USENレジの行しか無い日はUSENの行。
     売上・純売上・客数・現金・カード・電子マネー・ポイント・値引きは、USENの行があればUSENの値で上書き（レジが正）。
     「経路」列＝行のもと（＋USENレジ で上書きあり）／「売上・客数の出どころ」列＝その数字がどこから来たか */
  Object.keys(usenDay).forEach(function (key) { if (!byDay[key]) byDay[key] = usenDay[key]; });
  var USEN_F = ['sales', 'net', 'guests', 'cash', 'card', 'emoney', 'point', 'disc'];
  var known = {}; AGG_SK_COLS.forEach(function (c) { known[c[0]] = 1; });
  var extras = {};
  Object.keys(byDay).forEach(function (k) {
    Object.keys(byDay[k].p).forEach(function (key) {
      if (!known[key] && key !== 'date' && key !== 'src' && key !== 'cty' && key !== 'route' && key !== 'ctyAdd' && key !== 'usenCode' && key !== 'slips' && key !== 'sups') extras[key] = 1;   // slips＝納品書ごとの内訳（JSONのまま出さない）
    });
  });
  var exKeys = Object.keys(extras).sort();
  var skHead = ['日付', '店舗', '経路', '売上・客数の出どころ', '客単価（自動）'].concat(AGG_SK_COLS.map(function (c) { return c[1]; })).concat(exKeys);
  var skRows = Object.keys(byDay).sort().map(function (k) {
    var x = byDay[k], p = x.p, u = usenDay[k];
    var route = p.src === 'usen' ? 'レジ' : p.src ? '総括表取込' : 'アプリ入力';   // ★2026-11-05 レジ＝USEN・Airレジ（鰻富士山102・鰻長堀橋103）・UMaT（本店101）が全部同じ道で入る＝名前を「レジ」に
    var numSrc = route;
    if (u && u !== x) {
      p = Object.assign({}, p);
      USEN_F.forEach(function (f) { if (u.p[f] != null && u.p[f] !== '') p[f] = u.p[f]; });
      numSrc = 'レジ'; route += '＋レジ';
    }
    var unit = (Number(p.sales) > 0 && Number(p.guests) > 0) ? Math.round(Number(p.sales) / Number(p.guests)) : '';
    var row = [aggDate_(p.date), x.store, route, numSrc, unit];
    AGG_SK_COLS.forEach(function (c) { row.push(p[c[0]] != null ? p[c[0]] : ''); });
    exKeys.forEach(function (key) { var v = p[key]; row.push(v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : v)); });
    return row;
  });
  aggWrite_(ss, '総括表_日別', skHead, skRows);
  /* ★経路の色分け（2026-09-30 神田さん「集約スプシでUSENレジ・総括表・アプリ入力が分かるように」）
     アプリ入力＝緑／総括表取込＝生成り（濃いめ）／USENレジ＝青。「＋USENレジ」の日は経路＝行のもとの色・出どころ＝青 */
  if (skRows.length) {
    var shSk = ss.getSheetByName('総括表_日別');
    var colorOf = function (s) { return s.indexOf('レジ') === 0 ? AGG_C_USEN : s.indexOf('総括表') === 0 ? AGG_C_DRIVE : AGG_C_APP; };
    var bg = skRows.map(function (r) { return [colorOf(String(r[2])), colorOf(String(r[3]))]; });
    shSk.getRange(2, 3, bg.length, 2).setBackgrounds(bg);
  }

  /* --- ①' レジ_日別：レジから取り込んだ行だけ（レジの値そのまま・上書き前）。USEN 7店＋Airレジ（鰻富士山・鰻長堀橋）＋UMaT（本店）＝全レジ（2026-11-05 名前を USENレジ_日別→レジ_日別） --- */
  var regiName_ = function (code) { var c = String(code || ''); return c === '101' ? 'UMaT' : (c === '102' || c === '103') ? 'Airレジ' : c ? 'USEN' : ''; };
  var usenRows = Object.keys(usenDay).sort().map(function (k) {
    var x = usenDay[k], p = x.p;
    return [aggDate_(p.date), x.store, regiName_(p.usenCode), p.sales != null ? p.sales : '', p.net != null ? p.net : '', p.guests != null ? p.guests : '',
      p.cash != null ? p.cash : '', p.card != null ? p.card : '', p.emoney != null ? p.emoney : '', p.point != null ? p.point : '',
      p.disc != null ? p.disc : '', p.err != null ? p.err : '', p.usenCode || '', aggFmtT_(x.t)];
  });
  var oldUsenTab = ss.getSheetByName('USENレジ_日別'); if (oldUsenTab && !ss.getSheetByName('レジ_日別')) oldUsenTab.setName('レジ_日別');   // 旧名のタブを改名（IMPORTRANGE の参照先が切れないよう消さずに名前だけ）
  aggWrite_(ss, 'レジ_日別', ['日付', '店舗', 'レジ', '売上（税込）', '純売上', '客数', '現金', 'クレジット', '電子マネー', 'ポイント', '値引き', 'レジ誤差', '店舗コード', '取込日時'], usenRows);

  /* --- ①'' 来店経路_日別（2026-12-08）＝レジの来店経路（伝票明細の集計 proute）＋日報で足した分（route＝レジに入れられなかったお客様）。店×日×区分で1行 --- */
  var rtReg = {}, rtApp = {};
  recs.forEach(function (x) {
    if (x.kind !== 'soukatsu' || !x.p.date) return;
    var key = x.store + '|' + aggDate_(x.p.date);
    if (x.p.src === 'usen') { if (x.p.proute && typeof x.p.proute === 'object' && (!rtReg[key] || x.t >= rtReg[key].t)) rtReg[key] = { t: x.t, r: x.p.proute }; }
    else if (!x.p.src) { if (!rtApp[key] || x.t >= rtApp[key].t) rtApp[key] = { t: x.t, r: (x.p.route && typeof x.p.route === 'object') ? x.p.route : {} }; }   // 日報は最新の1本（直して0にした日も反映）
  });
  var rtRows = [];
  Object.keys(rtReg).concat(Object.keys(rtApp).filter(function (k) { return !rtReg[k]; })).sort().forEach(function (k) {
    var a = rtReg[k] ? rtReg[k].r : {}, b = rtApp[k] ? rtApp[k].r : {};
    var labels = Object.keys(a).concat(Object.keys(b).filter(function (l) { return !(l in a); }));
    var kk = k.split('|');
    labels.map(function (l) { var ra = Number(a[l]) || 0, rb = Number(b[l]) || 0; return [kk[1], kk[0], l, ra, rb, ra + rb]; })
      .filter(function (r) { return r[5] > 0; })
      .sort(function (p, q) { return q[5] - p[5]; })
      .forEach(function (r) { rtRows.push(r); });
  });
  aggWrite_(ss, '来店経路_日別', ['日付', '店舗', '来店経路', 'レジ（組）', '日報で足した分（組）', '合計（組）'], rtRows);

  /* --- ② 総括表_国別内訳（cty のある日だけ・1国1行） --- */
  var ctyRows = [];
  Object.keys(byDay).sort().forEach(function (k) {
    var x = byDay[k], c = x.p.cty;
    if (!c || typeof c !== 'object') return;
    Object.keys(c).forEach(function (key) {
      var v = c[key] || {};
      if (!Number(v.g) && !Number(v.p)) return;
      ctyRows.push([aggDate_(x.p.date), x.store, AGG_CTY[key] || key, Number(v.g) || 0, Number(v.p) || 0]);
    });
  });
  aggWrite_(ss, '総括表_国別内訳', ['日付', '店舗', '区分', '組数', '人数'], ctyRows);

  /* --- ③ サーベイ（お客様アンケート） --- */
  var svRows = recs.filter(function (x) { return x.kind === 'survey' && !/^TEST_/.test(String(x.p.c || '')); })
    .map(function (x) {
      var isJ = x.p && ('c' in x.p || 'f' in x.p);
      return [aggFmtT_(x.t), x.store, Number(x.level) || '', String(x.item || ''), isJ ? (x.p.c || '') : '', isJ ? (x.p.f || '') : x.note];
    });
  aggWrite_(ss, 'サーベイ', ['日時', '店舗', '満足度', '来店経路', '来店国', 'コメント'], svRows);

  /* --- ④ 気づき --- */
  var kzRows = recs.filter(function (x) { return x.kind === 'kizuki'; })
    .map(function (x) { return [aggFmtT_(x.t), x.store, String(x.item || ''), x.note]; });
  aggWrite_(ss, '気づき', ['日時', '店舗', '分類', '内容'], kzRows);

  /* --- ⑤ 中間報告 --- */
  var chRows = recs.filter(function (x) { return x.kind === 'chukan'; }).map(function (x) {
    var p = x.p;
    return [aggFmtT_(x.t), x.store, p.rtype === 'morning' ? '朝' : '中間', p.kumi || '', p.kyaku || '',
      p.cash || '', p.card || '', p.emoney || '', p.unpaid || '', p.total || '', p.tip || '', p.greview || '',
      String(p.staff || '').replace(/\n/g, '、'), p.memo || '', p.by || ''];
  });
  aggWrite_(ss, '中間報告', ['日時', '店舗', '種別', '組数', '客数', '現金', 'カード', '電子マネー', '未会計', '総売上', 'チップ', '口コミ', '人員', '営業内容', '提出者'], chRows);

  /* --- ⑥ Google口コミ（日次スナップショット）。同じ店×日付が複数ある日（手動＋自動で2回取得した日）は最新だけ --- */
  var gsMap = {};
  recs.forEach(function (x) {
    if (x.kind !== 'gsnap') return;
    var k = x.store + '|' + aggDate_(x.item);
    if (!gsMap[k] || x.t >= gsMap[k].t) gsMap[k] = x;
  });
  var gsRows = Object.keys(gsMap).sort().map(function (k) {
    var x = gsMap[k];
    return [aggDate_(x.item), x.store, x.p.total != null ? x.p.total : '', x.p.gained != null ? x.p.gained : '', x.p.rating != null ? x.p.rating : ''];
  });
  aggWrite_(ss, 'Google口コミ', ['日付', '店舗', '総件数', '前日比', '星'], gsRows);

  /* --- ⑦ 提出ログ（店舗が何をいつ出したか） --- */
  var LOG_KINDS = { subrec: 1, chukan: 1, kizuki: 1, video: 1, kinshu: 1, handover: 1, svfb: 1, a: 1, b: 1 };
  var logRows = [];
  recs.forEach(function (x) {
    if (x.kind === 'soukatsu' && !x.p.src) {
      logRows.push([aggFmtT_(x.t), x.store, AGG_KIND.soukatsu, aggDate_(x.p.date), x.p.by || '']);
    } else if (LOG_KINDS[x.kind]) {
      var it = String(x.item || '');
      if (x.kind === 'subrec') it = it.replace('|', ' ');
      logRows.push([aggFmtT_(x.t), x.store, AGG_KIND[x.kind] || x.kind, it, x.p.by || '']);
    }
  });
  aggWrite_(ss, '提出ログ', ['日時', '店舗', '種類', '項目・対象日', '提出者'], logRows);

  /* --- ⑧ 店舗別サマリ（どの店が・何を・どれだけ使っているか）＝縦持ち（ピボットしやすい形） --- */
  var sum = {};
  recs.forEach(function (x) {
    var kk = x.kind === 'soukatsu' ? (x.p.src === 'usen' ? 'soukatsu_usen' : x.p.src ? 'soukatsu_imp' : 'soukatsu') : x.kind;
    if (!AGG_KIND[kk] || !x.store) return;
    var key = x.store + '|' + kk;
    if (!sum[key]) sum[key] = { store: x.store, kind: kk, n: 0, lastT: 0 };
    sum[key].n++; if (x.t > sum[key].lastT) sum[key].lastT = x.t;
  });
  var sumRows = Object.keys(sum).sort().map(function (k) {
    var s = sum[k];
    return [s.store, AGG_KIND[s.kind], s.n, aggFmtT_(s.lastT)];
  });
  aggWrite_(ss, '店舗別サマリ', ['店舗', '種類', '件数', '最終利用日時'], sumRows);

  /* --- ⑨ 表紙（世桜データの全体像）＝説明・件数・使い方をブランドの装いでまとめる --- */

  /* --- ⑧ 納品書／仕入_日報（2026-11-05 増田さん「納品書の仕入金額はどこに蓄積されているか」→ 本部データに見える形が無かった）
     納品書＝写真のOCR下書き（nouhindraft・写真1枚＝1行）に、日報（soukatsu）の slips で店が確定した仕入先・金額を重ねる。
     仕入_日報＝店が日報で確定した仕入（食材／お酒／お酒以外）。同じ日に2回出ていれば最後の1回。
     ★写真IDは出さない（2026-10-12 お金の写真は公開リンクにしない）。金額は税込。下書きは90日で消えるが、この2タブは毎朝作り直し＝消える前の分は残らない点は数字台帳と同じ扱いにしない（必要なら台帳へ） --- */
  var nhDraft = {}, nhConf = {};
  recs.forEach(function (x) {
    if (x.kind === 'nouhindraft') {
      var pd = x.p || {}; if (pd.src !== 'ocr') return;
      var key = (pd.photo || x.t) + (pd.part ? '#' + String(pd.part).split('/')[0] : '');
      var dk = aggDate_(x.item);   // item＝対象日（シートが日付セルに変えていることがある＝文字列でも Date でも yyyy-MM-dd に）
      if (!nhDraft[key] || x.t > nhDraft[key].t) nhDraft[key] = { t: x.t, date: dk, store: x.store, v: pd.v || '', a8: Number(pd.a8) || 0, a10: Number(pd.a10) || 0, total: Number(pd.total) || 0, conf: pd.conf || '' };
    } else if (x.kind === 'soukatsu' && x.p && x.p.slips && x.p.slips.length) {
      var d = aggDate_(x.p.date);
      x.p.slips.forEach(function (sl) {
        var ph = String(sl.photo || ''); if (!ph) return;
        if (!nhConf[ph] || x.t > nhConf[ph].t) nhConf[ph] = { t: x.t, date: d, store: x.store, v: sl.v || '', a8: Number(sl.a8) || 0, a10: Number(sl.a10) || 0 };
      });
    }
  });
  var nhRows = [];
  Object.keys(nhDraft).forEach(function (key) {
    var dr = nhDraft[key], c = nhConf[key.split('#')[0]];
    var v = c ? c.v : dr.v, a8 = c ? c.a8 : dr.a8, a10 = c ? c.a10 : dr.a10;
    nhRows.push([dr.date, dr.store, v || '（読めず）', a8, a10, (a8 + a10) || dr.total, c ? '日報で確定' : '下書きのみ（日報に未反映）', dr.conf === 'low' ? '低' : '高']);
  });
  Object.keys(nhConf).forEach(function (ph) {
    if (nhDraft[ph]) return;
    var c = nhConf[ph]; nhRows.push([c.date, c.store, c.v, c.a8, c.a10, c.a8 + c.a10, '日報で確定（写真の下書きなし）', '']);
  });
  nhRows.sort(function (a, b) { return (a[0] + a[1]) < (b[0] + b[1]) ? -1 : 1; });
  aggWrite_(ss, '納品書', ['日付', '店舗', '仕入先', '8%（税込）', '10%（税込）', '合計', '状態', '読み取りの確かさ'], nhRows);

  var buyBest = {};
  recs.forEach(function (x) {
    if (x.kind !== 'soukatsu' || !x.p) return;
    var p = x.p; if (p.buy_food == null && p.buy_alc == null && p.buy_drink == null && p.buy == null) return;
    var k = aggDate_(p.date) + '|' + x.store;
    if (!buyBest[k] || x.t > buyBest[k].t) buyBest[k] = { t: x.t, row: [aggDate_(p.date), x.store, Number(p.buy_food) || 0, Number(p.buy_alc) || 0, Number(p.buy_drink) || 0, Number(p.buy) || 0, p.src === 'usen' ? 'レジから自動' : p.src === 'drive' ? '総括表から' : '店が入力'] };
  });
  var buyRows = Object.keys(buyBest).sort().map(function (k) { return buyBest[k].row; });
  aggWrite_(ss, '仕入_日報', ['日付', '店舗', '食材', 'お酒', 'お酒以外', '仕入合計（日報の欄）', '出どころ'], buyRows);

  aggCover_(ss);

  /* 初期タブ「シート1」と旧説明タブが残っていれば消す */
  ['シート1', 'Sheet1', '_この表について'].forEach(function (n) {
    var s1 = ss.getSheetByName(n);
    if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  });
}

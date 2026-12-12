/**
 * 世桜アプリ｜USENレジ・アプリ日報の数字を総括表へ書き戻す（本部データ → 各店の総括表）
 * Code.gs と同じプロジェクトへ「もう1つのファイル」として貼る（USEN取込.gs・総括表取り込み.gs と同じ作法）。
 *
 * ■ なにをするか（2026-10-07 作成＝神田さん「総括表に、こちらからデータを送り直す仕組みを」・増田さん了承の3点）
 *   本部データの日ごとの数字（soukatsu 行）を、各店の総括表の【日別タブ（1〜31）】の入力セルへ書く。
 *   売上台帳・総括表はその日別タブを参照する式なので、書けば自動で反映される。
 *   ★2026-10-15 増田さんの意向（神田さん経由）＝**アプリの日報で入力された数字も総括表へ**。
 *     本部の認識＝「アプリ入力・USENレジ・総括表の直接入力、3つとも最終的に総括表に入っている」に合わせる。
 *   書く項目：
 *     ・レジがある項目（現金売上・カード売上・電子マネー売上・掛売売上・純売上（税抜）・客数・値引き・過不足（現金）＝差異合計）
 *       → その日のUSEN行があればUSENの値（レジが正）。無ければアプリ日報の値
 *       ★2026-10-15 神田さん「レジから取れるデータは全て総括表に流し込む。レジで自動で入るものはアプリで入力しない」
 *         （アプリ側＝レジ店では売上まわりの欄を出さない。過不足はレジの締めが正しく入っている日だけ＝USEN取込.gs の closeng）
 *     ・アプリにしかない項目（本日の口コミ・フード金額・ドリンク金額・チップ・過不足の理由・★所感（◎今日の感想）・★消耗品金額）
 *     ・★昼のみ売上（2026-10-17）＝USENの伝票明細から「会計が店ごとの区切り時刻より前」の合計（心斎橋・長堀橋・難波＝17時／浅草橋・広島＝16時）。区切りの無い店はアプリの値
 *       ★2026-10-16 所感と消耗品を追加（神田さん＝心斎橋の原さんが総括表の直接入力をやめてアプリ一本にするため）。
 *         所感＝「◎今日の感想：」の右（原さんが書いていた列＝ラベルの3つ右）。消耗品＝当日計は式（＝内訳合計）なので「＜消耗品内訳＞」の空き行に 品目「消耗品（アプリ日報）」＋金額 を書く
 *       → アプリ日報の値
 *     ・書けないもの＝仕入金額・人件費・労働時間（総括表側が内訳の合計の式）／天気・新規の組数・感想の小見出し（客足・ランチ…＝アプリに無い。所感は1欄にまとめて入る）
 *
 * ■ 決めごと（増田さんと合意 2026-10-07／アプリ分は 2026-10-15）
 *   ・書く店は SKWB_STORES に入れた店だけ。★2026-10-13 増田さんの依頼で**全店**が既定
 *   ・書いてよいのは「空欄」か「前回こちらが書いた値のまま」のセルだけ
 *   ・店の方が違う数字を打ち込んでいたら、上書きしない＝「ずれ」として記録する（黙って消さない）
 *   ・式が入っているセルには書かない
 *   ・セルの位置は決め打ちしない。日別タブのラベル（「現金売上」「客数」など）の文字で探す
 *   ・書いた記録は、このバックエンドの「_総括表書き戻し」シートに1セル1行で残す（前回こちらが書いた値の判定にも使う）
 *   ・★ずれたセルには「メモ」を付ける（2026-10-07 神田さん＝A案）。右上の小さな三角＝乗せると「USENレジでは○○」「アプリの日報では○○」。
 *     値も書式も変えない・通知も飛ばない（コメントは使わない）。ずれが解消したら、こちらが付けたメモ（【USEN照合】【アプリ照合】で始まるもの）だけ消す。
 *     本部はアプリの「数字の要確認」（総括表とPOSが違う）で全店の一覧を見る＝C案（アプリ側で計算・GASは関わらない）
 *   ・値が0の項目は **0 を書く**（★2026-10-17 神田さん「0は空欄にせず0と入力。空欄＝届いていない／エラー、0＝本当の0、が分かるように」。10/7の「空欄のまま」を置き換え）
 *     対象＝レジの項目（USENの締めがあった日）と Google口コミ（その日の取得があった日）。アプリ日報の項目は空欄＝未入力なので0は書かない
 *
 * ■ 設定（Script Properties）
 *   SKWB_STORES  ＝ 書き戻す店（JSONの配列）。無ければ全店（SOUKATSU_SOURCES の店すべて）。絞りたいときだけ入れる
 *   SKWB_ENABLED ＝ true にすると「USEN更新」の取り込みのあとに自動で書き戻す。既定は false（手で動かす）
 *   SKWB_DAYS    ＝ 自動のときに遡る日数（既定 7）
 *   SKWB_APP     ＝ false にするとアプリ日報の分は書かない（USENだけ＝2026-10-14 までの動き）。既定は true
 *   総括表の場所は、総括表取り込み.gs と同じ SOUKATSU_SOURCES（店舗→フォルダ）を使う
 *
 * ■ 使い方（順番に）
 *   1. 総括表書き戻し_下見() … どのセルに何を書くかの一覧だけ（書き込みなし）
 *   2. 総括表に書き戻す()     … 書き込み実行
 *   3. うまくいったら SKWB_ENABLED=true（毎朝の「USEN更新」のあとに自動）
 *   ※ Claude Code からは POST {kind:'skwb', key:USEN_POST_KEY, write:false|true, days:N, stores:[...]} でも動かせる
 *     stores を付けるとその店だけ（全店を1回で回すと6分の上限に当たるので、1店ずつ呼ぶ用）。
 *     {kind:'skwb', key, enable:true|false} で SKWB_ENABLED を書き換える（設定画面は保存が効かないことがあるためコードから）
 */

var SKWB_LOG_SHEET = '_総括表書き戻し';
/* 書く項目 → 日別タブのラベル（空白と改行は無視して比べる。文字列＝完全一致／RegExp＝一致）
   dr, dc ＝ ラベルのセルから見た「当日の値」のセルの位置（行・列のずれ）。総括表Ver.3.0 の日別タブで確認（2026-10-15 長堀橋 10月）
   usen  ＝ true：その日のUSEN行があればUSENの値を優先（レジが正）。false：アプリ日報の値だけ
   ctx   ＝ true：ラベルの上3行以内に「当日計」の見出しがある行だけ採る（「フード」「ドリンク」は仕入れ内訳にも同じ字があるため）
   text  ＝ true：文章の欄（数字でなく文字をそのまま書く。メモは付けない） */
var SKWB_ITEMS = [
  { k: 'cash',     label: '現金売上',               dr: 0, dc: 5, usen: true,  unit: '円' },
  { k: 'card',     label: 'カード売上',             dr: 0, dc: 5, usen: true,  unit: '円' },
  { k: 'emoney',   label: '電子マネー売上',         dr: 0, dc: 5, usen: true,  unit: '円' },
  { k: 'net',      label: '純売上（税抜）',          dr: 0, dc: 5, usen: true,  unit: '円' },
  { k: 'guests',   label: '客数',                   dr: 0, dc: 5, usen: true,  unit: '人' },
  { k: 'disc',     label: '値引き',                 dr: 0, dc: 5, usen: true,  unit: '円' },
  { k: 'kake',     label: '掛売売上',               dr: 0, dc: 5, usen: true,  unit: '円' },
  { k: 'err',      label: /^過不足[（(]現金[)）]$/,  dr: 0, dc: 4, usen: true,  unit: '円', appFallback: true },   // レジの差異合計。締め未統一（closeng）の日はアプリの値
  { k: 'rvt',      label: /^本日の口コミ獲得/,       dr: 0, dc: 6, usen: false, unit: '件', gs: true },   // 2026-10-15 Googleの口コミ件数（毎晩の取得 gsnap）が主。無い日だけアプリ
  { k: 'foodamt',  label: 'フード',                 dr: 0, dc: 5, usen: true,  unit: '円', ctx: true, appFallback: true },   // 2026-10-15 レジ（伝票明細のカテゴリ）が主
  { k: 'drinkamt', label: 'ドリンク',               dr: 0, dc: 5, usen: true,  unit: '円', ctx: true, appFallback: true },
  { k: 'tipt',     label: 'チップ',                 dr: 0, dc: 5, usen: false, unit: '円', ctx: true },
  { k: 'lunch',    label: '昼のみ売上',             dr: 1, dc: 4, usen: false, unit: '円' },   // 2026-10-17 USENの lunch15（店ごとの区切り）があればそれ。skwb_want_ の先頭で分岐
  { k: 'errnote',  label: /過不足理由記載/,          dr: 1, dc: 0, usen: false, text: true },
  { k: 'memo',     label: /^◎今日の感想/,            dr: 0, dc: 3, usen: false, text: true, from: 85, to: 100 }   // ★2026-10-16 所感＝ラベル（C列）の3つ右（F列）。感想の欄は96行目あたり＝探す範囲を別に持つ
];
var SKWB_NOTE_TAGS = { usen: '【USEN照合】', app: '【アプリ照合】', gs: '【Google照合】' };   // こちらが付けたメモの印。これで始まらないメモ（店や増田さんのメモ）には触らない
var SKWB_SRC_NAME = { usen: 'USENレジ', app: 'アプリ日報', gs: 'Google口コミ' };

function skwb_stores_(only) {
  if (only && only.length) return only;                                  // POST の stores（1店ずつ回す用）
  var raw = getSetting_('SKWB_STORES', '');
  var all = sk_設定_().map(function (s) { return s.store; });            // ★2026-10-13 既定＝全店（増田さんの依頼）
  if (!raw || raw === 'all') return all;
  try { var a = JSON.parse(raw); return a.length ? a : all; } catch (e) { return all; }
}
function skwb_num_(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  var s = String(v).replace(/[,，\s円¥￥]/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}
function skwb_a1_(r, c) {   // 0始まり → A1
  var s = '', n = c + 1;
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s + (r + 1);
}
function skwb_isOurNote_(note) {
  var s = String(note || '');
  return Object.keys(SKWB_NOTE_TAGS).some(function (k) { return s.indexOf(SKWB_NOTE_TAGS[k]) === 0; });
}

/* 本部データから、店×日付ごとの「最新の USEN 行」と「最新のアプリ日報の行」。{store|date: {store, date, usen: p|null, app: p|null}}
   総括表から取り込んだ行（src が usen 以外で入っているもの）は元が総括表なので書き戻さない */
function skwb_rows_(stores, fromDate, withApp) {
  var sh = getSheet(); var last = sh.getLastRow(); var map = {};
  var autoD = {}, autoUsed = {}, autoOld = {};   // ★2026-12-07 写真から読んだ伝票（店|日付 → 写真ごと）・日報で使った写真（店|日付 → 写真）・対象の日より前の日報の伝票
  /* 月1回の請求書は、月末の日付で翌月20日ごろに上がる＝毎朝の書き戻し（直近3日）では拾えない。写真から自動で入れる店だけ、伝票は40日前まで見る（その日だけ書くので軽い） */
  var autoFrom = (function () { var d = new Date(); d.setDate(d.getDate() - 40); var f = Utilities.formatDate(d, 'Asia/Tokyo', 'yyyy-MM-dd'); return f < fromDate ? f : fromDate; })();
  if (last < 2) return map;
  var vals = ((typeof 数字_全値_ === 'function') ? 数字_全値_() : sh.getRange(2, 1, last - 1, HEADERS.length).getValues());   // ★台帳も見る＝40日さかのぼる手動の書き戻しでも前月より前が欠けない（2026-10-24）
  for (var i = 0; i < vals.length; i++) {
    var kindRow = String(vals[i][2]);
    /* ★Googleの口コミ件数（毎晩の取得・kind:'gsnap'・item＝日付・note {src:'places', gained}）＝「本日の口コミ獲得」の出どころ（2026-10-15） */
    if (kindRow === 'gsnap') {
      var gStore = String(vals[i][3]); if (stores.indexOf(gStore) === -1) continue;
      var gRaw = vals[i][4]; var gDate = (gRaw && gRaw.getTime) ? Utilities.formatDate(gRaw, 'Asia/Tokyo', 'yyyy-MM-dd') : String(gRaw || '').slice(0, 10);   // item の日付はシートが Date に変えていることがある
      if (!/^\d{4}-\d{2}-\d{2}$/.test(gDate) || gDate < fromDate) continue;
      var gp; try { gp = JSON.parse(vals[i][6] || '{}'); } catch (e2) { continue; }
      if (!gp || gp.src !== 'places' || typeof gp.gained !== 'number') continue;
      var gt = Number(vals[i][1]) || 0; var gk = gStore + '|' + gDate;
      var ge = map[gk] || (map[gk] = { store: gStore, date: gDate, usen: null, app: null, tUsen: -1, tApp: -1, usenBase: null, usenX: null, tUsenX: -1, gs: null, tGs: -1 });
      if (gt >= ge.tGs) { ge.gs = gp.gained; ge.tGs = gt; }
      continue;
    }
    if (kindRow === 'nouhindraft') { try { skwb_autoCollect_(vals[i], stores, autoFrom, autoD); } catch (eA) {} continue; }   // ★2026-12-07 写真から読んだ伝票（自動で入れる店だけ）
    if (kindRow !== 'soukatsu') continue;
    var store = String(vals[i][3]); if (stores.indexOf(store) === -1) continue;
    var p; try { p = JSON.parse(vals[i][6] || '{}'); } catch (e) { continue; }
    if (!p.src && p.date && skwb_autoStores_().indexOf(store) !== -1) {   // 日報で使った写真＝自動では入れない（二重にしない）。日ごとに最新の日報だけで数える（Codex 12/7）
      var tU = Number(vals[i][1]) || 0, kU = store + '|' + p.date;
      if (!autoUsed[kU] || tU >= autoUsed[kU].t) { var ph = {}; [p.slips, p.sups].forEach(function (a) { if (Array.isArray(a)) a.forEach(function (x) { if (x && x.photo) ph[x.photo] = true; }); }); autoUsed[kU] = { t: tU, ph: ph }; autoOld[kU] = Array.isArray(p.slips) ? p.slips : []; }
    }
    if (!p.date || p.date < fromDate) continue;
    var kind = p.src === 'usen' ? 'usen' : !p.src ? 'app' : null;   // null＝総括表取込の行
    if (!kind || (kind === 'app' && !withApp)) continue;
    var t = Number(vals[i][1]) || 0; var k = store + '|' + p.date;
    var e = map[k] || (map[k] = { store: store, date: p.date, usen: null, app: null, tUsen: -1, tApp: -1, usenBase: null, usenX: null, tUsenX: -1, gs: null, tGs: -1 });
    /* ★USEN行は2種類＝レジクローズ（sales あり）と伝票明細の集計（pcty・foodamt…）。sales のある最新行を土台に、集計の最新行の項目を重ねる（2026-10-15） */
    if (kind === 'usen') {
      if (p.sales != null && t >= e.tUsen) { e.usenBase = p; e.tUsen = t; }
      if ((p.pcty != null || p.foodamt != null || p.drinkamt != null || p.lunch15 != null) && t >= e.tUsenX) { e.usenX = p; e.tUsenX = t; }   // ★2026-10-18 17時の昼のみ売上だけの行も拾う（売上が無い＝レジ項目に0は書かない）
    }
    if (kind === 'app' && t >= e.tApp) { e.app = p; e.tApp = t; }
  }
  Object.keys(map).forEach(function (k2) {
    var e2 = map[k2]; if (!e2.usenBase && !e2.usenX) return;
    var m = {}; var src = [e2.usenBase, e2.usenX];
    src.forEach(function (q) { if (q) Object.keys(q).forEach(function (x) { m[x] = q[x]; }); });   // 集計の項目は集計行の値、
    if (e2.usenBase) ['sales', 'net', 'guests', 'cash', 'card', 'emoney', 'point', 'kake', 'disc', 'err', 'closeng'].forEach(function (x) { if (e2.usenBase[x] != null) m[x] = e2.usenBase[x]; else delete m[x]; });   // レジの項目は土台の値
    e2.usen = m;
  });
  if (withApp) { try { skwb_autoAttach_(map, autoD, autoUsed, autoOld); } catch (eB) { Logger.log('写真から自動で入れる伝票: ' + eB); } }   // アプリ分を止めている間は自動も止める
  return map;
}

/* 「前回こちらが書いた値」＝記録シートの最後の書き込み（ファイル×タブ×セルごと） */
function skwb_logSheet_() {
  var ss = getSheet().getParent();
  var sh = ss.getSheetByName(SKWB_LOG_SHEET);
  if (!sh) { sh = ss.insertSheet(SKWB_LOG_SHEET); sh.appendRow(['日時', '店舗', '日付', '項目', 'ファイル', 'タブ', 'セル', '前の値', '書く値', '結果', '出どころ']); }
  else if (sh.getRange(1, 11).getValue() === '') sh.getRange(1, 11).setValue('出どころ');   // 2026-10-15 列を足した（古い記録は空欄＝USEN）
  return sh;
}
function skwb_lastWritten_(sh) {
  var map = {}; var last = sh.getLastRow(); if (last < 2) return map;
  var vals = sh.getRange(2, 1, last - 1, 10).getValues();
  vals.forEach(function (r) { if (r[9] === '書いた' || r[9] === '書き直した' || r[9] === 'レジで上書き') map[r[4] + '|' + r[5] + '|' + r[6]] = r[8]; });
  return map;
}

/* 日別タブで、ラベルの位置から当日の値のセルを探す。{item: {r, c}}
   ★2026-10-18 merges（0始まりの {r1,c1,r2,c2}）を渡すと、ずらした先がラベルと同じ結合の中なら、その結合の右隣へ寄せる。
     難波店の総括表は「過不足(現金)」のラベルが R〜V の結合で、ほかの店より1列左から始まる＝4列右（V）がラベルの中になり、
     書いた値が見えないまま毎朝「書く」が残った（10/16 の -41,760 円）。朝の点検で見つかった */
function skwb_cells_(vals, merges) {
  var norm = function (v) { return String(v == null ? '' : v).replace(/[\s　]/g, ''); };
  var hit = function (v, label) { var s = norm(v); return label instanceof RegExp ? label.test(s) : s === label; };
  var hasCtx = function (r) {   // 上3行以内に「当日計」の見出しがある
    for (var up = 1; up <= 3; up++) { var rr = r - up; if (rr < 0) break;
      for (var c = 0; c < vals[rr].length; c++) if (norm(vals[rr][c]).indexOf('当日計') !== -1) return true; }
    return false;
  };
  var out = {};
  SKWB_ITEMS.forEach(function (it) {
    for (var r = (it.from || 8); r < Math.min(vals.length, it.to || 40); r++) {
      for (var c = 0; c < Math.min(vals[r].length, 30); c++) {
        if (!hit(vals[r][c], it.label)) continue;
        if (it.ctx && !hasCtx(r)) continue;
        var rr = r + it.dr, cc = c + it.dc;
        (merges || []).forEach(function (m) {
          if (r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2 && rr >= m.r1 && rr <= m.r2 && cc >= m.c1 && cc <= m.c2) cc = m.c2 + 1;
        });
        if (rr < vals.length && cc < vals[rr].length) out[it.k] = { r: rr, c: cc };
        return;
      }
    }
  });
  return out;
}

/* その日の項目の「書く値」と「出どころ」。無ければ null */
function skwb_want_(it, e) {
  var pick = function (p) {
    if (!p) return null;
    var v = p[it.k];
    if (it.text) { v = String(v == null ? '' : v).trim(); return v ? v : null; }
    v = skwb_num_(v); return v == null || v === 0 ? null : v;
  };
  /* ★2026-10-17 昼のみ売上＝USENの伝票明細（会計が店ごとの区切り時刻より前）が主。区切りの無い店（富士山牛カツ・祇園）は送られてこないのでアプリの値へ */
  if (it.k === 'lunch' && e.usen && e.usen.lunch15 != null && e.usen.lunch15 !== '') { var lv = skwb_num_(e.usen.lunch15) || 0; return { v: lv, src: 'usen', zero: lv === 0 }; }
  if (it.gs && e.gs != null) return { v: e.gs, src: 'gs', zero: e.gs === 0 };   // Googleの件数（取得があった日は0も書く＝2026-10-17）。取得が無い日はアプリの値へ
  /* ★2026-10-26 Airレジ（店舗コード102＝日本鰻世桜 富士山店）は客数を送らない（レジの客数＝会計数・お店は人数を打っていない）→ 客数はアプリの日報の値へ。0を書かない。103＝日本鰻世桜 長堀橋店は客数を打っている（10/28確認）＝USENと同じ扱い */
  var noRegGuests = it.k === 'guests' && e.usen && String(e.usen.usenCode || '') === '102';
  /* ★2026-10-28 Airレジ（102・103）でカード・電子マネーが両方無く、売上＞現金の日＝CSVの支払方法の内訳が出ていない（設定OFF）→ 0を書かずアプリの値へ。現金＝売上の日は本当に0 */
  var airNoSplit = (it.k === 'card' || it.k === 'emoney') && e.usen && ['102', '103'].indexOf(String(e.usen.usenCode || '')) >= 0 &&
    e.usen.card == null && e.usen.emoney == null && (skwb_num_(e.usen.sales) || 0) > (skwb_num_(e.usen.cash) || 0);
  if (it.usen && e.usen && !noRegGuests && !airNoSplit) {
    var u = pick(e.usen);
    if (u != null) return { v: u, src: 'usen', zero: false };
    if (!it.appFallback && e.usen.sales != null) return { v: 0, src: 'usen', zero: true };     // USENが0＝0を書く（2026-10-17）。sales の無い行（集計だけ）は0と見なさない
  }
  var a = pick(e.app);
  if (a == null) return null;
  return { v: a, src: 'app', zero: false };
}

function skwb_実行_(書き込む, days, only) {
  var 開始 = Date.now();
  var stores = skwb_stores_(only);
  var srcs = sk_設定_();                                           // 総括表取り込み.gs と同じ店舗→フォルダ
  var withApp = getSetting_('SKWB_APP', true) !== false;
  var from = new Date(); from.setDate(from.getDate() - (days || 40));
  var fromDate = Utilities.formatDate(from, 'Asia/Tokyo', 'yyyy-MM-dd');
  var rows = skwb_rows_(stores, fromDate, withApp);
  var logSh = skwb_logSheet_(); var 前回 = skwb_lastWritten_(logSh);
  var 結果 = { 書き込み: 書き込む ? '実行した' : '★下見のみ（書き込みなし）', 店舗: stores, 対象: fromDate + '〜', アプリ分: withApp ? '含む' : '含まない（SKWB_APP=false）',
               書く: 0, 書き直す: 0, レジで上書き: 0, 同じ: 0, ずれ: 0, 止めた: [], 一覧: [] };
  /* ★2026-10-25 増田さん「11月からはレジが正」＝この日以降の分は、レジの項目が店の打った数字と違えばレジの数字で上書きする。
     前の数字はメモに残す（黙って消さない）。毎朝40日分を見直すので、あとからレジを訂正した日も翌朝に直る。10月分は今まで通り（メモだけ） */
  var 上書き開始 = String(getSetting_('SKWB_REG_OVERWRITE_SINCE', '2026-11-01'));
  var 記録 = []; var 見つからない = {};
  stores.forEach(function (store) {
    var src = srcs.filter(function (s) { return s.store === store; })[0];
    if (!src) { 結果.止めた.push(store + '：SOUKATSU_SOURCES に無い'); return; }
    var books = sk_対象ブック_全期間_(src.folder);
    var keys = Object.keys(rows).filter(function (k) { return rows[k].store === store; }).sort();
    var ssCache = {};
    keys.forEach(function (k) {
      var e = rows[k]; var ym = e.date.slice(0, 4) + e.date.slice(5, 7); var day = Number(e.date.slice(8, 10));
      var book = books.filter(function (b) { return b.ym === ym; }).pop();
      if (!book) { 結果.止めた.push(store + ' ' + e.date + '：' + ym + ' の総括表が無い'); return; }
      var ss = ssCache[book.id] || (ssCache[book.id] = SpreadsheetApp.openById(book.id));
      var sh = ss.getSheetByName(String(day));
      if (!sh) { 結果.止めた.push(store + ' ' + e.date + '：タブ「' + day + '」が無い'); return; }
      var rng = sh.getRange(1, 1, Math.min(sh.getMaxRows(), 100), Math.min(sh.getMaxColumns(), 34));   // 100行＝勤怠の行（77〜89）まで
      var vals = rng.getValues(), fmls = rng.getFormulas(), notes = rng.getNotes();
      var merges = rng.getMergedRanges().map(function (m) { return { r1: m.getRow() - 1, c1: m.getColumn() - 1, r2: m.getLastRow() - 1, c2: m.getLastColumn() - 1 }; });
      var cells = skwb_cells_(vals, merges);
      /* アプリに売上合計だけあって現金・カードの内訳が無い日＝売上合計は式なので書けない（1日1回だけ知らせる） */
      if (!e.usen && e.app && skwb_num_(e.app.sales) && !skwb_num_(e.app.cash) && !skwb_num_(e.app.card) && !skwb_num_(e.app.emoney)) {
        結果.止めた.push(store + ' ' + e.date + '：アプリの日報に売上合計だけで現金・カードの内訳が無い（売上合計は式のため書けない）');
      }
      SKWB_ITEMS.forEach(function (it) {
        var w = skwb_want_(it, e); if (!w) return;                   // その日にこの項目の値が無い＝触らない
        var pos = cells[it.k];
        var labelName = it.label instanceof RegExp ? String(it.label).replace(/^\/\^?|\$?\/$/g, '') : it.label;
        if (!pos) {   // ラベルが無い＝総括表の形が違う。店×ファイル×項目で1回だけ知らせる
          var nk = store + '|' + book.name + '|' + it.k;
          if (!見つからない[nk]) { 見つからない[nk] = 1; 結果.止めた.push(store + ' ' + book.name + '：「' + labelName + '」のラベルが見つからない'); }
          return;
        }
        var a1 = skwb_a1_(pos.r, pos.c); var cur = vals[pos.r][pos.c];
        var want = w.v; var srcName = SKWB_SRC_NAME[w.src];
        var same = it.text ? String(cur == null ? '' : cur).trim() === String(want) : skwb_num_(cur) === want;
        var prevSame = it.text ? String(前回[book.name + '|' + day + '|' + a1] == null ? '' : 前回[book.name + '|' + day + '|' + a1]) === String(cur == null ? '' : cur).trim()
                               : (前回[book.name + '|' + day + '|' + a1] != null && skwb_num_(前回[book.name + '|' + day + '|' + a1]) === skwb_num_(cur));
        var cell = function () { return sh.getRange(pos.r + 1, pos.c + 1); };
        var ourNote = skwb_isOurNote_(notes[pos.r][pos.c]);
        var clearNote = function () { if (書き込む && ourNote) cell().setNote(''); };   // ずれが解消した＝こちらのメモだけ消す
        var row = { 店舗: store, 日付: e.date, 項目: labelName, セル: day + '!' + a1, いま: cur === '' ? '（空欄）' : cur, 書く値: want, 出どころ: srcName };
        if (fmls[pos.r][pos.c]) { row.結果 = '式なので書かない'; 結果.止めた.push(store + ' ' + e.date + ' ' + labelName + '：' + a1 + ' は式'); 結果.一覧.push(row); return; }
        if (cur === '' || cur == null) {
          // ★2026-10-17 0も書く（空欄＝届いていない、0＝本当の0、を区別する＝神田さん）。以前はここで「同じ（0）」として書かなかった
          row.結果 = '書く'; 結果.書く++;
        } else if (same) { row.結果 = '同じ'; 結果.同じ++; 結果.一覧.push(row); clearNote(); return; }
        else if (prevSame) { row.結果 = '書き直す'; 結果.書き直す++; }
        else if (!it.text && it.usen && w.src === 'usen' && e.date >= 上書き開始) { row.結果 = 'レジで上書き'; 結果.レジで上書き++; }
        else { row.結果 = 'ずれ（上書きしない）'; 結果.ずれ++; }
        結果.一覧.push(row);
        var 済 = row.結果 === '書く' ? '書いた' : row.結果 === '書き直す' ? '書き直した' : row.結果 === 'レジで上書き' ? 'レジで上書き' : 'ずれ';
        if (書き込む && 済 === 'レジで上書き') {
          cell().setValue(want);
          cell().setNote('【レジで上書き】店で打った数字は ' + (skwb_num_(cur) != null ? Number(skwb_num_(cur)).toLocaleString() : String(cur)) + (it.unit || '') + ' でした。11月からはレジが正のため、レジの数字に直しました（' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d') + ' 自動）。')   // 印が SKWB_NOTE_TAGS と違う＝次の回で消さない
        } else if (書き込む && 済 !== 'ずれ') { cell().setValue(want); clearNote(); }
        if (書き込む && 済 === 'ずれ' && !it.text) {
          var 今日 = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d');
          var txt = SKWB_NOTE_TAGS[w.src] + srcName + 'では ' + Number(want).toLocaleString() + (it.unit || '') + ' です（' + 今日 + ' 自動確認）。\nどちらが正しいか、ご確認ください。総括表の数字が正しければ、このままで大丈夫です。';
          if (String(notes[pos.r][pos.c] || '') !== txt) cell().setNote(txt);
        }
        if (書き込む) 記録.push([new Date(), store, e.date, labelName, book.name, String(day), a1, cur, want, 済, srcName]);
      });
      /* ★勤怠（アプリの日報・任意）＝総括表の勤怠の行へ（氏名・出勤の時/分・退勤の時/分。合計・外時間・金額は式）2026-10-15 */
      if (e.app && Array.isArray(e.app.kintai) && e.app.kintai.length) skwb_kintai_(e, vals, fmls, sh, book, day, store, 前回, 結果, 記録, 書き込む);
      /* ★人件費（アプリ日報「人件費（当日・円）」）→ 勤怠の「当日計・金額計」へ（2026-10-28 増田さん「勤怠欄は使う店だけ。1日の人件費の金額が分かればよい」＝総括表の注記「I92に直接金額を入力すれば人件費率が出る」どおり） */
      if (e.app && skwb_num_(e.app.laborcost)) skwb_laborcost_(e, vals, fmls, notes, sh, book, day, store, 前回, 結果, 記録, 書き込む);
      /* ★国別（レジの客層「国籍」＝伝票明細の集計 pcty）→ 顧客情報の「国」の行の下の組数・人数へ（2026-10-15 神田さん「レジ客層が主・転記するだけ」） */
      if (e.usen && e.usen.pcty) skwb_cty_(e, vals, fmls, sh, book, day, store, 前回, 結果, 記録, 書き込む);
      else if (e.app && e.app.cty && typeof e.app.cty === 'object') skwb_cty_(e, vals, fmls, sh, book, day, store, 前回, 結果, 記録, 書き込む);   // ★レジの無い店＝日報の国別（2026-10-15）
      /* ★仕入の内訳（アプリ日報の納品書 slips）→ 仕入れ内訳の仕入先の行へ（2026-10-15） */
      var slipsAll = ((e.app && Array.isArray(e.app.slips)) ? e.app.slips : (e.autoAppSlips || [])).concat(e.autoSlips || []);   // ★2026-12-07 写真から自動で入れる伝票も合わせる
      if ((slipsAll.length || skwb_autoStores_().indexOf(store) !== -1) && e.date >= String(getSetting_('SKWB_SLIPS_SINCE', '2026-10-16'))) skwb_slips_({ store: e.store, date: e.date, app: { slips: slipsAll } }, vals, fmls, notes, sh, book, day, store, 前回, 結果, 記録, 書き込む);
      /* ★消耗品金額（アプリ日報 supply）→ ＜消耗品内訳＞の空き行へ（当日計は内訳合計の式なので内訳に書く）2026-10-16 */
      if (e.app && skwb_num_(e.app.supply)) skwb_supply_(e, vals, fmls, notes, sh, book, day, store, 前回, 結果, 記録, 書き込む);
    });
  });
  if (記録.length) logSh.getRange(logSh.getLastRow() + 1, 1, 記録.length, 記録[0].length).setValues(記録);
  結果.所要秒 = Math.round((Date.now() - 開始) / 1000);
  Logger.log(JSON.stringify(結果, null, 2));
  return 結果;
}

/* 人件費（アプリ日報の「人件費（当日・円）」）→ 勤怠関連の「当日計」行の「金額計」の列（総括表Ver.3.0＝I92）。
   総括表の注記＝「別で人件費管理されてる場合、ここに細かい入力は不要。当日計・金額計（I92）のセルに直接金額を入力すれば人件費率が表示されます」
   ・セルは既定で =SUM(T77:U89)（勤怠の行のPA金額の合計）の式。勤怠の行（氏名）が1つも埋まっていない日だけ、その式を金額で置き換える
   ・勤怠の行が埋まっている日は書かない（式が消えて合計が壊れる）＝止めたに1回
   ・店が手で入れた金額と違えば「ずれ」（上書きしない・メモ）。前回こちらが書いた値なら書き直す */
function skwb_laborcost_(e, vals, fmls, notes, sh, book, day, store, 前回, 結果, 記録, 書き込む) {
  var norm = function (v) { return String(v == null ? '' : v).normalize('NFKC').replace(/[\s　]/g, ''); };
  var want = Math.round(skwb_num_(e.app.laborcost) || 0); if (!want) return;
  var hdr = -1, nameRow = -1;
  for (var r = 40; r < vals.length; r++) if (norm(vals[r][1]) === '氏名' && vals[r].some(function (x) { return norm(x).indexOf('勤務時間') !== -1; })) { nameRow = r; break; }
  var amtCol = -1, totRow = -1;
  for (var r2 = (nameRow >= 0 ? nameRow + 1 : 60); r2 < vals.length; r2++) {
    for (var c = 0; c < vals[r2].length; c++) if (norm(vals[r2][c]) === '金額計') { amtCol = c; hdr = r2; break; }
    if (hdr >= 0) break;
  }
  if (hdr >= 0) for (var r3 = hdr + 1; r3 < Math.min(vals.length, hdr + 3); r3++) if (norm(vals[r3][1]) === '当日計') { totRow = r3; break; }
  if (amtCol < 0 || totRow < 0) { var w0 = store + ' ' + book.name + '：勤怠の「金額計」「当日計」が見つからない（人件費 ' + want + '円）'; if (結果.止めた.indexOf(w0) === -1) 結果.止めた.push(w0); return; }
  if (nameRow >= 0) {
    var filled = 0;
    for (var r4 = nameRow + 1; r4 < hdr; r4++) { if (norm(vals[r4][1]) === '当日計') break; if (norm(vals[r4][2]) !== '') filled++; }
    if (filled) { var w1 = store + ' ' + e.date + '：勤怠の行に氏名が ' + filled + ' 人入っているので、人件費の金額（' + want + '円）は書かない（金額計は勤怠の合計の式のまま）'; if (結果.止めた.indexOf(w1) === -1) 結果.止めた.push(w1); return; }
  }
  var a1 = skwb_a1_(totRow, amtCol); var cur = vals[totRow][amtCol]; var key = book.name + '|' + day + '|' + a1;
  var isSumFormula = /^=SUM\(/i.test(String(fmls[totRow][amtCol] || ''));
  var row = { 店舗: store, 日付: e.date, 項目: '人件費（当日）', セル: day + '!' + a1, いま: isSumFormula ? '（勤怠の合計の式）' : (cur === '' ? '（空欄）' : cur), 書く値: want, 出どころ: 'アプリ日報' };
  if (fmls[totRow][amtCol] && !isSumFormula) { row.結果 = '式なので書かない'; 結果.一覧.push(row); return; }
  if (isSumFormula || cur === '' || cur == null) { row.結果 = '書く'; 結果.書く++; }
  else if (skwb_num_(cur) === want) { row.結果 = '同じ'; 結果.同じ++; 結果.一覧.push(row); return; }
  else if (前回[key] != null && skwb_num_(前回[key]) === skwb_num_(cur)) { row.結果 = '書き直す'; 結果.書き直す++; }
  else { row.結果 = 'ずれ（上書きしない）'; 結果.ずれ++; }
  結果.一覧.push(row);
  var 済 = row.結果 === '書く' ? '書いた' : row.結果 === '書き直す' ? '書き直した' : 'ずれ';
  if (書き込む && 済 !== 'ずれ') { sh.getRange(totRow + 1, amtCol + 1).setValue(want); if (skwb_isOurNote_(notes[totRow][amtCol])) sh.getRange(totRow + 1, amtCol + 1).setNote(''); }
  if (書き込む && 済 === 'ずれ') {
    var txt = SKWB_NOTE_TAGS.app + 'アプリ日報では人件費 ' + Number(want).toLocaleString() + '円です（' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d') + ' 自動確認）。\nどちらが正しいか、ご確認ください。';
    if (String(notes[totRow][amtCol] || '') !== txt) sh.getRange(totRow + 1, amtCol + 1).setNote(txt);
  }
  if (書き込む) 記録.push([new Date(), store, e.date, '人件費（当日）', book.name, String(day), a1, isSumFormula ? '(式)' : cur, want, 済, 'アプリ日報']);
}
/* 勤怠の行＝「氏名」の見出し（同じ行に「勤務時間」）の下、最大13行。列＝C 氏名／G 出勤の時／I 出勤の分／L 退勤の時／N 退勤の分（総括表Ver.3.0 で確認）。
   1行を1単位で扱う＝氏名が空なら書く・同じ氏名で時刻も同じなら同じ・前回こちらが書いた氏名なら書き直す・それ以外はずれ（上書きしない） */
function skwb_kintai_(e, vals, fmls, sh, book, day, store, 前回, 結果, 記録, 書き込む) {
  var norm = function (v) { return String(v == null ? '' : v).replace(/[\s　]/g, ''); };
  var hdr = -1;
  for (var r = 40; r < vals.length; r++) if (norm(vals[r][1]) === '氏名' && vals[r].some(function (x) { return norm(x).indexOf('勤務時間') !== -1; })) { hdr = r; break; }
  if (hdr < 0) { 結果.止めた.push(store + ' ' + book.name + '：勤怠の「氏名」の見出しが見つからない'); return; }
  var rows = [];
  for (var r2 = hdr + 1; r2 < vals.length && rows.length < 13; r2++) { if (norm(vals[r2][1]) === '当日計' || norm(vals[r2][6]) === '時間計') break; rows.push(r2); }
  var C = { n: 2, sh: 6, sm: 8, eh: 11, em: 13 };
  var hm = function (x) { var m = String(x || '').match(/^(\d{1,2}):(\d{2})$/); return m ? [Number(m[1]), Number(m[2])] : null; };
  e.app.kintai.slice(0, rows.length).forEach(function (k, i) {
    var rr = rows[i]; var name = String(k.n || '').trim(); if (!name) return;
    var st = hm(k.s), en = hm(k.e);
    if (st && en && (en[0] < st[0] || (en[0] === st[0] && en[1] < st[1]))) en[0] += 24;   // 日をまたぐ退勤＝24を足す（総括表の選択肢は27時まで）
    var want = { sh: st ? st[0] : null, sm: st ? st[1] : null, eh: en ? en[0] : null, em: en ? en[1] : null };
    var a1 = skwb_a1_(rr, C.n); var key = book.name + '|' + day + '|' + a1;
    var curName = String(vals[rr][C.n] == null ? '' : vals[rr][C.n]).trim();
    var cur = curName === '' ? '（空欄）' : curName + ' ' + vals[rr][C.sh] + ':' + vals[rr][C.sm] + '〜' + vals[rr][C.eh] + ':' + vals[rr][C.em];
    var row = { 店舗: store, 日付: e.date, 項目: '勤怠' + (i + 1), セル: day + '!' + a1, いま: cur, 書く値: name + ' ' + (k.s || '') + '〜' + (k.e || ''), 出どころ: 'アプリ日報' };
    if (fmls[rr][C.n]) { row.結果 = '式なので書かない'; 結果.一覧.push(row); return; }
    var sameTimes = ['sh', 'sm', 'eh', 'em'].every(function (f) { var cv = vals[rr][C[f]]; return want[f] == null ? (cv === '' || cv == null) : skwb_num_(cv) === want[f]; });
    if (curName === '') { row.結果 = '書く'; 結果.書く++; }
    else if (curName === name && sameTimes) { row.結果 = '同じ'; 結果.同じ++; 結果.一覧.push(row); return; }
    else if (前回[key] != null && String(前回[key]) === curName) { row.結果 = '書き直す'; 結果.書き直す++; }
    else { row.結果 = 'ずれ（上書きしない）'; 結果.ずれ++; }
    結果.一覧.push(row);
    var 済 = row.結果 === '書く' ? '書いた' : row.結果 === '書き直す' ? '書き直した' : 'ずれ';
    if (書き込む && 済 !== 'ずれ') {
      /* ★2026-10-28 書けないセル（総括表の入力規則に無い値など）で例外になると、その店の書き戻しが丸ごと SERVER_ERROR で止まっていた（牛カツ長堀橋 10/26〜）。
         1行ずつ try で包み、書けなかった行は「止めた」に理由つきで残して次へ進む */
      try {
        sh.getRange(rr + 1, C.n + 1).setValue(name);
        ['sh', 'sm', 'eh', 'em'].forEach(function (f) { if (fmls[rr][C[f]]) return; sh.getRange(rr + 1, C[f] + 1).setValue(want[f] == null ? '' : want[f]); });
        SpreadsheetApp.flush();   // ★入力規則の違反は次の読み書きまで遅れて出る（10/28 本番＝C77 氏名の選択肢に無い）。ここで出させて catch する
      } catch (eK) {
        結果.止めた.push(store + ' ' + e.date + '：勤怠' + (i + 1) + '（' + name + ' ' + (k.s || '') + '〜' + (k.e || '') + '）を書けない＝' + String(eK && eK.message || eK).slice(0, 120));
        if (row.結果 === '書く') 結果.書く--; else 結果.書き直す--;
        row.結果 = '止めた'; return;
      }
    }
    if (書き込む) 記録.push([new Date(), store, e.date, '勤怠' + (i + 1), book.name, String(day), a1, curName, name, 済, 'アプリ日報']);
  });
}
/* 国別＝「国」のラベル行（B列）の右に国名、その下の行が「組数」「人数」。国名は半角カナ混じりなので NFKC でそろえて比べる。
   レジの客層の区分（例：欧米）が総括表の国の列に無いときは書かず、止めたに1回だけ出す（増田さんに区分の対応を決めてもらう） */
/* 日報の国別のキー（app.js SK_COUNTRIES）→ 総括表の国名 */
var SKWB_CTY_APPKEYS = { jp: '日本', kr: '韓国', cn: '中国', hk: '香港', tw: '台湾', sea: '東南アジア', eu: 'ヨーロッパ', au: 'オーストラリア', us: 'アメリカ', ca: 'カナダ', mx: 'メキシコ', br: 'ブラジル', latam: '中南米', sasia: '南アジア', casia: '中央アジア', me: '中東', af: 'アフリカ', other: 'その他' };   // ★2026-12-12 other＝日報の「その他」→ 総括表の「その他」の列
var SKWB_CTY_ALIAS = { '米国': 'アメリカ', 'USA': 'アメリカ', '欧州': 'ヨーロッパ', 'イタリア': 'ヨーロッパ', 'フランス': 'ヨーロッパ', 'イギリス': 'ヨーロッパ', 'ドイツ': 'ヨーロッパ', 'スペイン': 'ヨーロッパ', '豪州': 'オーストラリア', 'ベトナム': '東南アジア', 'タイ': '東南アジア', 'フィリピン': '東南アジア', 'インドネシア': '東南アジア', 'マレーシア': '東南アジア', 'シンガポール': '東南アジア', 'インド': '南アジア',
  /* ★2026-11-11〜 USENの客層が「国籍①②」の2段に（増田さん 11/5 案内）。新しく出る区分の行き先＝英国・その他ヨーロッパ→ヨーロッパ／東南アジア（タイ以外）→東南アジア。
     総括表の国の列（Ver.3.0）＝日本・韓国・中国・香港・台湾・東南アジア・ヨーロッパ・オーストラリア・アメリカ・カナダ／ブラジル・中南米・南アジア・中央アジア・中東・アフリカ・その他 */
  '英国': 'ヨーロッパ', 'その他ヨーロッパ': 'ヨーロッパ', '東南アジア(タイ以外)': '東南アジア', '東南アジアタイ以外': '東南アジア' };
/* 総括表に列が無く、書かない区分（止めたにも出さない）＝「不明・未確認」は国ではない */
var SKWB_CTY_SKIP = { '不明・未確認': 1, '不明': 1, '未確認': 1 };
function skwb_cty_(e, vals, fmls, sh, book, day, store, 前回, 結果, 記録, 書き込む) {
  var norm = function (v) { return String(v == null ? '' : v).normalize('NFKC').replace(/[\s　]/g, ''); };
  var cols = {};   // 国名（正規化）→ { c, rG, rP }
  for (var r = 40; r < vals.length - 2; r++) {
    if (norm(vals[r][1]) !== '国' && norm(vals[r][0]) !== '国') continue;
    if (!/組数/.test(norm(vals[r + 1][1]) + norm(vals[r + 1][0])) || !/人数/.test(norm(vals[r + 2][1]) + norm(vals[r + 2][0]))) continue;
    for (var c = 2; c < vals[r].length; c++) { var h = norm(vals[r][c]); if (h && !cols[h]) cols[h] = { c: c, rG: r + 1, rP: r + 2 }; }
  }
  if (!Object.keys(cols).length) { 結果.止めた.push(store + ' ' + book.name + '：顧客情報の「国」の行が見つからない'); return; }
  /* 元＝レジの客層（pcty＝国名→{g,p}）。レジが無い店は日報の cty（jp/kr… → {g,p}）を国名に直して同じ道へ */
  var src = (e.usen && e.usen.pcty) ? e.usen.pcty : {};
  var srcName = 'USENレジ';
  if (!(e.usen && e.usen.pcty) && e.app && e.app.cty) {
    srcName = 'アプリ日報'; src = {};
    Object.keys(e.app.cty).forEach(function (k) { var nm = SKWB_CTY_APPKEYS[k]; if (nm) src[nm] = e.app.cty[k]; });
  }
  /* ★2026-12-08 USEN の店でも、日報の「レジに入れられなかったお客様」（ctyAdd）があればレジの分に足して書く
     （原さん 12/8＝会計中はレジに入れきれない。店が総括表へ手で入れると、レジの分が足されない＝増田さん） */
  else if (e.app && e.app.ctyAdd && e.app.cty && typeof e.app.cty === 'object') {
    var sum0 = {}; Object.keys(src).forEach(function (nm) { var v0 = src[nm] || {}; sum0[nm] = { g: skwb_num_(v0.g) || 0, p: skwb_num_(v0.p) || 0 }; });
    var added = false;
    Object.keys(e.app.cty).forEach(function (k) { var nm = SKWB_CTY_APPKEYS[k], v1 = e.app.cty[k] || {}; if (!nm) return;
      var s1 = sum0[nm] || (sum0[nm] = { g: 0, p: 0 }); s1.g += skwb_num_(v1.g) || 0; s1.p += skwb_num_(v1.p) || 0; added = true; });
    if (added) { src = sum0; srcName = 'USENレジ＋アプリ日報'; }
  }
  /* ★2026-11-12 同じ列へ行く区分（例：タイ＋東南アジア(タイ以外)→東南アジア）は先に足してから1回で書く。
     区分ごとに書くと後の区分が前の区分を上書きし「ずれ」になっていた（11/11 心斎橋：4 と 2） */
  var byCol = {}, order = [];
  Object.keys(src).forEach(function (label) {
    var v = src[label] || {}; var g = skwb_num_(v.g) || 0, pn = skwb_num_(v.p) || 0; if (!g && !pn) return;
    var key = norm(label); if (SKWB_CTY_SKIP[key]) return;
    var col = cols[key] || cols[SKWB_CTY_ALIAS[key] || ''];
    if (!col) { var why = store + ' ' + e.date + '：レジの客層「' + label + '」は総括表の国の列に無い（組' + g + '・人' + pn + '）'; if (結果.止めた.indexOf(why) === -1) 結果.止めた.push(why); return; }
    var ck = String(col.c);
    if (!byCol[ck]) { byCol[ck] = { col: col, g: 0, p: 0, labels: [] }; order.push(ck); }
    byCol[ck].g += g; byCol[ck].p += pn; byCol[ck].labels.push(label);
  });
  order.forEach(function (ck) {
    var agg = byCol[ck], col = agg.col, g = agg.g, pn = agg.p;
    var label = agg.labels.length > 1 ? agg.labels.join('＋') : agg.labels[0];
    [['組数', col.rG, g, '組'], ['人数', col.rP, pn, '人']].forEach(function (x) {
      var want = x[2]; if (!want) return;
      var rr = x[1], cc = col.c; var a1 = skwb_a1_(rr, cc); var cur = vals[rr][cc]; var k2 = book.name + '|' + day + '|' + a1;
      var row = { 店舗: store, 日付: e.date, 項目: '国別 ' + label + ' ' + x[0], セル: day + '!' + a1, いま: cur === '' ? '（空欄）' : cur, 書く値: want, 出どころ: srcName };
      if (fmls[rr][cc]) { row.結果 = '式なので書かない'; 結果.一覧.push(row); return; }
      if (cur === '' || cur == null) { row.結果 = '書く'; 結果.書く++; }
      else if (skwb_num_(cur) === want) { row.結果 = '同じ'; 結果.同じ++; 結果.一覧.push(row); return; }
      else if (前回[k2] != null && skwb_num_(前回[k2]) === skwb_num_(cur)) { row.結果 = '書き直す'; 結果.書き直す++; }
      else { row.結果 = 'ずれ（上書きしない）'; 結果.ずれ++; }
      結果.一覧.push(row);
      var 済 = row.結果 === '書く' ? '書いた' : row.結果 === '書き直す' ? '書き直した' : 'ずれ';
      if (書き込む && 済 !== 'ずれ') sh.getRange(rr + 1, cc + 1).setValue(want);
      if (書き込む) 記録.push([new Date(), store, e.date, row.項目, book.name, String(day), a1, cur, want, 済, srcName]);
    });
  });
}
/* ★書くのは SKWB_SLIPS_SINCE（既定 2026-10-16）以降の日だけ＝それより前の日報の納品書は、読み取りを直す前（2026-10-15）の誤読のまま提出されている（イオン2,026・西原5,292など）。
   古い値で「写真では○○円」のメモを付けないため */
/* 仕入の内訳＝日別タブの「＜仕入れ内訳＞」の下。左＝フード（B列に仕入先名・金額は同じブロックの「合計」行の金額の列）、右＝ドリンク（L列に「名畑（酒10％）」など）。
   総括表の決まり＝仕入れはすべて税込で入力（仕入れ台帳で税抜に換算）＝納品書の税込額をそのまま入れる。
   仕入先ごとに合計して入れる（同じ日に同じ仕入先の伝票が2枚なら足す）。
   ・名畑＝8%（お酒以外）と10%（お酒）を右のドリンクの2行へ分ける
   ・それ以外＝伝票の合計（8%＋10%）を左のフードの、名前が合う行へ
   ・名前の合う行が無い仕入先＝空いている「(予備)」の行に、仕入先名と金額を入れる（店が(予備)を書き換えて使っている型に合わせる）
   ・本部請求＝総括表の内訳に行が無い（本部の請求書で月にまとめて計上）＝書かない
   決めごとはほかの項目と同じ＝空欄だけ書く・同じなら何もしない・前回こちらが書いた値なら書き直す・違えば上書きせずメモ */
var SKWB_SLIP_ROWS = [
  { v: '西原商会',     re: /西原/ },
  { v: 'フレッシュ青果', re: /フレッシュ/ },
  { v: 'イオン',       re: /AEON|イオン/i },
  { v: 'オーディエー', re: /ODA|オーディエー/i },
  { v: 'ローソン',     re: /ローソン|LAWSON/i },
  { v: '銘洋',         re: /メイヨウ|銘洋/ },
  { v: '魚伸',         re: /魚伸/ },
  { v: 'リカーマウンテン', re: /リカー|リカマン/ },
  { v: '日本食研',     re: /日本食研/ }
];
/* ★2026-11-27 広島店（神田さん「進めて」）＝店が総括表の仕入台帳へ手で打ち直さなくて済むように、名前の合わない仕入先も書く。
   調べた結果（11月）＝書けていたのは西原商会とフレッシュ青果だけ。大和屋（お酒）・オノウエ水産（いくら）・「その他」は行が見つからず、店が仕入台帳に直接打っていた。
   広げる中身（対象の店・開始日以降の日付だけ。ほかの店・それより前の日付は今までどおり）：
   ①酒屋（大和屋・大洋商事）＝名畑と同じく 10%→お酒の行・8%→お酒以外の行。店の名前の行が無ければ「●●（酒10％）」「●●（酒以外8％）」の行
   ②行の名前が仕入先の名前の一部（行「オノウエ」←「オノウエ水産（いくら）」）なら、その行
   ③それでも行の無い仕入先（その他・ローソンなど）＝まとめて1つの「(予備)」の行へ（行の名前は式なので書き換えない）
   開始日を切る理由＝それより前の日は店が仕入台帳の別の列に手で打っている。遡って(予備)へ書くと二重に数えてしまう。
   設定（Script Properties）＝SKWB_WIDE_STORES（JSONの配列）・SKWB_WIDE_SINCE（YYYY-MM-DD） */
var SKWB_WIDE_STORES_DEFAULT = ['和牛世桜 広島店'];
var SKWB_WIDE_SINCE_DEFAULT = '2026-11-28';
/* ★2026-11-28 浅草橋（神田さん「対応してください」）＝仕入先が カクヤス・フレッシュエージェント など、総括表の内訳に行の無い所ばかり。日別タブの行の名前は式（仕入台帳の見出し）なので、
   今までの決まりでは「止めた」になり、総括表にも PL にも届かない。11月は店が仕入を1件も入れていない（総括表が全部0）＝月の頭から広げても二重に数えない。
   店ごとの開始日＝ここに書いた店は、SKWB_WIDE_STORES の設定に関係なく広げる */
var SKWB_WIDE_SINCE_BY_STORE = { '日本鰻世桜 浅草橋店': '2026-10-01' };   // ★2026-12-07 10月分も入れる（神田さん「10月分からシステムかえたらいけるんちゃうん」）。10月の仕入台帳は全部0円＝二重に数えない（12/7 確かめた）
var SKWB_WIDE_ALC_RE = /大和屋|大洋商事|カクヤス/;
var SKWB_WIDE_REST = 'その他（まとめ）';
/* ★2026-11-28 本部から仕入れる分（増田さん 11:57「基本的に店舗で入力する形を想定。納品書をもとに金額を価格表から入れてもらう」）。
   今までは全店「本部請求は行が無いので書かない」＝店が入れても総括表・PL に届かなかった。ここに書いた店だけ、総括表の行へ書く（開始日は SKWB_WIDE_SINCE_BY_STORE）。
   仕入先の名前（アプリの選択肢）→ 行：鰻・タレ→「Utec 鰻」／和牛→「メイヨウ」（銘洋→世桜→店舗）／梅酒の10%→ドリンクの「ZEST（世桜梅酒10％）」。
   名前が「本部」だけ（写真から読んだまま）の伝票は品目が分からない＝落とさず「その他（まとめ）」へ。ほかの店は今までどおり書かない（店や本部が手で入れている分と二重にしないため） */
var SKWB_HQ_STORES = ['日本鰻世桜 浅草橋店'];
var SKWB_HQ_REST_KEY = '本部（品目不明）';
function skwb_hq_key_(v) { if (/和牛/.test(v)) return '銘洋'; if (/鰻|うなぎ|タレ|たれ/.test(v)) return 'Utec'; if (/梅酒/.test(v)) return 'ZEST'; return ''; }
function skwb_slips_wide_(store, date) {
  if (SKWB_WIDE_SINCE_BY_STORE[store]) return String(date) >= SKWB_WIDE_SINCE_BY_STORE[store];
  var st = SKWB_WIDE_STORES_DEFAULT;
  try { var raw = getSetting_('SKWB_WIDE_STORES', ''); if (raw) { var a = JSON.parse(String(raw)); if (Array.isArray(a)) st = a; } } catch (err) {}
  return st.indexOf(store) !== -1 && String(date) >= String(getSetting_('SKWB_WIDE_SINCE', SKWB_WIDE_SINCE_DEFAULT));
}
function skwb_slips_(e, vals, fmls, notes, sh, book, day, store, 前回, 結果, 記録, 書き込む) {
  var norm = function (v) { return String(v == null ? '' : v).normalize('NFKC').replace(/[\s　]/g, ''); };
  /* ブロックを探す＝「仕入れ内訳」の見出しの行のあと、「フード」（左）と「ドリンク」（右）の見出しの行 */
  var hr = -1;
  for (var r = 30; r < Math.min(vals.length, 70); r++) if (vals[r].some(function (x) { return /仕入れ内訳|仕入内訳/.test(norm(x)); })) { hr = r; break; }
  if (hr < 0) { 結果.止めた.push(store + ' ' + book.name + '：「仕入れ内訳」の見出しが見つからない'); return; }
  var blocks = [];
  for (var r2 = hr + 1; r2 < Math.min(vals.length, hr + 4); r2++) {
    for (var c = 0; c < vals[r2].length; c++) {
      var h = norm(vals[r2][c]);
      if (h !== 'フード' && h !== 'ドリンク') continue;
      var rows = [], amtCol = -1;
      for (var r3 = r2 + 1; r3 < Math.min(vals.length, r2 + 25); r3++) {
        var lab = norm(vals[r3][c]);
        if (lab === '合計') { for (var c2 = c + 1; c2 < Math.min(vals[r3].length, c + 10); c2++) if (fmls[r3][c2] || vals[r3][c2] !== '') { amtCol = c2; break; } break; }
        rows.push(r3);
      }
      if (amtCol >= 0) blocks.push({ kind: h, col: c, amt: amtCol, rows: rows });
    }
    if (blocks.length) break;
  }
  var food = blocks.filter(function (b) { return b.kind === 'フード'; })[0], drink = blocks.filter(function (b) { return b.kind === 'ドリンク'; })[0];
  if (!food) { 結果.止めた.push(store + ' ' + book.name + '：仕入れ内訳の「フード」の欄が見つからない'); return; }
  var wide = skwb_slips_wide_(store, e.date);
  /* 仕入先ごとに合計（名畑だけ 8%／10% を分ける） */
  var sum = {}; var order = [];
  var add = function (k, v) { if (!v) return; if (sum[k] == null) { sum[k] = 0; order.push(k); } sum[k] += v; };
  e.app.slips.forEach(function (x) {
    var v = String(x.v || '').trim(); var sg = (x.ret === true || x.ret === 1 || x.ret === '1') ? -1 : 1;   // ★返品伝票＝引く（2026-10-15）
    var a8 = (skwb_num_(x.a8) || 0) * sg, a10 = (skwb_num_(x.a10) || 0) * sg;
    if (!v || (!a8 && !a10)) return;
    if (/^本部/.test(v) && wide && SKWB_HQ_STORES.indexOf(store) !== -1) {   // ★2026-11-28 浅草橋＝本部の分も書く
      var hk = skwb_hq_key_(v);
      if (hk === 'ZEST') { add('ZEST|10', a10); add(SKWB_HQ_REST_KEY, a8); }
      else if (hk) add(hk, a8 + a10);
      else add(SKWB_HQ_REST_KEY, a8 + a10);
      return;
    }
    if (/^本部/.test(v)) { var why = store + ' ' + e.date + '：本部請求は仕入れ内訳に行が無いので書かない（' + (a8 + a10) + '円）'; if (結果.止めた.indexOf(why) === -1) 結果.止めた.push(why); return; }
    if (/名畑/.test(v)) { add('名畑|10', a10); add('名畑|8', a8); return; }
    if (wide && SKWB_WIDE_ALC_RE.test(v)) { add(v + '|10', a10); add(v + '|8', a8); return; }   // ★2026-11-27 広島＝大和屋など
    add(v, a8 + a10);
  });
  /* 名前の合う行（フード）＝今までの決まり＋（wide のとき）行の名前が仕入先の名前の一部 */
  var namedRow = function (k, used0) {
    var m = SKWB_SLIP_ROWS.filter(function (x) { return x.v === k; })[0];
    var reK = m ? m.re : new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    var hit = -1;
    food.rows.forEach(function (r4) { if (hit >= 0 || (used0 && used0[r4])) return; if (reK.test(norm(vals[r4][food.col]))) hit = r4; });
    if (hit < 0 && wide) {
      var nk = norm(k);
      food.rows.forEach(function (r4) { if (hit >= 0 || (used0 && used0[r4])) return; var lab = norm(vals[r4][food.col]).replace(/\(.*?\)/g, ''); if (lab.length >= 2 && !/予備|現金|送料|合計/.test(lab) && nk.indexOf(lab) !== -1) hit = r4; });
    }
    return hit;
  };
  /* お酒の行（ドリンク）＝仕入先の名前の入った「（酒10％）」「（酒以外8％）」の行。無ければ（wide のとき）「●●（酒10％）」の行 */
  var alcRow = function (k, used0) {
    if (!drink) return -1;
    var am = /^(.+)\|(10|8)$/.exec(k), ten = am[2] === '10', alcName = norm(am[1]), rr0 = -1;
    drink.rows.forEach(function (r4) { if (rr0 >= 0 || (used0 && used0['d' + r4])) return; var lab = norm(vals[r4][drink.col]); if (lab.indexOf(alcName) !== -1 && (ten ? /酒10/.test(lab) : /(酒以外|8)/.test(lab))) rr0 = r4; });
    if (rr0 < 0 && wide) drink.rows.forEach(function (r4) { if (rr0 >= 0 || (used0 && used0['d' + r4])) return; var lab = norm(vals[r4][drink.col]); if (/^●●/.test(lab) && (ten ? /酒10/.test(lab) : /(酒以外|8)/.test(lab))) rr0 = r4; });   // 店の名前の行が無い＝「●●（酒10％）」の行
    return rr0;
  };
  if (wide) {   // 行の無い仕入先を1つにまとめる（(予備)の行は1つしか無い店がある）
    var order2 = [], rest = 0;
    order.forEach(function (k) {
      if (/\|(10|8)$/.test(k)) { if (/^名畑\|/.test(k) || alcRow(k, null) >= 0) { order2.push(k); return; } rest += sum[k]; return; }   // ★2026-11-28 お酒の行が無い酒屋（浅草橋のカクヤス）＝落とさず「その他（まとめ）」へ（合計は総括表・PL に届く。フードとドリンクの内訳は、行ができるまで分かれない）
      if (namedRow(k, null) >= 0) { order2.push(k); return; } rest += sum[k]; });
    if (rest) { sum[SKWB_WIDE_REST] = rest; order2.push(SKWB_WIDE_REST); }
    order = order2;
  }
  var used = {}; var touched = {};   // touched＝今回の集計で行き先になったセル（下の「前の金額を0に戻す」で使う）
  order.forEach(function (k) {
    var want = Math.round(sum[k]); if (!want) return;
    var rr = -1, cc = -1, labelFix = null, blk = food;
    var alcM = /^(.+)\|(10|8)$/.exec(k);
    if (alcM) {
      if (!drink) { 結果.止めた.push(store + ' ' + book.name + '：仕入れ内訳の「ドリンク」の欄が見つからない'); return; }
      blk = drink; var ten = /\|10$/.test(k);
      rr = alcRow(k, used);
    } else {
      if (k !== SKWB_WIDE_REST) rr = namedRow(k, used);
      if (rr < 0 && wide) {   // ★2026-11-27 広島＝(予備)の行へ金額だけ（行の名前は式なので書き換えない）。空いている行か、前回こちらが書いた値のままの行
        food.rows.forEach(function (r4) { if (rr >= 0 || used[r4]) return; var lab = norm(vals[r4][food.col]); if (!/^\(予備\)$/.test(lab)) return;
          var cur4 = vals[r4][food.amt], key4 = book.name + '|' + day + '|' + skwb_a1_(r4, food.amt);
          if (cur4 === '' || cur4 == null || skwb_num_(cur4) === want || (前回[key4] != null && skwb_num_(前回[key4]) === skwb_num_(cur4))) rr = r4; });
      } else if (rr < 0) {   // 名前の合う行が無い＝空いている(予備)の行
        food.rows.forEach(function (r4) { if (rr >= 0 || used[r4]) return; var lab = norm(vals[r4][food.col]); if (/^\(予備\)$/.test(lab) && (vals[r4][food.amt] === '' || vals[r4][food.amt] == null) && !fmls[r4][food.col]) { rr = r4; labelFix = k; } });
      }
    }
    if (rr < 0) { var why2 = store + ' ' + e.date + '：仕入れ内訳に「' + k.replace('|', ' ') + '」の行も空いている(予備)の行も無い（' + want + '円）'; if (結果.止めた.indexOf(why2) === -1) 結果.止めた.push(why2); return; }
    used[(blk === drink ? 'd' : '') + rr] = 1; cc = blk.amt;   // フードとドリンクは同じ行番号に並ぶので、印を分ける
    var a1 = skwb_a1_(rr, cc); var cur = vals[rr][cc]; var key = book.name + '|' + day + '|' + a1; touched[a1] = 1;
    var itemName = '仕入 ' + k.replace('|10', '（酒10%）').replace('|8', '（酒以外8%）');
    var row = { 店舗: store, 日付: e.date, 項目: itemName, セル: day + '!' + a1, いま: cur === '' ? '（空欄）' : cur, 書く値: want, 出どころ: 'アプリ日報（納品書）' };
    if (fmls[rr][cc]) { row.結果 = '式なので書かない'; 結果.一覧.push(row); return; }
    if (cur === '' || cur == null) { row.結果 = '書く'; 結果.書く++; }
    else if (skwb_num_(cur) === want) { row.結果 = '同じ'; 結果.同じ++; 結果.一覧.push(row); return; }
    else if (前回[key] != null && skwb_num_(前回[key]) === skwb_num_(cur)) { row.結果 = '書き直す'; 結果.書き直す++; }
    else { row.結果 = 'ずれ（上書きしない）'; 結果.ずれ++; }
    結果.一覧.push(row);
    var 済 = row.結果 === '書く' ? '書いた' : row.結果 === '書き直す' ? '書き直した' : 'ずれ';
    if (書き込む && 済 !== 'ずれ') { if (labelFix) sh.getRange(rr + 1, blk.col + 1).setValue(labelFix); sh.getRange(rr + 1, cc + 1).setValue(want); }
    if (書き込む && 済 === 'ずれ') {
      var txt = SKWB_NOTE_TAGS.app + '納品書の写真（アプリ）では ' + Number(want).toLocaleString() + '円です（' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d') + ' 自動確認）。\nどちらが正しいか、ご確認ください。総括表の数字が正しければ、このままで大丈夫です。';
      if (String(notes[rr][cc] || '') !== txt) sh.getRange(rr + 1, cc + 1).setNote(txt);
    }
    if (書き込む) 記録.push([new Date(), store, e.date, itemName, book.name, String(day), a1, cur, want, 済, 'アプリ日報（納品書）']);
  });  /* ★2026-11-28（Codexレビュー）前の金額を0に戻す＝前回こちらが書いたセルのうち、今回の集計で行き先にならなかったもの。
     起きる場面＝①全額返品で合計が0になった ②仕入先を選び直して行き先の行が変わった（前の行に金額が残り、二重に数えていた）。
     店が手で直した値（前回こちらが書いた値と違う）には触らない。空欄にせず 0 を書く（自動で書いた所は 0・空欄は未処理の印という決まり） */
  [food, drink].forEach(function (blk2) {
    if (!blk2) return;
    blk2.rows.forEach(function (r5) {
      var a5 = skwb_a1_(r5, blk2.amt); if (touched[a5] || fmls[r5][blk2.amt]) return;
      var cur5 = vals[r5][blk2.amt], key5 = book.name + '|' + day + '|' + a5;
      if (cur5 === '' || cur5 == null || !skwb_num_(cur5) || 前回[key5] == null || skwb_num_(前回[key5]) !== skwb_num_(cur5)) return;
      var name5 = '仕入 ' + String(vals[r5][blk2.col] || '').replace(/[\s　]/g, '') + '（前の金額を0に戻す）';
      結果.書き直す++; 結果.一覧.push({ 店舗: store, 日付: e.date, 項目: name5, セル: day + '!' + a5, いま: cur5, 書く値: 0, 出どころ: 'アプリ日報（納品書）', 結果: '書き直す' });
      if (書き込む) { sh.getRange(r5 + 1, blk2.amt + 1).setValue(0); 記録.push([new Date(), store, e.date, name5, book.name, String(day), a5, cur5, 0, '書き直した', 'アプリ日報（納品書）']); }
    });
  });
}
/* 消耗品金額（アプリの日報）→ ＜消耗品内訳＞の行へ。品目「消耗品（アプリ日報）」＋金額（税込）。
   ・当日計のセル（消耗品金額）は内訳合計の式なので触らない
   ・自分が書いた行（品目が「消耗品（アプリ日報）」）があればその行、無ければ品目も金額も空いている最初の行に書く
   ・店が別の品目を書いていた行には触らない。空き行が無ければ「止めた」に1回だけ */
var SKWB_SUPPLY_LABEL = '消耗品（アプリ日報）';
function skwb_supply_(e, vals, fmls, notes, sh, book, day, store, 前回, 結果, 記録, 書き込む) {
  var norm = function (v) { return String(v == null ? '' : v).normalize('NFKC').replace(/[\s　]/g, ''); };
  var want = Math.round(skwb_num_(e.app.supply) || 0); if (!want) return;
  var hr = -1, hc = -1;
  for (var r = 30; r < Math.min(vals.length, 70); r++) { for (var c = 0; c < vals[r].length; c++) if (/消耗品内訳/.test(norm(vals[r][c]))) { hr = r; hc = c; break; } if (hr >= 0) break; }
  if (hr < 0) { var w0 = store + ' ' + book.name + '：「消耗品内訳」の見出しが見つからない'; if (結果.止めた.indexOf(w0) === -1) 結果.止めた.push(w0); return; }
  var nameCol = -1, amtCol = -1, headRow = -1;
  for (var r2 = hr + 1; r2 < Math.min(vals.length, hr + 3); r2++) {
    for (var c2 = hc; c2 < Math.min(vals[r2].length, hc + 12); c2++) { var h = norm(vals[r2][c2]); if (h === '品目') nameCol = c2; if (h === '金額') amtCol = c2; }
    if (nameCol >= 0 && amtCol >= 0) { headRow = r2; break; }
  }
  if (headRow < 0) { var w1 = store + ' ' + book.name + '：消耗品内訳の「品目」「金額」の見出しが見つからない'; if (結果.止めた.indexOf(w1) === -1) 結果.止めた.push(w1); return; }
  var rr = -1, firstEmpty = -1;
  for (var r3 = headRow + 1; r3 < Math.min(vals.length, headRow + 15); r3++) {
    var nm = norm(vals[r3][nameCol]);
    if (nm === '合計') break;
    if (nm === norm(SKWB_SUPPLY_LABEL)) { rr = r3; break; }
    if (firstEmpty < 0 && nm === '' && (vals[r3][amtCol] === '' || vals[r3][amtCol] == null) && !fmls[r3][nameCol] && !fmls[r3][amtCol]) firstEmpty = r3;
  }
  var isNew = false;
  if (rr < 0) { rr = firstEmpty; isNew = true; }
  if (rr < 0) { var w2 = store + ' ' + e.date + '：消耗品内訳に空き行が無い（' + want + '円）'; if (結果.止めた.indexOf(w2) === -1) 結果.止めた.push(w2); return; }
  var a1 = skwb_a1_(rr, amtCol); var cur = vals[rr][amtCol]; var key = book.name + '|' + day + '|' + a1;
  var row = { 店舗: store, 日付: e.date, 項目: '消耗品金額', セル: day + '!' + a1, いま: cur === '' ? '（空欄）' : cur, 書く値: want, 出どころ: 'アプリ日報' };
  if (fmls[rr][amtCol]) { row.結果 = '式なので書かない'; 結果.一覧.push(row); return; }
  if (cur === '' || cur == null) { row.結果 = '書く'; 結果.書く++; }
  else if (skwb_num_(cur) === want) { row.結果 = '同じ'; 結果.同じ++; 結果.一覧.push(row); return; }
  else if (前回[key] != null && skwb_num_(前回[key]) === skwb_num_(cur)) { row.結果 = '書き直す'; 結果.書き直す++; }
  else { row.結果 = 'ずれ（上書きしない）'; 結果.ずれ++; }
  結果.一覧.push(row);
  var 済 = row.結果 === '書く' ? '書いた' : row.結果 === '書き直す' ? '書き直した' : 'ずれ';
  if (書き込む && 済 !== 'ずれ') { if (isNew) sh.getRange(rr + 1, nameCol + 1).setValue(SKWB_SUPPLY_LABEL); sh.getRange(rr + 1, amtCol + 1).setValue(want); }
  if (書き込む && 済 === 'ずれ') {
    var txt = SKWB_NOTE_TAGS.app + 'アプリ日報では消耗品 ' + Number(want).toLocaleString() + '円です（' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d') + ' 自動確認）。\nどちらが正しいか、ご確認ください。総括表の数字が正しければ、このままで大丈夫です。';
    if (String(notes[rr][amtCol] || '') !== txt) sh.getRange(rr + 1, amtCol + 1).setNote(txt);
  }
  if (書き込む) 記録.push([new Date(), store, e.date, '消耗品金額', book.name, String(day), a1, cur, want, 済, 'アプリ日報']);
}
/* ① 下見（書き込みなし）＝今月と前月ぶん */
function 総括表書き戻し_下見() { return skwb_実行_(false, 40); }
/* ①' 直近3日を全店に書く（エディタから手で流す用・2026-10-28。4:40の自動が止まった朝に、デプロイを待たずに最新のコードで書き戻す） */
function 総括表書き戻し_直近3日_書込() { var r = skwb_実行_(true, 3); Logger.log(JSON.stringify({ 書く: r.書く, 書き直す: r.書き直す, 同じ: r.同じ, ずれ: r.ずれ, 止めた: r.止めた, 所要秒: r.所要秒 }, null, 1)); return r; }
/* ② 書き込み実行 */
function 総括表に書き戻す() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('別の処理が実行中のため見送り'); return { 見送り: true }; }
  try { return skwb_実行_(true, 40); } finally { lock.releaseLock(); }
}
/* 「USEN更新」の取り込みのあとに呼ぶ（SKWB_ENABLED=true のときだけ）。ロックは呼び出し側が持っている */
function skwb_afterUsen_() {
  if (getSetting_('SKWB_ENABLED', false) !== true) return null;
  try { return skwb_実行_(true, Number(getSetting_('SKWB_DAYS', 7)) || 7); } catch (e) { return { error: String(e.message || e) }; }
}
/* Claude Code（神田さんのPC）から動かす入口。USEN取込.gs の usen_api_ の先頭から呼ばれる */
function skwb_api_(data) {
  var key = String(getSetting_('USEN_POST_KEY', '') || '');
  if (!key || String(data.key || '') !== key) return { ok: false, error: 'USEN_KEY' };
  if (data.enable === true || data.enable === false) {                   // 自動の入／切をコードから（設定画面を使わない）
    PropertiesService.getScriptProperties().setProperty('SKWB_ENABLED', data.enable ? 'true' : 'false');
    return { ok: true, SKWB_ENABLED: getSetting_('SKWB_ENABLED', false) };
  }
  if (data.app === true || data.app === false) {                         // アプリ分の入／切
    PropertiesService.getScriptProperties().setProperty('SKWB_APP', data.app ? 'true' : 'false');
    return { ok: true, SKWB_APP: getSetting_('SKWB_APP', true) };
  }
  var only = Array.isArray(data.stores) ? data.stores.map(String) : null;
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try { return { ok: true, result: skwb_実行_(data.write === true, Number(data.days) || 40, only) }; }
  finally { lock.releaseLock(); }
}

/* ★2026-12-07 写真だけで仕入に入れる（浅草橋・神田さん「写真だけで数字読み取って金額に自動反映できるようにできないの」「できるだけ手間かけさせないように」）。
   浅草橋は月に1回、請求書をまとめて撮る店。日報で「足す」を押さなくても、写真から読んだ伝票を仕入れ内訳へ書く。
   書くのは「読み取りの合計が印字の合計と合った」伝票（conf 'high'）と、本部（世桜）の請求書を下で読み直して合計が合ったものだけ。
   合わないもの（conf 'low'）は書かない＝これまでどおり日報の候補に出て、人が見て直して入れる（最後は人の目・2026-10-15）。
   店が日報に入れた伝票（同じ写真）があれば、そちらだけを使う＝二重にしない。設定 SKWB_AUTO_OCR_STORES（JSON の配列）で店を足せる */
var SKWB_AUTO_OCR_STORES_DEFAULT = ['日本鰻世桜 浅草橋店'];
var SKWB_AUTO_OCR_CACHE_ = null;
function skwb_autoStores_() {   // 設定は使うときに1回だけ読む（読み込みのたびに読まない）
  if (SKWB_AUTO_OCR_CACHE_) return SKWB_AUTO_OCR_CACHE_;
  var st = SKWB_AUTO_OCR_STORES_DEFAULT;
  try { var raw = getSetting_('SKWB_AUTO_OCR_STORES', ''); if (raw) { var a = JSON.parse(String(raw)); if (Array.isArray(a)) st = a; } } catch (err) {}
  return (SKWB_AUTO_OCR_CACHE_ = st);
}
function skwb_autoCollect_(row, stores, fromDate, autoD) {
  var store = String(row[3]); if (stores.indexOf(store) === -1 || skwb_autoStores_().indexOf(store) === -1) return;
  var raw = row[4]; var date = (raw && raw.getTime) ? Utilities.formatDate(raw, 'Asia/Tokyo', 'yyyy-MM-dd') : String(raw || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < fromDate) return;
  var p; try { p = JSON.parse(row[6] || '{}'); } catch (e) { return; }
  if (!p || p.src !== 'ocr') return;
  var t = Number(row[1]) || 0; var key = (p.photo || String(row[0])) + (p.part ? '#' + String(p.part).split('/')[0] : '');
  var d = autoD[store + '|' + date] || (autoD[store + '|' + date] = {});
  if (!d[key] || t >= d[key]._t) d[key] = { _t: t, p: p };
}
function skwb_autoAttach_(map, autoD, autoUsed, autoOld) {
  Object.keys(autoD).forEach(function (k) {
    var store = k.split('|')[0], date = k.split('|')[1]; var list = [];
    var used = {}; Object.keys(autoUsed).forEach(function (kU) { if (kU.split('|')[0] === store) Object.keys(autoUsed[kU].ph).forEach(function (x) { used[x] = true; }); });
    Object.keys(autoD[k]).forEach(function (key) {
      var p = autoD[k][key].p; if (p.photo && used[p.photo]) return;
      var v = String(p.v || '').trim(); if (!v) return;
      if (/アスクル/.test(v)) return;   // 消耗品の仕入先＝仕入に入れない（日報では消耗品の並びへ移す・Codex 12/7）
      var a8 = skwb_num_(p.a8) || 0, a10 = skwb_num_(p.a10) || 0;
      if (/^本部/.test(v)) {   // 本部の請求書＝ロイヤリティ・BGM を除いて読み直す。印字の小計・合計と合ったときだけ。1枚に伝票が2つ（part）の写真は全文が混ざるので入れない
        if (p.part) return;
        var hq = null; try { hq = skwb_hqInvoice_(p.raw); } catch (eH) {} if (!hq) return; a8 = hq.a8; a10 = hq.a10;
      }
      else if (p.conf !== 'high') return;
      if (!a8 && !a10) return;
      list.push({ v: v, a8: a8, a10: a10, ret: !!p.ret, photo: p.photo || '', src: 'ocr-auto' });
    });
    if (!list.length) return;
    var e = map[k];
    if (!e) {   // 対象の日（直近）より前の日＝その日の仕入だけを書く。売上などほかの項目は触らない（日報の伝票は仕入として一緒に書く＝0に戻さないため）
      e = map[k] = { store: store, date: date, usen: null, app: null, tUsen: -1, tApp: -1, usenBase: null, usenX: null, tUsenX: -1, gs: null, tGs: -1 };
      e.autoAppSlips = (autoOld && autoOld[k]) || [];
    }
    e.autoSlips = list;
  });
}
/* 本部（世桜）の請求書を読み直す（2026-12-07）。請求書には仕入（鰻・タレ・和牛・梅酒・送料）のほかに、ロイヤリティと BGM 利用料（10%）が入っている。
   消費税の額から 8%・10% の対象額を出し、10% からロイヤリティと BGM を引いた分を仕入とする。返す値は税込（a8・a10）。
   8% と 10% の対象額の和が印字の小計と合わない（20円を超えてずれる）とき・ロイヤリティが読めないときは null＝書かない（人が見る） */
function skwb_hqInvoice_(raw) {
  var s = String(raw || '').normalize('NFKC').replace(/\r/g, '');
  if (s.indexOf('ロイヤリティ') === -1) return null;
  var lines = s.split('\n').map(function (x) { return x.replace(/\s+/g, ''); });
  var num = function (x) { var m = String(x || '').match(/^¥?([\d,]+)-?$/); return m ? Number(m[1].replace(/,/g, '')) : null; };
  var after = function (re, nth) {   // ラベルの行のあと、数字だけの行の nth 個目（1始まり）
    for (var i = 0; i < lines.length; i++) if (re.test(lines[i])) { var c = 0; for (var j = i + 1; j < Math.min(lines.length, i + 8); j++) { var n = num(lines[j]); if (n != null) { c++; if (c === nth) return n; } } return null; }
    return null; };
  var tax10 = after(/^消費税\(10%\)$/, 1), tax8 = after(/^消費税\(8%\)$/, 1), sub = after(/^小計/, 1), total = after(/^合計/, 1);
  var fixed = after(/^固定ロイヤリティ$/, 2), varr = after(/^売上連動ロイヤリティ$/, 2), bgm = after(/^BGM利用料$/, 2);
  if (tax10 == null || tax8 == null || sub == null || total == null || fixed == null || varr == null) return null;
  if (bgm == null && lines.some(function (x) { return /BGM/.test(x); })) return null;   // BGM の行があるのに金額が読めない＝書かない（Codex 12/7）
  if (Math.abs(sub + tax10 + tax8 - total) > 3) return null;   // 印字の 小計＋税 が 合計 と合う
  var base10 = Math.round(tax10 / 0.1), base8 = Math.round(tax8 / 0.08);
  if (Math.abs(base10 + base8 - sub) > 20) return null;
  var notBuy = fixed + varr + (bgm || 0);
  if (base10 < notBuy) return null;
  return { a8: base8 + tax8, a10: Math.round((base10 - notBuy) * 1.1), notBuy: notBuy };
}

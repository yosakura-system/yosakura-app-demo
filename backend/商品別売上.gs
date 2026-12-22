/**
 * 世桜アプリ｜レジの商品別の売上（ABC）を受け取る（2026-12-22）
 * Code.gs と同じプロジェクトへ「もう1つのファイル」として貼る（USEN取込.gs と同じ作法）。
 *
 * ■ なにをするか
 *   神田さんのPC（usen_hanyou.py --abc --send）が、レジの商品別CSVから 店×月×商品 の 数量・金額 を作り、
 *   {kind:'abc', key, rows:[{code, name, ym, src, days, first, last, total, items:[[商品名, カテゴリ, 数量, 金額, ドリンクなら1]…]}], dryRun} で送ってくる。
 *   ★レジの種類に依らない同じ形＝src（'usen'＝USENレジ／'air'＝Airレジ／'umat'＝UMaTレジ）を1項目持つだけ。
 *     店コードはレジ取込と同じ店舗表（USEN_STORE_MAP＝001〜007・101 本店・102 鰻富士山・103 鰻長堀橋）で店舗名に直す。
 *     月ごとの集計しか無いレジ（Air・UMaT）は days・first・last が 0・空で届く。
 *   ここでは 店×月 ごとに reports の1行（kind='abc'・store=アプリの店舗名・item='YYYY-MM'・note=JSON）として置く。
 *   アプリは「店の数字 → 商品別」でこの行を読む（見るだけ）。
 *
 * ■ 決めごと
 *   ・月の累計を毎朝まるごと送り直す → 同じ 店×月 の行があれば「その行を書き換える」（行を増やさない）。中身が同じなら何もしない
 *   ・同じ送信の中に同じ 店×月 が2回あれば、後の方だけを使う（シートを触る前に1件にまとめる）
 *   ・集計し直して売上のある品が1つも無くなった 店×月（items が空）も受ける＝前の行があれば空に書き換える（前の数字を残さない）。
 *     前の行が無ければ何も書かない。CSVが取れなかった 店×月 は、PC側がそもそも送ってこない（＝前の行のまま）
 *   ・明細に数字でない行がある 店×月・店コードが3桁でない行・前の分より古い集計（made）は書かない（0円で上書きしない・別の店に入れない・巻き戻さない）
 *   ・品数が上限（ABC_MAX_ITEMS）を超えた 店×月 は書かない＝前の行を残し、結果の「エラー」に入れて返す（黙って切り捨てない）
 *   ・読み出しは今までの門番のまま＝店舗は自分の店の行だけ・本部は全店（認証.gs の auth_row_ok_ の最後の判定）
 *   ・店舗の端末からは書けない（認証.gs の AUTH_HQ_WRITE_KINDS に 'abc'）。この受け口は USEN_POST_KEY の合言葉で守る
 *   ・90日の自動削除では消さない（Code.gs の PURGE_KEEP_KINDS に 'abc'）＝2026-12-22 神田さん「数字は消さずに残す」。月に1店1行しか増えない。
 *     アプリが出すのは今月・先月・先々月の3か月＝端末にはその近くの月だけ置く（古い月はシートに残る）
 *   ・数字台帳（数字台帳.gs）には写さない＝月に1店1行で増えないため
 *   ・原価は受け取らない（items は 商品名・カテゴリ・数量・金額・ドリンクの印 の5つだけを写す）
 *   ・書き換える直前に、その行がまだ同じ行（同じ id）かを確かめる＝90日の自動削除（purgeOldRows）は処理の鍵を取らずに行を消すので、
 *     読んだあとに行がずれていたら読み直す（別の行を上書きしない）
 *
 * ■ 貼るときに一緒に直す3か所
 *   ① USEN取込.gs の usen_api_ の先頭（usenx の行の下）に1行：
 *        if (data && data.kind === 'abc' && typeof abc_api_ === 'function') return abc_api_(data);
 *   ② 認証.gs の AUTH_HQ_WRITE_KINDS に 'abc' を足す
 *   ③ Code.gs の PURGE_KEEP_KINDS に 'abc' を足す（90日で消さない）
 *
 * ■ 点検＝ 商品別売上_点検()（読むだけ）
 */

var ABC_KIND = 'abc';
var ABC_SRCS = ['usen', 'air', 'umat'];   // 出どころ（レジの種類）。知らない値は受けない
var ABC_MAX_CHARS = 45000;   // 1セルに入る字数（5万）の手前で止める
var ABC_MAX_ITEMS = 400;   // 1店1か月の品数の上限（実際は10〜50品）。超えたらその店×月は書かずにエラーで返す

/* 送られてきた1行 → note に置く形（余計なキーを落とし、数を整数にそろえる）。
   戻り＝{ p } または { error:'理由' }。売上のある品が無い（items が空）のは正しい形＝ total 0 で返す */
function abc_note_(r) {
  var ym = String(r.ym || '');
  var src = String(r.src || 'usen');
  if (!/^\d{4}-\d{2}$/.test(ym) || !Array.isArray(r.items) || ABC_SRCS.indexOf(src) === -1) return { error: '形が違う' };
  var items = [];
  var 壊れ = 0;
  r.items.forEach(function (x) {
    if (!Array.isArray(x) || !isFinite(Number(x[2])) || !isFinite(Number(x[3])) || x[3] === '' || x[3] === null) { 壊れ++; return; }   // 数字でない行＝壊れた明細（0円とは別に数える）
    var nm = String(x[0] || '').slice(0, 60), cat = String(x[1] || '').slice(0, 30), q = Math.round(Number(x[2]) || 0), a = Math.round(Number(x[3]) || 0);
    if (!nm || !(a > 0)) return;
    items.push([nm, cat, q, a, x[4] ? 1 : 0]);
  });
  if (壊れ) return { error: '明細が壊れている（' + 壊れ + '行）＝前の数字のまま' };   // 壊れた明細を0円として書かない
  if (items.length > ABC_MAX_ITEMS) return { error: '品数が上限（' + ABC_MAX_ITEMS + '）を超えた＝' + items.length + '品' };
  items.sort(function (a, b) { return b[3] - a[3]; });
  var total = 0; items.forEach(function (x) { total += x[3]; });
  var p = { src: src, ym: ym, days: Math.round(Number(r.days) || 0), first: String(r.first || '').slice(0, 10), last: String(r.last || '').slice(0, 10), total: total, items: items };
  var made = Math.round(Number(r.made) || 0); if (made > 0) p.made = made;   // PC が集計した時刻（ミリ秒）＝古い送り直しを見分ける
  if (JSON.stringify(p).length > ABC_MAX_CHARS) return { error: '大きさが上限（' + ABC_MAX_CHARS + '字）を超えた' };
  return { p: p };
}

/* 中身の比べ用＝集計した時刻（made）を除いた文字列 */
function abc_中身_(p) { var o = {}; Object.keys(p || {}).forEach(function (k) { if (k !== 'made') o[k] = p[k]; }); return JSON.stringify(o); }

/* いま reports にある商品別の行＝「店|月」→ { row: 行番号, id, note: 文字列 }。同じ店×月が複数あれば下の行（新しい方） */
function abc_既存_() {
  var sh = getSheet(); var last = sh.getLastRow(); var map = {};
  if (last < 2) return map;
  var kinds = sh.getRange(2, 3, last - 1, 1).getValues();   // kind の列だけ先に読む（全列を読まない）
  for (var i = 0; i < kinds.length; i++) {
    if (String(kinds[i][0]) !== ABC_KIND) continue;
    var v = sh.getRange(i + 2, 1, 1, HEADERS.length).getValues()[0];
    var p; try { p = JSON.parse(v[6] || '{}'); } catch (e) { continue; }
    if (!p || !p.ym) continue;   // 月は note の ym で見る（item の列がシートで日付に化けていても迷わない）
    map[String(v[3]) + '|' + String(p.ym)] = { row: i + 2, id: String(v[0] || ''), note: String(v[6] || '') };
  }
  return map;
}
/* その行が、読んだときと同じ行のままか（id と kind で確かめる） */
function abc_同じ行_(sh, cur) {
  if (!cur || !(cur.row >= 2) || cur.row > sh.getLastRow()) return false;
  var v = sh.getRange(cur.row, 1, 1, 3).getValues()[0];
  return String(v[0] || '') === cur.id && String(v[2] || '') === ABC_KIND;
}

function abc_api_(data) {
  var key = String(getSetting_('USEN_POST_KEY', '') || '');
  if (!key || String(data.key || '') !== key) return { ok: false, error: 'USEN_KEY' };
  var rows = Array.isArray(data.rows) ? data.rows : [];
  var 書き込む = data.dryRun ? false : true;
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var map = usen_storeMap_(); var sh = getSheet();
    var 結果 = { 書き込み: 書き込む ? '実行した' : '★下見のみ（書き込みなし）', 新規: 0, 更新: 0, 変わらず: 0, 飛ばした: [], エラー: [], 店舗: {} };
    /* ① シートを触る前に、送られてきた行を 店×月 で1件にまとめる（同じ店×月が2回あれば後の方） */
    var 順 = [], まとめ = {};
    rows.forEach(function (r) {
      r = r || {};
      var code = String(r.code || '').trim();
      var store = /^\d{3}$/.test(code) ? (map[code] || '') : '';   // 店コードは3桁ちょうどだけ受ける（桁を切り詰めて別の店に入れない）。名前では探さない
      var 名前 = code + ' ' + (r.name || '') + ' ' + (r.ym || '');
      if (!store) { var why = '店舗の対応が無い：' + 名前; if (結果.飛ばした.indexOf(why) === -1) 結果.飛ばした.push(why); return; }
      var k = store + '|' + String(r.ym || '');
      if (!(k in まとめ)) 順.push(k);
      まとめ[k] = { store: store, 名前: 名前, n: abc_note_(r) };
    });
    /* ② 1件ずつ、いまの行と比べて 書き換える／足す／何もしない */
    var 既存 = abc_既存_(); var 追記 = [];
    順.forEach(function (k) {
      var x = まとめ[k]; var store = x.store;
      if (x.n.error) {   // 形が違う・品数が上限を超えた＝書かない（前の行はそのまま）
        var bad = x.n.error + '：' + x.名前;
        結果.エラー.push(bad);
        return;
      }
      var p = x.n.p; var note = JSON.stringify(p); var cur = 既存[k];
      var st = 結果.店舗[store] || (結果.店舗[store] = { 新規: 0, 更新: 0, 変わらず: 0 });
      var 前 = null; if (cur) { try { 前 = JSON.parse(cur.note || '{}'); } catch (e) { 前 = {}; } }
      if (前 && abc_中身_(前) === abc_中身_(p)) { st.変わらず++; 結果.変わらず++; return; }   // 集計した時刻（made）だけが違うのは「変わらず」
      if (前 && p.made && Number(前.made) > p.made) { 結果.飛ばした.push('前の分より古い集計：' + x.名前); return; }   // 送り直しが後から届いても巻き戻さない
      if (!cur && !p.items.length) { st.変わらず++; 結果.変わらず++; return; }   // 売上のある品が無く、前の行も無い＝書くものが無い
      if (cur) {
        st.更新++; 結果.更新++;
        if (書き込む) {
          if (!abc_同じ行_(sh, cur)) { 既存 = abc_既存_(); cur = 既存[k]; }   // 行がずれていたら読み直す
          var 行 = [Date.now(), ABC_KIND, store, "'" + p.ym, '', note];        // 時刻〜中身を1回で書く（途中の形を残さない）。item はアポストロフィ付き
          if (cur && abc_同じ行_(sh, cur)) { sh.getRange(cur.row, 2, 1, 行.length).setValues([行]); cur.note = note; }
          else 追記.push([Utilities.getUuid()].concat(行, ['[]']));              // 行が消えていたら足し直す
        }
      } else {
        st.新規++; 結果.新規++;
        /* item＝'YYYY-MM' はアポストロフィ付きで書く＝シートで日付に化けない（gsnap と同じ） */
        if (書き込む) 追記.push([Utilities.getUuid(), Date.now(), ABC_KIND, store, "'" + p.ym, '', note, '[]']);
      }
    });
    if (書き込む) 追記.forEach(function (row) { sh.appendRow(row); });   // appendRow＝1行ずつ最後に足す（店からの提出が同じ時に届いても、その行を上書きしない）
    var out = { ok: true, rows: rows.length, result: 結果 };
    if (結果.エラー.length) out.errors = 結果.エラー;   // 書けなかった店×月がある＝PC 側はこれを「失敗あり」として扱う
    return out;
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }   // 書いた分を確かにシートへ入れてから鍵を放す
  }
}

/* 点検（読むだけ）＝いま入っている商品別の行を 店×月 で並べる。合計・品数・最後の日・行の大きさ */
function 商品別売上_点検() {
  var sh = getSheet(); var last = sh.getLastRow(); var out = [];
  if (last < 2) return out;
  var vals = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  vals.forEach(function (v, i) {
    if (String(v[2]) !== ABC_KIND) return;
    var p; try { p = JSON.parse(v[6] || '{}'); } catch (e) { p = {}; }
    out.push({ 行: i + 2, 店: v[3], 月: p.ym, レジ: p.src, 日数: p.days, 最後の日: p.last, 合計: p.total, 品数: (p.items || []).length, 大きさ: String(v[6] || '').length,
               更新: Utilities.formatDate(new Date(Number(v[1]) || 0), 'Asia/Tokyo', 'MM/dd HH:mm') });
  });
  Logger.log(JSON.stringify(out, null, 1));
  return out;
}

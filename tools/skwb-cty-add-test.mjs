import fs from 'node:fs'; import vm from 'node:vm';
// 総括表書き戻し＝国別：USEN の客層（pcty）＋日報の「レジに入れられなかったお客様」（ctyAdd）を足して書く（2026-12-08 原さん・増田さん）
const SRC = fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8');
let w = [];
const mkSheet = (cur) => {
  const vals = Array.from({ length: 100 }, () => Array(34).fill('')); const fmls = Array.from({ length: 100 }, () => Array(34).fill(''));
  vals[63][1] = '国'; vals[63][4] = '日本'; vals[63][6] = '韓国'; vals[63][18] = 'ﾖｰﾛｯﾊﾟ';
  vals[64][1] = '組数'; vals[65][1] = '人数';
  if (cur) Object.keys(cur).forEach(k => { const [r, c] = k.split(',').map(Number); vals[r][c] = cur[k]; });
  return { getRange: (r, c, nr) => nr ? { getValues: () => vals, getFormulas: () => fmls, getNotes: () => fmls.map(x => x.map(() => '')), getMergedRanges: () => [] }
             : { setValue: v => w.push([r, c, v]), setNote() {} }, getMaxRows: () => 100, getMaxColumns: () => 34 };
};
const run = (e, cur) => {
  w = [];
  const ctx = vm.createContext({ getSetting_: (k, d) => d, Logger: { log() {} }, console,
    Utilities: { formatDate: (d, z, f) => f === 'yyyy-MM-dd' ? '2026-12-01' : '12/8' },
    SpreadsheetApp: { openById: () => ({ getSheetByName: () => mkSheet(cur) }), flush() {} },
    getSheet: () => ({ getParent: () => ({ getSheetByName: () => ({ getLastRow: () => 1, getRange: () => ({ setValues() {}, getValue: () => 'x' }) }) }) }) });
  vm.runInContext(SRC, ctx);
  ctx.sk_設定_ = () => [{ store: 'S', folder: 'f' }];
  ctx.sk_対象ブック_全期間_ = () => [{ ym: '202612', id: 'a', name: '12月' }];
  ctx.skwb_rows_ = () => ({ 'S|2026-12-07': Object.assign({ store: 'S', date: '2026-12-07' }, e) });
  const r = ctx.skwb_実行_(true, 40);
  return { r, ws: JSON.stringify(w) };
};
let fail = 0; const ok = (c, m, g) => { if (!c) { fail++; console.log('  ✗', m, '\n   ', g); } else console.log('  ✓', m); };
// ① レジ 韓国2組5人 ＋ 日報で足した 韓国1組2人・日本1組3人 → 韓国3組7人・日本1組3人
let t = run({ usen: { pcty: { '韓国': { g: 2, p: 5 } } }, app: { ctyAdd: 1, cty: { kr: { g: 1, p: 2 }, jp: { g: 1, p: 3 } } } });
ok(t.ws.includes('[65,7,3]') && t.ws.includes('[66,7,7]') && t.ws.includes('[65,5,1]') && t.ws.includes('[66,5,3]'), 'レジ＋足した分を書く', t.ws);
// ② ctyAdd が無い日報（USEN の店で国籍を入れていない）→ レジの分だけ
t = run({ usen: { pcty: { '韓国': { g: 2, p: 5 } } }, app: { cty: {} } });
ok(t.ws === '[[65,7,2],[66,7,5]]', 'ctyAdd 無し＝レジの分だけ', t.ws);
// ③ レジの客層が無い日（pcty 無し）で足した分だけ → 足した分を書く
t = run({ usen: { sales: 1000 }, app: { ctyAdd: 1, cty: { eu: { g: 1, p: 2 } } } });
ok(t.ws.includes('[65,19,1]') && t.ws.includes('[66,19,2]'), 'レジの客層が無い日は足した分だけ', t.ws);
console.log(fail ? 'RESULT failed ' + fail : 'RESULT passed');
process.exit(fail ? 1 : 0);

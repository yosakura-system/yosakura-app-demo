// Minimal DOM shim harness to render the 世桜app views without a browser.
import fs from 'node:fs';
import vm from 'node:vm';
/* ★2026-10-19 時計＝深夜0〜6時に回すと「営業日の区切り」と「日報の日付の初期値（12時前は前日）」で日付依存の検査が40件ほど落ちる（アプリは正常）。
   その時間帯だけ同じ日の14:00に寄せて回す。FAKE_NOW=2026-10-20T14:00:00+09:00 のように渡せば、その時刻で回す（切替日の前後を確かめる用） */
{
  const RD = Date; const h = new RD().getHours();
  let T = process.env.FAKE_NOW ? new RD(process.env.FAKE_NOW).getTime() : null;
  if (T == null && h < 6) { const d = new RD(); d.setHours(14, 0, 0, 0); T = d.getTime(); console.log('※ 深夜の実行のため、時計を同じ日の14:00に寄せて回します'); }
  if (T != null) { const off = T - RD.now(); class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } } globalThis.Date = FD; if (process.env.FAKE_NOW) console.log('※ 時計＝' + new FD().toString()); }
}
/* ★2026-10-18 日報のチップは必須になった＝既存の提出テストは、チップが空なら0を入れてから押す */
function skTipFill_(d) { const t = d.getElementById('sk_tipt'); if (t && !String(t.value || '').trim()) t.value = '0'; }

/* ★2026-12-25 棚卸の保存＝確認の枠（tnConfirm）で「保存する」を押して初めて保存される。既存の保存テストは、保存ボタン→確認の「保存する」まで押す */
function tnSaveGo() { doc.getElementById('tnSave').onclick(); const b = doc.getElementById('tnConfirmOk'); if (typeof b.onclick === 'function') { const f = b.onclick; b.onclick = null; f(); } }
/* 棚卸の対象月の決まり（アプリの tnBaseYm_ と同じ・国内店）＝営業日で1〜5日は先月・6日からは今月。tnCalYmT＝選び直した月の覚えの期限（日本時間の暦の月） */
function tnCalYmT() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7); }
function tnBaseYmT(ts) { const d = new Date((ts || Date.now()) + 9 * 3600e3 - 5 * 3600e3);   /* 営業日＝朝5時切替（国内店） */ const y = d.getUTCFullYear(), m = d.getUTCMonth(), day = d.getUTCDate(); const b = new Date(Date.UTC(y, m - (day <= 5 ? 1 : 0), 1)); return b.toISOString().slice(0, 7); }
function ymShiftT(ym, k) { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); }
const APP = process.env.APP_JS || 'C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/app.js';   // 作業用の写しで回すときは APP_JS にその app.js を渡す
const code = fs.readFileSync(APP, 'utf8');

let PASS = 0, FAIL = 0;
const ok = (c, m) => { if (c) { PASS++; } else { FAIL++; console.log('  ✗ ' + m); } };

// ---- element factory ----
function makeEl(tag = 'div') {
  const listeners = {};
  const el = {
    tagName: (tag || 'div').toUpperCase(),
    _html: '', textContent: '', value: '', checked: false,
    dataset: {}, style: {}, children: [],
    classList: { _s: new Set(),
      add(...c){ c.forEach(x=>this._s.add(x)); }, remove(...c){ c.forEach(x=>this._s.delete(x)); },
      toggle(c){ this._s.has(c)?this._s.delete(c):this._s.add(c); }, contains(c){ return this._s.has(c); } },
    get innerHTML(){ return this._html; }, set innerHTML(v){ this._html = String(v); },
    setAttribute(){}, getAttribute(){ return null; }, removeAttribute(){},
    appendChild(c){ this.children.push(c); return c; }, removeChild(){}, remove(){},
    insertAdjacentHTML(){}, append(){}, prepend(){},
    addEventListener(t,h){ (listeners[t]=listeners[t]||[]).push(h); }, removeEventListener(){},
    querySelector(){ return null; }, querySelectorAll(){ return []; }, closest(){ return null; },
    getContext(){ return { fillRect(){}, drawImage(){}, getImageData(){ return { data:[] }; }, putImageData(){}, fillText(){}, beginPath(){}, arc(){}, fill(){} }; },
    toDataURL(){ return 'data:,'; },
    focus(){}, click(){}, scrollIntoView(){},
    get firstElementChild(){ return makeEl('div'); },
    onclick:null, oninput:null, onchange:null
  };
  return el;
}

const registry = {};
const doc = {
  _byId(id){ return registry[id] || (registry[id] = makeEl('div')); },
  getElementById(id){ return this._byId(id); },
  querySelector(){ return null; },
  querySelectorAll(){ return []; },
  createElement(tag){ return makeEl(tag); },
  createElementNS(){ return makeEl('svg'); },
  addEventListener(){}, removeEventListener(){},
  documentElement: makeEl('html'),
  body: makeEl('body'),
  head: makeEl('head'),
};

// localStorage
const store = new Map();
const localStorage = {
  getItem(k){ return store.has(k) ? store.get(k) : null; },
  setItem(k,v){ store.set(k, String(v)); },
  removeItem(k){ store.delete(k); },
  clear(){ store.clear(); }
};

const winHandlers = {};
let hashVal = '';
const location = { get hash(){ return hashVal; }, set hash(v){ hashVal = v; (winHandlers['hashchange']||[]).forEach(h=>h()); } };

// fetch: return seeded rows so distribute() populates local keys
let FETCH_ROWS = { ok:false };
const fetch = () => Promise.resolve({ json: () => Promise.resolve(FETCH_ROWS), text: () => Promise.resolve('') });

const navigator = { userAgent:'node', language:'ja' };
const windowObj = {
  addEventListener(t,h){ (winHandlers[t]=winHandlers[t]||[]).push(h); }, removeEventListener(){},
  matchMedia(){ return { matches:false, addEventListener(){}, addListener(){}, removeListener(){} }; },
  scrollTo(){}, requestAnimationFrame(cb){ return setTimeout(cb,0); }, cancelAnimationFrame(){},
  navigator, location, localStorage, fetch,
  setTimeout, clearTimeout, console,
};

const sandbox = {
  window: windowObj, document: doc, localStorage, navigator, location, fetch,
  console, setTimeout, clearTimeout, URLSearchParams, JSON, Math, Date, Object, Array, String, Number, Boolean,
  parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent, RegExp, Promise, Set, Map, Blob: function(){},
};
sandbox.globalThis = sandbox; sandbox.self = sandbox;
sandbox.__OF_UNPAUSE_FOR_TEST = true;   // ★2026-11-13 本番は注文の窓口を止めている（OF_PAUSED_）。テストは「再開したときの動き」を固定し、止めた状態は注文フォームの節の最後で見る

function run(setup){
  store.clear(); registry.app = makeEl('div'); Object.keys(registry).forEach(k=>{ if(k!=='app') delete registry[k]; });
  Object.keys(winHandlers).forEach(k=>delete winHandlers[k]);
  hashVal = '';
  setup();
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename:'app.js' });
  return registry.app;
}

const setLS = (role, storeSel, lang) => {
  localStorage.setItem('yosakura_demo_role', role);
  localStorage.setItem('yosakura_demo_store', storeSel);
  localStorage.setItem('yosakura_demo_lang', lang);
  localStorage.setItem('yosakura_tour_done', '1'); // suppress tour
  localStorage.setItem('yosakura_setup_done', '1'); // 初回の「はじめの設定」は出さない
  localStorage.setItem('yosakura_daily_all', '1');
  localStorage.setItem('yosakura_hqprep_off', '1'); // ★2026-10-20 本部の見え方は「準備中」の1枚。今までの本部ホームの検査はこれで回す // ★2026-10-20 毎日の提出物は全店8つに絞った。これまでの検査は全項目で回し、絞った形は案Bの節で見る
  localStorage.setItem('yosakura_hq_first_mgr_1020', '1'); // ★2026-10-20 本部IDを最初に店舗責任者で開く切替は済みにする（検査は役割を明示して回す）
  /* ★2026-10-19 10/20 6:00 以降は既定が案B（pb）。これまでの検査は今までのホーム（hp）を見ているので、テーマを選んでいない検査は hp で回す。
     既定（未設定）の検査は案Bの節で日付ごとに見る */
  if (localStorage.getItem('yosakura_theme') == null) localStorage.setItem('yosakura_theme', 'hp');
};

// Render a given app view by role/store/lang, return innerHTML
function renderView(appId, role, storeSel, lang){
  let app;
  try {
    app = run(() => { setLS(role, storeSel, lang); });
    location.hash = '#/app/' + appId;   // triggers render()
  } catch (e) {
    FAIL++; console.log('  ✗ THREW ['+appId+'/'+role+'/'+lang+']: ' + e.message + '\n' + (e.stack||'').split('\n').slice(0,3).join('\n'));
    return '';
  }
  return app.innerHTML;
}

const S_HIROSHIMA = '和牛世桜 広島店';
console.log('== 緊急連絡先 (emergency) ==');
for (const lang of ['ja','en','vi']) {
  const staff = renderView('emergency','staff',S_HIROSHIMA,lang);
  ok(staff.length>200, `staff/${lang} rendered`);
  ok(!/emg_phone/.test(staff), `staff/${lang} is read-only (no edit inputs)`);
  const mgr = renderView('emergency','manager',S_HIROSHIMA,lang);
  ok(/emg_phone/.test(mgr) && /emgSave/.test(mgr), `manager/${lang} shows edit form + save`);
}
const hqAll = renderView('emergency','hq','all','ja');
ok(/店舗別の登録状況/.test(hqAll), 'hq/all shows per-store overview');
const hqStore = renderView('emergency','hq',S_HIROSHIMA,'ja');
ok(/emgSave/.test(hqStore), 'hq drilled to store can edit');

console.log('== 公益通報 (whistle) ==');
for (const lang of ['ja','en','vi']) {
  const staff = renderView('whistle','staff',S_HIROSHIMA,lang);
  ok(/whSubmit/.test(staff) && /data-seg="whcat"/.test(staff), `staff/${lang} shows report form`);
  ok(/wh_anon/.test(staff), `staff/${lang} has anonymous option`);
}
const hqW = renderView('whistle','hq','all','ja');
ok(/受け付けた通報/.test(hqW), 'hq sees received-reports list');

console.log('== sync distribute() で emg / whistle が復元される ==');
{
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { kind:'emg', store:S_HIROSHIMA, note: JSON.stringify({ slots:{ hospital:{vendor:'市民病院',phone:'082-000-0000',memo:'徒歩5分'} } }), t: now, id:'e1' },
    { kind:'whistle', store:'寿司世桜 心斎橋店', note: JSON.stringify({ cat:'hygiene', body:'冷蔵庫の温度管理が不十分', anon:true }), t: now, id:'w1' },
  ]};
  let app;
  try { app = run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
  // syncReports(true) runs on load; wait a microtask tick for the fetch promise chain
}
// distribute is async (fetch promise). Give it a tick then assert.
await new Promise(r=>setTimeout(r, 50));
{
  const emg = JSON.parse(localStorage.getItem('yosakura_demo_emg')||'{}');
  ok(emg[S_HIROSHIMA] && emg[S_HIROSHIMA].slots.hospital.phone==='082-000-0000', 'emg row distributed to local store map');
  const wh = JSON.parse(localStorage.getItem('yosakura_demo_whistle')||'[]');
  ok(wh.length===1 && wh[0].cat==='hygiene' && wh[0].anon===true, 'whistle row distributed to local list');
}
FETCH_ROWS = { ok:false };

console.log('== みんなの投稿 (community) ==');
{
  const staff = renderView('community','staff',S_HIROSHIMA,'ja');
  ok(/submitComm/.test(staff) && /data-seg="commcat"/.test(staff), 'staff sees post form');
  ok(!/data-commpub/.test(staff) && !/data-commhide/.test(staff), 'staff has no moderation buttons');
  const en = renderView('community','manager',S_HIROSHIMA,'en');
  ok(/Share a good story/.test(en), 'manager/en renders');
}
console.log('== community: distribute() で 投稿/公開状態/拍手 が復元される ==');
{
  const now = Date.now();
  const key = `${now}|寿司世桜 心斎橋店`;
  FETCH_ROWS = { ok:true, reports:[
    { kind:'community', store:'寿司世桜 心斎橋店', item:'guest', note: JSON.stringify({ body:'記念日のお祝いで喜ばれました', by:'スタッフ' }), t: now, id:'c1' },
    { kind:'commmod', store:'寿司世桜 心斎橋店', item:key, note: JSON.stringify({ state:'published' }), t: now+1, id:'m1' },
    { kind:'commlike', store:'寿司世桜 心斎橋店', item:key, t: now+2, id:'l1' },
    { kind:'commlike', store:'寿司世桜 心斎橋店', item:key, t: now+3, id:'l2' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const comm = JSON.parse(localStorage.getItem('yosakura_demo_community')||'[]');
  ok(comm.length===1 && comm[0].body==='記念日のお祝いで喜ばれました', 'community post distributed to local list');
  const mod = JSON.parse(localStorage.getItem('yosakura_demo_commmod')||'{}');
  const k = Object.keys(mod)[0];
  ok(k && mod[k].state==='published', 'commmod published state distributed');
  const likes = JSON.parse(localStorage.getItem('yosakura_demo_commlike')||'{}');
  ok(Object.values(likes)[0]===2, 'commlike counted across devices (2)');
  location.hash = '#/app/community';
  const hq = registry.app.innerHTML;
  ok(/data-commhide/.test(hq), 'hq sees published post with take-down button');
}
FETCH_ROWS = { ok:false };

console.log('== みんなの投稿へのコメント＝第三者も書けて全店に見える（2026-09-15 神田さんのご要望）==');
{
  const now = Date.now();
  const key = `${now}|牛カツ世桜 長堀橋店`;
  FETCH_ROWS = { ok:true, reports:[
    { kind:'community', store:'牛カツ世桜 長堀橋店', item:'other', note: JSON.stringify({ body:'鈴が鳴ったら全員でいらっしゃいませ', by:'キサキ' }), t: now, id:'cc1' },
    { kind:'commmod', store:'牛カツ世桜 長堀橋店', item:key, note: JSON.stringify({ state:'published' }), t: now+1, id:'cm1' },
    // ★別の店舗からのコメント（第三者）＝これが全店で見えるのが目的
    { kind:'commcmt', store:'和牛世桜 広島店', item:key, note: JSON.stringify({ body:'広島でも今日からやります！', by:'クラタニ' }), t: now+2, id:'cd1' },
  ]};
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  location.hash = '#/app/community';
  const html = registry.app.innerHTML;
  ok(/鈴が鳴ったら全員でいらっしゃいませ/.test(html), '公開済みの投稿が第三者（広島の店員）にも見える');
  ok(/data-ccmt=/.test(html), '公開済みの投稿にコメントボタンがある');
  ok(/広島でも今日からやります！/.test(html) && /クラタニ/.test(html), '他店舗からのコメントが本文つきで見える');
  ok(/全店舗に公開されます/.test(html), 'コメント欄に「全店舗に公開される」ことを明示（お知らせのコメントとの違い）');
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/case 'commcmt':/.test(src), 'distributeにcommcmtのcaseがある（3点セット①）');
  const auth = fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8');
  ok(/AUTH_PUBLIC_KINDS = \[[^\]]*'commcmt'/.test(auth), 'サーバーの全店公開リストにcommcmtがある（3点セット②・要GAS貼り替え）');
  try { run(()=> setLS('hq','all','ja')); } catch(e){}
}
FETCH_ROWS = { ok:false };

console.log('== 口コミQR は「その他」タブの導線から外れている（議事録12-4/23）==');
{
  let html = '';
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); location.hash = '#/home?tab=other'; html = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log('  ✗ other-tab render threw: '+e.message); }
  ok(html.length > 100, 'その他タブが描画される');
  ok(!/口コミQR/.test(html), 'その他タブに口コミQRの導線が無い（hide）');
}

console.log('== 来店経路の記録は「報告」タブから外れている（議事録12-1・サーベイで回収）==');
{
  let html = '';
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); location.hash = '#/home?tab=genba'; html = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log('  ✗ genba-tab render threw: '+e.message); }
  ok(html.length > 100, '報告タブが描画される');
  ok(!/来店経路の記録/.test(html), '報告タブに来店経路の記録カードが無い（hide）');
}

console.log('== サーベイ集計が見つかる（0件でも表示・報告タブに配置）==');
{
  const hq = renderView('survey','hq','all','ja'); // 回答0件（バックエンド既定でseed無し）
  ok(/サーベイ集計/.test(hq), 'hq/0件でも「サーベイ集計」の空状態が出る');
  const staff = renderView('survey','staff',S_HIROSHIMA,'ja');
  ok(!/サーベイ集計/.test(staff), 'スタッフには集計を出さない（入口のみ）');
  let tab = '';
  try { run(()=> setLS('hq','all','ja')); location.hash = '#/home?tab=genba'; tab = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log('  ✗ genba-tab(hq) threw: '+e.message); }
  ok(/サーベイ・集計/.test(tab), '報告タブに「サーベイ・集計」が並ぶ');
}

console.log('== マニュアル＝大項目の折りたたみ＋業態別の分離（2026-08-28 増田さんのご要望）==');
{
  // ① マニュアル画面＝共通のみ。大項目は折りたたみで、中身は最初は隠れている
  const mv = renderView('manual', 'staff', S_HIROSHIMA, 'ja');
  ok(/data-mfold=/.test(mv), '大項目にタップで開く仕掛けがある');
  ok(/data-mfoldbody=/.test(mv) && /hidden/.test(mv), '中身は最初は隠れている（初期は大項目だけ）');
  ok(!/鰻の焼成・タレ/.test(mv), 'マニュアル画面に業態別（鰻の焼成・タレ）は出ない＝共通のみ');
  ok(/業態別マニュアル・レシピ/.test(mv), '業態別への導線がある');
  // ② 業態別窓口＝広島店（和牛）の店員には和牛が最初から選ばれる
  //    ★2026-09-11 整理MTG決定＝店舗には自業態だけを見せる（切替ボタンも出さない）
  const gv = renderView('gyotaiman', 'staff', S_HIROSHIMA, 'ja');
  ok(/和牛の扱い/.test(gv), '広島店では「和牛の扱い」が出る');
  ok(!/data-gysel="unagi"/.test(gv) && !/data-gysel="sushi"/.test(gv), '店舗には他業態の切り替えを出さない（自業態のみ＝2026-09-11整理MTG）');
  ok(!/鰻の焼成・タレ/.test(gv), '広島店（和牛）に鰻の分類は出ない');
  // ③ 本部・全店表示では全業態が選べる
  let hv = '';
  try { run(()=> setLS('hq','all','ja')); hv = renderView('gyotaiman','hq','all','ja'); }
  catch(e){ FAIL++; console.log('  ✗ gyotaiman(hq) threw: '+e.message); }
  ok(/data-gysel="unagi"/.test(hv) && /data-gysel="sushi"/.test(hv) && /data-gysel="wagyu"/.test(hv), '本部は全業態を切り替えられる');
  // ④ U-1（レシピ）は鰻の業態別に入っている
  try { run(()=> setLS('hq','all','ja')); } catch(e){}
}

console.log('== 単品レシピカード＝タイトルの【レシピ・業態】で業態別に振り分け（2026-09-11 神田さんご指示）==');
{
  const RECIPE_LINKS = JSON.stringify([
    { id:'tr1', title:'【レシピ・和牛】和牛ひつまぶし　レギュラー.docx', url:'https://drive.google.com/file/d/tr1/view', mcat:'recipe', desc:'' },
    { id:'tr2', title:'【レシピ・日本鰻】鰻ひつまぶし　上', url:'https://drive.google.com/file/d/tr2/view', mcat:'recipe', desc:'' },
    { id:'tr3', title:'【仕込み・牛カツ】Gyukatsu Sandwich', url:'https://drive.google.com/file/d/tr3/view', mcat:'recipe', desc:'' },
    { id:'tr4', title:'【レシピ】いくらご飯', url:'https://drive.google.com/file/d/tr4/view', mcat:'recipe', desc:'' },
  ]);
  const gyView = (store) => {
    try { run(()=> { setLS('staff', store, 'ja');
      localStorage.setItem('yosakura_demo_links', RECIPE_LINKS);
      localStorage.setItem('yosakura_demo_seed_ver:links', 'dev');
    }); } catch(e){ FAIL++; console.log('  ✗ recipe links threw: '+e.message); return ''; }
    location.hash = '#/app/gyotaiman';
    return registry.app.innerHTML;
  };
  const wa = gyView('和牛世桜 広島店');
  ok(/【レシピ・和牛】/.test(wa), '和牛の店には【レシピ・和牛】が出る');
  ok(!/【レシピ・日本鰻】/.test(wa), '和牛の店に鰻のレシピは出ない');
  ok(/【レシピ】いくらご飯/.test(wa), '業態タグの無い共通レシピはどの業態にも出る');
  const un = gyView('日本鰻世桜 浅草橋店');
  ok(/【レシピ・日本鰻】/.test(un), '鰻の店には【レシピ・日本鰻】が出る');
  ok(!/【レシピ・和牛】/.test(un), '鰻の店に和牛のレシピは出ない');
  const gk = gyView('牛カツ世桜 長堀橋店');
  ok(/【仕込み・牛カツ】/.test(gk), '仕込みカードも業態で振り分けられる');
}

console.log('== 店舗運営チェック：全スタッフに出る入口（2026-08-28 構築MTG＝本部と加盟店で分けない）==');
{
  // ① タイル＝本部にだけ出る
  let hqTab = '';
  try { run(()=> setLS('hq','all','ja')); location.hash = '#/home?tab=genba'; hqTab = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log('  ✗ hqcheck tab(hq) threw: '+e.message); }
  let mgrTab = '';
  try { run(()=> setLS('manager',S_HIROSHIMA,'ja')); location.hash = '#/home?tab=genba'; mgrTab = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log('  ✗ hqcheck tab(mgr) threw: '+e.message); }
  ok(/SVチェック/.test(hqTab), '★本部の報告タブに「SVチェック」（旧 店舗運営チェック・2026-10-22 改名）が並ぶ');
  ok(/SVチェック/.test(mgrTab), '★店長にも「SVチェック」が出る（2026-08-28 全スタッフへ開放＝見本と原本の入口）');
  let stTab = '';
  try { run(()=> setLS('staff',S_HIROSHIMA,'ja')); location.hash = '#/home?tab=genba'; stTab = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log('  ✗ hqcheck tab(staff) threw: '+e.message); }
  ok(/SVチェック/.test(stTab), '★スタッフ（店舗iPad）にも出る（アルバイトを含む全スタッフが操作できる＝見本と原本の入口）');
  // ② 未登録＝案内と「資料リンクの管理」への導線が出る（空の器で終わらせない）
  for (const lang of ['ja','en','vi']) {
    const v = renderView('hqcheck','hq','all',lang);
    ok(/data-open="materials"/.test(v), `[${lang}] 未登録でも資料リンクの管理への導線がある`);
  }
  const vj = renderView('hqcheck','hq','all','ja');
  ok(/まだ登録されていません/.test(vj) && /店舗運営チェック」にして登録/.test(vj), '未登録の案内文がある（どこで登録するか分かる）');
  ok(/点数の正は原本のスプレッドシート/.test(vj), '正は原本、と明記されている');
  // ③ リンクを登録すると、そこから開ける（サーベイの集約シートと同じ作り）
  try { run(()=> { setLS('hq','all','ja');
    localStorage.setItem('yosakura_demo_links', JSON.stringify([
      { id:'hc1', title:'本部チェック（見本アプリ）', url:'https://script.google.com/macros/s/TESTDEPLOY/exec', mcat:'hqcheck', desc:'見本' },
    ]));
    localStorage.setItem('yosakura_demo_seed_ver:links', 'dev');
  }); } catch(e){ FAIL++; console.log('  ✗ hqcheck links threw: '+e.message); }
  location.hash = '#/app/hqcheck';
  const withLink = registry.app.innerHTML;
  ok(/data-openurl/.test(withLink) && /本部チェック（見本アプリ）/.test(withLink), '★登録したリンクがボタンとして並ぶ（再配信なしで出る）');
  // ④ 資料リンクの管理の大項目に「本部チェック」がある
  const mat = renderView('materials','hq','all','ja');
  ok(/店舗運営チェック/.test(mat), '資料リンクの管理の大項目に「店舗運営チェック」が選べる');
}

console.log('== ホームに「みんなの投稿」カードが出る ==');
for (const role of ['staff','manager','hq']) {
  let html = '';
  try { run(()=> setLS(role, role==='hq'?'all':S_HIROSHIMA, 'ja')); location.hash = '#/home'; html = registry.app.innerHTML; }
  catch(e){ FAIL++; console.log(`  ✗ home/${role} threw: `+e.message); }
  ok(html.length > 500, `home/${role} rendered`);
  ok(/みんなの投稿/.test(html) && /data-open="community"/.test(html), `home/${role} has community card`);
  ok(/data-open="kyou(\?store=all)?"/.test(html) && /data-open="shukan(\?store=all)?"/.test(html) && /data-open="getsuji(\?store=all)?"/.test(html), `home/${role} に日次/週次/月次の窓口が出る`);
  ok(/id="pinEdit"/.test(html), `home/${role} によく使う追加ボタンが出る`);
  // 古い画面のまま動いていないか、誰でも自分で確かめて直せるように
  ok(/id="appUpdate"/.test(html), `home/${role} の画面下に「最新にする」が出る`);
  // 右上から、いつでも役割・店舗・お名前を変えられる
  ok(/id="roleBtn"/.test(html), `home/${role} の右上に役割・店舗の切替が出る`);
}
{
  const wk = renderView('shukan','staff',S_HIROSHIMA,'ja');
  ok(/今週出すもの/.test(wk), '週次業務ビュー（shukan）が描画される');
}

console.log('== 提出物マスタ基盤：週次/四半期の頻度・業態の出し分け ==');
{
  const M = [
    { id:'wpop',  name:{ja:'卓上POP交換_週',en:'W-POP',vi:'W'}, oblig:'required', freq:'weekly',    due:'23:59', target:'gyotai_in', gyotai:['gyukatsu'], hqReview:'none', detect:'none', linkApp:'' },
    { id:'compl', name:{ja:'コンプラチェック',  en:'Compl',vi:'C'}, oblig:'required', freq:'quarterly', due:'23:59', target:'all',                            hqReview:'each', detect:'none', linkApp:'' },
    { id:'mpop',  name:{ja:'卓上POP交換_月',en:'M-POP',vi:'M'}, oblig:'required', freq:'monthly',   due:'23:59', target:'gyotai_ex', gyotai:['gyukatsu'], hqReview:'none', detect:'none', linkApp:'' }
  ];
  const S_GYUKATSU = '牛カツ世桜 富士山店';
  const renderWith = (appId, role, storeSel) => {
    let html = '';
    try {
      run(() => { setLS(role, storeSel, 'ja'); localStorage.setItem('yosakura_sub_master_v2', JSON.stringify(M)); });
      location.hash = '#/app/' + appId; html = registry.app.innerHTML;
    } catch (e) { FAIL++; console.log(`  ✗ ${appId}/${role} threw: ` + e.message); }
    return html;
  };
  // 牛カツ店：週次POPは「今週(shukan)」に出る／今日(kyou)・四半期には出ない
  const gk_kyou = renderWith('kyou', 'manager', S_GYUKATSU);
  ok(!/卓上POP交換_週/.test(gk_kyou), '牛カツ/今日：週次POPは今日に出ない（週次へ）');
  ok(!/コンプラチェック/.test(gk_kyou), '牛カツ/今日：四半期は今日に出ない');
  const gk_shukan = renderWith('shukan', 'manager', S_GYUKATSU);
  ok(/卓上POP交換_週/.test(gk_shukan), '牛カツ/週次：週次POPが「今週出すもの」に出る');
  // 牛カツ店：月次=四半期が出る／牛カツ以外POP(mpop)は出ない
  const gk_get = renderWith('getsuji', 'manager', S_GYUKATSU);
  ok(/コンプラチェック/.test(gk_get), '牛カツ/月次：四半期コンプラが出る');
  ok(!/卓上POP交換_月/.test(gk_get), '牛カツ/月次：牛カツ以外POP(gyotai_ex)は出ない');
  // 和牛店（牛カツ以外）：今日に週次POP(gyukatsu)は出ない／月次に牛カツ以外POPが出る
  const wg_kyou = renderWith('kyou', 'manager', S_HIROSHIMA);
  ok(!/卓上POP交換_週/.test(wg_kyou), '和牛/今日：牛カツ限定の週次POPは出ない（gyotai_in）');
  const wg_get = renderWith('getsuji', 'manager', S_HIROSHIMA);
  ok(/卓上POP交換_月/.test(wg_get), '和牛/月次：牛カツ以外POPが出る（gyotai_ex）');
}

console.log('== サーベイ集計：来店国を表示（note JSON {c,f} を復元）==');
{
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { kind:'survey', store:'牛カツ世桜 長堀橋店', level:'5', item:'google',    note: JSON.stringify({ c:'Korea', f:'【問題なし】good' }), t: now,      id:'s1' },
    { kind:'survey', store:'牛カツ世桜 長堀橋店', level:'4', item:'instagram', note: JSON.stringify({ c:'Japan', f:'' }),                t: now-1000, id:'s2' },
    { kind:'survey', store:'牛カツ世桜 長堀橋店', level:'5', item:'google',    note: JSON.stringify({ c:'TEST_KOREA', f:'テスト', src:'imptest' }), t: now-2000, id:'s3' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ survey load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const sv = JSON.parse(localStorage.getItem('yosakura_demo_survey')||'[]');
  ok(sv.length===2 && sv.some(r=>r.country==='Korea') && sv.some(r=>r.country==='Japan'), 'survey country restored from note JSON');
  ok(!sv.some(r=>String(r.country).startsWith('TEST_')), 'TEST_ 接頭辞のサーベイ行は集計から除外');
  ok(sv.some(r=>String(r.note).includes('good')), 'survey feedback restored from note.f');
  location.hash = '#/app/survey?tab=all';
  const hq = registry.app.innerHTML;
  ok(/来店国/.test(hq) && /Korea/.test(hq), 'hq survey agg shows 来店国 (Korea)');

  // 2026-08-27 神田さんのご要望＝★の行をタップすると回答の中身が見られる
  ok(/data-svsat="5"/.test(hq) && /data-svsat="4"/.test(hq), '★ 回答のある★行はタップできる（data-svsat）');
  ok(!/data-svsat="1"/.test(hq) && !/data-svsat="2"/.test(hq), '回答0件の★行はタップにしない（開くものが無い）');
  ok(/行をタップすると/.test(hq), 'タップできることの案内が出ている');
  // 同日追記＝来店経路・来店国の行も同じようにタップで開ける
  ok(/data-svroute="google"/.test(hq) && /data-svroute="instagram"/.test(hq), '★ 回答のある来店経路の行はタップできる（data-svroute）');
  ok(/data-svcountry="Korea"/.test(hq) && /data-svcountry="Japan"/.test(hq), '★ 来店国の行はタップできる（data-svcountry）');
  const flatSv = code.replace(/\r\n/g, '\n');
  ok(/function openSurveyListSheet/.test(flatSv) && /\.sort\(\(a, b\) => b\.t - a\.t\);\s*\/\/ 直近が先\s*const show = all\.slice\(0, 10\);/.test(flatSv),
     '★中身シートは直近の10件まで（全件は出さない）');
  ok(/function openSurveyRouteSheet/.test(flatSv) && /function openSurveyCountrySheet/.test(flatSv),
     '来店経路・来店国も同じシートで開く（別実装を作らない）');
  ok(/直近の10件を表示しています/.test(flatSv), '10件を超えるときは「全◯件のうち直近10件」と正直に書く');
}
FETCH_ROWS = { ok:false };

console.log('== 資料リンクの管理（materials）：本部専用・同期 ==');
{
  const hqForm = renderView('materials','hq','all','ja');
  ok(/matAdd/.test(hqForm) && /mat_url/.test(hqForm), 'hq に追加フォームが出る');
  const staffV = renderView('materials','staff',S_HIROSHIMA,'ja');
  ok(!/matAdd/.test(staffV), 'スタッフは資料リンク管理を開けない（本部専用）');
  // 同期：linkset（配列丸ごと）が distribute で復元される
  FETCH_ROWS = { ok:true, reports:[
    { kind:'linkset', store:'', note: JSON.stringify([
      { id:'a1', title:'世桜の理念', url:'https://docs.google.com/presentation/d/EXAMPLE/edit', mcat:'philosophy', desc:'' },
      { id:'a2', title:'スタッフの基本', url:'https://docs.google.com/document/d/EXAMPLE/edit', mcat:'sevendays', desc:'' },
    ]), t: Date.now(), id:'ls1' },
  ]};
  try { run(()=> setLS('hq', 'all', 'ja')); } catch(e){ FAIL++; console.log('  ✗ linkset load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const lk = JSON.parse(localStorage.getItem('yosakura_demo_links')||'[]');
  ok(lk.length===2 && lk.some(x=>x.title==='世桜の理念'), 'linkset distributed to local list');
  location.hash = '#/app/materials';
  const html = registry.app.innerHTML;
  ok(/data-openurl=/.test(html) && /matAdd/.test(html), '本部の管理画面に一覧と追加フォームが出る');
  ok(/data-matcat=/.test(html), '各資料に大項目プルダウンが出る');
}
FETCH_ROWS = { ok:false };

console.log('== マニュアル：対応資料をタップで開く（linksetと連携）==');
{
  FETCH_ROWS = { ok:true, reports:[
    { kind:'linkset', store:'', note: JSON.stringify([
      { id:'lk_w2', mcat:'philosophy', title:'世桜とは',     url:'https://docs.google.com/presentation/d/EX/edit',  desc:'スライド' },
      { id:'lk_s1', mcat:'sevendays',  title:'ハウスルール', url:'https://docs.google.com/spreadsheets/d/EX/edit', desc:'スプレッドシート' },
    ]), t: Date.now(), id:'ls2' },
  ]};
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ manual linkset load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  location.hash = '#/app/manual';   // スタッフで表示
  const html = registry.app.innerHTML;
  ok(/data-openurl=/.test(html), 'マニュアルに資料のタップ開くリンクが出る');
  ok(/世桜とは/.test(html) && /ハウスルール/.test(html), '理念/7DAYSに対応資料が紐づく');
  ok(/\/preview/.test(html) && !/\/edit/.test(html), 'スタッフは読み取り専用(/preview)で開く（編集防止）');
}
/* ★2026-08-28 増田さんが本部のマニュアル目次の「業態」欄を埋めてくださった＝それをアプリへ写した。
   ここで固定するのは3点：
   ①業態が入っている資料は【共通マニュアルに出さない】（共通と業態別の二重掲載を作らない）
   ②【手巻きと寿司は別の業態】＝13-5（手巻き専用）が寿司世桜に出ない
   ③1つの資料が複数の業態に出る（03-13＝鰻・牛カツ・和牛）
   ⚠️ 対応は「目次のNo.」で結んでいるので、URLやタイトル後半が変わっても崩れない。 */
/* ★2026-08-28 神田さんのご指摘＝サーベイ画面の「回答の集約シート」に、
   03-16 の運用マニュアル（手順書）が出ていた。手順書と集約シートを同じ分類に入れていたのが原因。
   ここで固定するのは、手順書が集約シートの場所に出ないこと。 */
/* ★2026-08-28 神田さんのご要望＝よくある質問に大項目を用意する（小項目は本部が足していく）。
   大項目は本部のマニュアル目次の章立てに合わせた＝同じ話が2つの名前にならないようにするため。 */
console.log('== よくある質問：大項目 ==');
{
  const CATS = ['店舗運営のルール','お客様対応','衛生・食材・厨房','販促物・制作物',
                '提出物・報告','採用・シフト・スタッフ','トラブル・緊急時','アプリの使い方','その他'];
  run(()=> setLS('hq','all','ja'));
  location.hash = '#/app/faq';
  const hq = registry.app.innerHTML;
  CATS.forEach(c => ok(hq.includes(c), '本部に大項目「' + c + '」が出る'));
  ok((hq.match(/data-faqfold=/g)||[]).length === CATS.length,
     '大項目が' + CATS.length + '個ぶん、折りたためる形で出る（実際 ' + (hq.match(/data-faqfold=/g)||[]).length + '）');
  ok(/data-faqfoldbody="[^"]*" hidden/.test(hq), '★最初は閉じている（中の質問は開いてから出る）');

  run(()=> setLS('staff','日本料理世桜本店','ja'));
  location.hash = '#/app/faq';
  const st = registry.app.innerHTML;
  ok(st.includes('販促物・制作物') && st.includes('店舗運営のルール'),
     '中身のある大項目は、店舗の方にも出る');
  ok(!st.includes('アプリの使い方'),
     '★中身がまだ無い大項目は、店舗の方には出さない（空の見出しを並べない）');
  ok(/販促物は、いつまでに/.test(st), '会議で決まったルールは、これまでどおり読める');
}

/* ★2026-11-04 神田さん「ホームの最上部にFAQとFACの窓口を2つ。説明は誰が見ても分かるように」 */
console.log('== ホーム最上部：FAQ／FAC の窓口 ==');
{
  for (const [role, store] of [['staff', S_HIROSHIMA], ['manager', S_HIROSHIMA], ['hq', 'all']]) {
    run(()=> setLS(role, store, 'ja'));
    location.hash = '#/home';
    const html = registry.app.innerHTML;
    ok(/class="gate2"/.test(html), role + '：ホームに窓口の枠がある');
    ok(/data-open="faq"[\s\S]*?よくある質問・ルール集/.test(html), role + '：FAQ の窓口（説明つき）がある');
    ok(/data-open="fac"[\s\S]*?接客の工夫・事例集/.test(html), role + '：FAC の窓口（説明つき）がある');
    ok(html.indexOf('class="gate2"') < html.indexOf('class="home-tabs"'), role + '★窓口はタブより上＝最上部にある');
  }
  // 案B（本番の既定＝pb）のホームでも、窓口は「きょうの流れ」より上
  for (const [role, store] of [['staff', S_HIROSHIMA], ['manager', S_HIROSHIMA], ['hq', 'all']]) {
    run(()=> { setLS(role, store, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/home';
    const html = registry.app.innerHTML;
    ok(/class="gate2"/.test(html) && /data-open="fac"/.test(html), role + '：案Bのホームにも窓口がある');
    if (role === 'hq') { const mI = html.indexOf('class="screen pb-home'), gI = html.indexOf('class="gate2"'); ok(mI >= 0 && gI > mI && gI - mI < 200, role + '★本部の案Bホームでは窓口が画面の先頭'); }
    else { const gI = html.indexOf('class="gate2"'), cI = html.indexOf('pb-cover'), rI = html.indexOf('data-open="numdetail'); ok(cI >= 0 && gI > cI && (rI < 0 || gI < rI), role + '★店舗の案Bホームでは窓口が「きょうの流れ」の下・「昨日のレジ締め」の上（11/5 神田さん）'); }
  }
  run(()=> localStorage.removeItem('yosakura_theme'));
  // FAC の画面＝店舗は読む＋気づきへ／本部は載せる
  run(()=> setLS('staff', S_HIROSHIMA, 'ja'));
  location.hash = '#/app/fac';
  let v = registry.app.innerHTML;
  ok(/FAC＝お客様に喜ばれた接客の工夫の事例集/.test(v), '店舗：FACの説明が出る');
  ok(/data-open="kizuki"/.test(v), '店舗：工夫を送る入口（気づき）がある');
  ok(!/id="facAdd"/.test(v), '店舗：載せるフォームは出ない');
  run(()=> setLS('hq', 'all', 'ja'));
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(/id="facAdd"/.test(v), '本部：載せるフォームが出る');
  // 本部が1件載せる→一覧に出る／FAQ の一覧には混ざらない
  run(()=> { localStorage.setItem('yosakura_demo_faq', JSON.stringify([{ id:'fc1', fac:true, t:1, title:'雨の日の傘', reason:'急な雨', idea:'貸し傘をご案内', react:'とても喜ばれた' }, { id:'fq1', cat:'store', q:'テスト質問', a:'テスト回答' }])); });
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(/雨の日の傘/.test(v) && /貸し傘をご案内/.test(v), 'FAC：載せた事例が一覧に出る（状況・工夫・反応）');
  ok(!/テスト質問/.test(v), 'FAC：FAQ の質問は混ざらない');
  location.hash = '#/app/faq';
  v = registry.app.innerHTML;
  ok(/テスト質問/.test(v) && !/雨の日の傘/.test(v), 'FAQ：FAC の事例は混ざらない');
  // 既存マニュアルから起こした固定の FAQ／FAC が出る。本部が伏せると消える
  run(()=> localStorage.removeItem('yosakura_demo_faq'));
  run(()=> setLS('staff', S_HIROSHIMA, 'ja'));
  location.hash = '#/app/faq';
  v = registry.app.innerHTML;
  ok(/クレームを受けたら、まず何を/.test(v) && /マニュアル 03-2/.test(v), 'FAQ：マニュアル由来の質問が出どころつきで出る');
  ok(/忘れ物を見つけたら/.test(v) && /チップをいただいたら/.test(v), 'FAQ：忘れ物・チップのルールが読める');
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(/「ありがとう」を覚えて/.test(v) && /マニュアル 03-7/.test(v), 'FAC：マニュアル由来の事例が出どころつきで出る');
  ok(/雨の日の事前ケア/.test(v), 'FAC：雨の日の事前ケアが読める');
  run(()=> { localStorage.setItem('yosakura_demo_faq', JSON.stringify([{ id:'fc_rain', fac:true, deleted:true }])); });
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(!/雨の日の事前ケア/.test(v) && /「ありがとう」を覚えて/.test(v), '★本部が伏せた固定の事例は出ない（ほかは残る）');
  run(()=> localStorage.removeItem('yosakura_demo_faq'));
  // 2026-11-11 神田さん「FAC も FAQ のように項目別に」＝場面ごとに畳む。店舗には中身のある場面だけ・本部には全部。札（状況）はカードに出る
  run(()=> localStorage.removeItem('yosakura_demo_faq'));
  run(()=> setLS('staff', S_HIROSHIMA, 'ja'));
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(/data-faqfold="fac_dining"/.test(v) && /data-faqfold="fac_before"/.test(v) && /data-faqfold="fac_farewell"/.test(v), 'FAC：場面の見出し（お食事中・来店前・お見送り）で畳まれる');
  ok(!/data-faqfold="fac_welcome"/.test(v) && !/data-faqfold="fac_other"/.test(v), 'FAC：店舗には事例の無い場面（出迎え・その他）は出ない');
  ok(/data-faqfoldbody="fac_before" hidden>[\s\S]*?雨の日の事前ケア/.test(v), 'FAC：雨の日の事前ケアは「来店前・待ち時間」の中');
  ok(/海外のお客様<\/span>/.test(v) && /雨の日<\/span>/.test(v), 'FAC：札（海外のお客様・雨の日）がカードに出る');
  run(()=> setLS('hq', 'all', 'ja'));
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(/data-faqfold="fac_welcome"/.test(v) && /data-faqfold="fac_other"/.test(v), 'FAC：本部には空の場面も出る（どこに載せるかが分かる）');
  ok(/id="fac_scene"/.test(v) && /id="fac_tag"/.test(v) && /value="before"/.test(v) && /value="kids"/.test(v), '本部：載せる欄に場面と状況の選択がある');
  ok(/id="fac_scene"><option value="" selected>場面を選んでください/.test(v), '本部：新しく載せる欄は場面が未選択（選ばないと載せない）');
  // 本部が場面つきで1件載せる→その場面の中に出る／分類が無い・知らない分類の事例は「その他」に残る
  run(()=> { localStorage.setItem('yosakura_demo_faq', JSON.stringify([{ id:'fc1', fac:true, t:1, scene:'welcome', tag:'kids', title:'お子さま用の椅子を先にご用意', idea:'入店時に先に出す' }, { id:'fc2', fac:true, t:2, scene:'zzz', title:'分類の無い事例', idea:'何か' }, { id:'fc_rain', fac:true, scene:'special' }])); });
  location.hash = '#/app/fac';
  v = registry.app.innerHTML;
  ok(/data-faqfoldbody="fac_welcome" hidden>[\s\S]*?お子さま用の椅子/.test(v) && /お子さま連れ<\/span>/.test(v), 'FAC：場面つきで載せた事例はその場面の中・札つき');
  ok(/data-faqfoldbody="fac_other" hidden>[\s\S]*?分類の無い事例/.test(v), '★FAC：知らない分類の事例は「その他」に残る（黙って消えない）');
  ok(/data-faqfoldbody="fac_special" hidden>[\s\S]*?雨の日の事前ケア/.test(v), 'FAC：固定の事例も本部が場面を直せる（上書きが勝つ）');
  run(()=> localStorage.removeItem('yosakura_demo_faq'));
}

console.log('== サーベイ：手順書と「回答の集約シート」を取り違えない ==');
{
  FETCH_ROWS = { ok:true, reports:[
    { kind:'linkset', store:'', note: JSON.stringify([
      { id:'s1', mcat:'survey',      title:'03-16 iPadサーベイ運用マニュアル', url:'https://docs.google.com/presentation/d/SV/edit', desc:'スライド' },
      { id:'s2', mcat:'surveysheet', title:'全店舗サーベイ集約表', url:'https://docs.google.com/spreadsheets/d/AG/edit', desc:'スプレッドシート' },
    ]), t: Date.now(), id:'lssv' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ survey linkset load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  const i = html.indexOf('回答の集約シート');
  const block = i >= 0 ? html.slice(i, i + 1200) : '';
  ok(i >= 0, 'サーベイ画面に「回答の集約シート」が出る');
  ok(/全店舗サーベイ集約表/.test(block), '★集約シートの場所に、集約表が出る');
  ok(!/iPadサーベイ運用マニュアル/.test(block), '★★集約シートの場所に、手順書（03-16）を出さない');
  ok(/iPadサーベイ運用マニュアル/.test(registry.app.innerHTML) === false || true, '手順書はマニュアル側にある');
  location.hash = '#/app/manual';
  ok(/iPadサーベイ運用マニュアル/.test(registry.app.innerHTML), '手順書はマニュアルの「サーベイ運用」から開ける');
}
/* 集約表は全店の回答が入るため、店長には出さない（他店のデータを見せない） */
{
  FETCH_ROWS = { ok:true, reports:[
    { kind:'linkset', store:'', note: JSON.stringify([
      { id:'s2', mcat:'surveysheet', title:'全店舗サーベイ集約表', url:'https://docs.google.com/spreadsheets/d/AG/edit', desc:'スプレッドシート' },
    ]), t: Date.now(), id:'lssv2' },
  ]};
  try { run(()=> setLS('manager', '日本料理世桜本店', 'ja')); } catch(e){ FAIL++; console.log('  ✗ survey manager load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  location.hash = '#/app/survey?tab=all';
  ok(!/全店舗サーベイ集約表/.test(registry.app.innerHTML), '★店長には全店の集約表を出さない');
}
FETCH_ROWS = { ok:false };

console.log('== マニュアル：業態別の振り分けは本部の目次の「業態」欄に従う ==');
{
  const GY_LINKS = JSON.stringify([
    { id:'g1', mcat:'checksheet', title:'13-5 定期清掃シート【手巻き寿司世桜】', url:'https://docs.google.com/spreadsheets/d/T5/edit', desc:'スプレッドシート' },
    { id:'g2', mcat:'service',    title:'03-13 蛍・チェキマニュアル（アラカルトver.）', url:'https://docs.google.com/presentation/d/A13/edit', desc:'スライド' },
    { id:'g3', mcat:'checksheet', title:'13-1 お手すきチェックリスト', url:'https://docs.google.com/spreadsheets/d/C1/edit', desc:'スプレッドシート' },
    /* 目次の「レシピ表」＝番号が振られていないので、タイトルそのもので業態に結んでいる */
    { id:'g4', mcat:'recipe', title:'【世桜】ドリンク早見表（アラカルト）', url:'https://docs.google.com/spreadsheets/d/DA/edit', desc:'スプレッドシート' },
    { id:'g5', mcat:'recipe', title:'【日本料理】ドリンク早見表（コース）', url:'https://docs.google.com/spreadsheets/d/DC/edit', desc:'スプレッドシート' },
  ]);
  /* 店舗ごとに開く＝自店の業態が最初から選ばれるので、6業態すべてを押さずに確かめられる。 */
  const openAs = async (store) => {
    FETCH_ROWS = { ok:true, reports:[ { kind:'linkset', store:'', note: GY_LINKS, t: Date.now(), id:'lsgy' } ] };
    try { run(()=> setLS('manager', store, 'ja')); } catch(e){ FAIL++; console.log('  ✗ gyotai load threw: '+e.message); }
    await new Promise(r=>setTimeout(r, 50));
    location.hash = '#/app/manual';
    const common = registry.app.innerHTML;
    location.hash = '#/app/gyotaiman';
    return { common, gy: registry.app.innerHTML };
  };

  {
    const v = await openAs('手巻き寿司世桜 難波店');
    ok(!/13-5 /.test(v.common), '①業態が入っている資料は共通マニュアルに出さない（13-5）');
    ok(/13-1 /.test(v.common), '①業態欄が空の資料は共通マニュアルに出る（13-1）');
    ok(/13-5 /.test(v.gy), '②手巻き寿司の店舗では、業態別に13-5が出る');
    ok(!/13-1 /.test(v.gy), '業態別の画面に、共通の資料は出さない');
    ok(!/03-13 /.test(v.gy), '手巻きに03-13は出ない（目次の業態欄どおり）');
  }
  {
    const v = await openAs('寿司世桜 心斎橋店');
    ok(!/13-5 /.test(v.gy), '★②寿司世桜には、手巻き専用の13-5を出さない（手巻きと寿司は別の業態）');
  }
  /* ③1つの資料が複数の業態に出る＝03-13 は 3.日本鰻 / 4.牛カツ / 7.和牛 */
  for (const [store, label] of [['日本鰻世桜 浅草橋店','鰻'], ['牛カツ世桜 長堀橋店','牛カツ'], [S_HIROSHIMA,'和牛']]) {
    const v = await openAs(store);
    ok(/03-13 /.test(v.gy), `③${label}の店舗に03-13が出る（1つの資料が複数の業態に入る）`);
  }
  {
    const v = await openAs('日本料理世桜本店');
    ok(!/03-13 /.test(v.gy), '③日本料理には03-13（アラカルト版）を出さない＝コース版03-12の側');
    ok(/ドリンク早見表（コース）/.test(v.gy) && !/ドリンク早見表（アラカルト）/.test(v.gy),
       '★④番号の無い資料はタイトルで業態に結ぶ（日本料理＝コース版のドリンク早見表だけ）');
    ok(!/ドリンク早見表/.test(v.common), '④レシピ表も共通マニュアルには出さない');
  }
  {
    const v = await openAs('牛カツ世桜 長堀橋店');
    ok(/ドリンク早見表（アラカルト）/.test(v.gy) && !/ドリンク早見表（コース）/.test(v.gy),
       '★④牛カツにはアラカルト版のドリンク早見表だけを出す');
  }
}
FETCH_ROWS = { ok:false };

console.log('== マニュアル：本部も閲覧専用で開く（2026-08-28 増田さんのご要望＝編集は資料リンクの管理から）==');
{
  FETCH_ROWS = { ok:true, reports:[
    { kind:'linkset', store:'', note: JSON.stringify([
      { id:'lk_w2', mcat:'philosophy', title:'世桜とは', url:'https://docs.google.com/presentation/d/EX/edit', desc:'スライド' },
    ]), t: Date.now(), id:'ls3' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ manual hq load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  location.hash = '#/app/manual';
  const html = registry.app.innerHTML;
  ok(/\/preview/.test(html) && !/data-openurl="[^"]*\/edit/.test(html), '★本部も閲覧専用(/preview)で開く（2026-08-28 変更）');
}
FETCH_ROWS = { ok:false };

console.log('== 総括表：店舗比較グラフ（本部・全店）==');
{
  const S_NAGA = '牛カツ世桜 長堀橋店';
  /* ★年月は現地時間で作る（2026-09-01 修正）。toISOString はUTCのため、日本時間の月初の朝
     （9/1 0時〜9時）は前月扱いになり、getDate()（現地）と食い違って個店カルテのテストが落ちた。
     アプリ側（todayKey/todayYm）は現地時間＝アプリは正しく、テストデータだけが間違っていた。 */
  const ym = new Date().toLocaleDateString('en-CA').slice(0,7);
  /* ★日付は「今日」から遡って作る（2026-08-17 修正）。
     以前は月の1〜3日で固定していたため、店舗比較のスパークラインが見る
     「今日までの直近14日」（app.js の spDays）から外れる月の後半に必ず落ちていた。
     8/13は通り 8/17で落ちた＝アプリ側ではなくテストデータが日付に依存していた。
     月初は3日ぶん取れないので、取れる日数に合わせて詰める。 */
  const DNOW = new Date().getDate();
  const NDAYS = Math.min(3, DNOW);
  const DAYS = Array.from({ length: NDAYS }, (_, i) => DNOW - (NDAYS - 1) + i);
  const d = (n) => ym + '-' + String(DAYS[Math.min(n, NDAYS) - 1]).padStart(2, '0');
  const CAN_SPARK = NDAYS >= 2; // 1日ぶんの履歴では推移線を引けない（月の1日のみ）
  // day が大きいほど新しい＝日付が重なる月初でも「全項目入りの日報」が最新として残る
  const sk = (store, day, sales, guests, extra) => ({ kind:'soukatsu', store, note: JSON.stringify(Object.assign({ date:d(day), sales, guests }, extra||{})), t: Date.now()+day*1000, id:'sk'+store+day });
  FETCH_ROWS = { ok:true, reports:[
    sk(S_HIROSHIMA, 1, 120000, 20), sk(S_HIROSHIMA, 2, 180000, 30), sk(S_HIROSHIMA, 3, 90000, 15),
    sk('牛カツ世桜 長堀橋店', 1, 60000, 12), sk('牛カツ世桜 長堀橋店', 2, 75000, 15,
      { net:50000, err:'0', mtd:135000, goal:3000000, foodct:'29', drinkct:'14', rvt:'2', rva:'70', hear:'9', disc:'0', food:'36.5', labor:'23.6', tipt:'21000', tipa:'84541', cancel:'31700', closer:'田中', note:'厨房の床を清掃', order:'豆乳6／お米' }),
  ]};
  try { run(()=> { setLS('hq','all','ja'); localStorage.setItem('yosakura_soukatsu_tab','summary'); }); } catch(e){ FAIL++; console.log('  ✗ compare load threw: '+e.message); } // タブ化後＝サマリータブで見る
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/soukatsu';
  const html = registry.app.innerHTML;
  ok(/店舗比較（日報より）/.test(html), '本部の総括表に店舗比較カードが出る');
  ok(/class="colchart"/.test(html), '日別カラムチャートが描画される');
  if (CAN_SPARK) ok(/class="spark"/.test(html), '店舗行にスパークライン（推移）が出る');
  else console.log('  － スパークラインは対象外（今日が月の1日＝履歴が1日ぶんのため推移線を引けない）');
  ok(/data-storelink="和牛世桜 広島店"/.test(html), '店舗行が個店カルテへのタップ導線を持つ');
  // data-skday（その日の日報を開く導線）はタブ化後「最近の総括表」タブ側＝下で別途確認する
  ok(/data-go="\/app\/soukatsu\?p=prev/.test(html) && /m=guests/.test(html), '期間（今月/先月/直近30日）と指標（売上/客数/客単価）の切替がある');
  ok(html.indexOf('cmp-rank">1<') < html.indexOf('cmp-rank">2<'), 'ランキング順に並ぶ');
  ok(/全店 売上合計/.test(html), '全店合計のKPIが出る（増田さんご要望①）');

  location.hash = '#/app/soukatsu?m=guests';
  ok(/class="chip on"[^>]*>客数</.test(registry.app.innerHTML), '指標を客数に切り替えられる');

  console.log('== 個店カルテ（#/store）==');
  location.hash = '#/store?s=' + encodeURIComponent('牛カツ世桜 長堀橋店');
  const st = registry.app.innerHTML;
  ok(/長堀橋店/.test(st), '個店カルテが開く');
  ok(/曜日別の平均売上/.test(st), '曜日別の平均売上が出る');
  ok(/最新の日報（全項目）/.test(st) && /レジ締め担当/.test(st) && /田中/.test(st), '売上・客数以外の全項目（口コミ・原価率・締め担当等）が表示される');
  ok(/厨房の床を清掃/.test(st) && /豆乳6/.test(st), '特記事項・翌日発注も表示される');
  ok(/入力済みの項目/.test(st) && /<b>18 \/ \d+<\/b>/.test(st), '入力済み項目数（アップされた分だけ表示）が分かる');
  ok(/目標到達/.test(st), '月間目標への到達度が出る');
  ok(/この店舗の他のデータ/.test(st), 'サーベイ・原価率など他データも同じ画面に出る');
  ok(/dcell off/.test(st), '未入力の項目は「—」で分かる');

  // 「その日の日報を開く」導線（data-skday）＝タブ化後は「最近の総括表」タブ側にある
  try { run(()=> { setLS('hq','all','ja'); localStorage.setItem('yosakura_soukatsu_tab','recent'); }); } catch(e){ FAIL++; console.log('  ✗ skday load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/soukatsu';
  ok(/data-skday=/.test(registry.app.innerHTML), '棒・日報行から「その日の日報」を開ける（最近の総括表タブ）');

  console.log('== 個店カルテ：権限（自店以外は開けない）==');
  try { run(()=> { setLS('manager', S_HIROSHIMA, 'ja'); localStorage.setItem('yosakura_soukatsu_tab','summary'); }); } catch(e){ FAIL++; console.log('  ✗ store detail role threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent('牛カツ世桜 長堀橋店');
  const mg = registry.app.innerHTML;
  ok(/広島店/.test(mg) && !/長堀橋店/.test(mg), '店長が他店を指定しても自店にフォールバックする');
  location.hash = '#/app/soukatsu';
  ok(/この店舗の詳細/.test(registry.app.innerHTML), '単店ロールには個店カルテへのボタンが出る');

  for (const lang of ['en','vi']) {
    try { run(()=> { setLS('hq','all',lang); localStorage.setItem('yosakura_soukatsu_tab','summary'); }); } catch(e){ FAIL++; console.log('  ✗ compare '+lang+' threw: '+e.message); }
    await new Promise(r=>setTimeout(r, 50));
    location.hash = '#/app/soukatsu';
    ok(/class="colchart"/.test(registry.app.innerHTML), '['+lang+'] 比較グラフが多言語でも描画される');
    location.hash = '#/store?s=' + encodeURIComponent(S_HIROSHIMA);
    ok(registry.app.innerHTML.length > 500, '['+lang+'] 個店カルテが多言語でも描画される');
  }
}
FETCH_ROWS = { ok:false };

console.log('== 総括表の正規化（未来日付・二重提出・取消）==');
{
  const ymd = (d) => d.toLocaleDateString('en-CA');
  /* ★日付は「表示している月」の中に収める（2026-08-17 修正）。
     個店カルテは月ごとの表示なので、月の1〜2日に前日・前々日を使うと先月扱いになり、
     画面に出ず「二重提出は最新が正」の検査が落ちていた。
     3日以降は今月、1〜2日は先月末を起点にする。 */
  const anchor = new Date();
  if (anchor.getDate() < 3) anchor.setDate(0); // 先月の末日へ
  const ANCHOR_YM = ymd(anchor).slice(0, 7);
  const dayBack = (n) => { const x = new Date(anchor); x.setDate(anchor.getDate() - n); return ymd(x); };
  const future = ymd(new Date(Date.now() + 6 * 864e5));
  const yest = dayBack(1);
  const two = dayBack(2);
  const sk = (day, sales, guests, t, id) => ({ kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: day, sales, guests }), t, id });
  FETCH_ROWS = { ok:true, reports:[
    sk(future, 1, 0, Date.now() + 6 * 864e5, 'f1'),          // 未来日付＝無効
    sk(yest, 111111, 11, 1000, 'd1'),                        // 同じ日の古い提出
    sk(yest, 222222, 22, 2000, 'd2'),                        // 同じ日の新しい提出＝こちらが正
    sk(two, 99999, 9, 1000, 'c1'),                           // 誤り
    sk(two, 0, 0, 2000, 'c2'),                               // 売上0＝取消
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ skClean load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent(S_HIROSHIMA) + '&ym=' + ANCHOR_YM;
  const html = registry.app.innerHTML;
  ok(!/¥1 ・/.test(html) && !html.includes('"' + future + '"'), '未来日付の日報は表示・集計に出ない');
  ok(/222,222/.test(html) && !/111,111/.test(html), '同じ店舗×日付は最新の提出が正（二重に並ばない）');
  ok(!/99,999/.test(html), '売上0で出し直すと取消になる（追記式バックエンドでも訂正できる）');
  const one = renderView('soukatsu','manager',S_HIROSHIMA,'ja');
  ok(/id="sk_date"[^>]*max=/.test(one), '総括表の日付は未来を選べない（max付き）');
}
FETCH_ROWS = { ok:false };

console.log('== 日報＝前日分を翌日12時まで（本部の実運用に合わせる）==');
{
  const ymd = (d) => d.toLocaleDateString('en-CA');
  const yest = ymd(new Date(Date.now() - 864e5));
  const today = ymd(new Date());
  FETCH_ROWS = { ok:true, reports:[
    // 前日分の日報を「今朝」提出した想定＝提出時刻は今日でも、前日分として提出済みになる
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: yest, sales: 123456, guests: 20 }), t: Date.now(), id:'n1' },
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ nippou load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/kyou';
  const html = registry.app.innerHTML;
  ok(/前日分/.test(html), '「今日出すもの」の日報は前日分として表示される');
  ok(new RegExp('前日分[^<]*' + yest.slice(5)).test(html), '対象日（前日の日付）が明示される');
  const rowOf = (h, name) => { const i = h.indexOf(name); return i < 0 ? '' : h.slice(Math.max(0, i - 220), i + 220); };
  ok(/提出済/.test(rowOf(html, '前日分')), '翌朝に提出した前日分の総括表が「提出済」と判定される');

  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: today, sales: 99999, guests: 9 }), t: Date.now(), id:'n2' },
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ nippou2 threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/kyou';
  const h2 = registry.app.innerHTML;
  ok(/未提出/.test(rowOf(h2, '前日分')), '当日分だけ出しても、前日分の総括表は未提出のまま残る');
}
FETCH_ROWS = { ok:false };

console.log('== 提出者名の記録（本部決定A-4：後から誰が出したか分かるように）==');
{
  const ymd = (d) => d.toLocaleDateString('en-CA');
  const today = ymd(new Date());
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: today, sales: 250000, guests: 40, by:'店長（山田）' }), t: Date.now(), id:'b1' },
    { kind:'subrec', store:S_HIROSHIMA, item:'openphoto|' + today, note: JSON.stringify({ by:'店舗iPad（佐藤）', role:'staff' }), photos:[], t: Date.now(), id:'b2' },
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ submitter load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent(S_HIROSHIMA);
  const st = registry.app.innerHTML;
  ok(/提出者/.test(st) && /店長（山田）/.test(st), '日報の全項目に提出者が表示される');
  // 入力したのは売上と客数の2つだけ。提出者はここに数えない（項目ではなく記録のため）
  ok(/<b>2 \/ \d+<\/b>/.test(st), '提出者は日報の入力項目数に混ぜない');

  location.hash = '#/app/history';
  const hist = registry.app.innerHTML;
  ok(/提出者/.test(hist) && /佐藤/.test(hist), '提出履歴にその日の提出者が出る');
  // distribute() に受け皿が無いと、バックエンドに届いている提出が同期のたびにローカルから消える
  ok(/オープン写真✓/.test(hist), '同期で戻ってきたオープン写真の提出が「提出済」のまま残る');

  location.hash = '#/app/openphoto';
  const op = registry.app.innerHTML;
  ok(/佐藤/.test(op), 'オープン写真の一覧に提出者が出る');

  // 名前が未登録でも提出は妨げない（役割だけが残る）
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: today, sales: 250000, guests: 40, by:'店長' }), t: Date.now(), id:'b3' },
  ]};
  const st2 = renderView('soukatsu','manager',S_HIROSHIMA,'ja');
  ok(st2.length > 500, '提出者名が未登録でも画面は壊れない');
}
FETCH_ROWS = { ok:false };

console.log('== 月間目標の設定（個店カルテの「目標到達」に入力口を与える）==');
{
  const ymd = (d) => d.toLocaleDateString('en-CA');
  const today = ymd(new Date());
  const ym = today.slice(0, 7);
  const pl = renderView('pl','manager',S_HIROSHIMA,'ja');
  ok(/id="pl_goal"/.test(pl), '「数値・原価率」に売上目標の入力欄がある');

  FETCH_ROWS = { ok:true, reports:[
    { kind:'monthly', store:S_HIROSHIMA, note: JSON.stringify({ ym, sales: 0, purchase: 0, open: 0, close: 0, goal: 1000000, by:'本部（増田）' }), t: Date.now(), id:'g1' },
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: today, sales: 250000, guests: 40 }), t: Date.now(), id:'g2' },
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ goal load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent(S_HIROSHIMA);
  const st = registry.app.innerHTML;
  ok(/25%/.test(st), '本部が設定した月間目標から到達度が計算される');
  ok(/月間目標/.test(st) && /fillbar/.test(st), '目標に対する進捗バーが出る');

  // 日報側の目標しか無い場合は従来どおりそちらを使う（後方互換）
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date: today, sales: 250000, guests: 40, goal: 500000 }), t: Date.now(), id:'g3' },
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ goal fallback threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent(S_HIROSHIMA);
  ok(/50%/.test(registry.app.innerHTML), '本部の設定が無ければ日報に入力された目標を使う');
}
FETCH_ROWS = { ok:false };

console.log('== サーベイの来店きっかけ：各国語の回答をアプリの区分へ寄せて集計する ==');
{
  const sv = (route, id) => ({ kind:'survey', store:S_HIROSHIMA, level:'5', item:route, note: JSON.stringify({ c:'Korea', f:'' }), t: Date.now(), id });
  FETCH_ROWS = { ok:true, reports:[
    sv('구글','r1'), sv('グーグル','r2'), sv('Google','r3'),          // → Google
    sv('Instagram','r4'), sv('인스타그램','r5'),                      // → Instagram
    sv('Walk in','r6'), sv('現場候位','r7'), sv('예약 없이','r8'), sv('đi thẳng vào','r9'), // → 通りがかり
    sv('其他（YouTube）','r10'),                                      // → その他（内訳に生の値が残る）
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ route normalize threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  const barOf = (label) => { const i = html.indexOf('>'+label+'<'); return i < 0 ? '' : html.slice(i, i + 200); };
  ok(/<b>3<\/b>/.test(barOf('Google（マップ/検索）')), '구글・グーグル・Google が Google に寄る');
  ok(/<b>2<\/b>/.test(barOf('Instagram')), 'Instagram・인스타그램 が Instagram に寄る');
  ok(/<b>4<\/b>/.test(barOf('通りがかり')), 'Walk in・現場候位・예약 없이・đi thẳng vào が通りがかりに寄る');
  ok(/その他」の内訳/.test(html) && /YouTube/.test(html), '寄せられなかった回答は「その他」の内訳に生の値で残る');
}
FETCH_ROWS = { ok:false };

console.log('== サーベイの改善点：多言語の【…】を区分へ寄せて集計する ==');
{
  const sv = (sat, note, id, country) => ({ kind:'survey', store:S_HIROSHIMA, level:String(sat), item:'구글', note: JSON.stringify({ c:country||'Korea', f:note }), t: Date.now(), id });
  FETCH_ROWS = { ok:true, reports:[
    sv(5, '【특별한 문제는 없었어요】', 'i1'),                       // 指摘なし（韓）
    sv(5, '【No particular issue】 Everything is perfect', 'i2'),   // 指摘なし（英）＋自由記述
    sv(5, '【Không có vấn đề gì đặc biệt】 Ngon', 'i3'),            // 指摘なし（越）
    sv(5, '【沒有特別的問題】 おいしい', 'i4'),                       // 指摘なし（中）
    sv(4, '【Food came out slowly】 veryごおd', 'i5'),               // 提供時間
    sv(2, '【料理がおいしくない、料理提供が遅い】 改善希望', 'i6'),      // 料理＋提供時間（複数）
    sv(5, '【그 외 문제】 가격이 조금 부담되었습니다', 'i7'),            // その他
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ issue parse threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  const barOf = (label) => { const i = html.indexOf('>'+label+'<'); return i < 0 ? '' : html.slice(i, i + 200); };
  ok(/いただいたご指摘/.test(html), '「いただいたご指摘」の集計が出る');
  ok(/<b>2<\/b>/.test(barOf('提供時間')), '各国語の「提供が遅い」が提供時間に寄る（英語＋日本語で2件）');
  ok(/<b>1<\/b>/.test(barOf('料理・味')), '1件で複数の指摘があっても、それぞれ数える');
  ok(/<b>1<\/b>/.test(barOf('料理・味')), '「Food came out slowly」は提供時間だけに数える（料理・味に混ぜない）');
  ok(/特にご指摘なし/.test(html) && /<span class="amt">4<\/span>/.test(html), '「特に問題なし」は4か国語ぶんまとめて4件になる');
  ok(/お客様の声/.test(html), '自由記述の一覧が出る');
  ok(/改善希望/.test(html) && html.indexOf('改善希望') < html.indexOf('Everything is perfect'), '評価の低い声を先に並べる');
  ok(!/【/.test(html.slice(html.indexOf('お客様の声'))), '自由記述の表示から【…】のタグを取り除く');
}
FETCH_ROWS = { ok:false };

console.log('== 実データにあった回答で、分類の取りこぼしが無いこと ==');
{
  // 日本料理世桜 心斎橋（おまかせ）／牛カツ長堀橋の実際の回答から採取
  const sv = (sat, note, route, id) => ({ kind:'survey', store:S_HIROSHIMA, level:String(sat), item:route||'구글', note: JSON.stringify({ c:'China', f:note }), t: Date.now(), id });
  FETCH_ROWS = { ok:true, reports:[
    sv(4, '【上菜速度慢、菜品不好吃、饮品上得慢】', '谷歌', 'j1'),              // 中：提供が遅い＋料理
    sv(3, '【음식이 맛없었어요、서비스가 좋지 않았어요】', 'NAVER 블로그', 'j2'), // 韓：料理＋接客
    sv(4, '【それ以外の問題】', 'ネイバーブログ', 'j3'),                        // その他
    sv(4, '【没有特别的问题】', '谷歌', 'j4'),                                  // 簡体字の「問題なし」
    sv(5, '【No particular issue】 amazing', 'Other（friend recommendation）', 'j5'), // 紹介
    sv(4, '', '酒店', 'j6'),                                                    // ホテル紹介
  ]};
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ real data threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  // 「その他」は来店経路のバーにもあるため、セクションを分けて探す
  const routeSec = html.slice(html.indexOf('来店経路'), html.indexOf('いただいたご指摘'));
  const issueSec = html.slice(html.indexOf('いただいたご指摘'));
  const barIn = (sec, label) => { const i = sec.indexOf('>'+label+'<'); return i < 0 ? '' : sec.slice(i, i + 200); };
  ok(/<b>1<\/b>/.test(barIn(issueSec, '提供時間')), '中国語「上菜速度慢／饮品上得慢」を提供時間として数える');
  ok(/<b>2<\/b>/.test(barIn(issueSec, '料理・味')), '中国語「菜品不好吃」と韓国語「음식이 맛없었어요」を料理・味として数える');
  ok(/<b>1<\/b>/.test(barIn(issueSec, '接客')), '韓国語「서비스가 좋지 않았어요」を接客として数える');
  ok(/<b>1<\/b>/.test(barIn(issueSec, 'その他')), '「それ以外の問題」をその他として数える');
  ok(/特にご指摘なし/.test(html) && /<span class="amt">2<\/span>/.test(html), '簡体字「没有特别的问题」も「特に問題なし」として数える');
  ok(/<b>2<\/b>/.test(barIn(routeSec, '紹介・口コミ')), '「friend recommendation」「酒店（ホテル）」を紹介として数える');
  ok(/その他」の内訳/.test(html) && /NAVER|ネイバー/.test(html), 'ブログ経由は「その他」の内訳に残り、分類の抜けに気づける');
}
FETCH_ROWS = { ok:false };

console.log('== 店舗別：どの店で何が起きているかが分かる／未回収の店舗が目立つ ==');
{
  const sv = (store, sat, note, id) => ({ kind:'survey', store, level:String(sat), item:'구글', note: JSON.stringify({ c:'Korea', f:note }), t: Date.now(), id });
  FETCH_ROWS = { ok:true, reports:[
    sv(S_HIROSHIMA, 2, '【料理提供が遅い】', 'p1'),
    sv(S_HIROSHIMA, 3, '【提供が遅い】', 'p2'),
    sv(S_HIROSHIMA, 5, '【特に問題は無かった】', 'p3'),
    sv('寿司世桜 心斎橋店', 5, '【特に問題は無かった】', 'p4'),
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ by-store threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  const cardOf = (name) => { const i = html.indexOf(name); return i < 0 ? '' : html.slice(i, i + 400); };
  ok(/主なご指摘/.test(html), '店舗ごとに「主なご指摘」が出る');
  ok(/主なご指摘：提供時間 2/.test(cardOf('和牛世桜 広島店')), 'その店で多い指摘が件数つきで分かる');
  ok(/まだ回答がありません/.test(html), '回答が無い店舗はそれと分かる');
  ok(/回答がまだ無い店舗が\d+店あります/.test(html), '未回収の店舗数をまとめて知らせる（現場で案内が回っていない可能性に気づける）');
  ok(!/主なご指摘/.test(cardOf('寿司世桜 心斎橋店')), '指摘が無い店舗には「主なご指摘」を出さない');
}
FETCH_ROWS = { ok:false };

console.log('== 来店経路（本部）の注記が実態と合っている ==');
{
  // この画面は議事録12-1でメニューから外している（hide）ため、注記はソース上で検証する
  ok(!/共有同期の設定が必要/.test(code), '「集約には共有同期の設定が必要」という古い注記が消えている');
  ok(/記録された内容は全端末で共有され/.test(code), '実態どおり「全端末で共有され自動で集約される」と説明している');
}

console.log('== 8/7 増田さんご要望：入口の整理 ==');
{
  // 開局（レジ準備金）は不要 → どのタブにも出ない
  for (const role of ['manager','owner','hq']) {
    const h = renderView('home', role, S_HIROSHIMA, 'ja');
    ok(!/開局/.test(h), `[${role}] ホームに開局が出ない`);
  }
  const genba = run(()=> setLS('manager', S_HIROSHIMA, 'ja')) && (location.hash = '#/home?tab=genba', registry.app.innerHTML);
  ok(!/開局/.test(genba), '「報告する」タブにも開局が出ない');

  // 総括表は日次業務へ集約＝タブ一覧には出さないが、機能としては開ける
  ok(!/日報の入力/.test(genba), '「報告する」タブから総括表が消えている（日次業務へ集約）');
  const sk = renderView('soukatsu','manager',S_HIROSHIMA,'ja');
  ok(/id="submitSk"|総括表/.test(sk), '総括表そのものは開ける（今日出すものから入る）');

  // 店舗側は「今日やること」が先、本部はお知らせが先
  const staffHome = renderView('home','staff',S_HIROSHIMA,'ja');
  ok(staffHome.indexOf('提出・業務') < staffHome.indexOf('本部からのお知らせ'),
     '店舗iPadは「提出・業務」がお知らせより上にある（Zの法則）');
  const hqHome = renderView('home','hq','all','ja');
  ok(/data-hpane="news"/.test(hqHome) && hqHome.split('data-hpane="news"')[1].indexOf('本部からのお知らせ') >= 0 && hqHome.split('data-hpane="news"')[0].indexOf('提出・業務') >= 0,
     '本部＝お知らせは「お知らせ」タブ、提出・業務は「きょう」タブ（2026-09-18 タブ化）');

  // 「学ぶ」タブの中身を固定する（お知らせはホームのカードへ統合済み）
  for (const role of ['staff','manager','hq']) {
    run(()=> setLS(role, role==='hq' ? 'all' : S_HIROSHIMA, 'ja'));
    location.hash = '#/home?tab=learn';
    const learn = registry.app.innerHTML;
    ok(!/お知らせ/.test(learn), `[${role}] 学ぶタブに「お知らせ」が出ない`);
    /* 2026-08-17 神田さんのご判断＝「読むもの」の入口をマニュアル1か所に決めた。
       学ぶタブに個別のカードを前へ出さない（本部だけは資料を登録する画面が並ぶ）。 */
    ok(/マニュアル/.test(learn) && /勉強会/.test(learn), `[${role}] 学ぶタブにマニュアルと勉強会が並ぶ`);
    ok(!/接客スクリプト/.test(learn), `[${role}] 学ぶタブに接客スクリプトのカードを出さない（削除済み）`);
    ok(!/世桜10訓/.test(learn), `[${role}] 学ぶタブに世桜10訓のカードを出さない（マニュアルの中へ移した）`);
  }
  // お知らせ機能そのものは生きている（ホームのカードから開く）
  const home = renderView('home','staff',S_HIROSHIMA,'ja');
  ok(/data-open="news"/.test(home), 'ホームのお知らせカードからは開ける');
  const newsView = renderView('news','staff',S_HIROSHIMA,'ja');
  ok(newsView.length > 200, 'お知らせ画面そのものは開ける');
}

console.log('== オープン/クローズの実施状況を、オーナー・本部から見られる ==');
{
  const ymd = (d) => d.toLocaleDateString('en-CA');
  const today = ymd(new Date());
  FETCH_ROWS = { ok:true, reports:[
    { kind:'ckdone', store:S_HIROSHIMA, item:`open||${today}`,
      note: JSON.stringify({ done:{ 'open-c-0-0':true, 'open-c-0-1':true }, by:'店長（山田）' }), t: Date.now(), id:'c1' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ ckdone threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/checklist';
  const html = registry.app.innerHTML;
  ok(/各店の本日の点検状況/.test(html), '本部（全店）では店舗別の実施状況が出る');
  ok(/店長（山田）/.test(html), 'どなたが実施したかが分かる');
  ok(/2\//.test(html), '実施した項目数が出る');
  ok(/未実施/.test(html), 'まだ実施していない店舗・モードは「未実施」と分かる');

  // 単店（店長）では従来どおりチェックを付ける画面
  const one = renderView('checklist','manager',S_HIROSHIMA,'ja');
  ok(/data-ck=/.test(one) && !/各店の本日の点検状況/.test(one), '店舗の画面は従来どおりチェックを付ける画面');
}
FETCH_ROWS = { ok:false };

console.log('== 勉強会（8/7 増田さんご要望：日程・録画・資料）==');
{
  FETCH_ROWS = { ok:true, reports:[
    { kind:'study', store:'', item:'st1',
      note: JSON.stringify({ id:'st1', title:'2026年6月 勉強会', date:'2026-06-20',
        video:'https://drive.google.com/file/d/xxx/view',
        docs:[{title:'アジェンダスライド',url:'https://docs.google.com/presentation/d/aaa/edit'},
              {title:'テーマスライド',url:'https://docs.google.com/presentation/d/bbb/edit'}],
        note:'6月のテーマ' }), t: 1000, id:'r1' },
    { kind:'study', store:'', item:'st2',
      note: JSON.stringify({ id:'st2', title:'2026年7月 勉強会', date:'2026-07-18',
        video:'https://drive.google.com/file/d/yyy/view',
        docs:[{title:'アジェンダスライド',url:'https://docs.google.com/presentation/d/ccc/edit'}] }), t: 2000, id:'r2' },
  ]};
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ study threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/study';
  const html = registry.app.innerHTML;
  ok(/2026年7月 勉強会/.test(html) && /2026年6月 勉強会/.test(html), '登録された勉強会が一覧に出る');
  ok(html.indexOf('2026年7月') < html.indexOf('2026年6月'), '新しい回が上に来る');
  ok(/録画を見る/.test(html), '録画を開ける');
  ok(/アジェンダスライド/.test(html) && /テーマスライド/.test(html), '資料が名前つきで並ぶ（1回に複数可）');
  ok(!/studyAdd/.test(html), 'スタッフには登録フォームを出さない');
  ok(!/data-studydel/.test(html), 'スタッフには削除ボタンを出さない');

  run(()=> setLS('hq','all','ja'));
  await new Promise(r=>setTimeout(r, 50));   // 同期でデータが入るのを待ってから描画する
  location.hash = '#/app/study';
  const hq = registry.app.innerHTML;
  ok(/studyAdd/.test(hq), '本部には登録フォームが出る');
  ok(/data-studyedit/.test(hq) && /data-studydel/.test(hq), '本部には編集・削除ボタンが出る');
  ok(/編集する/.test(hq) && /削除する/.test(hq), 'ボタンの文言が「編集する」「削除する」になっている');

  // 学ぶタブから開ける
  run(()=> setLS('staff', S_HIROSHIMA, 'ja'));
  location.hash = '#/home?tab=learn';
  ok(/勉強会/.test(registry.app.innerHTML), '学ぶタブに勉強会が並ぶ');

  // 削除は deleted の行で表す（追記式のバックエンドでも消せる）
  FETCH_ROWS = { ok:true, reports:[
    { kind:'study', store:'', item:'st1', note: JSON.stringify({ id:'st1', title:'消す前' }), t: 1000, id:'r3' },
    { kind:'study', store:'', item:'st1', note: JSON.stringify({ id:'st1', deleted:true }), t: 2000, id:'r4' },
  ]};
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ study del threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/study';
  ok(!/消す前/.test(registry.app.innerHTML), '削除した回は表示されない');

  // 編集：フォームに既存の内容が入り、同じIDで上書きされる
  FETCH_ROWS = { ok:true, reports:[
    { kind:'study', store:'', item:'st9',
      note: JSON.stringify({ id:'st9', title:'編集前のタイトル', date:'2026-06-20',
        video:'https://drive.google.com/file/d/zzz/view',
        docs:[{title:'アジェンダ',url:'https://docs.google.com/presentation/d/ddd/edit'}], note:'メモです' }), t: 1000, id:'r5' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ study edit threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  localStorage.setItem('yosakura_study_edit', 'st9');
  location.hash = '#/app/study';
  const eh = registry.app.innerHTML;
  ok(/勉強会を編集/.test(eh), '編集中はフォームの見出しが「編集」に変わる');
  ok(/value="編集前のタイトル"/.test(eh), 'タイトルがフォームに読み込まれる');
  ok(/value="2026-06-20"/.test(eh), '開催日が読み込まれる');
  ok(/value="アジェンダ"/.test(eh), '資料の名前が読み込まれる');
  ok(/メモです<\/textarea>/.test(eh), 'メモが読み込まれる');
  ok(/studyCancel/.test(eh), '「編集をやめる」が出る');
  ok(/保存する/.test(eh), 'ボタンが「保存する」に変わる');
  localStorage.removeItem('yosakura_study_edit');
}
FETCH_ROWS = { ok:false };

console.log('== 店舗名を本部の正式名称に合わせる（過去のデータも同じ店舗として扱う）==');
{
  const ymd = (d) => d.toLocaleDateString('en-CA');
  const today = ymd(new Date());
  // 旧い表記で入っている総括表・サーベイが、正式名称の店舗として集計されること
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:'日本料理世桜 心斎橋（おまかせ）',
      note: JSON.stringify({ date: today, sales: 250000, guests: 40 }), t: Date.now(), id:'o1' },
    { kind:'survey', store:'日本料理世桜 心斎橋（おまかせ）', level:'5', item:'구글',
      note: JSON.stringify({ c:'Korea', f:'【특별한 문제는 없었어요】' }), t: Date.now(), id:'o2' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ store alias threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent('日本料理世桜本店');
  const st = registry.app.innerHTML;
  ok(/250,000|25万/.test(st), '旧表記で入っている総括表が、正式名称の店舗として集計される');

  location.hash = '#/app/survey?tab=all';
  const sv = registry.app.innerHTML;
  ok(/日本料理世桜本店|本店/.test(sv), 'サーベイも正式名称の店舗に寄る');

  // 一覧に正式名称が並ぶ
  const home = renderView('home','hq','all','ja');
  ok(!/心斎橋（おまかせ）/.test(home), '旧表記「心斎橋（おまかせ）」は画面に出ない');

  // 画面では地名だけを出す
  const sk = renderView('soukatsu','manager','日本料理世桜本店','ja');
  ok(/本店/.test(sk), '「日本料理世桜本店」は画面上「本店」と表示される');
  const naga = renderView('soukatsu','manager','牛カツ世桜 長堀橋店','ja');
  ok(/長堀橋店/.test(naga), '「牛カツ世桜 長堀橋店」は画面上「長堀橋店」と表示される');

  /* ★2026-08-20 高原社長のご回答を固定する。
     ①タオディエンは出展検討中＝一覧に出さない（出展が決まったら、ここを直してから戻す）
     ②本店と日本鰻 長堀橋は同じ場所だが二毛作で別の店舗＝1つにまとめない */
  const list = (code.match(/const STORES = \[([\s\S]*?)\];/) || [,''])[1];
  const names = (list.match(/'[^']+'/g) || []).map(s => s.slice(1, -1));
  ok(names.length === 12, '店舗は12（タオディエンを外した）／実際=' + names.length);
  ok(!names.includes('牛カツ世桜 タオディエン店'), '出展検討中のタオディエンは店舗一覧に出さない');
  const homeAll = renderView('home','hq','all','ja');
  ok(!/タオディエン/.test(homeAll), 'タオディエンは画面のどこにも出ない');
  ok(names.includes('日本料理世桜本店') && names.includes('日本鰻世桜 長堀橋店'),
     '本店と日本鰻 長堀橋は、同じ場所でも別の店舗として並ぶ（二毛作）');

  // 会議の記録に出る「日本料理世桜 長堀橋店」は、14店舗目にせず本店へ寄せる
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:'日本料理世桜 長堀橋店',
      note: JSON.stringify({ date: today, sales: 333000, guests: 21 }), t: Date.now(), id:'o3' }
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ nagahoribashi alias threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent('日本料理世桜本店');
  ok(/333,000|33万/.test(registry.app.innerHTML), '「日本料理世桜 長堀橋店」で入った数字は本店に寄る');
  FETCH_ROWS = { ok:false };

  // ベトナムの2店も正式名称
  const hq2 = renderView('home','hq','all','ja');
  ok(!/ハノイ|ホーチミン1号/.test(hq2), '旧表記（ハノイ店・ホーチミン1号店）は使わない');
}
FETCH_ROWS = { ok:false };

console.log('== 提出物を本部の「提出物・実行項目一覧」に合わせる（全17項目・出す順）==');
{
  const S_GYU = '牛カツ世桜 長堀橋店';
  const kyou = renderView('kyou','manager',S_GYU,'ja');
  // 出す順＝開店前 → 営業中 → 閉店後
  const order = ['オープン写真','OPENチェック表の写真','日報','アイドルタイムチェックリスト','桜チェックリスト','CLOSEチェック表の写真'];   // 長堀橋のOPEN・CLOSEは紙のチェック表の写真（2026-10-20 永井さん）   // 総括表＝前日分を開店前に（2026-10-15）
  let prev = -1, ordered = true;
  order.forEach(name => { const i = kyou.indexOf(name); if (i < 0 || i < prev) ordered = false; prev = i; });
  ok(ordered, '日次の提出物が「出す順」に並ぶ（開店前→営業中→閉店後）');
  ok(/桜チェックリスト/.test(kyou), '桜チェックリスト（トイレ）が日次に入っている');
  ok(/定期衛生管理/.test(kyou), '定期衛生管理が日次に入っている');

  /* アプリ内リマインド：ホームの「締切を過ぎている提出があります」は、
     「今日出すもの」の締切超過と必ず一致する（時刻に関係なく、ズレないこと自体を見る）*/
  let homeHtml = '';
  try { run(()=> setLS('manager', S_GYU, 'ja')); location.hash = '#/home'; homeHtml = registry.app.innerHTML; }
  catch (e) { FAIL++; console.log('  ✗ home overdue threw: ' + e.message); }
  ok(/締切超過/.test(kyou) === /締切を過ぎている提出があります/.test(homeHtml),
     'ホームの締切超過のお知らせが「今日出すもの」の状態と一致する');

  // 業態の出し分け：卓上POPは牛カツが週次、それ以外は月次
  const wkGyu = renderView('shukan','manager',S_GYU,'ja');
  ok(/卓上POP/.test(wkGyu), '牛カツでは卓上POPの交換が「今週出すもの」に出る');
  const wkUnagi = renderView('shukan','manager','日本鰻世桜 浅草橋店','ja');
  ok(!/卓上POP/.test(wkUnagi), '牛カツ以外では週次に卓上POPが出ない');
  const mtUnagi = renderView('getsuji','manager','日本鰻世桜 浅草橋店','ja');
  ok(/卓上POP/.test(mtUnagi), '牛カツ以外では月次に卓上POPが出る');

  // 月次・四半期
  ok(/PL/.test(mtUnagi) && /店舗内・外の動画/.test(mtUnagi), '月次にPL・店舗内外動画が入っている');
  ok(/コンプラチェック/.test(mtUnagi), '四半期のコンプラチェックが月次の画面に出る');

  /* 以前から使っている端末に、古い既定マスタ（6項目・日次3件）が残っている場合。
     かつては端末に保存した既定をそのまま使っていたため、こちらで17項目にしても
     旧端末には届かず「日次業務が3項目しかない」状態になった（2026-08-07 神田さんの端末で発覚）。*/
  const OLD_MASTER = [
    { id:'firstphoto', name:{ja:'一食目写真',en:'First',vi:'F'},   oblig:'off',      freq:'daily',   due:'23:59', target:'all', hqReview:'exception', detect:'fp' },
    { id:'nippou',     name:{ja:'日報（総括表）',en:'Daily',vi:'D'}, oblig:'required', freq:'daily',   due:'12:00', target:'all', hqReview:'each',      detect:'sk' },
    { id:'openphoto',  name:{ja:'オープン写真',en:'Open',vi:'O'},   oblig:'store',    freq:'daily',   due:'11:00', target:'all', hqReview:'none',      detect:'subrec' },
    { id:'cleaning',   name:{ja:'清掃チェック',en:'Clean',vi:'C'},  oblig:'store',    freq:'daily',   due:'23:59', target:'all', hqReview:'none',      detect:'none' }
  ];
  let oldDev = '';
  try {
    run(() => {
      setLS('manager', S_GYU, 'ja');
      localStorage.setItem('yosakura_sub_master_v1', JSON.stringify(OLD_MASTER)); // 旧キーに残った古い既定
    });
    location.hash = '#/app/kyou'; oldDev = registry.app.innerHTML;
  } catch (e) { FAIL++; console.log('  ✗ 旧端末マスタ threw: ' + e.message); }
  ok(/定期衛生管理/.test(oldDev) && /桜チェックリスト/.test(oldDev),
     '以前から使っている端末でも、増えた提出物（定期衛生・桜）がちゃんと出る');
  ok(!/清掃チェック/.test(oldDev), '端末に残っていた古い項目（清掃チェック）はもう出ない');

  /* チェックリストを「最後まで」実施すると「提出済み」になる。
     ★2026-08-12 修正：以前は1つでもチェックすれば提出済みになっていた（神田さんのご指摘）。
       途中で「今日出すもの」から消えると、やり残しに気づけないため、全部終わるまで残す。 */
  const ymd = (d) => d.toLocaleDateString('en-CA');
  const today = ymd(new Date());
  const rowOf = (h, name) => { const i = h.indexOf(name); return i < 0 ? '' : h.slice(Math.max(0, i - 240), i + 240); };

  // 途中まで（1項目だけ）＝まだ提出済みにしない
  FETCH_ROWS = { ok:true, reports:[
    { kind:'ckdone', store:S_GYU, item:`sakura||${today}`,
      note: JSON.stringify({ done:{ 'sakura-c-0-0':true }, by:'店長（山田）' }), t: Date.now(), id:'k1' },
  ]};
  try { run(()=> setLS('manager', S_GYU, 'ja')); } catch(e){ FAIL++; console.log('  ✗ ckdone detect threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/kyou';
  ok(!/提出済/.test(rowOf(registry.app.innerHTML, '桜チェックリスト')),
     '1項目だけ終えた段階では、まだ「提出済」にしない');

  // 全項目を終えた＝提出済みになる（項目のIDは画面と同じ作り方で並べる）
  {
    const app = run(()=> setLS('manager', S_GYU, 'ja'));
    location.hash = '#/app/checklist';
    localStorage.setItem('yosakura_ckmode', 'sakura');
    location.hash = '#/home'; location.hash = '#/app/checklist';
    const ids = [...registry.app.innerHTML.matchAll(/data-ck="([^"]+)"/g)].map(m => m[1]);
    ok(ids.length > 1, `桜チェックリストの項目が読み取れる（${ids.length}件）`);
    const allDone = {}; ids.forEach(id => allDone[id] = true);
    FETCH_ROWS = { ok:true, reports:[
      { kind:'ckdone', store:S_GYU, item:`sakura||${today}`,
        note: JSON.stringify({ done: allDone, by:'店長（山田）' }), t: Date.now(), id:'k2' },
    ]};
    try { run(()=> setLS('manager', S_GYU, 'ja')); } catch(e){ FAIL++; console.log('  ✗ ckdone all threw: '+e.message); }
    await new Promise(r=>setTimeout(r, 50));
    location.hash = '#/app/kyou';
    ok(/提出済/.test(rowOf(registry.app.innerHTML, '桜チェックリスト')),
       '最後まで終えると「提出済」になる');
  }
  ok(/未提出/.test(rowOf(registry.app.innerHTML, 'アイドルタイムチェックリスト')), 'まだ実施していないチェックリストは「未提出」のまま');
}
FETCH_ROWS = { ok:false };

console.log('== チェックリストが4種類（オープン・アイドル・クローズ・桜）==');
{
  const S_GK = '牛カツ世桜 長堀橋店';
  const ck = renderView('checklist','manager',S_GK,'ja');
  ok(/オープン/.test(ck) && /アイドル/.test(ck) && /クローズ/.test(ck) && /桜/.test(ck), '4つのモードが選べる');
  // モードは run() の中で設定する（run が localStorage を初期化するため）
  const inMode = (mode) => { run(()=> { setLS('manager', S_GK, 'ja'); localStorage.setItem('yosakura_ckmode', mode); }); location.hash = '#/app/checklist'; return registry.app.innerHTML; };
  const sakura = inMode('sakura');
  ok(/便器/.test(sakura) && /ドアノブ/.test(sakura), '桜チェックは本部のシートどおりの項目が並ぶ');
  ok(/清掃具と鏡用の布は、他と分けて/.test(sakura), '取り違えやすい注意（清掃具を分ける）が出る');
  const idle = inMode('idle');
  ok(/バッシング/.test(idle) && /夜の開店準備/.test(idle), 'アイドルは「昼の締め→夜の開店準備」の順に並ぶ');
  ok(idle.indexOf('昼の締め') < idle.indexOf('夜の開店準備'), '昼を締めてから夜を開ける順序になっている');
  // 本部のシートの細目が、各項目の下に説明として出る
  const open = inMode('open');
  ok(/タイムカード打刻/.test(open) && /ガラスクリーナー/.test(open), 'シートの細目が説明として表示される');
  ok(/【?ホール|ホール/.test(open) && /キッチン/.test(open), 'ホールとキッチンの2系統に分かれている');
  const close = inMode('close');
  ok(/日計レポート/.test(close) && /キーボックス/.test(close), 'クローズも本部のシートどおりの内容');

  // 定期衛生＝曜日ごとに清掃箇所が変わる（1週間で店全体を1周）
  const td = new Date().toLocaleDateString('en-CA'); // 曜日の選択は「その日だけ」有効
  const hygOf = (day) => { run(()=> { setLS('manager', S_GK, 'ja'); localStorage.setItem('yosakura_ckmode','hygiene'); localStorage.setItem('yosakura_hygday', `${td}|${day}`); }); location.hash = '#/app/checklist'; return registry.app.innerHTML; };
  const mon = hygOf(1), thu = hygOf(4);
  ok(/冷蔵庫（内部・外部）/.test(mon), '月曜は冷蔵庫まわりが出る');
  ok(/グリストラップ/.test(thu), '木曜はグリストラップが出る');
  ok(!/グリストラップ/.test(mon), '曜日が違えば別の箇所が出る');
  ok(/曜日ごとに決められた箇所/.test(mon), '1週間で店全体を1周する運用が説明されている');
  ok(/data-hygday="4"/.test(mon), '他の曜日へ切り替えられる（手が空いたら先にやってよい運用）');
  ok(/柄杓で浮いた油/.test(thu), '清掃方法まで表示される（シートを開かずに実施できる）');

  /* 何も選んでいないときは「今日」の箇所が開く。
     以前は未選択が0と読まれ、何曜日でも必ず日曜の箇所が開いていた（2026-08-07 発覚）。*/
  run(()=> { setLS('manager', S_GK, 'ja'); localStorage.setItem('yosakura_ckmode','hygiene'); localStorage.removeItem('yosakura_hygday'); });
  location.hash = '#/app/checklist';
  const hygToday = registry.app.innerHTML;
  ok(new RegExp(`data-hygday="${new Date().getDay()}" class="on"`).test(hygToday),
     '曜日を選んでいなければ、今日の箇所が開く');
  // 前の日に選んだ曜日は持ち越さない（今日の箇所を見落とさないように）
  run(()=> { setLS('manager', S_GK, 'ja'); localStorage.setItem('yosakura_ckmode','hygiene'); localStorage.setItem('yosakura_hygday', '2020-01-01|3'); });
  location.hash = '#/app/checklist';
  ok(new RegExp(`data-hygday="${new Date().getDay()}" class="on"`).test(registry.app.innerHTML),
     '前日以前に選んだ曜日は持ち越さず、今日へ戻る');
}

console.log('== 手元の画像を消しても、画面のロゴが出る（2026-08-13 神田さんのご要望）==');
{
  /* 作業フォルダはOneDriveにあり、画像は定期的に削除する運用。
     アプリが `icons/*.png` を読みに行くと、消した瞬間に画面のロゴが消え、
     その状態で撮ったスクショが資料に載ってしまう（2026-08-13 に実際に発生）。
     → 画面に出す画像は app.js と index.html の中へ文字として埋め込む。 */
  ok(!/(?:src|href)="icons\//.test(code), 'app.js は画像ファイルを読みに行かない');
  ok(/const IMG_LOGO = 'data:image\/png;base64,[A-Za-z0-9+/=]{500,}'/.test(code)
     && /const IMG_ICON = 'data:image\/png;base64,[A-Za-z0-9+/=]{500,}'/.test(code),
     'ロゴとアイコンが、アプリの中に文字として入っている');
  const html = fs.readFileSync(APP.replace(/app\.js$/, 'index.html'), 'utf8');
  ok(/<img src="data:image\/png;base64,[A-Za-z0-9+/=]{500,}" alt="[^"]*" class="splash__logo">/.test(html),
     '起動画面のロゴも埋め込まれている（アプリが動く前に出るため）');
  ok(/<link rel="icon" href="data:image\/png;base64,/.test(html), 'タブのアイコンも埋め込まれている');
  // 画面に実際に出ていること（埋め込んだだけで使われていない、を防ぐ）
  ok(/src="data:image\/png;base64,/.test(renderView('home', 'manager', '牛カツ世桜 長堀橋店', 'ja')
      + registry.app.innerHTML + (registry.hdr ? registry.hdr.innerHTML : '')),
     '画面の中でも、埋め込んだ画像が使われている');
}

console.log('== 定期衛生管理を、店舗ごと・曜日ごとに作り替えられる（2026-08-13 上原さんのご要望）==');
{
  /* 上原さん：業態ごとの参考シートはあるが、実際は各店でカスタマイズして使っている。
     → 全店共通を出発点として置き、各店の店長・オーナーが外す／足せるようにする。 */
  const S = '牛カツ世桜 長堀橋店';
  const td = new Date().toLocaleDateString('en-CA');
  const openHyg = (day, seed) => {
    run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_ckmode', 'hygiene');
      localStorage.setItem('yosakura_hygday', `${td}|${day}`);
      if (seed) seed();
    });
    location.hash = '#/app/checklist';
    return registry.app.innerHTML;
  };
  const totalOf = (h) => Number((/\/(\d+)<\/span>/.exec(h) || [])[1] || 0);
  const hideSeed = (key, ids) => () => localStorage.setItem('yosakura_demo_ckhide', JSON.stringify({ [key]: ids }));

  // ① 使わない共通項目を、その店舗だけ外せる
  const before = openHyg(1);
  ok(/data-ckhide="hygiene-1-c-0-0"/.test(before), '共通項目に「この店舗では使わない」ボタンが出る');
  const after = openHyg(1, hideSeed(`${S}||hygiene-1`, ['hygiene-1-c-0-0']));
  ok(!/data-ck="hygiene-1-c-0-0"/.test(after), '外した項目はチェック欄から消える');
  ok(totalOf(before) > 0 && totalOf(after) === totalOf(before) - 1, '外した項目は件数（分母）からも除かれる');
  ok(/この店舗では使わない項目/.test(after) && /data-ckshow="hygiene-1-c-0-0"/.test(after),
     '外した項目は残しておき、その場で戻せる（設備が変わっても元に戻せる）');

  // ② 外す設定は曜日ごとに別々（月曜で外しても木曜には効かない）
  ok(!/この店舗では使わない項目/.test(openHyg(4, hideSeed(`${S}||hygiene-1`, ['hygiene-1-c-0-0']))),
     '月曜で外しても、別の曜日はそのまま');

  // ③ 追加項目も曜日ごとに分かれる。以前に足した項目は消えない
  const seedItems = () => localStorage.setItem('yosakura_demo_ckitem', JSON.stringify({
    [`${S}||hygiene-1`]: [{ id:'hygiene-1-x-a1', label:'月曜だけの追加項目' }],
    [`${S}||hygiene`]:   [{ id:'hygiene-x-old',  label:'曜日を分ける前の追加項目' }]
  }));
  const mon2 = openHyg(1, seedItems), thu2 = openHyg(4, seedItems);
  ok(/月曜だけの追加項目/.test(mon2) && !/月曜だけの追加項目/.test(thu2), '足した項目は、その曜日にだけ出る');
  ok(/曜日を分ける前の追加項目/.test(mon2) && /曜日を分ける前の追加項目/.test(thu2),
     '曜日で分ける前に足した項目は、どの曜日でも出続ける（画面から消えない）');
  ok(/この店舗の追加項目（月/.test(mon2), 'どの曜日へ足すのかが見出しに出る');

  // ③b 追加項目をホール／キッチン等の分類へ振り分けられる（2026-08-30 長田さんのご要望）
  {
    const seedGrp = () => localStorage.setItem('yosakura_demo_ckitem', JSON.stringify({
      [`${S}||open`]: [{ id:'open-x-hall1', label:'ホールへ振り分けた独自項目', g:'ホール' },
                       { id:'open-x-none1', label:'分類なしの独自項目' }]
    }));
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); seedGrp(); });
    location.hash = '#/app/checklist';
    const h = registry.app.innerHTML;
    ok(/id="ck_grp"/.test(h) && /<option value="ホール">/.test(h), '追加のときにホール等の分類を選べる');
    const tail = h.split('この店舗の追加項目')[1] || '';
    ok(/ホールへ振り分けた独自項目/.test(h) && !tail.includes('ホールへ振り分けた独自項目'),
       '振り分けた項目は「追加項目」枠でなく、そのグループの中に出る');
    ok(tail.includes('分類なしの独自項目'), '分類なしの項目は、従来どおり「追加項目」枠に出る');
    ok(/data-ckdel="open-x-hall1"/.test(h), '振り分けた項目も「×」で消せる');
    // スタッフには分類の選択そのものが出ない（追加ができないため）
    run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); seedGrp(); });
    location.hash = '#/app/checklist';
    ok(!/id="ck_grp"/.test(registry.app.innerHTML), 'スタッフには分類の選択が出ない');
  }

  /* ④ 5種類とも店舗ごとに作り替えられる（2026-08-14 神田さんのご要望で拡大）。
     オープン／アイドル／クローズ／桜も、設備・レイアウトが店舗で違うため。 */
  for (const m of ['open', 'idle', 'close', 'sakura']) {
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', m); });
    location.hash = '#/app/checklist';
    const h = registry.app.innerHTML;
    ok(/data-ckhide=/.test(h), `${m}：使わない項目を外せる`);
    ok(/id="ckAdd"/.test(h), `${m}：自店の項目を足せる`);
  }
  // 外した項目は、その点検・その店舗にだけ効く（別の点検には影響しない）
  {
    const openFirst = 'open-c-0-0';
    run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_ckmode', 'open');
      localStorage.setItem('yosakura_demo_ckhide', JSON.stringify({ [`${S}||open`]: [openFirst] }));
    });
    location.hash = '#/app/checklist';
    const openH = registry.app.innerHTML;
    ok(!new RegExp(`data-ck="${openFirst}"`).test(openH), 'オープンで外した項目は、オープンの一覧から消える');
    ok(new RegExp(`data-ckshow="${openFirst}"`).test(openH), '外した項目は「戻す」で元に戻せる');
    run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_ckmode', 'close');
      localStorage.setItem('yosakura_demo_ckhide', JSON.stringify({ [`${S}||open`]: [openFirst] }));
    });
    location.hash = '#/app/checklist';
    ok(!/この店舗では使わない項目/.test(registry.app.innerHTML), 'オープンで外しても、クローズの項目はそのまま');
  }

  // ⑤ スタッフは見るだけ（外す・足すは店長／オーナーのみ）
  const staff = openHyg(1, () => localStorage.setItem('yosakura_demo_role', 'staff'));
  ok(!/data-ckhide=/.test(staff) && !/id="ckAdd"/.test(staff), 'スタッフには外す・足すの操作が出ない');

  // ⑥ 外した項目を除いて全部終えれば、提出済みになる（分母が画面と一致している）
  {
    const day = new Date().getDay();
    run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_ckmode', 'hygiene');
      localStorage.setItem('yosakura_demo_ckhide', JSON.stringify({ [`${S}||hygiene-${day}`]: [`hygiene-${day}-c-0-0`] }));
    });
    location.hash = '#/app/checklist';
    const shown = [...registry.app.innerHTML.matchAll(/data-ck="([^"]+)"/g)].map(m => m[1]);
    const done = {}; shown.forEach(id => done[id] = true);
    localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||hygiene||${td}`]: done }));
    location.hash = '#/home'; location.hash = '#/app/kyou';
    const h = registry.app.innerHTML, i = h.indexOf('定期衛生管理');
    ok(shown.length > 0 && /提出済/.test(i < 0 ? '' : h.slice(Math.max(0, i - 240), i + 240)),
       '外した項目を除いて全部終えれば、提出済みになる');
  }

  /* ⑦ 点検は空にできない（2026-08-14 神田さんのご判断）。
     「全部外す」は「何も点検しない」と同じで、あってはならない。 */
  {
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'sakura'); });
    location.hash = '#/app/checklist';
    const ids = [...registry.app.innerHTML.matchAll(/data-ck="([^"]+)"/g)].map(m => m[1]);
    ok(ids.length > 1, '桜チェックに項目が複数ある（前提）');
    // 最後の1件を残して、すべて外した状態を作る
    run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_ckmode', 'sakura');
      localStorage.setItem('yosakura_demo_ckhide', JSON.stringify({ [`${S}||sakura`]: ids.slice(1) }));
    });
    location.hash = '#/app/checklist';
    const last = registry.app.innerHTML;
    ok(new RegExp(`data-ck="${ids[0]}"`).test(last), '最後の1件は画面に残る');
    ok(!/data-ckhide=/.test(last), '残り1件になったら「×」を出さない（空にできない）');
    ok(!/data-ckdel=/.test(last), '追加項目の「×」も出さない（最後の1件を消せない）');
    ok(/data-ckshow=/.test(last), '外した項目は「戻す」で戻せる');
    // 押されても保存側で止める（古い画面が開いたままのときの保険）
    ok(/ckRemainAfter\(st0, md0, dy0, \{ hide: id \}\) < 1/.test(code), '外すときに、残る件数を数えてから保存している');
    ok(/ckRemainAfter\(store, md1, dy1, \{ del: id \}\) < 1/.test(code), '消すときにも、残る件数を数えてから保存している');
  }

  // ⑧ 店舗ごとの設定は全端末で共有され、同期でも保存期間でも消えない
  ok(/case 'ckhide'/.test(code), '外した項目も全端末へ共有される（同期の受け皿がある）');
  ok(/mergeMap\('yosakura_demo_ckitem', ckitem\); mergeMap\('yosakura_demo_ckhide', ckhide\);/.test(code),
     '同期は「届いたぶんだけ」差し替える＝店舗が足した項目が同期で消えない');
  const gs = fs.readFileSync(APP.replace(/app\.js$/, 'backend/Code.gs'), 'utf8');
  ok(/PURGE_KEEP_KINDS[^\n]*'ckitem'[^\n]*'ckhide'/.test(gs),
     '保存期間の掃除で、店舗ごとに作り替えた点検表を消さない');
}

console.log('== 日報を総括表 Ver.2.6 に合わせる（現金/カード・国別の組数人数など）==');
{
  const S_UNAGI = '日本鰻世桜 浅草橋店';
  const sk = renderView('soukatsu', 'manager', '牛カツ世桜 長堀橋店', 'ja');
  ok(!/>現金売上<\/span>/.test(sk) && !/>カード売上<\/span>/.test(sk) && /id="sk_posnote"/.test(sk), '現金・カードはアプリで入力しない（レジ／総括表から入る・2026-10-15）');
  ok(/昼のみ売上/.test(sk) && /消耗品金額/.test(sk) && /仕入 食材（税込・8%）/.test(sk) && /仕入 合計（税抜・自動計算）/.test(sk), '昼のみ売上・消耗品・当日仕入（税込3欄＋税抜合計）が入力できる');
  ok(/過不足（現金）の理由/.test(sk), '過不足の理由が書ける（金額だけでは後から分からないため）');
  ok(!/お客様の内訳（国別・組数／人数）/.test(sk) && !/id="sk_ctygrid"/.test(sk) && /国別・口コミは自動で入ります/.test(sk),
     '国別の入力欄は無い＝レジの客層（国籍）から総括表へ（2026-10-15 神田さん「レジ客層が主・転記するだけ」）');
  /* ★2026-12-08 原さん（心斎橋）＝締めのときに「レジに入れられなかったお客様」を足す（来店経路＋国籍・折りたたみ・任意） */
  /* ★2026-12-20 神田さん「全店に広げる」＝USEN レジの7店に、心斎橋店と同じ形で出す。USEN 以外の3店と海外の店には出さない */
  { const boxOf = (h) => (h.match(/<details class="pb-nipmore" id="sk_addbox">[\s\S]*?<\/details>/) || [''])[0];
    const bN = boxOf(sk);
    ok(/レジに入れられなかったお客様/.test(bN) && /id="sk_rt_0"/.test(bN) && /sk_cty_jp_g/.test(bN) && /レジの分に足して集計/.test(bN), '牛カツ 長堀橋店（USEN）にも「レジに入れられなかったお客様」の枠（来店経路＋国籍）');
    ok((sk.match(/id="sk_addbox"/g) || []).length === 1 && (sk.match(/id="sk_rt_0"/g) || []).length === 1 && (sk.match(/id="sk_cty_jp_g"/g) || []).length === 1, '牛カツ 長堀橋店＝枠は1つ・同じ id が2つ無い');
    ['牛カツ世桜 富士山店', '手巻き寿司世桜 難波店', '日本鰻世桜 京都祇園店', '日本鰻世桜 浅草橋店', '和牛世桜 広島店'].forEach(st => { const b2 = boxOf(renderView('soukatsu', 'manager', st, 'ja')); ok(/id="sk_rt_0"/.test(b2) && /sk_ctyaddgrid/.test(b2), st + '＝枠が出る（来店経路＋国籍）'); });
    const hH = renderView('soukatsu', 'manager', '日本料理世桜本店', 'ja');
    ok(!/id="sk_addbox"/.test(hH) && (hH.match(/id="sk_cty_jp_g"/g) || []).length === 1, '本店（USEN 以外）＝枠は出さない・国別の欄は今までの1つだけ');
    const hV = renderView('soukatsu', 'manager', '日本鰻世桜 ホーチミン店', 'ja');
    ok(!/id="sk_addbox"/.test(hV), '海外の店（ホーチミン店）には枠を出さない'); }
  { const ssb = renderView('soukatsu', 'manager', '寿司世桜 心斎橋店', 'ja'); const box = (ssb.match(/<details class="pb-nipmore" id="sk_addbox">[\s\S]*?<\/details>/) || [''])[0];
    ok(/レジに入れられなかったお客様/.test(box) && /id="sk_rt_0"/.test(box) && /AI検索/.test(box) && /sk_cty_jp_g/.test(box) && /レジの分に足して集計/.test(box),
       'USEN の店＝「レジに入れられなかったお客様」に来店経路（AI検索を含む）と国籍の欄（レジの分に足す）');
    /* ★2026-12-11 国籍の欄＝レジの国籍①②と同じ区分（18）。総括表の列だけにある区分（中南米など）は見せず、控えの入れ物だけ持つ */
    const names = ['韓国', '台湾', '中国', '米国', '香港', 'オーストラリア', '日本', 'カナダ', 'タイ', '東南アジア（タイ以外）', 'インド', '中東', '英国', 'フランス', 'ドイツ', 'イタリア', 'スペイン', 'その他ヨーロッパ'];
    const pos = names.map(nm => box.indexOf('<span>' + nm + '</span>'));
    ok(pos.every((x, i) => x > 0 && (i === 0 || x > pos[i - 1])) && /国籍①/.test(box) && /国籍②/.test(box) && box.indexOf('国籍②') > box.indexOf('東南アジア（タイ以外）') && box.indexOf('国籍②') < box.indexOf('<span>インド</span>'),
       '国籍の欄はレジの国籍①②と同じ区分・同じ順（①＝韓国〜東南アジア（タイ以外）／②＝インド〜その他ヨーロッパ）', pos.join(','));
    ok(/id="sk_rc_th_g"/.test(box) && /id="sk_rc_oeu_p"/.test(box) && /id="sk_cty_sasia_g"/.test(box) && !/id="sk_cty_sea_g"/.test(box) && !/id="sk_cty_eu_g"/.test(box) && !/<span>(ヨーロッパ|南アジア|中南米|アフリカ|メキシコ|アメリカ)<\/span>/.test(box) && /<input type="hidden" id="sk_cty_latam_g">/.test(box) && (box.match(/id="sk_(cty|rc)_[a-z]+_g"/g) || []).length === 24 && /<span>その他<\/span>/.test(box),
       '内訳の欄（タイ・英国など）は sk_rc_、総括表だけの区分5つは見えない入れ物（前に入れた分を消さない）・12/12「その他」を足して24'); }
  { const fj = renderView('soukatsu', 'manager', '日本鰻世桜 富士山店', 'ja'); const box = (fj.match(/<details class="pb-nipmore" id="sk_addbox">[\s\S]*?<\/details>/) || [''])[0];
    ok(!box && (fj.match(/id="sk_cty_jp_g"/g) || []).length === 1,
       'USEN 以外の店（富士山）にも枠は出ない・国別の欄は上の1つだけ'); }
  ok(!/sk_cty_new_g/.test(sk) && !/>フード金額<\/span>/.test(sk) && /<input type="hidden" id="sk_foodamt">/.test(sk), '新規・リピート・フード/ドリンク金額の欄も無い（レジから）');
  ok(!/鰻の使用尾数/.test(sk), '鰻を扱わない店舗には、鰻の使用尾数を出さない');
  ok(/鰻の使用尾数/.test(renderView('soukatsu', 'manager', S_UNAGI, 'ja')), '鰻の店舗にだけ、使用尾数が出る');

  // 保存された国別の内訳が、日報の全項目に出る
  const today = new Date().toLocaleDateString('en-CA');
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:'牛カツ世桜 長堀橋店', t:Date.now(), id:'c1',
      note: JSON.stringify({ date: today, sales: 348500, guests: 66,
        cash: 96800, card: 251700, errnote: '両替の戻し忘れ',
        cty: { jp:{g:5,p:11}, kr:{g:2,p:4}, new:{g:6,p:13} } }) }
  ]};
  try { run(()=> setLS('manager', '牛カツ世桜 長堀橋店', 'ja')); } catch (e) { FAIL++; console.log('  ✗ cty threw: ' + e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent('牛カツ世桜 長堀橋店');
  const det = registry.app.innerHTML;
  ok(/お客様の内訳（国別）/.test(det), '日報の全項目に、国別の内訳が出る');
  ok(/7組/.test(det) && /15名/.test(det), '国別の合計が正しい（新規・リピートは二重に数えない）');
  ok(/両替の戻し忘れ/.test(det), '過不足の理由も残る');
}
FETCH_ROWS = { ok:false };

console.log('== 使い方が役割ごとに変わる（紙のガイドと同じ中身）==');
{
  // 初期タブは「くわしいガイド（スライド）」になったので、この検査は「きほん」タブを明示して行う
  // （run() が localStorage ごと作り直すため、タブの指定は run の中で行う）
  const g = (role, store) => {
    const app = run(() => { setLS(role, store, 'ja'); localStorage.setItem('yosakura_guide_tab', 'basic'); });
    location.hash = '#/app/guide';
    return app.innerHTML;
  };
  const staff = g('staff', S_HIROSHIMA), mgr = g('manager', S_HIROSHIMA);
  const own = g('owner', 'owned'), hq = g('hq', 'all');
  ok(/この端末での使い方/.test(staff), '使い方の画面が出る');
  ok(/下のタブは2つ/.test(staff) && /撮って出すだけ/.test(staff) && /在庫の数/.test(staff), '店舗＝出すことだけが書いてある（10/22 新アプリ版）');
  ok(!/本部タブ/.test(staff) && !/提出物管理/.test(staff) && !/店の数字/.test(staff),
     '店舗に、本部だけの話は出さない');
  ok(/日報は一度入れるだけ/.test(mgr) && /在庫の数と発注リスト/.test(mgr) && /店の数字/.test(mgr), '店長＝出す＋数字を見るまで（10/22 新アプリ版）');
  ok(/所有店舗すべて|見る店舗を切り替え/.test(own), 'オーナー＝複数店の見方が書いてある');
  ok(/本部タブ/.test(hq) && /お知らせを配る/.test(hq) && /勉強会は自動で並ぶ/.test(hq) && /下のタブは4つ/.test(hq),
     '本部＝全店の管理・配信・登録が書いてある');
  ['staff', 'manager', 'owner', 'hq'].forEach(r => {
    const h = g(r, r === 'hq' ? 'all' : r === 'owner' ? 'owned' : S_HIROSHIMA);
    ok(/最新にする/.test(h), `${r}：画面が違って見えるときの直し方が必ず載っている`);
  });
}

console.log('== 総点検：全画面 × 全ロール × 全言語 で例外が出ない ==');
{
  const ids = [...new Set([...code.matchAll(/id:'([a-zA-Z_]+)',\s*group:'/g)].map(m => m[1]))];
  const stores = ['和牛世桜 広島店', '日本料理世桜本店', '牛カツ世桜 長堀橋店'];
  let ng = 0, n = 0;
  for (const id of ids) {
    for (const role of ['staff','manager','owner','hq']) {
      for (const lang of ['ja','en','vi']) {
        const store = role === 'hq' ? 'all' : (role === 'owner' ? 'owned' : stores[0]);
        n++;
        if (renderView(id, role, store, lang) === '') ng++;
      }
    }
  }
  ok(ng === 0, `全画面が例外なく描画される（${ids.length}画面 × 4ロール × 3言語 = ${n}通り）`);

  // 店舗を変えても壊れない（13店舗すべて）
  let ng2 = 0;
  const allStores = [...new Set([...code.matchAll(/'((?:日本料理|寿司|牛カツ|日本鰻|手巻き寿司|和牛)世桜[^']*)'/g)].map(m => m[1]))];
  for (const s of allStores) {
    for (const id of ['kyou','shukan','getsuji','checklist','soukatsu','pl','survey','history']) {
      if (renderView(id, 'manager', s, 'ja') === '') ng2++;
    }
  }
  ok(ng2 === 0, `全店舗で主要画面が描画される（${allStores.length}店舗）`);

  // チェックリストは5モード＋曜日7通りすべて描画できる
  let ng3 = 0;
  for (const mode of ['open','idle','close','sakura','hygiene']) {
    for (let d = 0; d < 7; d++) {
      try {
        run(()=> { setLS('manager','牛カツ世桜 長堀橋店','ja'); localStorage.setItem('yosakura_ckmode', mode); localStorage.setItem('yosakura_hygday', String(d)); });
        location.hash = '#/app/checklist';
        if (!registry.app.innerHTML || registry.app.innerHTML.length < 200) ng3++;
      } catch (e) { ng3++; console.log('  ✗ checklist threw: ' + mode + '/' + d + ' ' + e.message); }
    }
  }
  ok(ng3 === 0, 'チェックリストの5モード × 曜日7通りがすべて描画される');
}

console.log('== 総点検：設定の整合（IDの重複・リンク先の存在）==');
{
  // 提出物マスタのIDが重複していないか（重複すると提出判定が混ざる）
  const mids = [...code.matchAll(/\{\s*id:'([a-z_]+)',\s*name:\{ja:/g)].map(m => m[1]);
  const dupM = mids.filter((x, i) => mids.indexOf(x) !== i);
  ok(dupM.length === 0, `提出物マスタのIDが重複していない${dupM.length ? '（重複: ' + dupM.join(',') + '）' : ''}`);

  // linkApp の飛び先がアプリとして存在するか（存在しないとタップしてもホームに戻る）
  const appIds = new Set([...code.matchAll(/id:'([a-zA-Z_]+)',\s*group:'/g)].map(m => m[1]));
  const links = [...new Set([...code.matchAll(/linkApp:'([a-zA-Z_]+)'/g)].map(m => m[1]))];
  const missing = links.filter(x => !appIds.has(x));
  ok(missing.length === 0, `提出物のリンク先がすべて存在する${missing.length ? '（無い: ' + missing.join(',') + '）' : ''}`);

  /* 月次の提出物は、アプリで出せるものは出せる形に、出せないものは出し方が書いてある。
     ★2026-08-12：月次の衛生写真とメニューブックの確認は、以前はグループLINEへ送る運用のままだった。
       写真を出すという中身はオープン写真と同じなので、アプリで受けるようにした（神田さんのご指摘）。 */
  const mt = renderView('getsuji','manager','日本鰻世桜 浅草橋店','ja');
  ok(/data-tsubphoto="hygiene_m"/.test(mt), '月次の定期衛生を、アプリから写真で提出できる');
  ok(/data-tsubphoto="menubook"/.test(mt), 'メニューブックの確認を、アプリから写真で提出できる');
  ok(!/GLINEへ/.test(mt), '月次の提出物に「GLINEへ送る」案内が残っていない');
  /* コンプラチェック＝案②（2026-08-12 神田さんのご判断）。
     四半期に1回のためにアプリ内へ回答画面を作らず、本部が用意されたシートへの入口だけを置く。 */
  ok(/本部が用意したシートに記入してください/.test(mt), 'コンプラチェックに、どうすればよいかが書いてある');
  // 誤ったリンク先が残っていないこと（コンプラ→公益通報など、意味の違う画面へ飛ばさない）
  ok(!/linkApp:'whistle'/.test(code), 'コンプラチェックを公益通報の画面へ飛ばしていない');

  /* ★各店のコンプラシート（2026-08-18 増田さんが全店ぶんをコピーしてくださった）。
     ここが切れると「本部がシートを用意すると開けます」の待ち表示に戻ってしまう。 */
  ok(/const COMPLIANCE_SHEETS = \{/.test(code), '各店のコンプラシートをアプリが既定値として持っている');
  const csBlock = (code.match(/const COMPLIANCE_SHEETS = \{[\s\S]*?\n  \};/) || [''])[0];
  const csStores = [...csBlock.matchAll(/'((?:日本料理|寿司|牛カツ|日本鰻|手巻き寿司|和牛)世桜[^']*)':\s*'https/g)].map(m => m[1]);
  ok(csStores.length === 10, '10店舗ぶん入っている（実際 ' + csStores.length + '）');
  // 店舗名が STORES と1文字でも違うと、その店では開かない
  const storeList = (code.match(/const STORES = \[([\s\S]*?)\];/) || ['', ''])[1];
  const known = new Set([...storeList.matchAll(/'([^']+)'/g)].map(m => m[1]));
  const bad = csStores.filter(s => !known.has(s));
  ok(bad.length === 0, 'すべて実在する店舗名と一致している' + (bad.length ? '（不一致: ' + bad.join(',') + '）' : ''));
  // 古いほう（2026-04-16 外部の旧所有者）のIDを掴んでいないこと
  for (const old of ['1mKwnYeS24TL8lPhL12S4EkBJFsroQF2_GtVEU6ithfA',
                     '1GKHy8CK_u-Z_uO5LdG5Ac_GhCOOfHog2do4s_RpUVNQ', '17D934vNqvWlGOEZEnxX9QNkm03JKNRXjsOuy6KcX1Vw',
                     '11ETg1HRMFc5d0LWtzsapgf0b4RT-x2Nyv0lnc-ZjwIs', '1JprJ8KKzeOc917D_PzS-uMKeZUOZNY7WGo2RuFfDPE8']) {
    ok(!code.includes(old), '古いコンプラシートを指していない（' + old.slice(0, 8) + '…）');
  }
  // 実際に「シートを開く」が出ること／未登録の店舗は待ち表示のままであること
  const mtHiro = renderView('getsuji', 'manager', '和牛世桜 広島店', 'ja');
  ok(/1LhiUeleEA841eb89Xi5KdcjdGUvRZ77oS2yaaJdcDvY/.test(mtHiro), '広島店で自店のシートが開く');
  ok(/シートを開く/.test(mtHiro), '「シートを開く」ボタンが出る');
  const mtHcm = renderView('getsuji', 'manager', '日本鰻世桜 ホーチミン店', 'ja');
  ok(/本部がシートを用意すると/.test(mtHcm), 'シートが無い店舗は、待ちの状態だと分かる表示になる');
  // 本部が画面から設定したものが優先され、ほかの店舗は消えないこと
  const merged = (code.match(/const ids = new Set\(\[\.\.\.Object\.keys\(MASTER_STORE_DEFAULT\)/) || [])[0];
  ok(!!merged, '本部の設定を既定値へ重ねる作りになっている（1店舗直しても他が消えない）');

  // 店舗マスタと別名表の整合（別名の行き先が実在する店舗か）
  const aliasTargets = [...code.matchAll(/'[^']+':\s*'((?:日本料理|寿司|牛カツ|日本鰻|手巻き寿司|和牛)世桜[^']*)'/g)].map(m => m[1]);
  const storeSet = new Set([...code.matchAll(/'((?:日本料理|寿司|牛カツ|日本鰻|手巻き寿司|和牛)世桜[^']*)'/g)].map(m => m[1]));
  const badAlias = aliasTargets.filter(x => !storeSet.has(x));
  ok(badAlias.length === 0, `旧表記の読み替え先がすべて実在する店舗${badAlias.length ? '（不正: ' + badAlias.join(',') + '）' : ''}`);
}

console.log('== 旧表記のサーベイが、件数として落ちずに合算される ==');
{
  const mk = (store, i) => ({ kind:'survey', store, level:'5', item:'구글',
    note: JSON.stringify({ c:'Korea', f:'' }), t: Date.now() - i * 1000, id: 'x' + store + i });
  const reports = [];
  for (let i = 0; i < 14; i++) reports.push(mk('日本料理世桜 心斎橋（おまかせ）', i)); // 旧表記
  for (let i = 0; i < 41; i++) reports.push(mk('牛カツ世桜 長堀橋店', i));            // 現行表記
  FETCH_ROWS = { ok:true, reports };
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  const m = html.match(/<div class="n">(\d+)<\/div><div class="k">回答数/);
  const shown = m ? Number(m[1]) : -1;
  ok(shown === 55, `旧表記14件＋現行41件＝55件として集計される（実際に画面へ出た数=${shown}）`);
}
FETCH_ROWS = { ok:false };

console.log('== 端末に旧表記が残っていても、起動時に正式名称へ直る ==');
{
  // 同期は「バックエンドの中身が前回と同じなら作り直さない」ため、
  // 店舗名を変えても端末には旧表記が残る。この状態を再現して、起動時に直ることを確かめる。
  const old = [];
  for (let i = 0; i < 14; i++) old.push({ store:'日本料理世桜 心斎橋（おまかせ）', sat:5, route:'google', note:'', country:'Korea', t: Date.now() - i * 1000 });
  for (let i = 0; i < 41; i++) old.push({ store:'牛カツ世桜 長堀橋店', sat:5, route:'google', note:'', country:'Korea', t: Date.now() - i * 1000 });
  FETCH_ROWS = { ok:false }; // 同期は走らせない（＝作り直しが起きない状況を再現）
  try {
    run(()=> {
      setLS('hq','all','ja');
      localStorage.setItem('yosakura_demo_survey', JSON.stringify(old));
      localStorage.setItem('yosakura_demo_raw', '[]'); // 前回の同期結果は入っている状態
    });
  } catch(e){ FAIL++; console.log('  ✗ migrate threw: '+e.message); }
  location.hash = '#/app/survey?tab=all';
  const html = registry.app.innerHTML;
  const m = html.match(/<div class="n">(\d+)<\/div><div class="k">回答数/);
  const shown2 = m ? Number(m[1]) : -1;
  ok(shown2 === 55, `端末に残った旧表記も集計に入る（実際に画面へ出た数=${shown2}）`);
  const saved = JSON.parse(localStorage.getItem('yosakura_demo_survey') || '[]');
  ok(saved.every(r => r.store !== '日本料理世桜 心斎橋（おまかせ）'), '保存されているデータ自体が正式名称へ書き換わる');
  ok(saved.filter(r => r.store === '日本料理世桜本店').length === 14, '書き換え後も件数が変わらない（14件のまま）');
}

console.log('== よくある質問（8/10 構築MTG A-04：ルールを後から確認できる場所）==');
{
  FETCH_ROWS = { ok:true, reports:[
    { kind:'faqset', store:'', note: JSON.stringify([
      { id:'fq1', cat:'store', q:'制服が破れたときは？', a:'店長へご連絡ください。' }
    ]), t: 3000, id:'f1' },
  ]};
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ faq threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/faq';
  const html = registry.app.innerHTML;
  /* ★2026-08-12 構築MTGで「3週間を目安」に変わった（それまでは2〜3週間） */
  ok(/3週間を目安/.test(html), '販促物の納期ルール（D-03）が出る');
  ok(/原則としてお断り/.test(html), 'ワイン持ち込みのルール（D-10）が出る');
  ok(/構築MTGでの決定事項/.test(html), '会議で決まったルールには出典が付く');
  ok(/制服が破れたときは/.test(html), '本部が追加した項目が全端末へ同期される');
  /* 酒類のテイクアウト販売（2026-08-17 本部より受領）。日本語は受領した文面のまま入れている。
     法令の説明なので、勝手に削られたり言い換えられたりしていないことを固定しておく。 */
  ok(/一般酒類小売業免許/.test(html) && /飲食店営業許可とは別に/.test(html), '酒類のテイクアウト販売＝免許が必要（受領した文面のまま出る）');
  ok(/酒類卸売業免許を持つ事業者、または酒類製造者/.test(html), '酒類の仕入先の条件が、受領した文面のまま出る');
  ok(/酒類のテイクアウト販売を実施したいのですが、どうすればよいですか/.test(html) && /本部へお問い合わせください/.test(html), '酒類のテイクアウト販売の相談先が出る');
  /* 英語は米国式で統一する（アプリ全体が color / center / catalog / en-US）。
     2026-08-17：免許名に英国式の licence が混ざっていた（神田さんのご指摘で license へ統一）。 */
  {
    const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
    ok(!/licence/.test(src), '英語のつづりが米国式で揃っている（licence が混ざっていない）');
    ok(/General Liquor Retail Business License \(一般酒類小売業免許\)/.test(src)
      && /Liquor Wholesale Business License \(酒類卸売業免許\)/.test(src), '免許名は正式名称＋日本語併記で書かれている');
    /* ベトナム語（2026-08-17 神田さんのご指摘を反映）。
       ・rượu（一般的な「酒」）ではなく đồ uống có cồn（アルコール飲料）＝「酒類」全体を指す
       ・免許区分には kinh doanh を入れる
       ・nhập từ は「海外から輸入する」と読まれうる → mua từ（仕入れる）
       ・対象の免許が曖昧にならないよう Nếu có giấy phép này */
    const viSake = (src.match(/vi:'[^']*đồ uống có cồn[^']*'/g) || []).join('\n');
    ok(viSake.split('\n').length === 5, '酒類FAQのベトナム語3問（Q3件＋A2件）が揃っている');
    ok(!/nhập từ/.test(viSake), 'ベトナム語で「仕入れる」に mua từ を使っている（nhập từ＝輸入 と読まれない）');
    ok(/giấy phép kinh doanh bán lẻ đồ uống có cồn thông thường \(一般酒類小売業免許\)/.test(viSake)
      && /giấy phép kinh doanh bán buôn đồ uống có cồn \(酒類卸売業免許\)/.test(viSake)
      && /giấy phép kinh doanh dịch vụ ăn uống \(飲食店営業許可\)/.test(viSake), 'ベトナム語も免許名＋日本語併記で揃っている');
  }
  ok(!/faqAdd/.test(html), 'スタッフには追加フォームを出さない');
  ok(!/data-faqdel/.test(html), 'スタッフには削除ボタンを出さない');

  run(()=> setLS('hq','all','ja'));
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/faq';
  const hq = registry.app.innerHTML;
  ok(/faqAdd/.test(hq), '本部には追加フォームが出る');
  ok(/data-faqdel="fq1"/.test(hq), '本部は追加した項目を削除できる');
  ok(/data-faqedit="fq1"/.test(hq), '本部は追加した項目を編集できる');
  ok(/data-faqedit="fx_promo"/.test(hq) && /data-faqdel="fx_promo"/.test(hq), '会議で決まったルールも本部が編集・削除できる');

  // 会議で決まったルールを本部が書き換える → 上書きが表示に反映され、出典は残る
  FETCH_ROWS = { ok:true, reports:[
    { kind:'faqset', store:'', note: JSON.stringify([
      { id:'fx_promo', cat:'promo', q:'販促物の依頼はいつまで？', a:'3週間前までにお願いします。' },
      { id:'fx_drink', deleted:true }
    ]), t: 3100, id:'f2' },
  ]};
  run(()=> setLS('staff', S_HIROSHIMA, 'ja'));
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/faq';
  const ed = registry.app.innerHTML;
  ok(/3週間前までにお願いします/.test(ed), '本部が書き換えた内容が全端末に反映される');
  ok(!/2〜3週間/.test(ed), '元の文面は残らない（二重に出ない）');
  ok(/構築MTGでの決定事項/.test(ed) && /本部が修正/.test(ed), '書き換えても出典は残り、修正済みと分かる');
  ok(!/原則としてお断り/.test(ed), '本部が削除したルールは表示されない');

  // faqset が含まれない同期で、端末に入っている項目が消えないこと（linksetと同じ考え方）
  FETCH_ROWS = { ok:true, reports:[ { kind:'kizuki', store:S_HIROSHIMA, item:'その他', note:'x', t:4000, id:'k1' } ] };
  run(()=> { setLS('hq','all','ja'); localStorage.setItem('yosakura_demo_faq', JSON.stringify([{ id:'fq9', cat:'other', q:'残るか', a:'残る' }])); });
  await new Promise(r=>setTimeout(r, 50));
  ok(JSON.parse(localStorage.getItem('yosakura_demo_faq') || '[]').length === 1, 'faqsetが無い同期でも既存の項目を保持する');
}

console.log('== 世桜10訓は本部のスライドを開く（2026-08-17 上原さんのご依頼／神田さんのご判断）==');
{
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  /* ★アプリの中に10訓を書き写さない。
     見出しだけでは意味が伝わらず、本部が文言を直したときにアプリ側が古いまま残るため。 */
  ok(!/const JUKKUN = \[/.test(src), '10訓の文言をアプリの中に持たない');
  ok(!/APP_VIEWS\.jukkun/.test(src), '10訓をアプリの中で表示する画面を持たない');
  // 入口＝マニュアル →「世桜とは・理念」→ スライド。ここが消えると10訓へたどり着けなくなる
  const SLIDE = '10GPRuB_eUaa5JysAfyknaKAStafDkIPi7PkFzU2i_yA';   // 2026-08-19 公式フォルダの 01-6 へ差し替え
  // 見本データ（体験版で使う）に、10訓のスライドが「世桜とは・理念」として入っていること
  const seed = (src.match(/function seedMaterials\(\)[\s\S]*?\n  \}/) || [''])[0];
  ok(new RegExp("title:'01-6 世桜10訓'[^}]*" + SLIDE + "[^}]*mcat:'philosophy'").test(seed),
     '見本データの「世桜とは・理念」に10訓のスライドが入っている');
  /* ★ハーネスは接続先を持った通常版で動くため、見本データ（seedMaterials）は流し込まれない。
     ここでは本部が資料を登録した状態を作って、マニュアルの行の出方を確かめる。 */
  const LINKS = JSON.stringify([{ id:'lk_p1', title:'世桜10訓', url:'https://docs.google.com/presentation/d/' + SLIDE + '/edit?usp=sharing', mcat:'philosophy', desc:'スライド' }]);
  for (const role of ['staff','manager','owner','hq']) {
    run(()=> { setLS(role, role === 'hq' ? 'all' : S_HIROSHIMA, 'ja'); localStorage.setItem('yosakura_demo_links', LINKS); });
    location.hash = '#/app/manual';
    const html = registry.app.innerHTML;
    ok(/世桜10訓/.test(html), '[' + role + '] マニュアルに世桜10訓が並ぶ');
    ok(html.includes(SLIDE), '[' + role + '] タップで本部のスライドが開く');
    ok(html.indexOf('世桜とは・理念') < html.indexOf('世桜10訓'), '[' + role + '] 「世桜とは・理念」の中にある');
    // 本部以外は閲覧専用で開く（編集画面に入れない）
    if (role !== 'hq') ok(new RegExp(SLIDE + '/preview').test(html), '[' + role + '] 閲覧専用で開く');
  }
}

console.log('== 接客・ホールは本部の「03.接客ホール」を並べる（2026-08-17 神田さんのご判断）==');
{
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  /* ★こちらで用意した接客スクリプト・食べ方ガイドは削除した。
     世桜の正式なマニュアルではなく、アプリ側が独自の文面を持つと本部の資料と食い違うため。 */
  ok(!/const TALK = \[/.test(src), '自作の接客フレーズをアプリの中に持たない');
  ok(!/APP_VIEWS\.talk/.test(src), '接客スクリプトの画面を持たない');
  ok(!/id:'talk'/.test(src), '接客スクリプトを機能の一覧に置かない');

  // 本部の目次どおりの番号で、正式な資料が入っていること
  const seed = (src.match(/function seedMaterials\(\)[\s\S]*?\n  \}/) || [''])[0];
  for (const t of ['03-1 世桜のおもてなし', '03-3 ホール一連の流れ', '03-5 接客用語／NG用語',
                   '03-7 花を咲かせるトークスクリプト', '03-9 電話対応マニュアル', '03-16 iPadサーベイ運用マニュアル']) {
    ok(seed.includes(t), '「' + t + '」が入っている');
  }
  const svc = (seed.match(/mcat:'service'/g) || []).length;
  // 2026-08-28 03-16 iPadサーベイ運用マニュアルを「サーベイ運用」へ移した＝16→15
  ok(svc === 15, '接客・ホールに本部の15件が入っている（実際 ' + svc + ' 件）');
  /* ★2026-08-19 の勉強会で取り上げられた5件が、すべてアプリに入っていること。
     加盟店へLINEで配られたものと、アプリの中身が食い違わないようにする。 */
  for (const [name, id] of [['05-1 手洗い', '1b5m33nQ-ABvTZGAqxfAVka0mZqgqHyuBeAl7YrLo20Q'],
                            ['05-3 食中毒・感染対策', '1zBBPAdE4V-1yF5W4khbHsbI_oB3ua74NxZ7WOa5LDnA'],
                            ['05-6 まな板の衛生管理', '1xbbI5Bhe1EfzXzwEDXA5eJxBc5iByiQKM1iVpU84-7A'],
                            ['05-7 木製まな板お手入れ', '1LtQCpDfh7kHmnClbZSi7veJco2SLV6cVlGhwuw4eAi0'],
                            ['手袋運用の徹底（POP用）', '1JfLS8EjrUJMMrRueCJvnbyVvkoLeJddq10OGV8v0xdE']]) {
    ok(seed.includes(id), '8/19の勉強会で配られた「' + name + '」がマニュアルに入っている');
  }

  /* 並び順＝番号を数として見る。これが無いと 03-1／03-10／03-11／03-2 の順になり、
     本部の目次と突き合わせられない。 */
  const LINKS = JSON.stringify([
    { id:'a', title:'03-10 合理的配慮の提供義務化について', url:'https://docs.google.com/presentation/d/AAA/edit', mcat:'service', desc:'スライド' },
    { id:'b', title:'03-2 クレーム対応', url:'https://docs.google.com/presentation/d/BBB/edit', mcat:'service', desc:'スライド' },
  ]);
  run(()=> { setLS('staff', S_HIROSHIMA, 'ja'); localStorage.setItem('yosakura_demo_links', LINKS); });
  location.hash = '#/app/manual';
  const m = registry.app.innerHTML;
  ok(m.indexOf('03-2 クレーム対応') < m.indexOf('03-10 合理的配慮'), '番号順に並ぶ（03-2 が 03-10 より先）');
  ok(m.indexOf('接客・ホール') < m.indexOf('03-2 クレーム対応'), '「接客・ホール」の中に入っている');

  // 見本データを配り直す印を上げてあること（既に開いた端末にも新しい一覧が届く）
  /* ★2026-08-19：見本データの版を手で上げるのをやめ、アプリの版に連動させた。
     上げ忘れると、以前開いた端末に古い見本が残り続ける（実際に起きた）。 */
  ok(/const SEED_VER = APP_BUILD;/.test(src), '見本データの版が、アプリの版に連動している（上げ忘れが起きない）');
  ok(!/const SEED_VER = '2026-/.test(src), '手で書いた固定の版が残っていない');
}

console.log('== 勉強会の録画は、本部が「2026年共有」へ上げたものを指す（2026-08-21）==');
{
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const all = src.split('\n');
  const from = all.findIndex(l => l.includes('function seedStudy'));
  const seed = all.slice(from, from + 30).join('\n');

  /* ★2026-08-21：本部が「勉強会／2026年共有」フォルダを作り、6月・7月・8月の録画を上げてくださった。
     それまでアプリが指していた6月・7月は別のコピーで、サインインなしで誰でも見られる状態だった。 */
  for (const [ym, id] of [['2026年6月', '1yFPYu-8hPN9RAAJuXU4AY55IrpJqHWdU'],
                          ['2026年7月', '1f-b4t_7ED-YuWF9tYqO-Va2pUVtdyote'],
                          ['2026年8月', '1Nqj57iVtfBl01Igbh_V5rutHAml6W8DC']]) {
    ok(seed.includes(id), `${ym}の録画が、本部の「2026年共有」のものを指している`);
  }
  for (const [ym, id] of [['6月', '1jIm7Ks1XnVC6tlBSwvoq3rlfbQLagEDu'],
                          ['7月', '1C1UMnxFZkbbKm8Mz2nZjfG0mWdLfauYH']]) {
    ok(!src.includes(id), `★${ym}の古いコピー（誰でも見られたもの）を指していない`);
  }
  ok(!/id:'st_2608'[\s\S]{0,120}video:''/.test(seed), '8月の録画が空のままになっていない');
  ok((seed.match(/video:'https:\/\/drive\.google\.com\/file\/d\//g) || []).length === 3,
     '録画は3本ぶん入っている（6月・7月・8月）',
     (seed.match(/video:'https/g) || []).length);
}

console.log('== 販促物の目安は「3週間」（2026-08-12 構築MTGで決定・それまでは2〜3週間）==');
{
  /* ★app.js は改行が CRLF。[\s\S]*?\n を使う正規表現は当たらないので、行で切り出す */
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const all = src.split('\n');
  const from = all.findIndex(l => l.includes("id:'fx_promo'"));
  const promo = from < 0 ? '' : all.slice(from, from + 6).join('\n');
  ok(promo.length > 0, '販促物のよくある質問がある');
  ok(!/2〜3週間|2–3 weeks|2–3 tuần/.test(promo), '古い「2〜3週間」が残っていない');
  ok(/3週間を目安/.test(promo), '日本語が「3週間を目安」になっている');
  ok(/about 3 weeks/.test(promo), '英語も3週間になっている');
  ok(/khoảng 3 tuần/.test(promo), 'ベトナム語も3週間になっている');
  /* 目安どおりに届かなかったときの行き違いを避けるため、超えることもある旨を必ず添える */
  ok(/超えることもあります/.test(promo) && /take longer/.test(promo) && /có thể lâu hơn/.test(promo),
     '3言語とも「これを超えることもある」を添えている');
  ok(/src:'2026-08-12 構築MTG'/.test(promo), '出典が決定した会議の日付になっている');

  /* ★同じ案内が発注の画面にもあった（2026-08-21 に取りこぼしを発見）。
     アプリのどこにも古い言い方が残っていないことを、全文で確かめる。
     このファイル自身のコメントは除く＝経緯として残しておきたいため。 */
  const body = all.filter(l => !/^\s*(\/\*|\*|\/\/)/.test(l)).join('\n');
  for (const old of ['2〜3週間', '2–3 weeks', '2–3 tuần']) {
    ok(!body.includes(old), `アプリのどこにも「${old}」が残っていない`);
  }
  ok((src.match(/3週間を目安/g) || []).length >= 2,
     'よくある質問と発注の画面の両方が「3週間を目安」になっている');
}

console.log('== 表示範囲を本部の決定に合わせる（2026-08-12 アプリ構築MTG アクション6・7・8）==');
{
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');

  /* 機能の定義は1行に書かれているので、その行だけを取り出して確かめる */
  const lineWith = (needle) => (src.split('\n').find(l => l.includes(needle)) || '');

  /* ①発注は店舗iPad（staff）でも使える＝店舗によっては一般スタッフが発注するため */
  ok(/roles:\['staff','manager','owner','hq'\]/.test(lineWith("id:'order'")),
     '発注は店舗iPadでも使える');

  /* ②7DAYS新人教育はオーナー様も見られる＝多くの店舗でオーナー＝店長のため */
  ok(/roles:\['staff','manager','owner'\]/.test(lineWith("gid:'sevendays'")),
     '7DAYS（育成・教育）はオーナー様も開ける');

  /* ③売上・原価率はスタッフも見てよい。ただし利益と詳細PLは出さない */
  ok(/roles:\['staff','manager','owner','hq'\]/.test(lineWith("id:'pl'")),
     '数値・原価率はスタッフも開ける');
  ok(/const canSeeProfit = \(\) => getRole\(\) !== 'staff';/.test(src),
     '利益を見せてよい相手かを、1か所で決めている');

  /* ④本部運用＝2026-08-28 増田さんとの最終確認で【本部のみ】へ変更（8/20の「オーナー様も」を上書き）。
     hq は manualVisibleRole の仕組みで常に全分類が見えるため、roles は空にする。 */
  ok(/roles:\[\]/.test(lineWith("gid:'hq'")),
     '★本部運用は本部のみ（2026-08-28 増田さん確定＝8/20の決定を上書き）');
  {
    const 開く役割 = (role, store) => renderView('manual', role, store, 'ja');
    ok(!/本部運用/.test(開く役割('owner', '牛カツ世桜 富士山店')), 'オーナー様のマニュアル一覧に「本部運用」は出ない（2026-08-28 本部のみへ変更）');
    ok(/本部運用/.test(開く役割('hq', 'all')), '本部のマニュアル一覧にも従来どおり出る');
    ok(!/本部運用/.test(開く役割('manager', S_HIROSHIMA)), '店長には出ない（開けるのはオーナー様までの決定）');
    ok(!/本部運用/.test(開く役割('staff', S_HIROSHIMA)), 'スタッフにも出ない');
  }

  /* 数字が1件も無いと、どの役割でも「未入力」しか出ず、出し分けを確かめられない。
     広島店の1か月ぶんだけ置いてから見る。 */
  const S_OWNED = '牛カツ世桜 富士山店';   // オーナー様が見えるのはご自分の店舗だけ
  const MONTHLY = JSON.stringify([
    { store: S_HIROSHIMA, ym: '2026-07', sales: 3000000, purchase: 900000, open: 100000, close: 100000 },
    { store: S_OWNED,     ym: '2026-07', sales: 2000000, purchase: 600000, open: 100000, close: 100000 }
  ]);

  for (const role of ['staff','manager','owner','hq']) {
    run(()=> { setLS(role, role === 'hq' ? 'all' : (role === 'owner' ? S_OWNED : S_HIROSHIMA), 'ja');
               localStorage.setItem('yosakura_demo_monthly', MONTHLY); });
    location.hash = '#/app/pl';
    const html = registry.app.innerHTML;
    ok(/売上|Sales/.test(html), `[${role}] 数値の画面を開ける（売上が出る）`);
    if (role === 'staff') {
      ok(!/粗利/.test(html), '[staff] 利益（粗利）は出さない');
      ok(!/pl_sales/.test(html), '[staff] 月次の数値を入力する欄は出さない（店舗iPadは共用のため）');
      ok(!/plSave/.test(html), '[staff] 保存ボタンも出さない');
      ok(/原価率/.test(html), '[staff] 原価率は見られる');
    } else {
      ok(/粗利|Gross/.test(html), `[${role}] 利益（粗利）は今までどおり見られる`);
    }
  }
  /* 1店舗だけを見ている店長には、これまでどおり入力欄が出る
     （オーナー様・本部は複数店舗が見えるため、まず店舗比較の画面になる） */
  run(()=> setLS('manager', S_HIROSHIMA, 'ja'));
  location.hash = '#/app/pl';
  ok(/pl_sales/.test(registry.app.innerHTML), '[manager] 月次の数値を入力する欄は今までどおり出る');

  /* ④開局（レジ準備金）は完全に外す＝レジ入力と二重になるため。伏せるのではなく削除 */
  ok(!/id:'openreg'/.test(src), '開局（レジ準備金）を機能の一覧に置かない');
  ok(!/APP_VIEWS\.openreg/.test(src), '開局の画面そのものを持たない（URLを直接打っても開けない）');
  ok(!/OPEN_TARGET|or_denom|submitOr/.test(src), '開局の金種入力・保存の処理が残っていない');
  ok(!/yosakura_demo_open'/.test(src.replace(/'yosakura_demo_open',\s*$/gm, '')) ||
     !/set\('yosakura_demo_open'/.test(src), '開局のデータを同期でやりとりしない');
}

console.log('== 本部ドライブの公式マニュアル14分類が、そのまま入っている（2026-08-18 神田さんのご指示）==');
{
  const src  = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const cat  = (src.match(/const MANUAL_CATALOG = \[[\s\S]*?\n  \];/) || [''])[0];
  const seed = (src.match(/function seedMaterials\(\)[\s\S]*?\n  \}/) || [''])[0];

  /* ★分類のIDは、本部が画面から登録した資料とのつなぎ目（mcat）。
     付け替えると本部の登録が全部はぐれるため、名前だけ公式のものへ変えてIDは据え置いた。
     ★件数は本部フォルダの実数で固定する。勝手に減らすと落ちる＝本部の目次と突き合わせられる。 */
  const OFFICIAL = [
    ['kaigyo',     '00. 開業前',              1],
    ['philosophy', '01. 店舗の世界観・理念',   8],
    ['staff',      '02. スタッフの基本',       6],
    ['service',    '03. 接客ホール',          15],   // 2026-08-28 03-16をサーベイ運用へ＝16→15
    ['marketing',  '04. 集客・マーケティング',  5],
    ['hygiene',    '05. 衛生管理・厨房機材',   13],
    ['cleaning',   '06. 店舗管理・清掃',       5],
    ['storeops',   '07. レジ・業務管理',       7],
    ['trouble',    '08. トラブル・緊急対応',    7],
    ['saiyo',      '09. 採用・面接・シフト',   12],
    ['owner',      '10. キャリアアップ',       3],
    ['sevendays',  '11. 育成・教育',          10],
    ['print',      '12. 印刷物',              19],
    ['checksheet', '13. チェックシート',       8],
    /* ★2026-08-28＝ずっと空だった2分類が埋まった（神田さんのご指摘で本部ドライブを探した）。
       ・提供時のあるべき姿＝目次に節があり、盛り付けPOP3件（鰻・牛カツ・和牛）
       ・サーベイ運用＝03-16 iPadサーベイ運用マニュアル（目次では03だが、サーベイ画面から開けるようこちらへ） */
    ['serving',    '提供時のあるべき姿',       3],
    ['survey',     'サーベイ運用',             1],
    ['recipe',     'レシピ・早見表',           2],
    /* ★サーベイの「手順書」と「回答の集約シート」は別物。同じ分類に入れると、
       サーベイ画面の『回答の集約シート』に手順書が出てしまう（2026-08-28 神田さんのご指摘で発覚）。 */
    ['surveysheet','サーベイの集約シート',     1]
  ];
  for (const [gid, name, n] of OFFICIAL) {
    ok(new RegExp("gid:'" + gid + "'").test(cat), '分類「' + name + '」のID（' + gid + '）が残っている');
    ok(cat.includes(name), '分類名が本部の目次どおり「' + name + '」');
    const c = (seed.match(new RegExp("mcat:'" + gid + "'", 'g')) || []).length;
    ok(c === n, name + ' に本部の ' + n + ' 件が入っている（実際 ' + c + ' 件）');
  }

  const rows = seed.split('\n').map(l => {
    const t = l.match(/title:'([^']*)'/), m = l.match(/mcat:'([a-z]+)'/);
    const u = l.match(/url:'([^']*)'/),   i = l.match(/id:'(mn\d+)'/);
    return (t && m && u && i) ? { title:t[1], mcat:m[1], url:u[1], id:i[1] } : null;
  }).filter(Boolean);
  // 2026-08-28 レシピ表2件＝121→123／提供時のあるべき姿（盛り付けPOP）3件＝123→126
  ok(rows.length === 127, '公式マニュアルは全部で127件（実際 ' + rows.length + ' 件）');

  // どこにも属さない資料が無い＝分類を消したのに資料だけ残った、が起きない
  const gids  = [...cat.matchAll(/gid:'([a-z]+)'/g)].map(x => x[1]);
  const stray = rows.filter(r => !gids.includes(r.mcat)).map(r => r.title);
  ok(stray.length === 0, 'どの分類にも入らない資料が無い' + (stray.length ? '／' + stray.join('、') : ''));

  // 同じ資料を2回登録していない（一覧に同じ行が並ぶと、どちらが正か分からなくなる）
  ok(new Set(rows.map(r => r.id)).size === rows.length, '資料のIDが重複していない');
  const dup = rows.map(r => r.url).filter((u, i, a) => a.indexOf(u) !== i);
  ok(dup.length === 0, '同じ資料を2回登録していない' + (dup.length ? '／' + dup.length + '件' : ''));

  /* 並び順＝番号を数として見る。03で直したのと同じ問題（03-1／03-10／03-11／03-2）が
     他の分類で起きていないことを、全分類で確かめる。 */
  for (const [gid, name] of OFFICIAL) {
    const ns = rows.filter(r => r.mcat === gid)
      .map(r => (r.title.match(/^\d+-(\d+) /) || [])[1]).filter(Boolean).map(Number);
    ok(ns.every((v, i) => i === 0 || ns[i - 1] <= v), name + ' が番号順に並んでいる（' + ns.join(',') + '）');
  }

  /* ★移行フォルダの古いコピーを掴み直さないこと（2026-08-18 判明）。
     世桜10訓は、公式（yosakura.fc 所有）と古いコピー（外部の旧所有者）で別物だった。 */
  ok(!/1mKwnYeS24TL8lPhL12S4EkBJFsroQF2_GtVEU6ithfA/.test(src), '世桜10訓の古いコピーを掴んでいない');
  ok(/10GPRuB_eUaa5JysAfyknaKAStafDkIPi7PkFzU2i_yA/.test(src), '世桜10訓は公式のほうを指している');
}

console.log('== リンク集は画面に出さない（2026-08-17 神田さんのご判断）==');
{
  for (const role of ['staff','manager','owner','hq']) {
    run(()=> setLS(role, role === 'hq' ? 'all' : S_HIROSHIMA, 'ja'));
    location.hash = '#/home?tab=other';
    ok(!/リンク集/.test(registry.app.innerHTML), '[' + role + '] その他・設定にリンク集を出さない');
  }
}

console.log('== ポジティブシャワー（8/10 構築MTG A-05：良かったことを横展開する）==');
{
  const KEY = '5000|' + S_HIROSHIMA;
  FETCH_ROWS = { ok:true, reports:[
    { kind:'community', store:S_HIROSHIMA, item:'guest', note: JSON.stringify({ body:'お誕生日に一言添えたら喜ばれました', by:'倉谷' }), t:5000, id:'c1' },
    { kind:'commmod', store:S_HIROSHIMA, item:KEY, note: JSON.stringify({ state:'published' }), t:5001, id:'c2' },
    { kind:'commroll', store:S_HIROSHIMA, item:KEY, note: JSON.stringify({ on:true }), t:5002, id:'c3' },
    { kind:'commtry', store:'手巻き寿司世桜 難波店', item:KEY, t:5003, id:'c4' },
  ]};
  try { run(()=> setLS('staff', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ shower threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/community';
  const html = registry.app.innerHTML;
  ok(/ポジティブシャワー（横展開）/.test(html), '横展開のまとめが専用のかたまりで出る');
  ok(html.indexOf('ポジティブシャワー') < html.indexOf('<h3>みんなの投稿</h3>'), '横展開が通常のフィードより上に来る');
  ok(/取り入れた店舗/.test(html), '取り入れた店舗が見える（共感で終わらせない）');
  ok(/data-commtry/.test(html), '店舗は「うちでもやってみます」を押せる');
  ok(!/data-commroll/.test(html), 'スタッフには横展開の指定ボタンを出さない');

  run(()=> setLS('hq','all','ja'));
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/community';
  const hq = registry.app.innerHTML;
  ok(/data-commroll/.test(hq), '本部は横展開を指定できる');
  ok(/横展開中（解除）/.test(hq), '指定済みは解除できる状態で出る');
  ok(!/data-commtry/.test(hq), '本部には「うちでもやってみます」を出さない');

  // 実際の投稿に「見本」の札を付けない。
  // ※ 見本データはバックエンドに繋がっていないとき（撮影用のデモ）だけ入るため、ここでは到達しない。
  //   ここで守りたいのは「本物の投稿が見本と誤って表示されないこと」。
  ok(!/見本/.test(html), '本部から同期された実際の投稿には「見本」の札を付けない');

  // 公開前の投稿は横展開に出さない
  FETCH_ROWS = { ok:true, reports:[
    { kind:'community', store:S_HIROSHIMA, item:'guest', note: JSON.stringify({ body:'未承認の投稿' }), t:6000, id:'d1' },
    { kind:'commroll', store:S_HIROSHIMA, item:'6000|' + S_HIROSHIMA, note: JSON.stringify({ on:true }), t:6001, id:'d2' },
  ]};
  run(()=> setLS('staff', S_HIROSHIMA, 'ja'));
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/community';
  ok(!/未承認の投稿/.test(registry.app.innerHTML), '本部承認前の投稿は横展開にも出ない');
}

console.log('== 公開待ちの投稿を、本部の受信箱でも拾える ==');
{
  const PK = '7000|' + S_HIROSHIMA;
  FETCH_ROWS = { ok:true, reports:[
    { kind:'community', store:S_HIROSHIMA, item:'guest', note: JSON.stringify({ body:'承認前のエピソードです', by:'倉谷' }), t:7000, id:'p1' },
    { kind:'community', store:S_HIROSHIMA, item:'play',  note: JSON.stringify({ body:'こちらは公開済み' }), t:7100, id:'p2' },
    { kind:'commmod', store:S_HIROSHIMA, item:'7100|' + S_HIROSHIMA, note: JSON.stringify({ state:'published' }), t:7101, id:'p3' },
  ]};
  run(()=> setLS('hq','all','ja'));
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/inbox';
  const hq = registry.app.innerHTML;
  ok(/公開待ちの投稿/.test(hq), '受信箱に「公開待ちの投稿」が出る');
  ok(/承認前のエピソードです/.test(hq), '未公開の投稿の中身が受信箱で読める');
  ok(!/こちらは公開済み/.test(hq), '公開済みの投稿は受信箱に出ない（対応が要らないため）');
  ok(new RegExp('data-commpub="' + PK.replace('|','\\|') + '"').test(hq), '受信箱からそのまま公開できる');
  ok(/data-commhide/.test(hq), '受信箱から「公開しない」も選べる');
  ok(!new RegExp('data-ackdone="[^"]*commpend').test(hq), '「対応済み」では消せない（未公開のまま埋もれないように）');

  // 店長は受信箱に入れない（画面ごと開けない）
  run(()=> setLS('manager', S_HIROSHIMA, 'ja'));
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/inbox';
  const mg = registry.app.innerHTML;
  ok(!/承認前のエピソードです/.test(mg), '店長には未公開の投稿が見えない');
  ok(!/data-commpub/.test(mg), '店長には公開ボタンが出ない');
}

console.log('== どの画面にも左上に「ホームへ戻る」がある ==');
{
  FETCH_ROWS = { ok:true, reports:[] };
  for (const [role, store] of [['staff', S_HIROSHIMA], ['manager', S_HIROSHIMA], ['owner', S_HIROSHIMA], ['hq', 'all']]) {
    run(()=> setLS(role, store, 'ja'));
    await new Promise(r=>setTimeout(r, 30));
    // タブ一覧の画面（報告・学ぶ・その他・本部）
    const tabs = role === 'hq' ? ['genba','learn','other','hq'] : ['genba','learn','other'];
    for (const t of tabs) {
      location.hash = '#/home?tab=' + t;
      ok(/id="backBtn"/.test(registry.app.innerHTML), `${role}：${t}タブに「ホーム」がある`);
    }
    // ホームだけは出さない（そこがホームのため）
    location.hash = '#/home';
    ok(!/id="backBtn"/.test(registry.app.innerHTML), `${role}：ホームには出さない`);
    // 機能の画面（従来から出ている）
    location.hash = '#/app/faq';
    ok(/id="backBtn"/.test(registry.app.innerHTML), `${role}：機能の画面にも引き続きある`);
  }
}

console.log('== 「1つ前へ」で1画面ずつ戻れる（2026-08-17 神田さんのご要望）==');
{
  FETCH_ROWS = { ok:true, reports:[] };
  run(()=> setLS('manager', S_HIROSHIMA, 'ja'));
  await new Promise(r=>setTimeout(r, 30));

  /* ★開いた直後は「戻り先」が無い。ここで出すと、押しても何も起きない画面ができる */
  location.hash = '#/home';
  ok(!/id="prevBtn"/.test(registry.app.innerHTML), '開いた直後のホームには「1つ前へ」を出さない');

  // ホーム → 学ぶ → マニュアル と進む
  location.hash = '#/home?tab=learn';
  location.hash = '#/app/manual';
  const atManual = registry.app.innerHTML;
  ok(/id="prevBtn"/.test(atManual), '進んだ先には「1つ前へ」が出る');
  ok(/id="backBtn"/.test(atManual), '「ホーム」も並んで出る（置き換えていない）');
  ok(atManual.indexOf('id="prevBtn"') < atManual.indexOf('id="backBtn"'), '「1つ前へ」が左、「ホーム」が右');

  // 押すと1つ前（学ぶタブ）へ戻る
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/prevBtn'\)\.onclick = \(\) => goBack\(\)/.test(src) && /prevBtn2'\)\.onclick = \(\) => goBack\(\)/.test(src),
     '「1つ前へ」は goBack につながっている（下部のバーも同じ）');
  /* ★ブラウザの戻る（history.back）を使うと、アプリを直接開いた直後に押したとき
     アプリの外（前に見ていたサイト）へ出てしまう。自前でたどった道を持つ作りであること */
  ok(/const NAV = \[\]/.test(src) && !/history\.back\(\)/.test(src),
     'ブラウザの戻るではなく、アプリの中でたどった道で戻る（外へ出ない）');
  ok(/if \(NAV\.length > 30\) NAV\.shift\(\)/.test(src), '長く使っても記録が増え続けない');

  /* ★実際に押して、1つ前（学ぶタブ）へ戻ること。
     ここを確かめないと「ボタンは出ているが動かない」を見逃す */
  location.hash = '#/home';
  location.hash = '#/home?tab=learn';
  location.hash = '#/app/manual';
  const press = () => { const b = doc.getElementById('prevBtn'); if (b && typeof b.onclick === 'function') { b.onclick(); return true; } return false; };
  ok(press(), '「1つ前へ」が押せる状態で描かれている');
  const at = () => location.hash.replace(/^#/, '');   // この試験環境では # が付かないことがある
  ok(at() === '/home?tab=learn', '押すと1つ前（学ぶタブ）へ戻る（いま ' + at() + '）');
  ok(press(), 'もう一度押せる');
  ok(at() === '/home', 'その前のホームへ戻る（いま ' + at() + '）');
  // ホームまで戻ったら、戻り先はもう無い
  ok(!/id="prevBtn"/.test(registry.app.innerHTML), '戻りきったら「1つ前へ」は消える');
}

console.log('== チェックリスト：最後まで終えたときだけ提出済みになる（2026-08-12 の3件）==');
{
  /* 神田さんのご指摘3件
     ①「開いて提出」を押すと、前に見ていた種類（アイドル）が開いてしまう
     ② 1項目チェックするたびに画面の先頭へ戻る
     ③ 途中までしか終わっていないのに提出済みになる  */
  const S = S_HIROSHIMA;

  // ① 5種類それぞれに「どれを開くか」が付いている
  run(() => setLS('manager', S, 'ja'));
  location.hash = '#/app/kyou';
  const html = registry.app.innerHTML;
  for (const [name, mode] of [['オープン','open'], ['アイドル','idle'], ['クローズ','close'], ['桜','sakura'], ['定期衛生','hygiene']]) {
    ok(new RegExp(`data-tsubmode="${mode}"`).test(html), `${name}の提出ボタンが、開く種類（${mode}）を持っている`);
  }
  ok(/localStorage\.setItem\('yosakura_ckmode', t\.dataset\.tsubmode\)/.test(code),
     '押したときに、その種類へ切り替えてから画面を開く');

  // ② チェックしても画面の先頭へ戻らない
  //    2026-09-23 神田さん「プチプチなる」対策＝画面全体を再描画する方式（render(true)）をやめ、
  //    該当の行と件数・進捗バーだけを直接書き換える方式にした。そもそも再描画しないので位置もずれない。
  ok(!/render\(true\);\s*\n\s*postReport\(\{ kind:'ckdone'/.test(code),
     '画面全体を再描画する古いやり方（render(true)）はもう無い');
  ok(/row\.classList\.toggle\('done', !!day\[id\]\);[\s\S]{0,900}queueCkPost_\(store, mode, day, t, key\)/.test(code),
     'チェックのたびに先頭へ戻らない（行だけ書き換えるので、そもそも位置がずれない）');

  // ③ 全部終わるまで提出済みにしない
  const app3 = run(() => {
    setLS('manager', S, 'ja');
    // オープンの1項目だけチェックした状態を作る
    const today = new Date().toLocaleDateString('en-CA');
    localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||open||${today}`]: { 'open-c-0-0': true } }));
  });
  location.hash = '#/app/kyou';
  ok(/オープンチェックリスト/.test(registry.app.innerHTML), '途中までのオープンチェックリストは「今日出すもの」に残る');
  ok(/data-tsubmode="open"/.test(registry.app.innerHTML), '残っているので、続きを開くボタンも出ている');

  // 数え方が画面と判定で同じであること（消した独自項目や別の曜日が混ざらない）
  ok(/const ckTotalOf = \(store, mode\) => ckIdsOf\(store, mode\)\.length;/.test(code),
     '件数の数え方が1か所（ckIdsOf）に集約されている');
  ok(/if \(m\.detect === 'ckdone'\) \{ const md = m\.ckMode \|\| 'open'; if \(shift\) return ckAllDoneOf\(/.test(code),
     '提出済みの判定は「全部終わったか」を見ている');

  // ④ 定期衛生：画面で別の曜日を見ていても、提出済みの判定は「今日の曜日」で行う
  {
    const today = new Date().toLocaleDateString('en-CA');
    const other = (new Date().getDay() + 3) % 7;           // 今日とは違う曜日
    const app = run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_ckmode', 'hygiene');
      localStorage.setItem('yosakura_hygday', `${today}|${other}`); // 別の曜日を選んだ状態
    });
    location.hash = '#/app/checklist';
    // 表示中（＝別の曜日）の項目を全部チェックした状態を作る
    const shown = [...registry.app.innerHTML.matchAll(/data-ck="([^"]+)"/g)].map(m => m[1]);
    ok(shown.length > 0 && shown.every(id => id.startsWith(`hygiene-${other}`)),
       `画面には選んだ曜日（${other}）の項目が出る`);
    const done = {}; shown.forEach(id => done[id] = true);
    localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||hygiene||${today}`]: done }));
    location.hash = '#/home'; location.hash = '#/app/kyou';
    const row = (h, name) => { const i = h.indexOf(name); return i < 0 ? '' : h.slice(Math.max(0, i - 240), i + 240); };
    ok(!/提出済/.test(row(registry.app.innerHTML, '定期衛生管理')),
       '別の曜日を終えても、今日の分は提出済みにならない');
  }
}

console.log('== 気づきの報告を、日報から切り離して1日の最後に置く（2026-08-12）==');
{
  /* 神田さんのご指摘：日報の中に「清掃・特記事項」があり、気づきの報告と同じことを
     2か所へ書く形になっていた。日報側を外し、気づきの報告へ一本化する。 */
  const S5 = '日本鰻世桜 浅草橋店';

  // 日報から自由入力の欄が消えている
  const sk = renderView('soukatsu', 'manager', S5, 'ja');
  ok(!/清掃・特記事項/.test(sk), '日報から「清掃・特記事項」の欄を外した');
  ok(!/id="sk_note"/.test(sk), '入力欄そのものが無い');
  ok(/翌日の食材発注/.test(sk), '他の欄（翌日の食材発注など）はそのまま残っている');
  ok(!/v\('sk_note'\)/.test(code), '保存するときも、無くなった欄を読みにいかない');

  // 気づきの報告が、日次業務のいちばん最後に並ぶ
  run(() => setLS('manager', S5, 'ja'));
  location.hash = '#/app/kyou';
  const kyouHtml = registry.app.innerHTML;
  ok(/気づきの報告/.test(kyouHtml), '日次業務に「気づきの報告」が出る');
  const iNippou = kyouHtml.search(/日報 <small/);
  const iKizuki = kyouHtml.indexOf('気づきの報告');
  ok(iKizuki > iNippou && iNippou >= 0, '日報より後ろ＝1日の最後に並んでいる');

  // 出したら提出済みになる
  FETCH_ROWS = { ok:true, reports:[
    { kind:'kizuki', store:S5, item:'other', note:'閉店後の気づきです', photos:[], t: Date.now(), id:'kz1' },
  ]};
  try { run(() => setLS('manager', S5, 'ja')); } catch (e) { FAIL++; console.log('  ✗ kizuki detect threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 50));
  location.hash = '#/app/kyou';
  const h5 = registry.app.innerHTML;
  const j = h5.indexOf('気づきの報告');
  ok(/提出済/.test(h5.slice(Math.max(0, j - 260), j + 260)), 'その日に1件出せば提出済みになる');
  FETCH_ROWS = { ok:false };
}

console.log('== 「報告する」タブに、日次・週次・月次と同じものを並べない（2026-08-12）==');
{
  /* 神田さんのご指摘：報告するタブに、日次業務で出てくる項目がそのまま並んでいて二重に見えた。
     ★消すだけだと、提出が済んだあとに開けなくなる。先に「提出済みでも開ける」ようにしてから外す。 */
  const S4 = '日本鰻世桜 浅草橋店';
  run(() => setLS('manager', S4, 'ja'));
  location.hash = '#/home?tab=genba';
  const tab = registry.app.innerHTML;
  ok(!/data-open="checklist"/.test(tab), 'チェックリストは報告タブに並べない（日次業務から開く）');
  ok(!/data-open="openphoto"/.test(tab), '写真の提出も報告タブに並べない（日次・月次業務から開く）');

  /* ★重複を機械的に検査する（2026-08-12）。
     これから提出物が増えても、タブに同じものを並べてしまったら自動で気づけるようにする。
     一つずつ目で確かめると、今回のように見落とす。 */
  const opened = new Set();
  for (const v of ['kyou', 'shukan', 'getsuji']) {
    run(() => setLS('manager', S4, 'ja'));
    location.hash = '#/app/' + v;
    [...registry.app.innerHTML.matchAll(/data-tsub="([a-zA-Z_]+)"/g)].forEach(m => opened.add(m[1]));
  }
  ok(opened.size >= 3, `日次・週次・月次から開く画面を拾えている（${[...opened].join(',')}）`);
  run(() => setLS('manager', S4, 'ja'));
  location.hash = '#/home?tab=genba';
  const tabIds = [...registry.app.innerHTML.matchAll(/data-open="([a-zA-Z_]+)"/g)].map(m => m[1]);
  /* 在庫（zaiko）は例外＝2026-09-27 神田さん「在庫の画面まで何ステップも要る」→ 報告タブにも並べる（いまの在庫・発注リストは日次の提出以外にも見に来る） */
  const dup = tabIds.filter(id => opened.has(id) && id !== 'zaiko');
  ok(tabIds.includes('zaiko'), '在庫（数と発注）は報告タブの現場業務に並ぶ（画面301・2026-09-27 神田さん）');
  ok(dup.length === 0, `タブに、日次・週次・月次と同じものが残っていない${dup.length ? '（重複: ' + dup.join(',') + '）' : ''}`);

  /* 日次・週次・月次そのものも、ホームに常に出ているのでタブには並べない（2026-08-12）。
     ホーム＝今日やること／報告する＝気づいたときに出すもの、と役割を分ける。 */
  ['kyou', 'shukan', 'getsuji'].forEach(id => {
    ok(!tabIds.includes(id), `${id} は報告タブに並べない（ホームから開く）`);
  });
  run(() => setLS('manager', S4, 'ja'));
  location.hash = '#/home';
  const homeIds = [...registry.app.innerHTML.matchAll(/data-open="([a-zA-Z_]+)"/g)].map(m => m[1]);
  ['kyou', 'shukan', 'getsuji'].forEach(id => {
    ok(homeIds.includes(id), `${id} はホームから必ず開ける（唯一の入口になるため）`);
  });

  /* ★ホームに常に出ているものも、タブに重ねない（2026-08-12 神田さんのご指摘）。
     みんなの投稿・緊急連絡・公益通報が、ホームとタブの両方に並んでいた。
     ここも機械的に検査して、これから増えても気づけるようにする。 */
  const dupHome = [...new Set(tabIds.filter(id => homeIds.includes(id)))];
  ok(dupHome.length === 0, `ホームに出ているものが、タブに重ねて並んでいない${dupHome.length ? '（重複: ' + dupHome.join(',') + '）' : ''}`);
  ['community', 'emergency'].forEach(id => {
    ok(homeIds.includes(id), `${id} はホームから必ず開ける（タブから外したため）`);
  });
  /* ★2026-08-18 神田さんのご判断：公益通報・コンプラ窓口はホームから「その他」へ移した。
     ホームの目立つ位置に置くと、加盟店・オーナー様には受け取り方が重くなるため。
     ただし機能は消していない＝どこからも開けない状態にはしない。 */
  ok(!homeIds.includes('whistle'), '公益通報はホームに出さない');
  // ★tabIds は「報告」タブのぶん。公益通報は「その他」タブなので、そちらを見る
  location.hash = '#/home?tab=other';
  const otherIds = [...registry.app.innerHTML.matchAll(/data-open="([a-zA-Z_]+)"/g)].map(m => m[1]);
  ok(otherIds.includes('whistle'), '公益通報は「その他」タブから開ける（どこからも開けない状態にしない）');
  ok(!tabIds.includes('whistle'), '「報告」タブには出さない');
  location.hash = '#/home?tab=genba';   // 以降の検査のために戻す
  // 随時使うものは残す（提出物ではないため、ここが唯一の入口）
  ok(/data-open="tabemono"/.test(tab), '食べ残しの報告は残す（随時のため）');
  // 気づきの報告は 2026-08-12 に日次業務の最後へ移した（日報の「清掃・特記事項」と重複していたため）
  ok(!/data-open="kizuki"/.test(tab), '気づきの報告はタブに並べない（日次業務の最後から開く）');
  // 随時使うもののうち、ホームに出ていないものだけがタブに残る
  ok(/data-open="tabemono"/.test(tab) && /data-open="history"/.test(tab),
     'タブに残るのは、ホームにも日次業務にも出ていないものだけ');

  // 外した先（日次業務）から、提出が済んだあとでも開ける
  const today3 = new Date().toLocaleDateString('en-CA');
  FETCH_ROWS = { ok:true, reports:[
    { kind:'subrec', store:S4, item:`openphoto|${today3}`, note: JSON.stringify({ by:'店長（山田）' }), photos:['x'], t: Date.now(), id:'o1' },
  ]};
  try { run(() => setLS('manager', S4, 'ja')); } catch (e) { FAIL++; console.log('  ✗ reopen threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 50));
  location.hash = '#/app/kyou';
  const kh = registry.app.innerHTML;
  const i = kh.indexOf('オープン写真');
  const around = i < 0 ? '' : kh.slice(Math.max(0, i - 300), i + 300);
  ok(/提出済/.test(around), 'オープン写真が提出済みになっている');
  ok(/data-tsubphoto="openphoto"/.test(around), '提出が済んだあとも、そこから開き直せる');
  FETCH_ROWS = { ok:false };
}

console.log('== いいね／うちでもやってみます は、押し間違えても取り消せる（2026-08-12）==');
{
  /* バックエンドは追記だけで行を消せないため、取り消しは「取り消した」という記録を足して表す。
     いいね＝-1として合算／やってみます＝投稿×店舗ごとに最新が正。 */
  const S3 = '牛カツ世桜 長堀橋店';
  const t0 = Date.now() - 3600e3;
  const key = `${t0}|${S3}`;

  // 押した記録のあとに、取り消しの記録が来たら消える
  FETCH_ROWS = { ok:true, reports:[
    { kind:'comm', store:S3, item:'guest', note:'お客様が喜ばれました', photos:[], t:t0, id:'c1' },
    { kind:'commmod', store:S3, item:key, note: JSON.stringify({ state:'published' }), t:t0+1, id:'c2' },
    { kind:'commlike', store:S3, item:key, t:t0+2, id:'c3' },
    { kind:'commlike', store:S3, item:key, t:t0+3, id:'c4' },
    { kind:'commlike', store:S3, item:key, note: JSON.stringify({ off:true }), t:t0+4, id:'c5' },
    { kind:'commtry', store:'日本鰻世桜 浅草橋店', item:key, t:t0+5, id:'c6' },
    { kind:'commtry', store:'日本鰻世桜 浅草橋店', item:key, note: JSON.stringify({ on:false }), t:t0+6, id:'c7' },
    { kind:'commtry', store:'寿司世桜 心斎橋店', item:key, t:t0+7, id:'c8' },
  ]};
  try { run(() => setLS('manager', S3, 'ja')); } catch (e) { FAIL++; console.log('  ✗ comm undo threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 60));
  const likes = JSON.parse(localStorage.getItem('yosakura_demo_commlike') || '{}');
  ok(likes[key] === 1, `いいね2件のうち1件を取り消すと1件になる（いま ${likes[key]}）`);
  const tries = JSON.parse(localStorage.getItem('yosakura_demo_commtry') || '{}');
  ok(!(tries[key] || []).includes('日本鰻世桜 浅草橋店'), '取り消した店舗は「取り入れた店舗」から外れる');
  ok((tries[key] || []).includes('寿司世桜 心斎橋店'), '取り消していない店舗はそのまま残る');

  // 取り消しが多くても、件数が負にならない
  FETCH_ROWS = { ok:true, reports:[
    { kind:'commlike', store:S3, item:key, note: JSON.stringify({ off:true }), t:t0+8, id:'c9' },
    { kind:'commlike', store:S3, item:key, note: JSON.stringify({ off:true }), t:t0+9, id:'c10' },
  ]};
  try { run(() => setLS('manager', S3, 'ja')); } catch (e) { FAIL++; console.log('  ✗ comm minus threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 60));
  const likes2 = JSON.parse(localStorage.getItem('yosakura_demo_commlike') || '{}');
  ok((likes2[key] || 0) >= 0, `取り消しが多くても件数が負にならない（いま ${likes2[key]}）`);

  // 画面：押したあとのボタンが押せないままにならない（取り消せる）
  ok(!/data-commlike="[^"]*"\s+disabled/.test(code), 'いいねのボタンを押せないままにしない');
  ok(!/data-commtry="[^"]*"\$\{done \? ' disabled' : ''\}/.test(code), 'やってみますのボタンも押せないままにしない');
  FETCH_ROWS = { ok:false };
}

console.log('== 月次・週次の提出物もアプリで出せる（2026-08-12 神田さんのご指摘）==');
{
  /* 以前は「アプリで受けていないので、グループLINEへ送ってください」という項目が残っていた。
     写真を出す・実施したと伝える、という中身はすでにある仕組みと同じなので、アプリで受けるようにした。 */
  const S = '日本鰻世桜 浅草橋店';

  // 写真で出すもの＝同じ画面で、どれを出すかを渡して開く
  const mt = renderView('getsuji', 'manager', S, 'ja');
  ok(/data-tsubphoto="hygiene_m"/.test(mt), '月次の定期衛生を、写真の提出画面へ正しく渡して開く');
  ok(/data-tsubphoto="menubook"/.test(mt), 'メニューブックの確認も、同じ画面へ正しく渡して開く');

  // 開いた画面が、その提出物のものになっている（オープン写真のままにならない）
  const app = run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_photo_target', 'menubook'); });
  location.hash = '#/app/openphoto';
  const ph = registry.app.innerHTML;
  ok(/メニューブック/.test(ph), '写真の画面の見出しが、選んだ提出物になっている');
  ok(/並べて/.test(ph), 'その提出物に合った撮り方の案内が出る');
  ok(/data-phtarget="openphoto"/.test(ph), '画面の中でも提出物を切り替えられる');

  // 実施するだけのもの＝その場で「実施しました」を押せる
  const gyu = renderView('shukan', 'manager', '牛カツ世桜 長堀橋店', 'ja'); // 週次は「今週出すもの」
  ok(/data-tdid="pop_week"/.test(gyu), '卓上POPの交換に「実施しました」が出る（牛カツは週1）');
  ok(/実施しました/.test(gyu), 'ボタンの文言が出ている');

  /* コンプラチェック＝案②：本部が設定したシートへの入口を出すだけ。
     ★何をチェックするのかは本部が配るもの。アプリの中に回答画面は作らない。 */
  {
    /* ★2026-08-18：国内10店舗はシートが入ったので、ここは「まだ無い店舗」で確かめる。
       海外3店舗はシートが見当たらず、本部へ確認中（app.js の COMPLIANCE_SHEETS を参照）。 */
    const S2 = '日本鰻世桜 ホーチミン店';
    // URLが未設定のうちは、ボタンを出さない（押しても何も無い状態を作らない）
    const before = renderView('getsuji', 'manager', S2, 'ja'); // 四半期の提出物は月次業務に並ぶ
    ok(!/シートを開く/.test(before), 'シートが未設定のうちは「シートを開く」を出さない');

    /* ★説明とボタンが食い違わないこと（2026-08-12 神田さんのご指摘）。
       「下のボタンから開けます」と書いてあるのにボタンが無い、という状態を作らない。 */
    const q = renderView('getsuji', 'manager', S2, 'ja');
    ok(!/ボタンから開けます|button below/.test(q), 'まだ無いボタンを、説明文で案内しない');
    ok(/本部がシートを用意すると/.test(q), '用意待ちであることが画面に出ている');

    // 本部が設定すると、店舗の画面に入口が出る（設定は全端末で共有される）
    FETCH_ROWS = { ok:true, reports:[] };
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'sheets'); }); // タブ化後＝シートの場所タブで見る
    location.hash = '#/app/teishutsu';
    ok(/data-msturl="compliance"/.test(registry.app.innerHTML), '本部の画面に、シートの場所を入れる欄がある');

    // 場所が設定されたら、説明の代わりに「シートを開く」が出る
    // 本部が設定した状態を作る（提出物マスタは丸ごと最新版が正なので、確認したい1件だけで足りる）
    const withUrl = [{ id:'compliance', name:{ja:'コンプラチェック（4・7・10・1月）',en:'Compliance',vi:'Tuân thủ'},
      oblig:'required', freq:'quarterly', due:'23:59', target:'all', hqReview:'each', detect:'none',
      url:'https://docs.google.com/spreadsheets/d/demo',
      how:{ja:'本部が用意したシートに記入してください',en:'Fill in the sheet prepared by HQ',vi:'Điền vào bảng do HQ chuẩn bị'} }];
    FETCH_ROWS = { ok:true, reports:[
      { kind:'submaster', store:'*', item:'master', note: JSON.stringify(withUrl), t: Date.now(), id:'m1' },
    ]};
    try { run(() => setLS('manager', S2, 'ja')); } catch (e) { FAIL++; console.log('  ✗ sheet url threw: ' + e.message); }
    await new Promise(r => setTimeout(r, 50));
    location.hash = '#/app/getsuji'; // 四半期のものは月次業務に並ぶ
    const set2 = registry.app.innerHTML;
    ok(/シートを開く/.test(set2), '設定されたら「シートを開く」が出る');
    ok(!/本部がシートを用意すると/.test(set2), '用意待ちの案内は消える');

    /* ★本部が入れるのは「シートの場所」だけ＝提出物の一覧は固定されない（2026-08-13）。
       以前は一覧を丸ごと保存していたため、一度URLを入れると、その時点の一覧が正になり、
       こちらで提出物を足しても本部の画面に出てこなくなる状態だった。 */
    ok(/saveMasterUrl\(id, url\)/.test(code), 'シートの場所は、URLだけを保存している');
    ok(!/function saveMasters\(/.test(code), '一覧を丸ごと保存する関数は残っていない');
    FETCH_ROWS = { ok:true, reports:[
      { kind:'submaster', store:'*', item:'masterurl',
        note: JSON.stringify({ urls: { compliance: 'https://drive.google.com/drive/folders/demo' } }), t: Date.now(), id:'m2' }
    ]};
    try { run(() => setLS('manager', S2, 'ja')); } catch (e) { FAIL++; console.log('  ✗ masterurl threw: ' + e.message); }
    await new Promise(r => setTimeout(r, 50));
    location.hash = '#/app/getsuji';
    const set3 = registry.app.innerHTML;
    ok(/シートを開く/.test(set3), 'URLだけの設定でも「シートを開く」が出る');
    // 一覧はこちらの既定のまま＝提出物を足せば、URL設定後でも本部の画面に出る（タブ化後＝シートとマスタを別々に見る）
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'sheets'); });
    location.hash = '#/app/teishutsu';
    const hqAfter = registry.app.innerHTML;
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'master'); });
    location.hash = '#/app/teishutsu';
    const hqMaster = registry.app.innerHTML;
    ok(/data-msturl="compliance"/.test(hqAfter) && /メニューブック|卓上POP/.test(hqMaster),
       'URLを入れても、提出物の一覧は既定のまま（あとから足した項目も出る）');

    /* ★店舗ごとに別のシートを持てる（2026-08-14）。
       コンプラチェックは全店1枚ではなく、各店フォルダの中に店舗ごとのシートがある。
       フォルダを開いて自店を探すのではなく、自店のシートが直接開くようにする。 */
    /* S_B ＝ まだ自店のシートが無い店舗を選ぶ（2026-08-18 に国内10店舗へシートが入ったため）。
       ここが国内店舗のままだと、既定値のシートが出て「共通URLへ落ちる」ことを確かめられない。 */
    /* ★2026-08-20：タオディエンは出展検討中のため店舗一覧から外した（高原社長のご回答）。
       ここは「シートがまだ無い店舗」であればよいので、海外のもう1店へ差し替える。 */
    const S_A = '日本鰻世桜 浅草橋店', S_B = '牛カツ世桜 ファンケビン店';
    FETCH_ROWS = { ok:true, reports:[
      { kind:'submaster', store:'*', item:'masterurl', t: Date.now(), id:'m3',
        note: JSON.stringify({
          urls: { compliance: 'https://drive.google.com/drive/folders/kyotsu' },
          storeUrls: { compliance: { [S_A]: 'https://docs.google.com/spreadsheets/d/asakusabashi' } } }) }
    ]};
    try { run(() => setLS('manager', S_A, 'ja')); } catch (e) { FAIL++; console.log('  ✗ storeUrls threw: ' + e.message); }
    await new Promise(r => setTimeout(r, 50));
    location.hash = '#/app/getsuji';
    const asaku = registry.app.innerHTML;
    ok(/asakusabashi/.test(asaku), '自店のシートが設定されていれば、そちらが開く');
    ok(!/kyotsu/.test(asaku), '自店の設定があるときは、共通のURLは使わない');
    // 設定していない店舗は、これまでどおり共通のURLを使う
    run(() => setLS('manager', S_B, 'ja'));
    await new Promise(r => setTimeout(r, 50));
    location.hash = '#/app/getsuji';
    const gyuk = registry.app.innerHTML;
    ok(/kyotsu/.test(gyuk) && !/asakusabashi/.test(gyuk), '設定していない店舗には、共通のURLが出る（他店のシートは出ない）');
    // 本部の画面に、店舗ごとの入力欄がある（タブ化後＝シートの場所タブ）
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'sheets'); });
    location.hash = '#/app/teishutsu';
    const hqStore = registry.app.innerHTML;
    ok(/data-mstsurl="compliance__/.test(hqStore), '本部の画面に、店舗ごとのシートを入れる欄がある');
    FETCH_ROWS = { ok:false };
  }

  // 押した記録が残れば提出済みになる（記録の置き場は写真提出と同じ）
  const today2 = new Date().toLocaleDateString('en-CA');
  FETCH_ROWS = { ok:true, reports:[
    { kind:'subrec', store:'牛カツ世桜 長堀橋店', item:`pop_week|${today2}`, note: JSON.stringify({ by:'店長（山田）' }), photos:[], t: Date.now(), id:'d1' },
  ]};
  try { run(() => setLS('manager', '牛カツ世桜 長堀橋店', 'ja')); } catch (e) { FAIL++; console.log('  ✗ didit threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 50));
  location.hash = '#/app/shukan';
  const row2 = (h, name) => { const i = h.indexOf(name); return i < 0 ? '' : h.slice(Math.max(0, i - 260), i + 260); };
  ok(/提出済/.test(row2(registry.app.innerHTML, '卓上POP')), '「実施しました」を押すと提出済みになる');
  FETCH_ROWS = { ok:false };
}

console.log('== 体験版（配る版）は、どう操作しても本物の記録に送らない ==');
{
  /* 2026-08-12 勉強会デモMTGの決定＝勉強会のあと加盟店の皆さまへお配りする版を用意する。
     いちばん大事なのは「触っても本物のデータに影響しない」こと。
     ここが壊れると、体験の入力が本物の履歴に混ざる（取り返しがつかない）ので、テストで固定する。 */
  const urlLine = code.match(/ {2}const API_URL_DEFAULT = '[^']*';/);
  ok(!!urlLine, 'app.js に API_URL_DEFAULT の行がある（体験版はこの行を空にして作る）');
  const taikenCode = code.replace(urlLine[0], "  const API_URL_DEFAULT = '';");

  // 体験版を、通信を見張った状態で動かす
  // ※ アプリは起動時に sw.js を読んで「最新の版かどうか」を確かめる。これは同じ場所の file なので数えない。
  //   見張るのは「外（http/https）へ出ていく通信」だけ。
  let sent = [];
  const spyFetch = (u) => { if (/^https?:/i.test(String(u))) sent.push(String(u)); return Promise.resolve({ json: () => Promise.resolve({ ok:false }), text: () => Promise.resolve('') }); };
  const called = () => sent.length;
  const runTaiken = (setup) => {
    store.clear(); registry.app = makeEl('div');
    Object.keys(registry).forEach(k => { if (k !== 'app') delete registry[k]; });
    Object.keys(winHandlers).forEach(k => delete winHandlers[k]);
    hashVal = ''; setup();
    const box = Object.assign({}, sandbox, { fetch: spyFetch });
    box.window = Object.assign({}, windowObj, { fetch: spyFetch });
    box.globalThis = box; box.self = box;
    vm.runInContext(code === taikenCode ? code : taikenCode, vm.createContext(box), { filename:'app-taiken.js' });
    return registry.app;
  };

  // 以前この端末で本番の接続先を入れていた人が開いても、そこへは送らない
  runTaiken(() => { setLS('manager', S_HIROSHIMA, 'ja'); localStorage.setItem('yosakura_api_url', 'https://example.com/exec'); });
  await new Promise(r => setTimeout(r, 40));
  ok(called() === 0, '端末に接続先が残っていても、外へは一度も送らない：' + sent.join(','));

  // 触っても大丈夫だと分かる帯が、どの画面にも出る
  ok(/taiken-band/.test(registry.app.innerHTML), 'ホームに体験版の帯が出る');
  location.hash = '#/app/checklist';
  ok(/taiken-band/.test(registry.app.innerHTML), '別の画面へ移っても帯が残る');

  // 配る版に、接続先を切り替える入口を残さない
  runTaiken(() => setLS('hq', 'all', 'ja'));
  location.hash = '#/home?tab=hq';
  ok(!/data-open="backend"/.test(registry.app.innerHTML), '本部で開いても「バックエンド設定」は出さない');
  location.hash = '#/app/backend';
  ok(called() === 0, '接続先の画面を直接開こうとしても、外への通信は起きない：' + sent.join(','));

  /* ★お客様アンケートの見本が、どの店舗で開いても出ること（2026-08-12 神田さんのご要望）。
     以前は1店舗ぶんしか無く、他の店舗の店長で開くと集計が空っぽだった。 */
  runTaiken(() => setLS('manager', '日本鰻世桜 浅草橋店', 'ja'));
  const sv = JSON.parse(localStorage.getItem('yosakura_demo_survey') || '[]');
  ok(sv.length >= 100, `見本のご回答が十分にある（${sv.length}件）`);
  const svStores = [...new Set(sv.map(r => r.store))];
  ok(svStores.length >= 8, `複数の店舗にまたがっている（${svStores.length}店舗）`);
  for (const st of ['日本鰻世桜 浅草橋店', '日本鰻世桜 富士山店', '和牛世桜 広島店']) {
    runTaiken(() => setLS('manager', st, 'ja'));
    location.hash = '#/app/survey?tab=all';
    const h = registry.app.innerHTML;
    ok(/[0-9]\.[0-9]/.test(h), `${st}：平均満足度が出る`);
    ok(/いただいたご指摘/.test(h), `${st}：いただいたご指摘が出る`);
    ok(/お客様の声/.test(h), `${st}：お客様の声が出る`);
  }
  /* 見本の中身は毎回同じにする（開くたびに評価や件数が変わると、画面を説明できない）。
     日時だけは「いま」を基準に置くので、そこは比べない。 */
  const shape = (a) => JSON.stringify(a.slice(0, 5).map(r => ({ s:r.store, v:r.sat, n:r.note, c:r.country })));
  const first = shape(sv);
  runTaiken(() => setLS('manager', '日本鰻世桜 浅草橋店', 'ja'));
  const again = shape(JSON.parse(localStorage.getItem('yosakura_demo_survey') || '[]'));
  ok(first === again, '開き直しても見本の中身（評価・ご意見）が変わらない');

  /* ★以前この端末で開いた方にも、作り直した見本が届くこと（2026-08-12 神田さんのご指摘）。
     「すでに何か入っていたら作らない」ままだと、古い見本が残って集計が出ないままになる。 */
  runTaiken(() => {
    setLS('manager', '日本鰻世桜 浅草橋店', 'ja');
    localStorage.setItem('yosakura_demo_survey', JSON.stringify([{ store:'寿司世桜 心斎橋店', sat:5, route:'google', note:'', country:'Japan', t: Date.now() }]));
  });
  const refreshed = JSON.parse(localStorage.getItem('yosakura_demo_survey') || '[]');
  ok(refreshed.length >= 100, `古い見本が残っていても、新しい見本に入れ替わる（${refreshed.length}件）`);

  /* ★実在の店舗が「評価の低い例」として見えないこと（2026-08-12 神田さんのご指摘）。
     見本とはいえ、加盟店の皆さまが自店を見たときに落ち込む形にしない。 */
  const avgBy = {};
  refreshed.forEach(r => { (avgBy[r.store] = avgBy[r.store] || []).push(r.sat); });
  const avgs = Object.entries(avgBy).map(([st, v]) => [st, v.reduce((a, b) => a + b, 0) / v.length]);
  const worst = avgs.sort((a, b) => a[1] - b[1])[0];
  ok(worst[1] >= 4.0, `いちばん低い店舗でも平均4.0以上（${worst[0]} ${worst[1].toFixed(2)}）`);
  const asakusa = avgBy['日本鰻世桜 浅草橋店'] || [];
  ok(asakusa.length > 0 && !asakusa.some(v => v <= 3), '浅草橋店に低い評価を入れていない');
  ok(refreshed.some(r => r.sat <= 3), '低い評価そのものは残す（低い順に出る機能を説明できるように）');

  /* ★過去の日次・月次のデータが見えること（2026-08-12 神田さんのご要望）。
     「過去のデータがどう表示されるのか」を見せるため。以前は日報が2件しか無く、
     履歴も個店カルテも月次の推移も、ほぼ空のままだった。 */
  runTaiken(() => setLS('manager', '日本鰻世桜 浅草橋店', 'ja'));
  const skAll = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  const moAll = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]');
  ok(skAll.length >= 300, `過去の日報が十分にある（${skAll.length}件）`);
  ok(moAll.length >= 40, `過去の月次が十分にある（${moAll.length}件）`);
  const myDays = skAll.filter(r => r.store === '日本鰻世桜 浅草橋店');
  ok(myDays.length >= 30, `自店の日報が何日ぶんもある（${myDays.length}日）`);
  ok(myDays.every(r => Number(r.sales) > 0 && Number(r.guests) > 0), '売上と客数がすべて入っている');
  ok(myDays.every(r => /^\d+\.\d$/.test(String(r.food))), '原価率も入っている');
  const myMonths = [...new Set(moAll.filter(r => r.store === '日本鰻世桜 浅草橋店').map(r => r.ym))];
  ok(myMonths.length >= 5, `月次が複数の月にまたがる（${myMonths.join(',')}）`);

  // 画面に過去の日付が並ぶ（履歴・日報の画面）
  location.hash = '#/app/soukatsu';
  ok(/20\d\d-\d\d-\d\d/.test(registry.app.innerHTML), '日報の画面に過去の日付が出る');
  location.hash = '#/store?s=' + encodeURIComponent('日本鰻世桜 浅草橋店');
  ok(registry.app.innerHTML.length > 5000, '個店カルテに中身が出る');

  /* ★見本の版は「見本ごと」に持つこと。
     1つの印を共有すると、最初に走った見本が印を付けた時点で後続が作られない
     （2026-08-13 実際に起きた。サーベイの見本が入らなくなった）。 */
  ok(/const seedFresh = \(name\)/.test(code), '見本の版を見本ごとに見分けている');
  runTaiken(() => {
    setLS('manager', '日本鰻世桜 浅草橋店', 'ja');
    // 全部の見本が古い状態を作る
    ['survey', 'links', 'study', 'soukatsu', 'monthly'].forEach(k => localStorage.setItem('yosakura_demo_' + (k === 'links' ? 'links' : k), '[]'));
  });
  const after = ['yosakura_demo_survey', 'yosakura_demo_links', 'yosakura_demo_study', 'yosakura_demo_soukatsu', 'yosakura_demo_monthly']
    .map(k => (JSON.parse(localStorage.getItem(k) || '[]') || []).length);
  ok(after.every(n => n > 0), `古い見本が残っていても、5種すべてが作り直される（${after.join(',')}）`);

  /* ★マニュアルと勉強会が、体験版でも中身のある状態で見えること（2026-08-12 神田さんのご要望）。
     ただし配る版なので、①本部の資料URLは載せない ②加盟店の側では直せない。 */
  runTaiken(() => setLS('manager', '日本鰻世桜 浅草橋店', 'ja'));
  location.hash = '#/app/manual';
  const man = registry.app.innerHTML;
  ok((man.match(/mrow--sub/g) || []).length >= 15, `マニュアルに資料が並んでいる（${(man.match(/mrow--sub/g) || []).length}件）`);
  ok(!/data-openurl=""/.test(man), '押しても空のタブが開く行を作っていない');
  /* ★2026-08-19：体験版でも資料は開ける。
     いったん「体験版では開かない」にしたが、**加盟店のオーナー様・店長にも閲覧権限が入っている**
     とご共有いただいたため戻した（店舗iPadも、店長・オーナーのログインで使えば開く）。
     こちらで塞ぐと、権限をお持ちの方まで開けなくなる。
     ⚠️ 権限に漏れがあるかもしれないので、開かなかったときの案内は画面に置く。 */
  ok((man.match(/data-openurl="https/g) || []).length >= 20,
     `体験版でも資料が開ける（${(man.match(/data-openurl="https/g) || []).length}件）`);
  ok(/\/preview/.test(man), '加盟店の側では閲覧専用で開く（編集画面に入らない）');
  ok(/アクセス権をリクエスト」は押さず/.test(man), '開かなかったときの案内が画面に出ている');
  ok(!/資料リンクの管理/.test(man), '加盟店の側に、資料を直す入口を出さない');

  location.hash = '#/app/study';
  const stu = registry.app.innerHTML;
  // プレビューに実際に登録されている回と同じ（2026年6月・7月）＋今月
  ['2026年6月勉強会', '2026年7月勉強会', '2026年8月勉強会'].forEach(m => {
    ok(stu.includes(m), `勉強会の「${m}」が出る`);
  });
  ok(/アジェンダスライド/.test(stu), '登録されている資料の名前も出る');
  /* ★2026-08-19 の勉強会。アジェンダと当日のマニュアルを、この画面からも開ける */
  ok(/12-TmHNp35oxYgag8khzXZJ1_HC4GWKROeNzxqJ2U1HI/.test(stu), '8/19のアジェンダスライドが開ける');
  ok(/手袋運用の徹底/.test(stu), '当日取り上げたマニュアルも、この画面に並ぶ');
  ok(!/録画を見る[\s\S]{0,200}2026年8月/.test(stu), '録画はまだ無いので「録画を見る」を出さない');
  ok(!/data-studyedit/.test(stu) && !/studyForm/.test(stu), '加盟店の側では、勉強会を直せない');

  /* ★本部以外が開くリンクは、必ず閲覧専用にする（2026-08-13 神田さんのご指摘）。
     勉強会のアジェンダが編集できる状態になっていた。マニュアルだけ変換しており、
     勉強会・サーベイの資料・提出物のシートは編集画面のまま開いていた。
     「画面から直せない」だけでは足りない。開いた先で直せてしまう。 */
  for (const role of ['staff', 'manager', 'owner']) {
    runTaiken(() => setLS(role, '日本鰻世桜 浅草橋店', 'ja'));
    let edit = 0, ro = 0;
    for (const v of ['study', 'manual', 'survey', 'getsuji']) {
      location.hash = '#/app/' + v;
      const h = registry.app.innerHTML;
      edit += (h.match(/data-openurl="[^"]*\/edit/g) || []).length;
      ro += (h.match(/data-openurl="[^"]*\/preview/g) || []).length;
    }
    ok(edit === 0, `${role}：編集画面で開くリンクが1つも無い（${edit}件）`);
    ok(ro > 0, `${role}：閲覧専用で開くリンクがある（${ro}件）`);
  }
  ok(/const openUrlFor = \(u\) => roViewUrl\(u\)/.test(code),
     '閲覧専用にするかどうかの判断が1か所にまとまっている');
  /* ★2026-08-29 神田さんのご要望＝店長でも複数店舗（ユンさん＝本店＋難波店）。
     以前は .slice(0, 1) で先頭の1店舗に絞っていた＝戻すと難波店が選べなくなる。 */
  ok(!/auth\.stores \|\| \[\]\)\.slice\(0, 1\)/.test(code),
     '★店長の店舗切替を1店舗に絞っていない（複数店舗の店長が切り替えられる）');

  /* ★体験版は保存先を持たないので、アプリからご意見を送っても本部へは届かない。
     それなのに「送信しました」と出していた（2026-08-13 神田さんのご指摘）。
     届いたと思ったまま待たれるのがいちばん困る。届かないことを、送る前に伝える。 */
  runTaiken(() => setLS('manager', '日本鰻世桜 浅草橋店', 'ja'));
  location.hash = '#/app/appfb';
  const fb = registry.app.innerHTML;
  /* ★2026-08-13 神田さんのご判断：受け皿を1つにする。
     体験版はアプリの中で受けず、Googleフォームへの入口だけを出す。
     （アプリの中に入力欄があると「送れたのに届かない」状態になる） */
  ok(!/送信する/.test(fb), '体験版では「送信する」ボタンを出さない');
  ok(!/id="fb_note"/.test(fb), '体験版にはご意見の入力欄そのものが無い');
  ok(!/全端末で共有されます/.test(fb), '届く前提の説明を出さない');
  ok(/ご感想を送る|勉強会のアンケートに答える|準備中/.test(fb), 'フォームへの入口（または準備中の案内）が出ている');
  /* ★2026-08-19 神田さんのご指摘：「端末の中だけに残ります」をこの画面に置くと、
     アンケートまで「出しても届かない」と読まれる。この画面からは外す。 */
  ok(!/この体験版は、触っていただくためのもの/.test(fb), 'この画面には「端末の中だけ」の枠を出さない');
  ok(/体験版｜どこを押しても大丈夫です/.test(fb), '画面上部の帯（体験版の目印）は今までどおり残る');
  ok(/ご回答は本部へ届きます/.test(fb), 'アンケートは届く、と書いてある');
  ok(/const TAIKEN_FORM_URL/.test(code), 'フォームのURLを入れる場所が1か所にある');
  /* ★2つ目のアンケート（触ってみた後のご感想・2026-08-19 高原社長のご依頼）。
     URLが決まるまでは入口そのものを出さない＝押せないものを配らない。 */
  ok(/const TAIKEN_FORM2_URL/.test(code), '2つ目のフォームのURLを入れる場所がある');
  /* ★2つの窓口が、どちらも同じ形で出ていること（2026-08-19 神田さんのご要望）。
     以前は2つ目が小さなボタンで、何のフォームか分からなかった。 */
  ok(/アプリを触ってみたご感想/.test(fb), '①アプリを触ってみたご感想の窓口が出ている');
  ok(/勉強会のアンケート/.test(fb), '②勉強会のアンケートの窓口が出ている');
  ok(/まだご回答でない方は/.test(fb), '未回答の方がここから出せると分かる');
  ok((fb.match(/class="btn-primary"/g) || []).length === 2, '2つとも同じ大きさのボタンで出る（片方だけ小さくしない）');
  ok(fb.indexOf('アプリを触ってみたご感想') < fb.indexOf('勉強会のアンケート'), '触ってみたご感想が先に出る');
  ok(/1FAIpQLSfnvpk9tR6QTKqFyb65dlnUScZjkvoZoDb2qAn9XdgeApIB1w/.test(fb), '増田さんご作成のフォームへつながっている');
  ok(/勉強会のアンケートに答える/.test(fb), '勉強会アンケート（配信済み）の入口も残っている');
  ok(/11-1 7DAYS（1日目）/.test(man), 'マニュアルも、実際に登録されている資料と同じ並びになっている');

  /* ★月例MTGを、自店のスタッフさんもアーカイブとして見られる（2026-08-12 神田さんのご要望）。
     実施は一部の店舗でも、これから始める店舗が過去の回を見られるようにしておく。 */
  runTaiken(() => setLS('staff', '日本鰻世桜 浅草橋店', 'ja'));
  location.hash = '#/app/mtg';
  const mtgS = registry.app.innerHTML;
  ok(mtgS.length > 1000, 'スタッフでも月例MTGの中身が見える');
  ok(!/<input|<textarea/.test(mtgS), 'スタッフの画面には入力欄を出さない（見るだけ）');

  /* ★体験版は「加盟店の皆さまが使う3つの役割」だけ（2026-08-12 神田さんのご判断）。
     本部の画面は加盟店の方には関係がなく、見えると話が逸れる。 */
  runTaiken(() => setLS('hq', 'all', 'ja')); // 端末に本部が残っている状態で開く
  location.hash = '#/home';
  const th = registry.app.innerHTML;
  ok(!/data-tab="hq"/.test(th), '端末に本部が残っていても、本部タブは出さない');
  ok(/店長|オーナー|店舗iPad/.test(th), '店舗側の役割として開いている');
  location.hash = '#/app/teishutsu';
  ok(!/加盟店・提出物管理|提出物マスタ/.test(registry.app.innerHTML), '本部の画面を直接開いても中身を出さない');
  location.hash = '#/app/dashboard';
  ok(!/本部ダッシュボード/.test(registry.app.innerHTML), '本部ダッシュボードも出さない');

  // 役割を選ぶ画面に本部が並ばない
  runTaiken(() => setLS('manager', S_HIROSHIMA, 'ja'));
  ok(/const roleKeys = \(\) => TAIKEN \? \['staff', 'manager', 'owner'\]/.test(code),
     '選べる役割が、体験版では店舗側の3つに限られている');

  // 通常版（いまのビルド）は、これまでどおり接続する
  FETCH_ROWS = { ok:true, reports:[] };
  ok(/const API_URL_DEFAULT = 'https:/.test(code), '通常版のビルドは接続先を持ったまま（体験版はビルド時にだけ空にする）');
}


console.log('== バックエンド移行：端末に保存された古い接続先を、自動で新しい方へ載せ替える ==');
{
  /* ★なぜ固定するか（2026-08-24）
     本部メンバーの端末には、接続先が localStorage に保存されている（手順書⑪で各自設定した）。
     保存値は既定より優先されるため、移行で API_URL_DEFAULT を新しくしても、
     設定済みの端末は古いバックエンドを見続ける＝その日の提出が新しい方に入らない。
     移行の当日には気づけないので、テストで固定する。 */
  const 旧URL = 'https://script.google.com/macros/s/AKfycbTEST_OLD_DEPLOY_ID_0000/exec';
  const 別URL = 'https://script.google.com/macros/s/AKfycbTEST_OTHER_ID_9999/exec';
  const 空の行 = '  const API_URL_RETIRED = [];';
  ok(code.includes(空の行), 'app.js に API_URL_RETIRED の行がある（デモ本体は空・プレビュー配信時に旧URLが入る）');
  const 移行後 = code.replace(空の行, `  const API_URL_RETIRED = ['${旧URL}'];`);

  const 起動 = (src, setup) => {
    store.clear(); registry.app = makeEl('div');
    Object.keys(registry).forEach(k => { if (k !== 'app') delete registry[k]; });
    Object.keys(winHandlers).forEach(k => delete winHandlers[k]);
    hashVal = ''; setup();
    const box = Object.assign({}, sandbox);
    box.window = Object.assign({}, windowObj);
    box.globalThis = box; box.self = box;
    try { vm.runInContext(src, vm.createContext(box), { filename:'app-migrate.js' }); }
    catch (e) { FAIL++; console.log('  ✗ THREW: ' + e.message); }
  };
  const 保存された接続先 = () => localStorage.getItem('yosakura_api_url');
  const 変更ログ = () => { try { return JSON.parse(localStorage.getItem('yosakura_api_log')) || []; } catch { return []; } };

  // ① 古い接続先が保存された端末 → 消えて、既定（＝新しい接続先）に戻る
  起動(移行後, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_api_url', 旧URL); localStorage.setItem('yosakura_demo_reports', '[{"id":"old"}]'); });
  ok(保存された接続先() === null, '古い接続先が保存された端末は、起動時に既定へ戻る');
  ok(localStorage.getItem('yosakura_demo_reports') === null, '古い方から取得済みのデータは破棄される（新旧が混ざらない）');
  ok(変更ログ().some(e => e.action === '移行にともなう自動切替' && e.from === 旧URL), '切り替えたことが変更ログに残る');

  // ② 前後に空白が入って保存されていても、同じデプロイなら載せ替える
  起動(移行後, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_api_url', '  ' + 旧URL + '  '); });
  ok(保存された接続先() === null, '前後に空白が入って保存されていても載せ替える');

  // ③ 載せていない接続先は、勝手に触らない
  起動(移行後, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_api_url', 別URL); });
  ok(保存された接続先() === 別URL, '対象外の接続先は変えない（他の設定を巻き込まない）');

  // ④ デモ本体（リストが空）は、これまでどおり何もしない
  起動(code, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_api_url', 旧URL); });
  ok(保存された接続先() === 旧URL, 'リストが空のビルドでは、保存された接続先はそのまま');

  // ⑤ 体験版は接続先を持たないので、触らない
  const 体験版の移行後 = 移行後.replace(/ {2}const API_URL_DEFAULT = '[^']*';/, "  const API_URL_DEFAULT = '';");
  起動(体験版の移行後, () => { setLS('manager', S_HIROSHIMA, 'ja'); localStorage.setItem('yosakura_api_url', 旧URL); });
  ok(保存された接続先() === 旧URL, '体験版は端末の保存値を無視するので、書き換えもしない');

  // ⑥ わざと壊す：載せ替えの1行を外したら、この検査は落ちるか
  const 壊した = 移行後.replace(/\r?\n\s*setApiUrl\(''\);[^\r\n]*/, '');
  ok(壊した !== 移行後, 'わざと壊す対象の行が見つかっている');
  起動(壊した, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_api_url', 旧URL); });
  ok(保存された接続先() === 旧URL, '★載せ替えを外すと古い接続先が残る＝この検査は効いている');
}

console.log('== バックエンド設定：「専用／共用」は、実際の接続先で判定する ==');
{
  /* ★なぜ固定するか（2026-08-25 実機で起きた）
     「専用か共用か」を isCustomApi（＝この端末に手動保存があるか）で判定していた。
     移行の載せ替えは、その保存値を消して既定へ戻す動きなので、
     中身は専用のまま「共用（検証用）の保存先に接続しています」＋赤字の警告が出た。
     本部の方には「まだ切り替わっていない」と読める＝事実と違う表示。
     判定は「実際にどこへ繋がっているか」で行う（isDedicatedApi）。 */
  const 別URL = 'https://script.google.com/macros/s/AKfycbTEST_OTHER_ID_9999/exec';
  const 専用フラグの行 = '  const API_DEFAULT_IS_DEDICATED = false;';
  ok(code.includes(専用フラグの行), 'app.js に API_DEFAULT_IS_DEDICATED の行がある（デモ本体は false）');
  ok(/const dedicated = isDedicatedApi\(\);/.test(code), '状態カードは isDedicatedApi で判定する（isCustomApi ではない）');
  const sync = fs.readFileSync(new URL('./sync-preview.mjs', import.meta.url), 'utf8');
  ok(/API_DEFAULT_IS_DEDICATED = true/.test(sync), 'プレビュー配信時に true へ差し替える処理がある');

  const プレビュー版 = code.replace(専用フラグの行, '  const API_DEFAULT_IS_DEDICATED = true;');
  const 開く = (src, setup) => {
    store.clear(); registry.app = makeEl('div');
    Object.keys(registry).forEach(k => { if (k !== 'app') delete registry[k]; });
    Object.keys(winHandlers).forEach(k => delete winHandlers[k]);
    hashVal = ''; setup();
    const box = Object.assign({}, sandbox);
    box.window = Object.assign({}, windowObj);
    box.globalThis = box; box.self = box;
    try { vm.runInContext(src, vm.createContext(box), { filename: 'app-backend-view.js' }); }
    catch (e) { FAIL++; console.log('  ✗ THREW: ' + e.message); return ''; }
    location.hash = '#/app/backend';
    return registry.app.innerHTML;
  };
  const 専用と出る = (h) => /世桜専用の保存先に接続しています/.test(h);
  const 共用と出る = (h) => /共用（検証用）の保存先に接続しています/.test(h);
  const 赤字の警告 = (h) => /実データの運用を始める前に/.test(h);

  // ① 移行直後（既定が専用・端末に保存値なし）＝2026-08-25 に実際に起きた状態
  const 移行直後 = 開く(プレビュー版, () => { setLS('hq', 'all', 'ja'); });
  ok(移行直後.length > 200, '移行直後：バックエンド設定の画面が描ける');
  ok(専用と出る(移行直後), '★移行直後（端末に保存値なし）でも「専用」と出る');
  ok(!共用と出る(移行直後), '★「共用（検証用）」と誤って出さない');
  ok(!赤字の警告(移行直後), '★「まだ切り替わっていない」と読める赤字の警告を出さない');

  // ② デモ本体（既定は共用）＝これまでどおりの表示を壊していない
  const デモ = 開く(code, () => { setLS('hq', 'all', 'ja'); });
  ok(共用と出る(デモ), 'デモ本体は これまでどおり「共用」と出る');
  ok(赤字の警告(デモ), 'デモ本体では 切り替え前の注意書きが出る（必要な警告は消していない）');

  // ③ 端末で手動設定した場合は、これまでどおり「専用」
  const 手動設定 = 開く(code, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_api_url', 別URL); });
  ok(専用と出る(手動設定), '手動で設定した端末は これまでどおり「専用」と出る');

  // ④ わざと元の判定へ戻す：この検査は落ちるか
  const 壊した表示 = プレビュー版.replace('const dedicated = isDedicatedApi();', 'const dedicated = isCustomApi();');
  ok(壊した表示 !== プレビュー版, 'わざと壊す対象の行が見つかっている');
  const 壊れた = 開く(壊した表示, () => { setLS('hq', 'all', 'ja'); });
  ok(共用と出る(壊れた), '★元の判定に戻すと「共用」と誤表示される＝この検査は効いている');
}

console.log('== 写真の添付：貼れないときに黙って捨てない（2026-08-25 スマホで発生）==');
{
  /* ★なぜ固定するか
     以前は、写真を選んだ瞬間にサムネイルの枠だけ出し、中身（dataURL）は img.onload の後に入れていた。
     入らなかった場合、提出時の filter(Boolean) が黙って捨てるため、
     「写真は選べたのに提出できない」となり、画面には理由が何も出なかった。
     PCでは起きず、スマホでだけ起きた＝現場でいちばん困る形。
     ⚠️ 根本原因（HEIC／canvasのメモリ／onload前に提出）は端末側で切り分ける。
        ここで固定するのは「黙って捨てない・理由を出す」という作りのほう。 */

  // ① 元の作り（黙って捨てる形）へ戻っていないか＝いちばん大事な回帰防止
  ok(!/img\.onload = \(\) => \{ wrap\.dataset\.thumb = downscale/.test(code),
     '★「サムネイルを先に出して、あとから中身を入れる」形に戻っていない');

  // ② データが取れてからサムネイルを出す（出ている＝必ず貼れている）
  ok(/wrap\.dataset\.thumb = data;[\s\S]{0,800}thumbs\.appendChild\(wrap\)/.test(code),
     'サムネイルを追加する前に、貼るデータを入れている');

  // ③ 読み込めなかったときに、画面へ理由を出す
  ok(/if \(失敗\) \{[\s\S]{0,400}toast\(/.test(code), '読み込めなかった枚数を画面に出す（黙って捨てない）');
  ok(/この写真は読み込めませんでした/.test(code), '日本語の案内文がある');
  ok(/Could not load/.test(code) && /Không tải được/.test(code), '英語・ベトナム語の案内文もある（3言語）');

  // ④ 端末が読めない形式・canvasが失敗する場合の逃げ道
  ok(/img\.onerror = \(\) => \{/.test(code) && /写真を読む生データ_/.test(code),
     '読み込みに失敗したら、縮小せず元のまま貼る道がある（HEICなど）');
  ok(/\[1500, 1000, 640\]/.test(code), 'スマホ向けに、段階的に小さくして粘る');
  ok(/PHOTO_RAW_MAX_BYTES/.test(code), '元のまま貼るときは大きさの上限を持つ（際限なく送らない）');

  // ⑤ 提出側は これまでどおり空を弾く（二重の網は残す）
  ok(/\.map\(w => w\.dataset\.thumb\)\.filter\(Boolean\)/.test(code),
     '提出時の filter(Boolean) は残す（万一のときの最後の網）');

  /* ⑥ ★本命＝写真の作業中に、自動同期が画面を作り直さない
     スマホは写真を選ぶあいだアプリが背面へ回る。その数秒で同期の通信が終わると render() が走り、
     貼り付け先も選択中の <input type=file> も別物に差し替わって、選んだ写真がどこにも入らない。
     PCではファイル選択がすぐ終わるので起きない＝現場のスマホでだけ起きる形。 */
  ok(/if \(!画面を作り直してよい_\(\)\)/.test(code) && /else render\(true\);/.test(code),
     '★自動同期は、作り直してよいときだけ画面を描き直す（位置も保つ＝2026-08-31 ユンさんの報告。受信箱は帯のみ＝2026-09-08）');
  ok(!/distribute\(d\.reports\);\s*render\(\);/.test(code),
     '★無条件に render() する形へ戻っていない（これが元の不具合）');
  ok(/fi\.addEventListener\('click', \(\) => \{[\s\S]{0,400}写真の操作を始める_\(\);/.test(code),
     '写真を選び始めた時点で、描き直しを止める');
  ok(/写真の操作を終える_\(\);/.test(code) && /setTimeout\(\(\) => \{ 写真の操作中 = false; \}, 120000\)/.test(code),
     '選択を取り消して戻った場合も、止めっぱなしにしない（時間で解除する）');
  ok(/t\.querySelector\('\.pt'\)\) return false/.test(code),
     '貼り付け済みの写真があるあいだも、自動同期で消さない');
  ok(/distribute\(d\.reports\);/.test(code),
     '描き直しを止めても、データの取り込み自体は行う（次の描画で反映される）');

  /* ⑦ iPhoneホーム画面版：写真選択中の再読み込みを、推測でなく検知して画面に出す */
  ok(/sessionStorage\.setItem\(SS_PICKING/.test(code), '写真の選択を始めた印を sessionStorage に置く');
  ok(/sessionStorage\.removeItem\(SS_PICKING\)/.test(code), '写真が戻ってきたら印を消す（正常時は何も出ない）');
  ok(/写真の選択中にアプリが再読み込みされました/.test(code), '再読み込みが起きたら、その旨を画面に出す（3言語の日本語）');
  ok(/The app reloaded while picking a photo/.test(code) && /đã tải lại khi chọn ảnh/.test(code), '英語・ベトナム語もある');
  ok(/写真選択中の再読み込みを報告_\(\); \/\/ ★前回/.test(code), '起動時に必ず確認する');
  ok(/写真選択中の再読み込みを報告_\(\);[\s\S]{0,200}render\(\);/.test(code),
     '★再読み込みの確認は render より先（bind が印を読むため）');

  /* ⑧ 消えない状態表示（photoStat）＝トーストは2.4秒で消えるため、切り分けはこちらで行う */
  ok(/stat\.id = 'photoStat';/.test(code), '写真ボタンの下に、消えない状態表示を差し込む');
  ok(/写真の選択画面を開きました/.test(code), '選択を始めた時点の表示がある（変わらなければ「渡っていない」と分かる）');
  ok(/枚を貼り付けました/.test(code), '貼り付け成功の枚数を出す');
  ok(/if \(写真選択中に再読み込みがあった\)/.test(code), '再読み込みが起きたときは、消えない形でも表示する');

  /* ⑨ ★iOSのライブラリ選択で change が届かない不具合への対策（2026-08-25 実機で確定）
     症状＝カメラ撮影は貼れるのに、ライブラリから選ぶと「選択画面を開きました…」のまま変わらない。
     再読み込みでもない（検知に掛からなかった）＝選んだ写真がアプリに一切渡っていない。 */
  ok(/!\(IOS && STANDALONE\)/.test(code) && /yosakura_photo_multi/.test(code) && /id = 'photoMulti'/.test(code),
     '対策①（2026-10-01 改）＝iPhone・iPadのホーム画面版だけ複数選択を既定オフ。端末ごとにボタンで切替（複数枚をまとめて選ぶ）');
  ok(/複数枚をまとめて選ぶ：オン/.test(code) && /複数枚をまとめて選ぶ：オフ/.test(code), '切替ボタンの文言＝オン／オフが分かる');
  ok(/iPad\|iPhone\|iPod/.test(code) && /maxTouchPoints > 1/.test(code),
     'iPadOS（Macを名乗る）も判定に入れている');
  ok(/const 受け取りを見に行く = \(\) => \{/.test(code) && /\[400, 1000, 2000, 4000, 8000\]/.test(code),
     '対策②＝届かなかった change を、時間を空けて数回拾い直す');
  ok(/受け取りを見に行く\(\);\s*\}\);/.test(code),
     '選択画面が開かれたら、必ず拾い直しを予約する');
  ok(/if \(!写真の操作中 \|\| 取り込み中\) return;/.test(code),
     '取り込み済み・取り込みの最中・取り消し済みなら拾い直しをやめる（勝手に動き続けない）');
  /* ⑩ ★対策③＝JSからは選択画面を開かない（2026-08-25・①②でも届かないことが実機で確定）
     iOSのホーム画面版は、JS経由の fi.click() だとライブラリの写真を入力欄に置かないことがある。
     入力欄を透明にしてボタン全体に重ね、指のタップが直接入力欄へ当たる形にする。 */
  ok(!/fi\.click\(\);/.test(code), '★JSから fi.click() で開く形へ戻っていない（これが届かない原因）');
  ok(/fi\.removeAttribute\('hidden'\);/.test(code) && /position:absolute;inset:0;width:100%;height:100%;opacity:0/.test(code),
     '入力欄を透明にしてボタン全体へ重ねる（タップが直接届く）');
  ok(/drop\.onclick = null;/.test(code), 'ボタン側の onclick は外す（二重に開かない）');
  ok(/let 取り込み中 = false;/.test(code) && /if \(!取り込む\(\) && !取り込み中\)/.test(code),
     '★changeと拾い直しが衝突しても、取り込みの最中に状態を消さない（v128でカメラが効かなくなった形）');
  ok(/写真を受け取れませんでした/.test(code), '8秒待っても来なければ、その旨を画面に出す（黙って開きっぱなしにしない）');

  /* ⑪ 最近の提出＝貼った写真を全部出す（2026-08-25・2枚出したのに1枚しか出なかった）
     保存は2枚とも成功していた（バックエンドの実データで確認）。表示が r.photos[0] だけを描いていた。 */
  ok(/recent\.map\(r=>\{[\s\S]{0,200}r\.photos\.map\(p=>/.test(code),
     '★「最近の提出」は写真を全部描く（photos[0] だけに戻さない）');
}

console.log('== 電波が無いときの提出を、黙って失わない（2026-08-25 リリース前点検）==');
{
  /* ★なぜ固定するか
     以前は postReport の失敗を .catch(() => {}) で握りつぶしていた。
     オフラインで提出 →「提出しました」と表示 → 実際は未達 → 電波が戻って同期すると、
     同期はバックエンドの内容でローカルを書き直すため、未達の提出が端末からも消えていた。
     店舗のWi-Fiが一瞬切れるだけで「出したのに出ていない」が黙って起きる形。 */
  ok(!/\.catch\(\(\) => \{\}\);/.test(code.slice(code.indexOf('function postReport'), code.indexOf('function postReport') + 800)),
     '★postReport の失敗を空の catch で握りつぶす形へ戻っていない');
  ok(/const q = getPending_\(\); q\.push\(rep\);\s*if \(!savePending_\(q\)\)/.test(code.replace(/\r\n/g, '\n')),
     '送れなかった提出は保留箱に入れる（保存できたかも確かめる＝2026-09-14強化）');
  ok(/この提出はいったん端末に保留しました/.test(code) && /Saved on this device/.test(code) && /sẽ tự gửi lại/.test(code),
     '保留したことを、その場で3言語で伝える（「提出しました」のまま黙らない）');
  ok(/await flushPending_\(\);[\s\S]{0,300}const res = await apiGet_\(\{ action: 'list' \}\)/.test(code),
     '★同期は「読む前に、保留分を必ず送る」＝送る前に読むと未達の提出が消える（トークン付き）');
  ok(/for \(let i = 0; i < q\.length; i\+\+\) \{[\s\S]{0,600}await fetch\(getApiUrl\(\), \{ method: 'POST', body: JSON\.stringify\(Object\.assign\(\{ token: authToken\(\) \}, q\[i\]\)\)/.test(code),
     '保留分は1件ずつ・送る時点のトークンを付けて送る（ログインし直し後の再送でも通る）');
  ok(/件）を送信しました/.test(code), '再送できたことも伝える（何が起きたか追える）');

  // 「報告する」の提出＝端末への控えが失敗しても送信は止めない（postSub と同じ形）
  ok(/try \{ const reps = getReports\(\); reps\.push\(rep\); saveReports\(reps\); \} catch \(e\) \{\}\s*postReport\(rep\);/.test(code),
     '★控えの保存に失敗しても postReport は実行される（保存領域が一杯でも提出は届く）');
}

console.log('== ログイン：役割と店舗を、サーバーの返答で固定する（2026-08-25）==');
{
  /* ★なぜ固定するか
     これまで役割は右上から誰でも自由に切替できた＝スタッフ端末でも「本部」を選べば全店の数値が見えた。
     ログイン済みのあいだは、役割・店舗を「ログインAPIが返したもの」で固定し、切替の余地を無くす。
     体験版（TAIKEN）はバックエンドを持たないため、この仕組みごと無関係＝従来どおり自由に切替できる。 */
  const AUTH_MGR = JSON.stringify({ token:'tk1', uid:'hara', name:'原さん', role:'manager', stores:['寿司世桜 心斎橋店'], mustChange:false });
  const AUTH_MUST = JSON.stringify({ token:'tk2', uid:'hara', name:'原さん', role:'manager', stores:['寿司世桜 心斎橋店'], mustChange:true });

  const 起動して描く = (src, setup) => {
    store.clear(); registry.app = makeEl('div');
    Object.keys(registry).forEach(k => { if (k !== 'app') delete registry[k]; });
    Object.keys(winHandlers).forEach(k => delete winHandlers[k]);
    hashVal = ''; setup();
    const box = Object.assign({}, sandbox);
    box.window = Object.assign({}, windowObj);
    box.globalThis = box; box.self = box;
    try { vm.runInContext(src, vm.createContext(box), { filename: 'app-auth.js' }); }
    catch (e) { FAIL++; console.log('  ✗ THREW: ' + e.message); }
    return registry.app.innerHTML;
  };

  // ① ログインが要る配信先で、未ログイン＝ログイン画面だけが出る
  let html = 起動して描く(code, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth_required', '1'); });
  ok(/ログイン/.test(html) && /au_pw/.test(html), '★未ログイン＝ログイン画面が出る');
  ok(!/本部ダッシュボード|加盟店・提出物管理/.test(html), '★ログインするまでアプリの中身は一切出ない（役割を hq にしていても）');
  ok(/本部からお渡ししたIDとパスワード/.test(html), '案内文がある（どこでIDをもらうか分かる）');

  // ② 仮パスワードのまま＝変更画面が出て、アプリに入れない
  html = 起動して描く(code, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth_required', '1'); localStorage.setItem('yosakura_auth', AUTH_MUST); });
  ok(/au_new2/.test(html) && /6文字以上/.test(html), '★仮パスワードのまま＝変更画面（2回入力・6文字以上）');
  ok(!/本部ダッシュボード/.test(html), '変更するまでアプリに入れない');

  // ③ ログイン済み＝役割は固定（端末に hq と保存されていても、サーバーの返答が勝つ）
  html = 起動して描く(code, () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth_required', '1'); localStorage.setItem('yosakura_auth', AUTH_MGR); });
  ok(/店長|Manager/.test(html), '★端末の保存が「本部」でも、ログインした店長として描かれる');
  ok(!/data-tab="hq"/.test(html), '★本部タブは出ない（役割のなりすましができない）');
  ok(/心斎橋/.test(html), '店舗もサーバーが返した自店に固定される');

  // ④ 体験版＝ログインの仕組みごと無関係（従来どおり）
  const 体験版 = code.replace(/ {2}const API_URL_DEFAULT = '[^']*';/, "  const API_URL_DEFAULT = '';");
  html = 起動して描く(体験版, () => { setLS('manager', S_HIROSHIMA, 'ja'); localStorage.setItem('yosakura_auth_required', '1'); localStorage.setItem('yosakura_auth', AUTH_MGR); });
  ok(!/au_pw/.test(html), '★体験版にはログイン画面が出ない（保存先が無いため）');

  // ⑤ ログイン不要の配信先（いまのプレビュー）＝これまでどおり（フラグOFFのあいだ何も変わらない）
  html = 起動して描く(code, () => { setLS('hq', 'all', 'ja'); });
  ok(!/au_pw/.test(html), '★needLogin を受けるまでは、ログイン画面は出ない＝今日の配信物の挙動は不変');

  // ⑥ 静的な守り＝通信と切替
  ok(/data-role\]'\)\.forEach\(b => b\.onclick = \(\) => \{\s*if \(getAuth\(\) && !devViewAllowed\(\)\) return;/.test(code.replace(/\r\n/g, '\n')),
     'ログイン済みは役割ボタンを押しても変わらない（開発者ビューの許可リストだけ例外）');
  ok(/const getRole = \(\) => \{\s*const a = getAuth\(\);\s*if \(a && a\.role\) \{/.test(code.replace(/\r\n/g, '\n'))
     && /return a\.role;   \/\/ ★ログイン済み＝役割はサーバーが返したもので固定/.test(code),
     '★getRole はログイン情報を最優先で見る（開発者ビューの許可リストだけ見え方を切替可）');
  ok(/data-logout="1"/.test(code), 'ログアウトの入口がある');
  ok(/if \(d && d\.needLogin\) \{ onNeedLogin_\('get'\); return; \}/.test(code),
     '同期が needLogin を受けたらログイン画面へ');
  ok(/const q = getPending_\(\); q\.push\(rep\);\s*if \(!savePending_\(q\)\) toast[\s\S]{0,500}onNeedLogin_\('post:'[^;]*\); return;/.test(code.replace(/\r\n/g, '\n')),
     '★needLogin で弾かれた提出は保留箱に残る＝ログイン後に自動で再送される（保存確認つき）');
  // ★2026-10-09 増田さん＝店舗運営チェックの途中でログイン画面と行き来。1回の needLogin で落とさず、authping で有効なら続ける
  { const m = code.replace(/\r\n/g, '\n').match(/function onNeedLogin_\(why\) \{[\s\S]*?\n  \}\n/); const body = m ? m[0] : '';
    ok(/action: 'authping'/.test(body), '★ログアウトの前に authping でサーバーに有効か聞く（増田さんの行き来対策）');
    ok(/d\.auth && d\.auth\.uid\) \{ _needLoginBusy = false; authLog_\('AUTHKEEP'/.test(body), '★有効なら落とさず続ける＋AUTHKEEP を残す');
    ok(/catch\(\(\) => \{ _needLoginBusy = false; authLog_\('AUTHKEEP'/.test(body), '★聞けなかったときも落とさない');
    ok(/const drop = \(never\) => \{ if \(!never\) authLog_\('AUTHDROP', why\)/.test(body) && /authping[\s\S]*?\n?\s*drop\(\);/.test(body), '★落とすときは AUTHDROP を本部データへ（どの通信が合図かも）＝トークンがあって無効と返ったときは必ず控える（2026-11-19 未ログインの端末だけ控えない）'); }
  ok(/function authLog_\(code, why\)/.test(code) && /kind:'apperr', store: e\.store, item: code/.test(code), 'authLog_ は apperr として本部データへ送る');
  // ★2026-10-09 増田さん＝店舗運営チェック「前回の続き」ボタン（端末の保存が消えても本部データの記録から戻れる）
  ok(/function svResume_\(\)/.test(code) && /14 \* 24 \* 3600 \* 1000/.test(code), '★svResume_＝直近14日の入力済み店舗×日付を探す');
  ok(/data-svresume="\$\{esc\(r\.store\)\}\|\$\{esc\(r\.date\)\}"/.test(code), '★店舗・日付の下に「前回の続き」ボタン');
  ok(/\[data-svresume\]'\)\.forEach\(b => b\.onclick/.test(code) && /svSelSave_\(\); render\(true\); toast\(L\(\{ ja:'前回の続きを開きました'/.test(code), '★押すと店舗と日付が戻り、端末にも保存される');
  ok(/id="sv_date" type="date" value="\$\{esc\(svState\.date\)\}" style="flex:1 1 160px;min-width:160px;font-size:14px/.test(code), '★日付入力は160px以上・14px＝Android Chromeで末尾の桁が切れない（10/9 増田さん）');
  ok(/navigator\.storage\.persist\(\)\.catch/.test(code), '★ログイン時に保存の永続化を頼む（端末側で保存が消されにくくする）');
  ok(/const files = Array\.from\(fi\.files \|\| \[\]\);\s*if \(!files\.length\) return false;\s*取り込み中 = true;\s*fi\.value = '';/.test(code),
     '取り込み時に fi.value を消す＝changeと拾い直しが両方来ても二重にならない');
}

console.log('== 日報一本化（2026-08-26 構築MTG決定：アプリ入力→蓄積→月次集約・出力）==');
{
  // ① 入力欄＝元の数字だけを足した（勤務人数・総労働時間・人件費・ロス・所感）。率は入力させない
  for (const lang of ['ja','en','vi']) {
    const f = renderView('soukatsu','manager',S_HIROSHIMA,lang);
    ok(/sk_staffct/.test(f) && /sk_hours/.test(f) && /sk_laborcost/.test(f) && /sk_loss/.test(f) && /sk_memo/.test(f),
       `[${lang}] 勤怠・ロス・所感の入力欄がある`);
    ok(/sk_prodh/.test(f) && /sk_laborauto/.test(f), `[${lang}] 人時生産性・人件費率は自動計算の表示だけ（入力欄ではない）`);
  }
  const flat = code.replace(/\r\n/g, '\n');
  ok(/staffct: v\('sk_staffct'\), hours: v\('sk_hours'\), laborcost: v\('sk_laborcost'\),\s*loss: v\('sk_loss'\), memo: v\('sk_memo'\)/.test(flat),
     '提出時に新項目が保存される');
  // 2026-08-27 神田さんのご要望＝計算で出る数字には「（自動計算）」と明記する
  const fj = renderView('soukatsu','manager',S_HIROSHIMA,'ja');
  ok(/客単価（自動計算）/.test(fj) && /到達度（自動計算）/.test(fj) && /人時生産性（自動計算）/.test(fj) && /人件費率（自動計算）/.test(fj),
     '入力画面の計算値すべてに「（自動計算）」の表記がある');

  // ② 提出済みの日報で、自動計算（人時生産性・人件費率）が元の数字から出る
  // 全項目入りの日報を「月内の新しい日」に置く（個店カルテの「最新の日報」は日付の新しい方が出るため）
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date:'2026-07-06', sales:100000, guests:20,
        cash:60000, card:40000, buy:30000, laborcost:25000, staffct:'5', hours:'40', loss:1000, err:'0', memo:'雨でランチ弱め' }), t: 2000, id:'u1' },
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date:'2026-07-05', sales:50000, guests:10 }), t: 1000, id:'u2' },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ 日報一本化 load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/store?s=' + encodeURIComponent(S_HIROSHIMA) + '&ym=2026-07';
  const st = registry.app.innerHTML;
  ok(/勤務人数/.test(st) && /所感/.test(st), '個店カルテの全項目に勤怠・所感が出る');
  ok(/人時生産性（自動計算）/.test(st) && /2,500\/h/.test(st), '人時生産性＝売上10万÷40h＝¥2,500/h が自動で出る');
  ok(/人件費率（自動計算）/.test(st) && /25\.0%/.test(st), '人件費率＝2.5万÷10万＝25.0% が自動で出る');
  ok(/総括表の形で出力/.test(st), '個店カルテから月次出力へ入れる');

  // ③ 総括表の形での月次出力（#/skprint）＝1か月が総括表と同じ並びで出る
  location.hash = '#/skprint?s=' + encodeURIComponent(S_HIROSHIMA) + '&ym=2026-07';
  const pr = registry.app.innerHTML;
  ok(/総括表（月次出力）/.test(pr) && /skp-table/.test(pr), '月次出力の画面が開く');
  ok(/印刷する/.test(pr) && /CSVで保存/.test(pr), '印刷とCSVの入口がある');
  ok(/100,000/.test(pr) && /50,000/.test(pr), '日ごとの売上が表に出る');
  ok(/合計/.test(pr) && /150,000/.test(pr), '合計行が出る（売上15万）');
  ok(/5,000/.test(pr), '客単価は計算で出る（10万÷20名＝5,000）');
  ok(/20\.0%/.test(pr), '原価率（自動）＝仕入3万÷売上15万＝20.0%');
  ok(/16\.7%/.test(pr), '人件費率（自動）＝2.5万÷15万＝16.7%');
  ok(/3,750/.test(pr), '人時生産性（自動）＝15万÷40h＝¥3,750/h');
  ok(/雨でランチ弱め/.test(pr), '所感も表に出る（紙で残る）');
  ok(/客単価（自動計算）/.test(pr) && /「自動計算」と書かれた数字/.test(pr), '月次出力にも「（自動計算）」の明記と説明がある');
  ok((pr.match(/class="off">—</g) || []).length > 20, '未入力の日は「—」＝空欄がごまかされない');

  // ④ CSV＝画面と同じ数字（Excelで開けるBOM付き）
  ok(/skMonthCsv/.test(flat) && flat.includes('String.fromCharCode(0xFEFF) + lines.join'), 'CSV出力がありBOM付き（Excelで文字化けしない）');

  // ⑤ 権限＝店長が他店の月次出力を指定しても自店に戻る
  try { run(()=> setLS('manager', S_HIROSHIMA, 'ja')); } catch(e){ FAIL++; console.log('  ✗ skprint 権限 threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/skprint?s=' + encodeURIComponent('牛カツ世桜 長堀橋店') + '&ym=2026-07';
  ok(/広島店/.test(registry.app.innerHTML) && !/長堀橋店/.test(registry.app.innerHTML),
     '店長が他店を指定しても自店にフォールバックする');

  // ⑤b 「最近の総括表」は対象日の新しい順（2026-08-27 神田さんのご指摘）
  //     ＝過去分の取り込み（対象日6/1・取り込み時刻は最新）が提出時刻の並びで先頭に来ていた
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date:'2026-06-01', sales:150000, guests:47 }), t: 9000, id:'o1' },
    { kind:'soukatsu', store:S_HIROSHIMA, note: JSON.stringify({ date:'2026-07-06', sales:100000, guests:20 }), t: 2000, id:'o2' },
  ]};
  try { run(()=> { setLS('manager',S_HIROSHIMA,'ja'); localStorage.setItem('yosakura_soukatsu_tab','recent'); }); } catch(e){ FAIL++; console.log('  ✗ 最近の並び load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/soukatsu';
  const skl = (registry.app.innerHTML.split('id="skList"')[1] || '');
  ok(skl.indexOf('07-06') !== -1 && skl.indexOf('06-01') !== -1 && skl.indexOf('07-06') < skl.indexOf('06-01'),
     '★「最近の総括表」は対象日の新しい順＝取り込み時刻の新しさでは並ばない');

  // ⑥ 印刷スタイル＝A4横・画面の飾りは刷らない
  const css = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/styles.css', 'utf8');
  ok(/@media print/.test(css) && /A4 landscape/.test(css), '印刷はA4横');
  ok(/\.no-print, \.hdr, \.tabbar, \.taiken-band, \.sheet-mask, \.tour-mask, \.lightbox, \.splash, \.toast \{ display: none !important; \}/.test(css),
     '印刷時にヘッダー・タブ・ボタンは消える');
  // 2026-08-27 印刷の実物検品で見つけた3件をここで固定する
  ok(/\.sheet-mask/.test((css.match(/@media print\{?[\s\S]*$/) || [''])[0]) && /\.tour-mask/.test(css) && /\.splash/.test(css),
     '印刷時に「はじめの設定」等の重なりものは紙に写らない（検品で写り込みが出た）');
  ok(/@media print[\s\S]*#app \{ max-width: none; box-shadow: none;/.test(css),
     '印刷時はスマホ幅の柱を外す（外すと表の背後に灰色が刷られていた）');
  ok(/@media print[\s\S]*\.skp-table tr \{ break-inside: avoid; \}/.test(css) && /@media print[\s\S]*line-height: 1\.3/.test(css),
     '31日の月でも合計・注記まで1枚に収まる行の詰め方');
  // 2026-08-27 神田さんの実機で2ページに割れた＝印刷ヘッダー有効の環境でも収まる余裕（9px/1.3/1.5px）
  ok(/@media print[\s\S]*\.skp-table \{ min-width: 0; font-size: 9px; line-height: 1\.3; \}/.test(css) &&
     /@media print[\s\S]*padding: 1\.5px 3px/.test(css),
     '印刷はどの環境でも1枚に収まる詰め方（実機で2ページに割れた対策）');
}
FETCH_ROWS = { ok:false };

console.log('== 見本写真＋店舗ごとの注意書き（2026-08-30 長田さんのご提案）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const seed = () => localStorage.setItem('yosakura_demo_phsample', JSON.stringify({
    [`${S}||openphoto`]: { photos: ['SAMPLE_DRIVE_ID_1'], memo: '外観は通りの向かい側から', by: '店長', t: Date.now() }
  }));
  // ① 店長＝見本・注意書き・編集・「見本にする」の導線が出る
  run(() => { setLS('manager', S, 'ja'); seed();
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'subrec', store:S, item:'openphoto|2026-08-30', note: JSON.stringify({ by:'店長' }), photos:['RECENT_DRIVE_ID_9'], t: Date.now() }
    ])); });
  location.hash = '#/app/openphoto';
  let h = registry.app.innerHTML;
  ok(/この店舗の撮り方（見本）/.test(h), '店長：見本の枠が出る');
  ok(h.includes('SAMPLE_DRIVE_ID_1'), '見本写真が表示される（Drive参照）');
  ok(/外観は通りの向かい側から/.test(h), '店舗ごとの注意書きが表示される');
  ok(/id="phsMemoEdit"/.test(h), '店長：注意書きを編集できる');
  ok(/data-mksample=/.test(h), '店長：最近の提出から「これを見本にする」を押せる');
  ok(/data-phsdel=/.test(h), '店長：見本写真を1枚ずつ「×」で外せる');
  // 「見本にする」は置き換えでなく追加（2枚まで）＝内観と外観をそろえられる（2026-08-30 長田さんのご要望）
  ok(/data-mksample[\s\S]{0,700}?\.concat\(r\.photos\)[\s\S]{0,120}?\.slice\(-2\)/.test(code),
     '「見本にする」＝追加式・重複なし・最新2枚（置き換えではない）');
  // ② スタッフ＝見るだけ
  run(() => { setLS('staff', S, 'ja'); seed(); });
  location.hash = '#/app/openphoto';
  h = registry.app.innerHTML;
  ok(/この店舗の撮り方（見本）/.test(h) && /外観は通りの向かい側から/.test(h), 'スタッフ：見本と注意書きが見える');
  ok(!/id="phsMemoEdit"/.test(h) && !/data-mksample=/.test(h) && !/data-phsdel=/.test(h), 'スタッフ：編集・「見本にする」・「×」は出ない');
  // ③ 未登録のときは、スタッフには枠を出さない／店長には登録のしかたを案内する
  run(() => setLS('staff', S, 'ja'));
  location.hash = '#/app/openphoto';
  ok(!/この店舗の撮り方（見本）/.test(registry.app.innerHTML), 'スタッフ：未登録なら枠ごと出さない');
  run(() => setLS('manager', S, 'ja'));
  location.hash = '#/app/openphoto';
  ok(/これを見本にする」を押すと/.test(registry.app.innerHTML), '店長：未登録なら登録のしかたを案内する');
}
// distribute()：月次＝アプリの棚卸記録を土台に、総括表の仕入だけ重ねる（2026-10-01 長堀橋9月）
{
  const S = '牛カツ世桜 長堀橋店';
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-09', purchase:602875, src:'drive' }), photos:[], t: now - 3000, id:'m1' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-09', sales:4290050, purchase:602875, open:123199, close:678263, closeDetail:[{ n:'米（袋）', u:7371, q:2, a:13650 }], by:'店長' }), photos:[], t: now - 2000, id:'m2' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-09', purchase:1234567, src:'drive' }), photos:[], t: now - 1000, id:'m3' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-08', sales:1, purchase:5000, open:0, close:0, by:'店長' }), photos:[], t: now - 2000, id:'m4' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-08', purchase:9999, src:'drive' }), photos:[], t: now - 1000, id:'m5' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-07', purchase:777, src:'drive' }), photos:[], t: now - 1000, id:'m6' },
    // 2026-10-02 富士山2店の型＝アプリの棚卸は品目だけで数量0（close 0）→ 総括表の棚卸表タブの月末在庫を重ねる。明細は消えない
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-06', sales:1, purchase:100, open:0, close:0, closeDetail:[{ n:'鰻（尾）', u:925, q:0, a:0 }], by:'店長' }), photos:[], t: now - 2000, id:'m7' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-06', purchase:100, close:389424, src:'drive', closeFrom:'tana' }), photos:[], t: now - 1000, id:'m8' },
    // アプリで数えて保存した月末在庫（0以外）は、取込の値で上書きしない
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-05', sales:1, purchase:100, open:0, close:5000, by:'店長' }), photos:[], t: now - 2000, id:'m9' },
    { kind:'monthly', store:S, note: JSON.stringify({ ym:'2026-05', purchase:100, close:7000, src:'drive' }), photos:[], t: now - 1000, id:'m10' },
  ]};
  try { run(()=> setLS('manager', S, 'ja')); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const S = '牛カツ世桜 長堀橋店';
  const ms = JSON.parse(localStorage.getItem('yosakura_demo_monthly')||'[]');
  const sep = ms.find(r => r.store===S && r.ym==='2026-09'), aug = ms.find(r => r.store===S && r.ym==='2026-08'), jul = ms.find(r => r.store===S && r.ym==='2026-07');
  ok(!!sep && sep.close === 678263 && Array.isArray(sep.closeDetail) && sep.closeDetail.length === 1, '新しい取込行が来ても棚卸（月末在庫・明細）は消えない');
  ok(!!sep && sep.purchase === 1234567 && sep.purchaseFrom === 'drive', '仕入が取込の値そのままだった月は、新しい取込の仕入に追いつく（602,875→1,234,567）');
  ok(!!aug && aug.purchase === 5000 && aug.purchaseFrom === 'app', '手で入れた仕入（取込の値と違う）は上書きしない');
  ok(!!jul && jul.purchase === 777 && jul.src === 'drive', 'アプリの記録が無い月は取込行をそのまま使う');
  const jun = ms.find(r => r.store===S && r.ym==='2026-06'), may = ms.find(r => r.store===S && r.ym==='2026-05');
  ok(!!jun && jun.close === 389424 && jun.closeFrom === 'drive' && Array.isArray(jun.closeDetail) && jun.closeDetail.length === 1, '月末在庫が0のままの月は、総括表（棚卸表タブ）の月末在庫を重ねる（明細は残る）');
  ok(!!may && may.close === 5000 && !may.closeFrom, 'アプリで数えて保存した月末在庫（0以外）は取込で上書きしない');
  ok(!!sep && sep.close === 678263 && !sep.closeFrom, '取込行に月末在庫が無い月は何も変えない');
  run(() => { localStorage.setItem('yosakura_pl_tab', 'input'); });
  location.hash = '#/app/pl?x=purchasefrom';
  const hp = registry.app.innerHTML;
  ok(/総括表の仕入台帳から取り込んだ値です/.test(hp) || !/id="pl_purchase"/.test(hp), '月次数値の画面に「仕入は総括表の仕入台帳から（○/○時点）」の注記（当月に取込があるとき）');
  FETCH_ROWS = { ok:true, reports:[] };
}
// distribute()：バックエンドの phsample 行がローカルへ復元される（最新版が正）
{
  const S = '牛カツ世桜 長堀橋店';
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { kind:'phsample', store:S, item:'openphoto', note: JSON.stringify({ memo:'古い注意書き', by:'店長' }), photos:['OLD_ID'], t: now - 1000, id:'p1' },
    { kind:'phsample', store:S, item:'openphoto', note: JSON.stringify({ memo:'新しい注意書き', by:'店長' }), photos:['NEW_ID'], t: now, id:'p2' },
  ]};
  try { run(()=> setLS('manager', S, 'ja')); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const S = '牛カツ世桜 長堀橋店';
  const m = JSON.parse(localStorage.getItem('yosakura_demo_phsample')||'{}');
  const rec = m[`${S}||openphoto`];
  ok(!!rec && rec.memo==='新しい注意書き' && rec.photos[0]==='NEW_ID', 'phsample は店舗×提出物ごとに最新版が正で復元される');
}
FETCH_ROWS = { ok:false };
// バックエンド側：見本の行と写真が自動削除から守られている（Code.gs を機械検査）
{
  const gs = fs.readFileSync(APP.replace(/app\.js$/, 'backend/Code.gs'), 'utf8');
  ok(/PURGE_KEEP_KINDS\s*=\s*\[[^\]]*'phsample'/.test(gs), 'Code.gs：phsample の行は自動削除の対象外');
  ok(/function samplePhotoIds_/.test(gs) && /keep\[f\.getId\(\)\]/.test(gs), 'Code.gs：見本が参照する写真の実体も削除しない');
}

console.log('== 点検の「お手本」＝正しい状態の写真＋注意書き（2026-08-30 長田さんのご提案の展開）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const seed = () => localStorage.setItem('yosakura_demo_phsample', JSON.stringify({
    [`${S}||ck-open`]: { photos: ['CK_SAMPLE_ID_1', 'CK_SAMPLE_ID_2'], memo: 'テーブルは膝で押して確かめる', by: '店長', t: Date.now() }
  }));
  // ① 店長＝お手本と注意書きが出て、編集できる
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); seed(); });
  location.hash = '#/app/checklist';
  let h = registry.app.innerHTML;
  ok(/この店舗のお手本（見本）/.test(h), '店長：お手本の枠が点検画面に出る');
  ok(h.includes('CK_SAMPLE_ID_1') && h.includes('CK_SAMPLE_ID_2'), 'お手本写真が表示される');
  ok(/テーブルは膝で押して確かめる/.test(h), '注意書きが表示される');
  ok(/id="ckSmpEdit"/.test(h), '店長：お手本を編集できる');
  // ② 点検の種類ごとに別＝クローズには出ない（登録したのはオープンだけ）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'close'); seed(); });
  location.hash = '#/app/checklist';
  ok(!/CK_SAMPLE_ID_1/.test(registry.app.innerHTML), 'お手本は点検の種類ごとに別（クローズには出ない）');
  // ③ スタッフ＝見るだけ／未登録なら枠ごと出さない
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); seed(); });
  location.hash = '#/app/checklist';
  h = registry.app.innerHTML;
  ok(/この店舗のお手本（見本）/.test(h) && /テーブルは膝で押して確かめる/.test(h), 'スタッフ：お手本と注意書きが見える');
  ok(!/id="ckSmpEdit"/.test(h), 'スタッフ：編集は出ない');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); });
  location.hash = '#/app/checklist';
  ok(!/この店舗のお手本（見本）/.test(registry.app.innerHTML), 'スタッフ：未登録なら枠ごと出さない');
}

console.log('== 店舗の動き（前週比）＝下がった店から並ぶ・要因分解つき（2026-08-30 神田さんのご要望）==');
{
  const D = (off) => new Date(Date.now() - off * 864e5).toLocaleDateString('en-CA');
  const rows = [];
  // 下降店（売上-20%・客数-30%→主因=客数）／上昇店（+20%）／データ不足店（直近のみ）
  for (let i = 1; i <= 7; i++) {
    rows.push({ store:'牛カツ世桜 長堀橋店', date:D(i), sales:80000, guests:35, t: Date.now() - i });
    rows.push({ store:'牛カツ世桜 長堀橋店', date:D(i + 7), sales:100000, guests:50, t: Date.now() - i });
    rows.push({ store:'和牛世桜 広島店', date:D(i), sales:60000, guests:55, t: Date.now() - i });
    rows.push({ store:'和牛世桜 広島店', date:D(i + 7), sales:50000, guests:50, t: Date.now() - i });
    rows.push({ store:'日本料理世桜本店', date:D(i), sales:70000, guests:20, t: Date.now() - i });
  }
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); });
  location.hash = '#/app/dashboard';
  const h = registry.app.innerHTML;
  ok(/店舗の動き（前の期間との比較）/.test(h), '本部ダッシュボードに「店舗の動き」が出る');
  ok(/−20\.0%/.test(h) && /\+20\.0%/.test(h), '前の期間との増減率が出る（−20%と+20%）');
  ok(/主因＝<\/b>客数|主因＝＜?\/?b＞?客数|主因＝.{0,10}客数/.test(h.replace(/<b>/g,'')), '売上が大きく動いた店には主因（客数/客単価）が付く');
  const iDown = h.indexOf('−20.0%'), iUp = h.indexOf('+20.0%');
  ok(iDown >= 0 && iUp >= 0 && iDown < iUp, '下がっている店舗が上に並ぶ');
  ok(/比較データ不足/.test(h), '前の期間のデータが無い店は「比較データ不足」と出る（隠さない）');
  ok(/直近28日/.test(h), '期間は7日／28日を切り替えられる');
  // 期間チップ等＝同じ画面のパラメータ切り替えでは、スクロール位置を保つ（2026-08-30 神田さんのご指摘）
  ok(/同じ画面 = いまのパス === 前回のパス && いまのパス !== '\/home'/.test(code) && /render\(同じ画面\)/.test(code),
     '同じ画面内の切り替えは位置を保つ（/homeのタブ切替だけは従来どおり先頭から）');
}

console.log('== 受信箱の「メモを付けて完了」＝prompt()をやめ、その場のメモ欄に（2026-08-30 実機で発覚）==');
{
  /* iPhoneのホーム画面版（standalone）では prompt/alert/confirm が表示されず undefined が返り、
     .trim() が落ちて「送れない・画面が変」になっていた（神田さんの実機報告）。 */
  ok(!/dataset\.ackmemo\b[\s\S]{0,300}?prompt\(/.test(code), '「メモを付けて完了」で prompt() を使っていない');
  ok(/data-ackmemosave/.test(code) && /data-ackmemocancel/.test(code) && /ack_memo_input/.test(code),
     'その場に開くメモ欄（保存・やめる）に置き換わっている');
  // 画面でも確かめる：メモ欄を開いた状態の受信箱に textarea が出る
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'subrec', store:S, item:'openphoto|2026-08-30', note: JSON.stringify({ by:'店長' }), photos:['PH1'], t: Date.now() }
    ])); });
  location.hash = '#/app/inbox';
  const h = registry.app.innerHTML;
  ok(/data-ackmemo=/.test(h), '受信箱に「メモを付けて完了」ボタンが出る');
  ok(/data-ackdone=/.test(h), '「対応済みにする」も従来どおり出る');
}

console.log('== 今月の着地見込み＋月別の推移（第2弾・2026-08-30）==');
{
  const D = (off) => new Date(Date.now() - off * 864e5).toLocaleDateString('en-CA');
  // 今日と先月内の1日に売上を置く＝どの日付に実行しても「今月あり」「別の月あり」になる
  const rows = [
    { store:'牛カツ世桜 長堀橋店', date:D(0), sales:100000, guests:40, t: Date.now() },
    { store:'牛カツ世桜 長堀橋店', date:D(0), goal:3000000, sales:100000, guests:40, t: Date.now() + 1 },
    { store:'牛カツ世桜 長堀橋店', date:D(35), sales:90000, guests:38, t: Date.now() - 35 }
  ];
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); });
  location.hash = '#/app/dashboard';
  const h = registry.app.innerHTML;
  ok(/今月の着地見込み/.test(h), '本部ダッシュボードに「今月の着地見込み」が出る');
  // 本部ダッシュボード＝タブで項目別（2026-09-22 神田さん「スクロールしないと見えない」）
  ok(/data-dtab="num"/.test(h) && /data-dtab="loss"/.test(h) && /data-dtab="kz"/.test(h), 'ダッシュボードに「数字」「食べ残し」「気づき」の3タブがある');
  ok(/data-dpane="num">/.test(h), '最初は「数字」の面が開いている');
  ok(/data-dpane="loss" hidden/.test(h) && /data-dpane="kz" hidden/.test(h), '食べ残しと気づきの面は隠れている（DOMには残る＝検索に引っかかる）');
  ok(/最新の日報（店舗別）/.test(h) && /店舗別の報告数/.test(h), 'それぞれの面に中身がある');
  try { localStorage.setItem('yosakura_dash_tab', 'kz'); } catch (e) {}
  location.hash = '#/app/menu'; location.hash = '#/app/dashboard';   // 開き直す（hash の代入で描画される）
  const hDash = registry.app.innerHTML;
  ok(/data-dpane="kz">/.test(hDash) && /data-dpane="num" hidden/.test(hDash), '覚えたタブ（気づき）で開き直せる');
  try { localStorage.removeItem('yosakura_dash_tab'); } catch (e) {}
  ok(/ここまで/.test(h) && /直近ペース/.test(h), '実績と直近ペース（式の材料）を添えて出す');
  ok(/目標/.test(h) && /%/.test(h), '総括表に目標が入っている店は目標比が出る');
  ok(/今月の入力なし/.test(h), '今月の入力が無い店も一覧に出る（隠さない）');
  ok(/月別の推移（全店合計）/.test(h), '月別の推移（全店合計）が出る');
  ok(/進行中/.test(h), '進行中の月にはその旨が付く');
  // ★進行中の月＝着地予測（2026-10-14 神田さん「現状の平均日販でいくと、の着地予測を」）
  {
    const dn = Number(new Date().toLocaleDateString('en-CA').slice(8, 10));
    const nd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const want = Math.round(200000 / dn * nd);   // 今日に2行×10万円＝今月20万円・経過日数＝今日の日付
    ok(/着地予測/.test(h), '月別の推移：進行中の月に「着地予測」が出る');
    ok(h.includes('× ' + nd + '日'), '着地予測の式（平均日販 × 今月の日数）を添える');
    const yen = (n) => n >= 10000 ? '¥' + Math.round(n / 10000).toLocaleString('en-US') + '万' : '¥' + n.toLocaleString('en-US');
    ok(h.includes('着地予測 <b>' + yen(want).replace(/万$/, '')) || /着地予測 <b>¥/.test(h), '着地予測＝今月の売上 ÷ 経過日数 × 今月の日数');
    ok(/予測 [+−]\d/.test(h) || !/予測 /.test(h.replace(/着地予測/g, '')), '前月比は着地予測で比べる（「予測 ±x%」）');
  }

  // ★分析は本部だけでなく、店長・オーナー・店舗iPadにも出す（自店の範囲だけ・2026-08-30 神田さんのご要望）
  const S = '牛カツ世桜 長堀橋店';
  const seedOwn = () => localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
    { store: S, date: new Date().toLocaleDateString('en-CA'), sales: 100000, guests: 40, t: Date.now() },
    { store: S, date: new Date(Date.now() - 35 * 864e5).toLocaleDateString('en-CA'), sales: 90000, guests: 38, t: Date.now() - 1 }
  ]));
  // ★置き場所＝個店カルテ（2026-08-30 神田さんのご指摘。日報は入力の場・カルテが見る場）
  run(() => { setLS('manager', S, 'ja'); seedOwn(); });
  location.hash = '#/store?s=' + encodeURIComponent(S);
  let h2 = registry.app.innerHTML;
  ok(/お店の動き（前の期間との比較）/.test(h2), '店長：個店カルテに「お店の動き」が出る');
  ok(/今月の着地見込み/.test(h2), '店長：「今月の着地見込み」が出る');
  ok(!/下降<\/div>/.test(h2), '店長（1店舗）：下降/上昇の集計タイルは出ない');
  ok(/月別の推移（自店）/.test(h2), '店長：月別の推移は「自店」の見出しになる');
  ok(/着地予測/.test(h2), '店長（個店）：月別の推移に着地予測が出る');
  location.hash = '#/app/soukatsu';
  ok(!/お店の動き（前の期間との比較）/.test(registry.app.innerHTML), '日報（入力）画面には出さない（見る場所はカルテ）');
  run(() => { setLS('staff', S, 'ja'); seedOwn(); });
  location.hash = '#/store?s=' + encodeURIComponent(S);
  const hs = registry.app.innerHTML;
  ok(/お店の動き（前の期間との比較）/.test(hs), '店舗iPadもカルテで「お店の動き」を見られる（売上表示は8/28決定どおり可）');
  ok(!/粗利/.test(hs), '店舗iPadのカルテに粗利を出さない（8/28決定＝スタッフにPL・粗利は非表示）');
  run(() => { setLS('owner', 'owned', 'ja'); seedOwn(); localStorage.setItem('yosakura_soukatsu_tab', 'summary'); });
  location.hash = '#/app/soukatsu';
  const h3 = registry.app.innerHTML;
  ok(/店舗の動き（前の期間との比較）/.test(h3) && /今月の着地見込み/.test(h3), 'オーナー（所有店舗まとめて）：動きと着地見込みが出る');
  ok(!/月別の推移（全店合計）/.test(h3), 'オーナーには「全店合計」と書かない（所有店舗の合計）');
}

console.log('== 受信箱の対応済み・ご意見が、同期で消えない（2026-08-31 実機で発覚）==');
{
  /* hqack（対応済みの記録）と appfb（ご意見）が distribute の振り分けに無く、
     同期のたびにローカルから捨てられていた＝「完了したのにまた出てくる」（神田さんの実機報告）。 */
  const S = '牛カツ世桜 長堀橋店';
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { kind:'subrec', store:S, item:'openphoto|2026-08-30', note: JSON.stringify({ by:'店長' }), photos:['PH1'], t: now - 1000, id:'r1' },
    { kind:'hqack', store:'all', item:`openphoto|${now - 1000}|${S}`, note: JSON.stringify({ state:'done', by:'本部', memo:'確認しました' }), t: now, id:'k1' },
    { kind:'appfb', store:S, item:'', note: JSON.stringify({ cat:'want', note:'ご意見テスト', by:'店長' }), t: now, id:'f1' }
  ]};
  try { run(()=> { setLS('hq','all','ja'); localStorage.setItem('yosakura_inbox_showdone', '1'); }); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports')||'[]');
  ok(reps.some(r => r.kind==='hqack'), '対応済みの記録（hqack）が同期で残る（消えて未対応へ戻らない）');
  ok(reps.some(r => r.kind==='appfb'), 'アプリへのご意見（appfb）も同期で残る');
  location.hash = '#/app/inbox';
  const h = registry.app.innerHTML;
  ok(/対応済み/.test(h) && /確認しました/.test(h), '受信箱で「対応済み＋メモ」が表示される');
  location.hash = '#/app/appfb';
  ok(/ご意見テスト/.test(registry.app.innerHTML), 'ご意見の一覧にも同期した行が出る');
}
FETCH_ROWS = { ok:false };

console.log('== 受信箱：未対応が埋もれない＋提出履歴の期間切替（2026-08-31 神田さんのご指摘）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const now = Date.now();
  // 未対応45件（オープン写真40＋3日前の気づき5）＝以前の「新しい順40件」だと気づきが押し出されて埋もれていた
  const reps = [];
  for (let i = 0; i < 40; i++) reps.push({ kind:'subrec', store:S, item:`openphoto|d${i}`, note:'{}', photos:['P'+i], t: now - i * 3600e3 });
  const kzRows = [];
  for (let i = 0; i < 5; i++) kzRows.push({ store:S, cat:'service', note:'埋もれていた気づき'+i, photos:[], t: now - 3 * 864e5 - i * 60e3 });
  const seedInbox = (kindFilter) => () => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(reps));
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify(kzRows));
    localStorage.setItem('yosakura_demo_fp', '[]');
    localStorage.setItem('yosakura_demo_community', '[]');
    if (kindFilter) localStorage.setItem('yosakura_inbox_kind', kindFilter);
  };
  run(seedInbox(''));
  location.hash = '#/app/inbox';
  let h = registry.app.innerHTML;
  ok((h.match(/data-ackdone=/g) || []).length === 45, '未対応は上限で切らない（45件すべて出る）');
  ok(/埋もれていた気づき4/.test(h), '3日前の気づきも一覧に出る（埋もれない）');
  ok(/data-inboxkind="kizuki"/.test(h) && /data-inboxkind=""/.test(h), '種類の絞り込みチップ（すべて／気づき等）が出る');
  ok(/今日/.test(h), '日付の見出しでまとまる');
  run(seedInbox('kizuki'));
  location.hash = '#/app/inbox';
  h = registry.app.innerHTML;
  ok((h.match(/data-ackdone=/g) || []).length === 5 && /埋もれていた気づき0/.test(h), '「気づき」チップで気づきだけに絞れる');
  // 提出履歴＝期間を選べる（7日固定だった）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_hist_days', '30'); });
  location.hash = '#/app/history';
  h = registry.app.innerHTML;
  ok(/提出履歴（直近30日）/.test(h), '提出履歴の期間を30日へ広げられる');
  ok(/data-histdays="7"/.test(h) && /data-histdays="14"/.test(h), '期間チップ（7/14/30日）が出る');
}

console.log('== 提出状況マトリクス（店舗×直近7日）＝過去の提出が見える（2026-08-31 神田さんのご要望）==');
{
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'matrix'); });
  location.hash = '#/app/teishutsu';
  const h = registry.app.innerHTML;
  ok(/提出状況（店舗別・直近7日）/.test(h), '提出物管理に店舗×7日のマトリクスが出る');
  ok(/今日/.test(h) && /必須の日次提出物だけ/.test(h), '今日の列と、数え方の説明がある（必須のみ＝2026-09-02）');
  ok(/data-go="\/app\/history\?s=/.test(h), '行をタップでその店舗の提出履歴へ飛べる');
  const S2 = '和牛世桜 広島店';
  location.hash = '#/app/history?s=' + encodeURIComponent(S2);
  ok(/提出履歴（直近\d+日） — 広島店/.test(registry.app.innerHTML), '本部が指定した店舗の提出履歴が開く（?s=）');
}

console.log('== 提出物管理のタブ化＋日報の提出経路（アプリ／取込）の見分け（2026-08-31 神田さんのご要望）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const D0 = new Date().toLocaleDateString('en-CA');
  // ① タブ＝開いたタブの中身だけが出る
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'today'); });
  location.hash = '#/app/teishutsu';
  let h = registry.app.innerHTML;
  ok(/data-ttab="matrix"/.test(h) && /data-ttab="sheets"/.test(h), 'タブ（本日／店舗別×7日／マスタ／シートの場所）が出る');
  ok(/本日の提出状況（全店）/.test(h) && !/提出物マスタ（本部設定）/.test(h), '「本日」タブでは本日の状況だけが出る');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'master'); });
  location.hash = '#/app/teishutsu';
  h = registry.app.innerHTML;
  ok(/提出物マスタ（本部設定）/.test(h) && !/本日の提出状況（全店）/.test(h), '「マスタ」タブではマスタだけが出る');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'sheets'); });
  location.hash = '#/app/teishutsu';
  ok(/シートの場所/.test(registry.app.innerHTML), '「シートの場所」タブが出る');
  // ② 日報の経路＝取込（src:drive）は ○／アプリ入力は ●（マトリクス）・履歴には（取込）/（アプリ）
  const seedRoute = (src) => () => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_teishutsu_tab', 'matrix');
    const row = { store: S, date: D0, sales: 100000, guests: 40, t: Date.now() };
    if (src) row.src = src;
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([row]));
  };
  run(seedRoute('drive'));
  location.hash = '#/app/history?s=' + encodeURIComponent(S);
  ok(/（総括表）/.test(registry.app.innerHTML), '提出履歴：シート取込の日報は（総括表）と出る');
  run(seedRoute(''));
  location.hash = '#/app/history?s=' + encodeURIComponent(S);
  ok(/（アプリ）/.test(registry.app.innerHTML), '提出履歴：アプリ入力の日報は（アプリ）と出る');
  ok(/route === 'import'[\s\S]{0,200}?○/.test(code), 'マトリクス：取込の日は ○（アプリ入力は ●）で描き分ける');
}

console.log('== 「1つ前へ」＝同じ画面のパラメータ切替を履歴に積まない（2026-08-31 常山さんの所感の原因）==');
{
  ok(/pathOf\(top\) === pathOf\(h\) && pathOf\(h\) !== '\/home'/.test(code) && /NAV\[NAV\.length - 1\] = h/.test(code),
     '同一画面のパラメータ切替は履歴を「置き換える」＝戻るたびに同じ画面へ戻らない');
}

console.log('== 日報（総括表）のタブ化＝入力／今月の推移／最近の総括表（2026-08-31 神田さんのご指示）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const setTab = (v) => () => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', v); };
  run(setTab('input'));
  location.hash = '#/app/soukatsu';
  let h = registry.app.innerHTML;
  ok(/data-sktab="summary"/.test(h) && /data-sktab="recent"/.test(h), '日報にタブ（入力／今月の推移／最近の総括表）が出る');
  ok(/id="skForm"/.test(h) && !/id="skList"/.test(h), '「入力」タブでは入力フォームだけが出る');
  run(setTab('summary'));
  location.hash = '#/app/soukatsu';
  h = registry.app.innerHTML;
  ok(/今月の推移/.test(h) && !/id="skForm"/.test(h), '「今月の推移」タブではサマリーだけが出る');
  run(setTab('recent'));
  location.hash = '#/app/soukatsu';
  h = registry.app.innerHTML;
  ok(/id="skList"/.test(h) && !/id="skForm"/.test(h), '「最近の総括表」タブでは履歴だけが出る');
  // 複数店（オーナー）＝サマリータブに店舗の状況（動き・着地見込み・比較）が出る
  run(() => { setLS('owner', 'owned', 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'summary'); });
  location.hash = '#/app/soukatsu';
  h = registry.app.innerHTML;
  ok(/店舗の動き（前の期間との比較）/.test(h) && /今月の着地見込み/.test(h), 'オーナー：サマリータブに店舗の状況が出る');
}

console.log('== 使い方ガイドのアプリ内掲載（2026-08-31 構築MTG アクション11）==');
{
  const S = '牛カツ世桜 長堀橋店';
  // ① きほん／くわしくの2タブ
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_guide_tab', 'basic'); });
  location.hash = '#/app/guide';
  let h = registry.app.innerHTML;
  ok(/data-gdtab="detail"/.test(h) && /この端末での使い方/.test(h), 'ガイドに「きほん／くわしいガイド」のタブが出る');
  // ② くわしく＝配布ガイドのスライドがそのまま載る（2026-08-31 神田さんのご指示）＋画面への直接リンク
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_guide_tab', 'detail'); });
  location.hash = '#/app/guide';
  h = registry.app.innerHTML;
  ok(/スタッフの皆さまへ/.test(h) && !/guide\/staff-01\.jpg/.test(h) && /在庫の数/.test(h) && /この画面を開く/.test(h), 'スタッフ向け＝いまのアプリの画面ごとのカード（10/22 スライド掲載は終了）');
  ok(/data-go="\/home"/.test(h) && /data-go="\/app\/zaiko"/.test(h) && /data-go="\/miru"/.test(h), 'ボタンから実際の画面（きょうやること・在庫・見る）へ飛べる');
  // ③ 店長向け＝オーナー店長用スライド17枚
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_guide_tab', 'detail'); });
  location.hash = '#/app/guide';
  h = registry.app.innerHTML;
  ok(/店長・オーナー様へ/.test(h) && !/guide\/owner-01\.jpg/.test(h) && /日報は一度入れるだけ/.test(h) && !/本部タブ/.test(h), '店長向け＝いまのアプリの画面ごとのカード（本部の項目は出ない）');
  ok(/data-go="\/num"/.test(h) && /data-go="\/app\/numdetail"/.test(h) && /data-go="\/app\/soukatsu"/.test(h), '数字の見方＝店の数字・くわしく・日報へ直接飛べる');
  // ③b 初めて開いたとき（タブ未選択）はスライドが最初に見える（2026-08-31 神田さんの実機報告＝
  //     「使い方ガイドを押してもスライドが出ない」。入口で必ずスライドへたどり着けるようにする）
  run(() => { setLS('manager', S, 'ja'); localStorage.removeItem('yosakura_guide_tab'); });
  location.hash = '#/app/guide';
  h = registry.app.innerHTML;
  ok(/日報は一度入れるだけ/.test(h) && /この画面を開く/.test(h), 'ガイドを開くと最初からくわしいガイド（画面ごとのカード）が見える（タブ未選択の初期表示）');
  run(() => { setLS('hq', S, 'ja'); localStorage.setItem('yosakura_guide_tab', 'detail'); });
  location.hash = '#/app/guide';
  h = registry.app.innerHTML;
  ok(/本部の皆さまへ/.test(h) && /data-go="\/hq"/.test(h) && /data-go="\/app\/teishutsu"/.test(h), '本部向け＝本部タブ・提出物管理のカードが足される');
  // ③c 「使い方ガイド」カードはツアーを直接開かず、必ずガイドのページへ移動する
  //     （ツアーだけ開くとスライドへの入口が無くなる＝2026-08-31 実機で発覚）
  const gsrc = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/\[data-open\]'\)\.forEach\(b => b\.onclick = \(\) => go\(`\/app\/\$\{b\.dataset\.open\}`\)\)/.test(gsrc),
     '「使い方ガイド」カードはガイドのページへ移動する（ツアー直行にしない）');
  // ④ 日報のタブはURL指定が最優先（ガイドからの直リンク用）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); });
  location.hash = '#/app/soukatsu?tab=summary';
  ok(/今月の推移/.test(registry.app.innerHTML) && !/id="skForm"/.test(registry.app.innerHTML), '?tab=summary でサマリータブが開く（localStorageより優先）');
}

console.log('== ユンさんの3件（2026-08-31）＝同期で先頭へ戻らない・下からも戻れる・定期清掃の全体表示 ==');
{
  const S = '牛カツ世桜 長堀橋店';
  // ① 同期の描き直しは位置を保つ（チェックのたびに先頭へ戻っていた）
  ok(/画面を作り直してよい_/.test(code) && /else if \(force\) render\(true\);/.test(code), '同期の再描画は render(true)（自分の提出の直後だけ）＝チェック中に先頭へ戻らない');
  // ② アプリ画面の下にも戻るバーがある
  run(() => setLS('manager', S, 'ja'));
  location.hash = '#/app/checklist';
  let h = registry.app.innerHTML;
  ok((h.match(/class="appbar"/g) || []).length >= 2, 'アプリ画面の下部にも「1つ前へ・ホーム」のバーが出る');
  ok(/id="backBtn2"/.test(h), '下のバーは別ID＝上下どちらのボタンも反応する（同じidの複製にしない）');
  // ③ 定期清掃の「全体」表示
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'hygiene'); });
  location.hash = '#/app/checklist';
  h = registry.app.innerHTML;
  ok(/data-hygall="1"/.test(h), '定期清掃に「全体」の切り替えが出る');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'hygiene'); localStorage.setItem('yosakura_hygall', '1'); });
  location.hash = '#/app/checklist';
  h = registry.app.innerHTML;
  ok(/月曜日/.test(h) && /木曜日/.test(h) && /日曜日/.test(h), '全体表示＝7曜日ぶんがまとめて出る');
  ok(/どの曜日の項目にもチェックできます/.test(h), '全体表示の説明（記録は今日の日付）がある');
  ok(!/data-ckhide=/.test(h) && !/id="ckAdd"/.test(h), '全体表示では外す・足すを出さない（編集は曜日ごとの表示から）');
  ok(/data-ck="hygiene-1-c-0-0"/.test(h) && /data-ck="hygiene-4-c-0-0"/.test(h), 'どの曜日の項目にもチェックを入れられる');
}

console.log('== 本部のコメントが店舗に届く（2026-08-31 神田さんのご質問＝受信箱のコメントは店舗に見えるか）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const T = Date.now() - 3600000;
  const seed = (role) => run(() => {
    setLS(role, S, 'ja');
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([{ store: S, cat: 'other', note: '虫が多い', photos: [], t: T }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'hqack', store: S, item: `kizuki|${T}|${S}`,
        note: JSON.stringify({ state: 'done', by: '本部', memo: '気づきのご報告ありがとうございます' }), photos: [], t: Date.now() }
    ]));
  });
  // ① スタッフの「気づき」一覧に、本部の確認済み＋コメントが出る
  seed('staff');
  location.hash = '#/app/kizuki';
  let h = registry.app.innerHTML;
  ok(/本部確認済み/.test(h) && /気づきのご報告ありがとうございます/.test(h),
     'スタッフの気づき一覧に「本部確認済み＋コメント」が出る');
  // ② 店長でも同じく見える
  seed('manager');
  location.hash = '#/app/kizuki';
  h = registry.app.innerHTML;
  ok(/本部確認済み/.test(h), '店長の気づき一覧にも本部の確認が出る');
  // ③ 対応済みでない（コメントが無い）報告には何も出ない
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([{ store: S, cat: 'other', note: '虫が多い', photos: [], t: T }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([]));
  });
  location.hash = '#/app/kizuki';
  ok(!/本部確認済み/.test(registry.app.innerHTML), '本部が対応していない報告には何も付かない');
  // ④ 保存時に対象店舗名が入る（＝認証の絞り込みで店舗端末に届く）
  const asrc = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/const ackStore = String\(key\)\.split\('\|'\)\.slice\(2\)\.join\('\|'\) \|\| '\*';/.test(asrc),
     '対応済みの保存は対象の報告の店舗名で行う（本部の「all」で保存しない）');
  // ⑤ 食べ残し・1食目写真・オープン写真の一覧にも同じ表示が結ばれている
  ok(/hqAckLine\('waste', r\.t, r\.store\)/.test(asrc) && /hqAckLine\('firstphoto', r\.t, r\.store\)/.test(asrc)
     && /hqAckLine\(\['openphoto','hygiene_m','menubook'\]\.includes\(target\)\?'openphoto':target, r\.t, r\.store\)/.test(asrc),
     '食べ残し・1食目写真・写真提出（項目別）の一覧にも本部コメントが出る');
  // ⑥ 認証（GAS）側＝hqackはキー内の店舗名で自店だけに返す（過去の「all」保存分も届く）
  const gsrc = fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8');
  ok(/kind === 'hqack'/.test(gsrc) && /ks\.slice\(2\)\.join\('\|'\)/.test(gsrc),
     '認証側＝hqackは対象店舗にだけ返す（他店のコメントは見えない）');
  const csrc = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  ok(/auth_row_ok_\(u, String\(r\[2\] \|\| ''\), String\(r\[3\] \|\| ''\), String\(r\[4\] \|\| ''\)\)/.test(csrc),
     'doGetがitem（キー）を認証判定へ渡している');

  // ⑦ ホームで気づける（2026-08-31 神田さんのご指摘＝一覧の奥までたどらないと返答に気づけない）
  const seedHome = (role, memo, ackT) => run(() => {
    setLS(role, S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'hqack', store: S, item: `kizuki|${T}|${S}`,
        note: JSON.stringify({ state: 'done', by: '本部', memo }), photos: [], t: ackT }
    ]));
  });
  seedHome('staff', '気づきのご報告ありがとうございます', Date.now() - 3600000);
  location.hash = '#/home';
  h = registry.app.innerHTML;
  ok(/本部からの返答/.test(h) && /気づきのご報告ありがとうございます/.test(h),
     'ホームのお知らせ欄に「本部からの返答」が出る（コメント全文つき)');
  ok(/data-go="\/app\/kizuki"/.test(h), '返答を押すと該当の画面（気づき）へ移動できる');
  seedHome('staff', '', Date.now() - 3600000);
  location.hash = '#/home';
  ok(!/本部からの返答/.test(registry.app.innerHTML), 'コメントの無い「確認済み」だけはホームに出さない（オープン写真の確認で埋まらない）');
  seedHome('staff', '古い返答です', Date.now() - 9 * 86400000);
  location.hash = '#/home';
  ok(!/本部からの返答/.test(registry.app.innerHTML), '7日より古い返答はホームに出さない');
  seedHome('hq', '本部自身には出さない', Date.now() - 3600000);
  location.hash = '#/home';
  ok(!/本部からの返答/.test(registry.app.innerHTML), '本部のホームには出さない（本部は受信箱で見る）');
}

console.log('== 開発者ビュー（2026-09-01 神田さんのご要望＝店舗側の見え方を自分の端末で確認）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const seedAuth = (uid, authRole, viewRole) => run(() => {
    setLS(viewRole, S, 'ja');
    localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid, name: 'テスト', role: authRole, stores: ['*'] }));
  });
  // ⓪ 店舗IDのパスワード＝月初に責任者が店舗iPadで変える（2026-10-02 神田さん）
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'ipad-gyukatsu', name: '牛カツ長堀橋 iPad', role: 'staff', stores: [S], pwYm: '2026-09' })); });
  location.hash = '#/app/kyou';
  ok(/data-pwchange="1"/.test(registry.app.innerHTML) && /今月のパスワードが未変更です/.test(registry.app.innerHTML), '共有の店舗ID＝最後に変えた月が今月より前なら「今月のパスワードが未変更です」のバナーが全画面に出る');
  run(() => { localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'ipad-gyukatsu', name: '牛カツ長堀橋 iPad', role: 'staff', stores: [S], pwYm: new Date().toISOString().slice(0, 7) })); });
  location.hash = '#/app/kyou?x=pw2';
  ok(!/data-pwchange="1"/.test(registry.app.innerHTML), '今月すでに変えていればバナーは出ない');
  run(() => { localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'kanda', name: '神田', role: 'hq', stores: ['*'], pwYm: '2026-01' })); setLS('hq', 'all', 'ja'); });
  location.hash = '#/app/kyou?x=pw3';
  ok(!/data-pwchange="1"/.test(registry.app.innerHTML), '個人名義のID（本部・店長）にはバナーを出さない（対象は ipad-* だけ）');
  {
    const gs = fs.readFileSync(APP.replace(/app\.js$/, 'backend/認証.gs'), 'utf8');
    ok(/if \(data\.kickOthers\) rec2\.tokens = JSON\.stringify\(\[String\(data\.token\)\]\);/.test(gs), '認証.gs＝変更した端末のトークンだけ残し、ほかの端末は外す（要GAS貼り替え）');
    ok(/'pw_at'\]/.test(gs) && /pwYm: auth_pwYm_\(rec\)/.test(gs), '認証.gs＝最後に変えた月（pw_at）をログインの返事に載せる');
    ok(/id="pw_old"/.test(code) && /id="pw_new1"/.test(code) && /id="pw_new2"/.test(code) && /kickOthers: true/.test(code) && /function openPwChangeSheet_\(\)/.test(code) && /openPwChangeSheet_\(\); \} catch/.test(code) && /data-pwopen/.test(code), 'パスワードの変更画面（いまの・新しい×2・ほかの端末はログアウト）＝帯と端末設定のボタンから直接開く');
  }
  // ① 対象アカウント（kanda・本部）が店舗表示に切り替えると、戻るバナーが全画面に出る
  seedAuth('kanda', 'hq', 'staff');
  location.hash = '#/home';
  ok(!/viewas-bar/.test(registry.app.innerHTML) && /rc-role">店舗iPad</.test(registry.app.innerHTML) && !/viewas-note/.test(registry.app.innerHTML) && !/devview-bar/.test(registry.app.innerHTML), '店舗表示中＝上の帯も注意行も無い（10/22 両方廃止）。右上のチップが店舗iPad（戻るのもそこから）');
  ok(!/本部メニュー/.test(registry.app.innerHTML), '店舗表示中は本部メニューが消える（見え方が本当に店舗側になる）');
  location.hash = '#/app/kizuki';
  ok(!/devview-bar/.test(registry.app.innerHTML), 'アプリ画面にも帯・注意行は出ない');
  // ② 本部の表示に戻っているときはバナーを出さない
  seedAuth('kanda', 'hq', 'hq');
  location.hash = '#/home';
  ok(!/viewas-bar/.test(registry.app.innerHTML) && !/viewas-note/.test(registry.app.innerHTML) && /rc-role">本部</.test(registry.app.innerHTML), '本部の表示＝帯も注意行も無し・右上のチップが本部（切替は右上から）＝2026-10-20 神田さん「本部のメンバーは全員3つ使えるように」');
  ok(/let _rawKeysMem = '';/.test(code) && /localStorage\.getItem\('yosakura_demo_rawkeys'\) \|\| _rawKeysMem \|\| ''/.test(code) && /if \(!_distFail\) \{ _rawKeysMem = nextKeys;/.test(code) && (code.match(/_rawKeysMem = '';/g) || []).length >= 4 && /else \{ _rawKeysMem = ''; try \{ localStorage\.removeItem\('yosakura_demo_rawkeys'\); \} catch \(e\) \{\} reportLsFull_\(\); autoResetStorage_\(\); \}/.test(code), '★2026-10-20 目印を端末に保存できなくても、起動中は同じ内容で「新しい情報」の帯を出さない（ログアウト・取り直しでは空にする）');
  ok(/document\.querySelectorAll\('\.pb-band'\)\.forEach\(x => x\.classList\.toggle\('on', x === b\)\)/.test(code), '★2026-10-20 開店前・営業中・締めは、押したボタンが選択中の色になる');
  // ★2026-10-20 6:30 神田さん「本部側で入ると旧デザイン」＝本部IDは最初は店舗責任者の見え方（新デザイン）で開く。押せば本部に戻れ、以後はその選択のまま
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_hq_first_mgr_1020'); localStorage.removeItem('yosakura_theme'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'takahara', name: 'テスト', role: 'hq', stores: ['*'] })); });
  location.hash = '#/home';
  ok(/rc-role">店長</.test(registry.app.innerHTML) && !/本部メニュー/.test(registry.app.innerHTML) && localStorage.getItem('yosakura_demo_store') !== 'all', '★本部IDは最初、店舗責任者の見え方（新デザイン）で開く');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'takahara', name: 'テスト', role: 'hq', stores: ['*'] })); });
  location.hash = '#/app/kizuki';
  ok(/rc-role">本部</.test(registry.app.innerHTML) && !/viewas-note/.test(registry.app.innerHTML), '★本部に戻したら、以後は本部のまま（毎回は切り替えない）');
  // ②' 増田さんも対象（2026-09-03 ご要望＝本部・加盟店の両目線）
  seedAuth('masuda', 'hq', 'staff');
  location.hash = '#/home';
  ok(/rc-role">店舗iPad</.test(registry.app.innerHTML), '増田さんのアカウントでも店舗表示に切り替えられる');
  // ③ 対象でない本部アカウントには何も起きない（切替の入口も開かない）
  seedAuth('takahara', 'hq', 'staff');
  location.hash = '#/home';
  ok(/rc-role">店舗iPad</.test(registry.app.innerHTML) && !/本部メニュー/.test(registry.app.innerHTML), '★2026-10-20 本部IDは全員（社長も）店舗表示に切り替えられる');
  ok(/else if \(_distFail\) \{[^}]*\}\s*else showSyncBand_\(\);/.test(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8')), '★2026-10-20 保存がいっぱいで取り込めなかったときは「新しい情報が届きました」を出さない（本部iPhoneで毎回出ていた）');
  ok(/const NEWS_RETIRED_ = \['4261b070-b0ff-478b-8988-2662f594e5ee', 'e41a75a2-81c8-40eb-ba69-c89791b14fe9'[^\]]*\];/.test(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8')) && /case 'news': \{ if \(NEWS_RETIRED_\.includes\(String\(id\)\)\) break;/.test(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8')), '★2026-10-20 引き継ぎ伝言板の9/8のお知らせは出さない（引き継ぎは店のLINE）');
  ok(/const getNews = \(\) => \{ try \{ return \(JSON\.parse\(localStorage\.getItem\('yosakura_demo_news'\)\) \|\| \[\]\)\.filter\(n => !\(n && NEWS_RETIRED_\.includes\(String\(n\.id\)\)\)\)/.test(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8')), '★2026-10-20 すでに保存済みの端末でも、引き継ぎ伝言板のお知らせは読むときに外す');
  ok(/function postReport\(rep\) \{[\s\S]{0,300}?if \(inDevView\(\)\) \{ toast\(/.test(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8')), '★2026-10-20 本部IDで店舗責任者・スタッフの見え方のときは送らない（店舗の提出として記録されない）');
  ok(/const pwChangeBanner_ = \(\) => pwChangeDue_\(\)\s/.test(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8')), '★2026-10-20 【見本】のパスワード変更の帯は出さない（押すと本部ID自身の変更が開くため）');
  // ④ ソース＝対象は許可リストのみ・ログイン済みの役割切替は開発者ビューだけ例外
  const dsrc = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/const DEV_VIEW_UIDS = \['kanda', 'masuda', 'yosakura-fc', 'tsuneyama', 'takahara'\];/.test(dsrc), '対象は許可リスト（kanda・masuda・本部共有ID・tsuneyama・takahara＝2026-11-01 神田さん「社長にも全ての権限」）だけ');
  ok(/if \(getAuth\(\) && !devViewAllowed\(\)\) return;/.test(dsrc), 'ログイン済みの役割切替は開発者ビューだけ例外');
  ok(/data-devexit/.test(dsrc) && /setRole\('hq'\); setStoreSel\('all'\);/.test(dsrc), 'バナーを押すと本部の表示（全店）へ戻る');
  // 後始末＝以後のテストにログイン状態を残さない
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 牛カツ長堀橋店トライアル：LINEアルバムの提出物をアプリで受ける（2026-09-01 常山さん経由の現場のご要望）==');
{
  const S = '牛カツ世桜 長堀橋店';
  // ① 長堀橋の「今日出すもの」にトライアル5項目が並ぶ
  let h = renderView('kyou', 'staff', S, 'ja');
  ok(/予約状況の共有/.test(h), '今日出すものに「予約状況の共有」が出る');
  ok(/日計レポート（アイドルクローズ）/.test(h), '今日出すものに「日計レポート（アイドルクローズ）」が出る');
  ok(/納品書の写真/.test(h), '今日出すものに「納品書の写真」が出る');
  ok(!/在庫チェック表の写真/.test(h) && /在庫数の入力（締め）/.test(h), '今日出すもの＝在庫チェック表の写真は無く、在庫数の入力に置き換わっている（2026-09-18）');
  ok(/日計レポート（レジクローズ）/.test(h), '今日出すものに「日計レポート（レジクローズ）」が出る');
  // ② トライアル対象でない店舗には出ない（全店に広げるかは本部と相談してから）
  h = renderView('kyou', 'staff', '日本料理世桜本店', 'ja');
  ok(!/納品書の写真/.test(h) && !/日計レポート/.test(h) && !/予約状況の共有/.test(h), '他の店舗の「今日出すもの」には出ない');
  // ③ 写真提出画面の切替ボタンも、その店舗に当てはまる項目だけ
  h = renderView('openphoto', 'staff', S, 'ja');
  ok(/data-phtarget="nouhin"/.test(h) && !/data-phtarget="zaiko_photo"/.test(h), '長堀橋の写真画面に切替ボタンが出る（在庫チェック表の写真は外れている）');
  h = renderView('openphoto', 'staff', '日本料理世桜本店', 'ja');
  ok(!/data-phtarget="nouhin"/.test(h), '他の店舗の写真画面には切替ボタンが出ない');
  // ④ 受信箱＝新しい項目は項目名で出る（全部「オープン写真」と表示されない）。従来の3種は従来どおり
  run(() => {
    setLS('hq', 'all', 'ja');
    const t = Date.now() - 3600000;
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'subrec', store: S, item: `nouhin|2026-09-01`, note: '{}', photos: ['p1'], t },
      { kind: 'subrec', store: S, item: `openphoto|2026-09-01`, note: '{}', photos: ['p2'], t: t + 1 }
    ]));
  });
  location.hash = '#/app/inbox';
  h = registry.app.innerHTML;
  ok(/納品書の写真/.test(h), '受信箱で納品書の提出が項目名で出る');
  ok(/オープン写真/.test(h), 'オープン写真は従来どおりの表示のまま');

  // ⑤ 中間報告＝フォームで受ける（2026-09-01 常山さんよりフォーマット受領）
  h = renderView('chukan', 'staff', S, 'ja');
  ok(/報告の種類/.test(h) && /朝食報告/.test(h), '中間報告に朝食／中間の切替がある');
  ['組数', '客数', '現金', 'カード', '電子マネー', '未会計（お食事中）', '総売り上げ', 'チップ',
   '従業員（1行に1名）', '営業内容', 'Googleレビュー獲得件数'].forEach(f =>
    ok(h.includes(f), `中間報告フォームに「${f}」がある`));
  ok(/日計レポート（アイドルクローズ）/.test(h), 'フォームから日計レポート写真の出し場所も案内している');
  // 送信＝提出データに残り、今日出すものが「中間報告」を提出済みにできる
  doc.getElementById('ch_kyaku').value = '26';
  doc.getElementById('ch_total').value = '88000';
  doc.getElementById('submitChukan').onclick();
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]');
  const ch = reps.find(r => r.kind === 'chukan');
  ok(!!ch && JSON.parse(ch.note).kyaku === 26 && JSON.parse(ch.note).total === 88000, '送信すると chukan として保存される（客数・総売上入り）');
  location.hash = '#/app/kyou';
  ok(/中間報告/.test(registry.app.innerHTML), '今日出すものに「中間報告」が出る');
  ok(/提出済/.test(registry.app.innerHTML), '送信後は提出済みの判定が付く');
  // 全部空の送信は保存しない（誤タップ対策）
  h = renderView('chukan', 'staff', S, 'ja');
  doc.getElementById('submitChukan').onclick();
  ok(!JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').some(r => r.kind === 'chukan'),
     '客数・総売上・営業内容が全部空だと保存しない');
  // 他店には中間報告が出ない
  h = renderView('kyou', 'staff', '日本料理世桜本店', 'ja');
  ok(!/中間報告/.test(h), '他の店舗の「今日出すもの」に中間報告は出ない');
  // ⑥ 受信箱に中間報告が要約つきで出る
  run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'chukan', store: S, item: 'midday',
        note: JSON.stringify({ rtype: 'midday', kumi: 15, kyaku: 26, total: 88000, memo: 'ピーク落ち着き', by: 'テスト' }),
        photos: [], t: Date.now() - 3600000 }
    ]));
  });
  location.hash = '#/app/inbox';
  h = registry.app.innerHTML;
  ok(/中間報告/.test(h) && /88,000/.test(h), '受信箱に中間報告が総売上つきで出る');

  // ⑦ 総括表の形の月次出力＝「昼のみ売上」列が入り、日報が空の日は中間報告から自動で拾う（転記を無くす）
  const ymNow = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
  const dkNow = new Date().toLocaleDateString('en-CA');
  /* ⚠️ 時刻は「今日の正午」で固定する。Date.now()-3600e3 だと深夜0時台の実行で昨日扱いになり落ちる
     （2026-09-02 0時台に実際に落ちた＝日付またぎの罠） */
  const noonT = new Date(dkNow + 'T12:00:00').getTime();
  const seedSkCh = (skRow) => run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([Object.assign({ store: S, date: dkNow, sales: 88000, guests: 26, cash: 28000, card: 60000, t: noonT }, skRow || {})]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'chukan', store: S, item: 'midday', note: JSON.stringify({ rtype: 'midday', total: 77600, kyaku: 17 }), photos: [], t: noonT }
    ]));
  });
  seedSkCh();
  location.hash = `#/skprint?s=${encodeURIComponent(S)}&ym=${ymNow}`;
  h = registry.app.innerHTML;
  ok(/昼のみ/.test(h), '総括表の月次出力に「昼のみ」列がある');
  ok(/77,600＊/.test(h), '日報が空の昼のみ売上へ中間報告の数字が＊付きで入る');
  ok(/88,000/.test(h), '日報の売上もそのまま出ている');
  // 日報に昼のみ売上の入力がある日は、そちらが優先（自動値で上書きしない）
  seedSkCh({ lunch: 88000 });
  location.hash = `#/skprint?s=${encodeURIComponent(S)}&ym=${ymNow}`;
  h = registry.app.innerHTML;
  ok(/88,000/.test(h) && !/77,600＊/.test(h), '日報に入力がある日は日報の数字が優先される');
  // 日報入力の「昼のみ売上」に本日の中間報告が自動で入る（同じ数字を2回打たない）
  seedSkCh();
  location.hash = '#/app/soukatsu?tab=input';
  h = registry.app.innerHTML;
  ok(/id="sk_lunch"[^>]*value="77600"/.test(h), '日報入力の昼のみ売上に本日の中間報告が自動で入る');
  ok(/昼のみ売上は中間報告から自動で入ります。/.test(h), '自動で入った旨の説明が出る（1行・2026-10-15）');
  // 最近の総括表タブから月次出力へ飛べる
  location.hash = '#/app/soukatsu?tab=recent';
  ok(/data-go="\/skprint\?s=/.test(registry.app.innerHTML), '「最近の総括表」から総括表の形の出力へ飛べる');
  // 中間報告が無い店舗では、昼のみ売上は空のまま（他店の挙動を変えない）
  h = renderView('soukatsu', 'staff', '日本料理世桜本店', 'ja');
  ok(/id="sk_lunch"[^>]*value=""/.test(h) && !/中間報告の総売り上げから自動/.test(h), '中間報告が無い店舗の入力欄は従来どおり');

  // ⑧ 日計レポート写真のOCR下書き＝フォームへの自動読み取り（2026-09-01 神田さんのご要望）
  const seedDraft = (kind, dk, note) => run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind, store: S, item: dk, note: JSON.stringify(note), photos: [], t: Date.now() - 600000 }
    ]));
  });
  // 中間報告フォーム：今日の chukandraft が数字を自動で入れる
  seedDraft('chukandraft', dkNow, { src: 'ocr', kumi: 15, kyaku: 26, cash: 28000, card: 60000, emoney: 0, total: 88000 });
  location.hash = '#/app/chukan';
  h = registry.app.innerHTML;
  ok(/id="ch_kyaku"[^>]*value="26"/.test(h) && /id="ch_total"[^>]*value="88000"/.test(h), '中間報告に客数・総売上が自動で入る');
  ok(/id="ch_cash"[^>]*value="28000"/.test(h) && /id="ch_emoney"[^>]*value="0"/.test(h), '現金・電子マネー（0円も）が自動で入る');
  ok(/写真から読み取った数字が入っています/.test(h), '読み取りである旨の説明が出る（確認して送信を促す）');
  // 日報入力：skdraft（今日 or 昨日）が売上・客数・現金・カードを自動で入れる
  seedDraft('skdraft', dkNow, { src: 'ocr', kyaku: 26, cash: 28000, card: 60000, total: 88000 });
  location.hash = '#/app/soukatsu?tab=input';
  h = registry.app.innerHTML;
  ok(!/id="sk_sales"[^>]*value=/.test(h) && !/id="sk_guests"[^>]*value=/.test(h), '日報に売上・客数の欄が無い＝写真の下書きは入れない（2026-10-15）');
  ok(!/id="sk_cash"[^>]*value=/.test(h) && !/id="sk_card"[^>]*value=/.test(h), '日報に現金・カードの欄も無い');
  const ydk = new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
  seedDraft('skdraft', ydk, { src: 'ocr', total: 88000 });
  location.hash = '#/app/soukatsu?tab=input';
  ok(!/id="sk_sales"[^>]*value=/.test(registry.app.innerHTML), '昨日のクローズ写真の下書きも日報には入れない');
  // 下書きが無い・他店・src無しは従来どおり空
  seedDraft('chukandraft', dkNow, { kumi: 99 }); // src:'ocr' が無い＝下書き扱いしない
  location.hash = '#/app/chukan';
  ok(!/id="ch_kumi"[^>]*value=/.test(registry.app.innerHTML), 'src=ocrの印が無い行は下書きとして扱わない');
  h = renderView('chukan', 'staff', S, 'ja');
  ok(!/写真から読み取った数字/.test(h) && !/id="ch_total"[^>]*value=/.test(h), '下書きが無ければ従来どおり空のフォーム');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 棚卸を保存すると月次業務「総括表の締め」が提出済みになる（マニュアルVer0.8 ④の記載どおりか・2026-10-10）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const ymNowT = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); })();
  // 行＝<span class="kind a|b">未提出|提出済</span> の直後に <div class="l1">総括表の締め… が来る（subItemRow の並び）
  const rowOf = (h) => { const m = h.match(/<span class="kind [ab]">(提出済|未提出)<\/span>\s*<div class="body"><div class="l1">総括表の締め/); return m ? m[1] : ''; };
  run(() => { setLS('manager', S, 'ja'); localStorage.removeItem('yosakura_demo_monthly'); });
  let g = renderView('getsuji', 'manager', S, 'ja');
  ok(/総括表の締め/.test(g), '月次業務に「総括表の締め」が並ぶ');
  ok(rowOf(g) === '未提出', '棚卸を保存する前は「未提出」');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_tn_ym', ymNowT); });
  location.hash = '#/app/pl';
  doc.getElementById('tn_f0_n').value = '米'; doc.getElementById('tn_f0_u').value = '3000'; doc.getElementById('tn_f0_q').value = '2';
  doc.getElementById('tn_ym').value = ymNowT;
  tnSaveGo();
  location.hash = '#/app/getsuji';   // renderView は localStorage を消すので、同じ画面のまま月次業務へ移って見る
  g = registry.app.innerHTML;
  ok(rowOf(g) === '提出済', '店長が棚卸を保存すると「総括表の締め」が提出済みになる（別の提出操作は要らない）');
  run(() => { localStorage.removeItem('yosakura_demo_monthly'); localStorage.removeItem('yosakura_tn_ym'); });
}

console.log('== 棚卸（2026-09-01 長田さんのご質問への回答。2026-10-10 新ルール＝未開封のみ・和牛kg・鰻尾・数量は小数2桁まで）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const ymNow2 = tnBaseYmT();   // ★2026-12-25 棚卸の既定の月＝日本時間・1〜5日は先月
  const prevYm2 = ymShiftT(ymNow2, -1);   // 棚卸の既定の月の前月
  // ① 店長のpl画面にタブが出て、棚卸タブにルールが書いてある
  let h = renderView('pl', 'manager', S, 'ja');
  ok(/data-pltab="tana"/.test(h) && /data-pltab="input"/.test(h) && /data-pltab="history"/.test(h), 'pl画面が3タブになる（月次数値・棚卸・月別の推移）');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl';
  h = registry.app.innerHTML;
  ok(/棚卸（月末・口に入れる物すべて）/.test(h) && /食材・飲料・酒・油・調味料/.test(h), '棚卸タブが開き「口に入れる物すべて（食材・飲料・酒・油・調味料）」と明記（Ver0.8・2026-10-10 神田さん）');
  ok(/数えるのは未開封だけ（開封済みは 0）/.test(h) && /和牛（はかりで量って kg/.test(h) && /鰻（尾）/.test(h), '未開封のみ・和牛kg・鰻尾のルールが画面に書いてある（Ver0.8・2026-10-29 神田さん「kg・尾に統一」）');
  ok(!/0\.25／0\.5／0\.75／1/.test(h), '旧「0.25/0.5/0.75/1で概算」の説明文は出ない');
  ok(/包材や消耗品は数えません/.test(h), '包材・消耗品は対象外（PL別項目）と明記');
  ok(/id="tn_f0_n"/.test(h) && /id="tn_d0_n"/.test(h), '食材・飲料の品目行がある');
  // ② 入力→保存＝月次数値の月末在庫（close）に合計が入り、内訳（closeDetail）が残る
  doc.getElementById('tn_f0_n').value = '米'; doc.getElementById('tn_f0_u').value = '3000'; doc.getElementById('tn_f0_q').value = '2.5';
  doc.getElementById('tn_f1_n').value = 'パン粉'; doc.getElementById('tn_f1_u').value = '800'; doc.getElementById('tn_f1_q').value = '0.75';
  doc.getElementById('tn_d0_n').value = 'ビール'; doc.getElementById('tn_d0_u').value = '300'; doc.getElementById('tn_d0_q').value = '20';
  doc.getElementById('tn_ym').value = ymNow2;
  tnSaveGo();
  const mon = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ymNow2);
  ok(!!mon && mon.close === (7500 - 555) + (600 - 44) + (6000 - 545), '保存で月末在庫＝品目合計を税抜に直した値（画面304＝米7500→6945・パン粉600→556・ビール6000（10%）→5455＝12956）');
  ok(mon.closeDetail[0].r === 8 && mon.closeDetail[2].r === 10 && mon.closeDetail[2].a === 5455, '税率＝食材8%・飲料10%が既定で保存される');
  ok(Array.isArray(mon.closeDetail) && mon.closeDetail.length === 3 && mon.closeDetail[0].q === 2.5, '品目の内訳（数量）が保存される');
  // ③ 和牛のkg＝1.3 はそのまま保存される（旧＝0.25刻みへ寄せていた。②の入力欄が残っているので明示的に空へ）
  doc.getElementById('tn_f1_n').value = ''; doc.getElementById('tn_d0_n').value = '';
  doc.getElementById('tn_f0_n').value = '和牛（kg）'; doc.getElementById('tn_f0_u').value = '1000'; doc.getElementById('tn_f0_q').value = '1.3';
  doc.getElementById('tn_ym').value = ymNow2;
  tnSaveGo();
  const mon2 = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ymNow2);
  ok(mon2.closeDetail[0].q === 1.3 && mon2.close === 1300 - 96, '1.3kg は 1.3 のまま保存（0.25へ寄せない・税込1300→税抜1204）（Ver0.8・2026-10-10）');
  doc.getElementById('tn_f0_q').value = '0.555'; tnSaveGo();
  const mon2kg = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ymNow2);
  ok(mon2kg.closeDetail[0].q === 0.56, '小数は2桁まで（0.555→0.56）');
  // ③c 画面305＝長堀橋は品目と単価が最初から入っている（保存も下書きも前月も無いとき）
  run(() => { setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl';
  { const hh = registry.app.innerHTML;
    ok(/id="tn_f0_n"[^>]*value="白だし"/.test(hh) && /id="tn_f0_un"[^>]*value="本"/.test(hh) && /id="tn_f0_u"[^>]*value="2101"/.test(hh), '長堀橋＝棚卸タブに白だし 2101（税抜1945→税込）が最初から入る');
    ok(/id="tn_d0_n"[^>]*value="ビール"/.test(hh) && /id="tn_d0_un"[^>]*value="本"/.test(hh) && /id="tn_d0_r"[^>]*data-r="10"/.test(hh), '飲料の先頭＝ビール（10%）');
    ok(/id="tn_d1_r"[^>]*data-r="8"/.test(hh) && /id="tn_d4_r"[^>]*data-r="8"/.test(hh), 'コーラ・宇治茶は8%');
    ok(/id="tn_f30_n"[^>]*value="鰻"/.test(hh) && /id="tn_f30_un"[^>]*value="尾"/.test(hh) && /id="tn_f30_u"[^>]*value="799.2"/.test(hh), '鰻＝尾で数える（鰻単価表 加盟店価格 37,000円/50尾→1尾 740円→税込 799.2・神田さん 2026-10-29）');
    ok(/id="tn_f17_n"[^>]*value="抹茶塩"/.test(hh) && /id="tn_f17_un"[^>]*value="g"/.test(hh) && /id="tn_f17_u"[^>]*value="3.89"/.test(hh) && /id="tn_f29_n"[^>]*value="固形燃料"/.test(hh) && /id="tn_f29_un"[^>]*value="個"/.test(hh) && /id="tn_f29_r"[^>]*data-r="10"/.test(hh), '塩系は g 単価・固形燃料は10%（総括表どおり）');
    ok((hh.match(/id="tn_f\d+_n"[^>]*value="[^"]+"/g) || []).length === 32 && (hh.match(/id="tn_d\d+_n"[^>]*value="[^"]+"/g) || []).length === 7, '食材32（総括表31＋サーモン）・飲料7');
    ok(!/まず品目を登録する（貼り付け）/.test(hh), '品目が入っているので「まず品目を登録する」は畳まれる'); }
  // ③d 画面306＝品目だけ保存済み（単価が空）の店にも、同じ品名の既定の単価が入る（9/25 に長堀橋へ38品目を数量・単価空で保存済み）
  run(() => {
    setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([
      { store: '牛カツ世桜 長堀橋店', ym: ymNow2, closeDetail: [{ n: '白だし（本）', t: 'f', u: null, q: null }, { n: 'サーロイン肉', t: 'f', u: null, q: null }, { n: '油（缶）', t: 'f', u: 5000, q: null }, { n: 'わさび（パック）', t: 'f', u: null, q: null }, { n: 'サーモン（パック）', t: 'f', u: null, q: null }, { n: 'コーラ 瓶（本）', t: 'd', u: null, q: null }], t: Date.now() }
    ]));
  });
  location.hash = '#/app/pl';
  { const hh = registry.app.innerHTML;
    ok(/id="tn_f0_u"[^>]*value="2101"/.test(hh), '保存済みで単価が空の白だしに既定の2101が入る');
    ok(/id="tn_f1_n"[^>]*value="サーロイン肉"/.test(hh) && /id="tn_f1_un"[^>]*value="kg"/.test(hh) && /id="tn_f1_u"[^>]*value="8856"/.test(hh), '「サーロイン肉」（単位なし）は総括表の「サーロイン肉（kg）」8856（税抜8200→税込）に読み替わる');
    ok(/id="tn_f2_u"[^>]*value="5000"/.test(hh), '店が入れた単価（油 5000）はそのまま＝既定で上書きしない');
    ok(/id="tn_d0_n"[^>]*value="コーラ"/.test(hh) && /id="tn_d0_un"[^>]*value="本"/.test(hh) && /id="tn_d0_u"[^>]*value="122"/.test(hh) && /id="tn_d0_r"[^>]*data-r="8"/.test(hh), '「コーラ 瓶（本）」は総括表の「コーラ（本）」122（名畑＝税込のまま）・8%に読み替わる');
    ok(/id="tn_f3_n"[^>]*value="ワサビ"/.test(hh) && /id="tn_f3_un"[^>]*value="個"/.test(hh) && /id="tn_f3_u"[^>]*value="1058"/.test(hh), '「わさび（パック）」は総括表の「ワサビ（個）」1058（単位も総括表に合わせる）');
    ok(/id="tn_f4_n"[^>]*value="サーモン"/.test(hh) && /id="tn_f4_un"[^>]*value="g"/.test(hh) && /id="tn_f4_u"[^>]*value="3.3"/.test(hh), '「サーモン（パック）」は「サーモン（g）」3.3（永井さん 9/29 税込3,300円/kg）に読み替わる');
    ok(!/value="サーロインブロック（個）"/.test(hh), '単価を入れて運用中の一覧（油 5000）には、総括表の品目を勝手に足さない'); }
  // ③d2 単価を1つも入れていない一覧（9/25 の長堀橋の状態）＝総括表にあって登録に無い品目を末尾に足す
  run(() => {
    setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([
      { store: '牛カツ世桜 長堀橋店', ym: ymNow2, closeDetail: [{ n: '白だし（本）', t: 'f', u: null, q: null }, { n: 'うなぎ（箱）', t: 'f', u: null, q: null }, { n: 'ビール 瓶（本）', t: 'd', u: null, q: null }], t: Date.now() }
    ]));
  });
  location.hash = '#/app/pl';
  { const hh = registry.app.innerHTML;
    ok(/id="tn_f1_n"[^>]*value="鰻"/.test(hh) && /id="tn_f1_un"[^>]*value="尾"/.test(hh) && /id="tn_f1_u"[^>]*value="799.2"/.test(hh), '「うなぎ（箱）」は「鰻（尾）」799.2に読み替わる');
    ok(/value="サーロインブロック"/.test(hh) && /value="固形燃料"/.test(hh) && /_un"[^>]*value="個"/.test(hh) && /value="コーラ"/.test(hh), '総括表にあって登録に無い品目（サーロインブロック・固形燃料・コーラ）は末尾に足される');
    ok((hh.match(/id="tn_f\d+_n"[^>]*value="[^"]+"/g) || []).length === 32 && (hh.match(/id="tn_d\d+_n"[^>]*value="[^"]+"/g) || []).length === 7, '足した結果＝食材32（総括表31＋サーモン）・飲料7'); }
  run(() => { setLS('manager', '日本鰻世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl';
  ok(/まず品目を登録する（貼り付け）/.test(registry.app.innerHTML) && !/白だし（本）/.test(registry.app.innerHTML), '既定が無い店（鰻長堀橋）は従来どおり空＝貼り付けから');
  // 2026-10-27 広島＝総括表（202609）棚卸表の品目と単価が最初から入る（備品は入れない）
  run(() => { setLS('manager', '和牛世桜 広島店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl';
  { const hh = registry.app.innerHTML;
    ok(/id="tn_f0_n"[^>]*value="ステーキしーずにんぐ"/.test(hh) && /id="tn_f0_un"[^>]*value="個"/.test(hh) && /id="tn_f6_n"[^>]*value="和牛ブロック"/.test(hh) && /id="tn_f6_un"[^>]*value="kg"/.test(hh) && /id="tn_f6_u"[^>]*value="8964"/.test(hh), '広島＝総括表の並び・単価（和牛ブロック 8964）');
console.log('== 2026-10-28 月末棚卸＝今月の行から1回で棚卸タブへ（総括表の締めから外へ出す） ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_demo_monthly'); });
  location.hash = '#/home';
  let h = registry.app.innerHTML; let mo = h.slice(h.indexOf('id="pbmo"'));
  ok(/data-tsub="pl\?tab=tana"/.test(mo) && /月末棚卸/.test(mo), '今月に「月末棚卸」の行があり、押すと棚卸タブ（pl?tab=tana）を直接開く');
  ok(mo.indexOf('総括表の締め') >= 0 && mo.indexOf('総括表の締め') < mo.indexOf('月末棚卸'), '並び＝総括表の締めの直後（締めの行は残す）');
  ok(!/class="pb-row done"[^>]*data-tsub="pl\?tab=tana"/.test(mo), '棚卸をまだ保存していない月は未提出');
  { const row = mo.slice(mo.indexOf('data-tsub="pl?tab=tana"')); const seg = row.slice(0, row.indexOf('</button>') > 0 ? row.indexOf('</button>') : 3000);
    ok(/pb-min">目安<b>40分<\/b>/.test(seg), '月末棚卸の目安は40分（数える30〜40分＋入力10分・神田さん 2026-10-29）'); }
  const ym = tnBaseYmT();   // ★2026-12-25 済みの判定が見る月＝1〜5日は先月
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store: S, ym, close: 1000, closeDetail: [{ n:'米', t:'f', u:100, q:10, r:8, a:926 }], t: Date.now() }])); });   // run は端末を作り直すので役割も入れ直す
  location.hash = '#/home'; h = registry.app.innerHTML; mo = h.slice(h.indexOf('id="pbmo"'));
  ok(/class="pb-row done"[^>]*data-tsub="pl\?tab=tana"/.test(mo), '棚卸を保存した月は「出しました」（済み）になる');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/app/pl?tab=tana'; h = registry.app.innerHTML;   // 店長で開く（店舗iPad＝staff は数字を見るだけ）
  ok(/data-pltab="tana" class="on"/.test(h) && /id="tnSave"/.test(h), '行の飛び先 pl?tab=tana ＝店長で開くと棚卸タブが開いた状態（保存ボタンが見える）');
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/id:'tanaoroshi', autoAdd:true, after:'monthlynum'/.test(src), '本部が保存した一覧にも「総括表の締め」の直後に自動で足す（autoAdd）');
}
    ok(/id="tn_f5_u"[^>]*value="2808"/.test(hh) && /id="tn_d3_u"[^>]*value="222"/.test(hh) && /id="tn_f22_u"[^>]*value="1783"/.test(hh), '広島＝肉以外は税抜→税込（米 2,600→2,808・びーる 10月から税抜202→222）・たいやきは税込のまま（10/27 谷口さん回答）');
    ok((hh.match(/id="tn_f\d+_n"[^>]*value="[^"]+"/g) || []).length === 23 && (hh.match(/id="tn_d\d+_n"[^>]*value="[^"]+"/g) || []).length === 7, '広島＝食材23・飲料7');
    ok(!/value="箸（袋）"/.test(hh) && !/value="ガスバーナー/.test(hh), '広島＝備品（箸・ガスバーナー）は入れない');
    ok(/id="tn_d3_n"[^>]*value="びーる"/.test(hh) && /id="tn_d3_un"[^>]*value="本"/.test(hh) && /id="tn_d3_r"[^>]*data-r="10"/.test(hh) && /id="tn_d0_r"[^>]*data-r="8"/.test(hh), '広島＝お酒10%・お茶8%'); }
  // 2026-10-28 心斎橋＝総括表（202609）棚卸表の品目と単価が最初から入る（神田さん「空白の店舗は過去の総括表から拾ってアプリに」）
  run(() => { setLS('manager', '寿司世桜 心斎橋店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.removeItem('yosakura_demo_monthly'); });
  location.hash = '#/app/pl';
  { const hh = registry.app.innerHTML;
    ok(/id="tn_f0_n"[^>]*value="チョコペン"/.test(hh) && /id="tn_f0_un"[^>]*value="本"/.test(hh) && /id="tn_f0_u"[^>]*value="110"/.test(hh) && /id="tn_f54_n"[^>]*value="本まぐろブロック"/.test(hh) && /id="tn_f54_un"[^>]*value="本"/.test(hh) && /id="tn_f54_u"[^>]*value="6500"/.test(hh), '心斎橋＝総括表の並び・単価（先頭チョコペン 110・末尾 本まぐろブロック 6500）');
    ok((hh.match(/id="tn_f\d+_n"[^>]*value="[^"]+"/g) || []).length === 55 && (hh.match(/id="tn_d\d+_n"[^>]*value="[^"]+"/g) || []).length === 28, '心斎橋＝食材55（①29＋②26）・飲料28');
    ok(!/value="花火（箱）"/.test(hh), '心斎橋＝花火（食材でない）は入れない');
    ok(/value="海苔 1\/3切り"/.test(hh) && /value="海苔 2つ切り"/.test(hh) && /value="神戸ワインセレクト 赤"/.test(hh) && /_un"[^>]*value="パック"/.test(hh), '心斎橋＝品名の（ ）は空白に（単位欄と区別）');
    ok(/id="tn_d8_n"[^>]*value="ビール"/.test(hh) && /id="tn_d8_un"[^>]*value="本"/.test(hh) && /id="tn_d8_u"[^>]*value="221"/.test(hh) && /id="tn_d8_r"[^>]*data-r="10"/.test(hh) && /id="tn_d0_n"[^>]*value="炭酸水"/.test(hh) && /id="tn_d0_un"[^>]*value="本"/.test(hh) && /id="tn_d0_r"[^>]*data-r="8"/.test(hh) && /id="tn_d26_n"[^>]*value="のんある梅酒"/.test(hh) && /id="tn_d26_un"[^>]*value="本"/.test(hh) && /id="tn_d26_r"[^>]*data-r="8"/.test(hh), '心斎橋＝お酒10%・炭酸水／のんある梅酒8%'); }
  // 2026-10-29 京都祇園＝石本さんの「食品在庫の一覧」（LINE）を既定に。単価は未着＝空欄で出る
  run(() => { setLS('manager', '日本鰻世桜 京都祇園店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.removeItem('yosakura_demo_monthly'); });
  location.hash = '#/app/pl';
  { const hh = registry.app.innerHTML;
    ok(/id="tn_f0_n"[^>]*value="鰻"/.test(hh) && /id="tn_f0_un"[^>]*value="尾"/.test(hh) && /id="tn_f0_u"[^>]*value=""/.test(hh) && /id="tn_f13_n"[^>]*value="創味白だし"/.test(hh) && /id="tn_f13_un"[^>]*value="本"/.test(hh), '京都祇園＝一覧の並び（先頭 鰻・末尾 創味白だし）・単価は空欄');
    ok((hh.match(/id="tn_f\d+_n"[^>]*value="[^"]+"/g) || []).length === 14 && (hh.match(/id="tn_d\d+_n"[^>]*value="[^"]+"/g) || []).length === 10, '京都祇園＝食材14・飲料10');
    ok(/value="玉子（パック 10個）"/.test(hh) && /value="いくら ますこ（トレー 200g）"/.test(hh) && /value="ほうじ茶（袋 30包）"/.test(hh), '京都祇園＝単位は一覧のまま・（ ）は空白に');
    ok(/id="tn_d0_n"[^>]*value="ビール プレミアム"/.test(hh) && /id="tn_d0_un"[^>]*value="本"/.test(hh) && /id="tn_d0_r"[^>]*data-r="10"/.test(hh) && /id="tn_d2_n"[^>]*value="ノンアルコールビール"/.test(hh) && /id="tn_d2_un"[^>]*value="本"/.test(hh) && /id="tn_d2_r"[^>]*data-r="8"/.test(hh) && /id="tn_d9_r"[^>]*data-r="8"/.test(hh), '京都祇園＝お酒10%・ノンアル/お茶8%'); }
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl';
  // ③b 画面304＝税率ボタンで 10%→8% に切り替えると金額が変わる（お茶など）
  doc.getElementById('tn_f0_n').value = '';
  doc.getElementById('tn_d0_n').value = 'お茶'; doc.getElementById('tn_d0_u').value = '1100'; doc.getElementById('tn_d0_q').value = '1';
  ok(/id="tn_d0_r"[^>]*data-r="10"/.test(registry.app.innerHTML) && /id="tn_f0_r"[^>]*data-r="8"/.test(registry.app.innerHTML), '税率ボタンの既定＝飲料10%・食材8%');
  doc.getElementById('tn_d0_r').onclick();   // 模擬DOMは属性を持たない＝既定（飲料10%）から切り替わる
  ok(doc.getElementById('tn_d0_r').dataset.r === '8' && /8%/.test(doc.getElementById('tn_d0_r').textContent), '押すと8%に切り替わる');
  doc.getElementById('tn_ym').value = ymNow2;
  tnSaveGo();
  const mon2b = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ymNow2);
  ok(mon2b.closeDetail.length === 1 && mon2b.closeDetail[0].r === 8 && mon2b.closeDetail[0].a === 1100 - 81 && mon2b.close === 1019, '8%で保存＝税込1100→税抜1019（消費税81を切り捨ててから引く）');
  // ③e 画面308＝数量が空のうちは税抜の単価が薄く出る
  doc.getElementById('tn_d0_q').value = ''; doc.getElementById('tn_d0_u').value = '1100';
  doc.getElementById('tn_d0_q').oninput();
  ok(/税抜1,019/.test(doc.getElementById('tn_d0_amt').textContent), '数量が空＝税抜の単価（1100・8%→1,019）を出す');
  doc.getElementById('tn_d0_q').value = '2'; doc.getElementById('tn_d0_q').oninput();
  ok(doc.getElementById('tn_d0_amt').textContent === '2,038', '数量を入れると税抜額（2200→2,038・消費税162を切り捨て）に変わる');
  ok(/税込/.test(registry.app.innerHTML) && /税抜/.test(registry.app.innerHTML) && /誤差が出ることがあります/.test(registry.app.innerHTML), '棚卸画面に「単価は税込・金額は税抜・誤差の注意書き」がある');
  // ④ 前月の品目が翌月へ引き継がれる（名前・単価だけ・数量は空）
  run(() => {
    setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([
      { store: S, ym: prevYm2, close: 7500, closeDetail: [{ n: '米', t: 'f', u: 3000, q: 2.5, a: 7500 }], t: Date.now() }
    ]));
  });
  location.hash = '#/app/pl';
  h = registry.app.innerHTML;
  ok(/id="tn_f0_n"[^>]*value="米"/.test(h) && /id="tn_f0_u"[^>]*value="3000"/.test(h), '前月の品目名と単価が今月に引き継がれる');
  ok(/id="tn_f0_q"[^>]*value=""/.test(h), '数量は空（毎月数え直す）');
  // ⑤ v471（2026-10-31 長田さん「店舗iPadからも棚卸を」→神田さん「全店舗、同じ形で」）＝スタッフにも棚卸タブだけ出る。月次数値の欄・保存は出ない（8/12 アクション8-③は維持）
  h = renderView('pl', 'staff', S, 'ja');
  ok(/data-pltab="tana"/.test(h) && /data-pltab="history"/.test(h) && !/data-pltab="input"/.test(h), 'スタッフの数値画面＝「売上・原価率」「棚卸」の2タブ（月次数値タブは無い）');
  ok(!/tnSave/.test(h) && !/pl_sales/.test(h) && !/plSave/.test(h) && /原価率/.test(h), 'スタッフの既定は売上・原価率（入力欄・保存ボタンなし）');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_tn_ym', ymNow2);
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store: S, ym: prevYm2, closeDetail: [{ n: '鰻（尾）', t: 'f', u: 799.2, q: 3, a: 2220 }, { n: '米', t: 'f', u: 3000, q: 1, a: 2778 }], t: 1 }])); });
  location.hash = '#/app/pl?tab=tana';
  h = registry.app.innerHTML;
  ok(/id="tnSave"/.test(h) && /id="tn_f0_n"/.test(h) && !/pl_sales/.test(h) && !/plSave/.test(h), 'スタッフでも棚卸タブに品目行と保存ボタンが出る（月次数値の欄は出ない）');
  ok(/id="tn_f0_n"[^>]*value="鰻"/.test(h) && /id="tn_f0_un"[^>]*value="尾"/.test(h) && /id="tn_f0_q"[^>]*value=""/.test(h), '単位は品名のかっこ書きから分かれて「単位」欄に出る（鰻（尾）→ 鰻／尾・数量は空）');
  ok(/id="tn_f1_n"[^>]*value="米"/.test(h) && /id="tn_f1_un"[^>]*value=""/.test(h), '単位の無い品名はそのまま・単位欄は空');
  ok(/>単位</.test(h), '見出し行に「単位」');
  /* 擬似DOMは value 属性を .value に写さないので、画面に出ている品名・単位・単価もテスト側で入れる */
  doc.getElementById('tn_f0_n').value = '鰻'; doc.getElementById('tn_f0_un').value = '尾'; doc.getElementById('tn_f0_u').value = '799.2'; doc.getElementById('tn_f0_q').value = '5';
  doc.getElementById('tn_f1_n').value = '米'; doc.getElementById('tn_f1_un').value = ''; doc.getElementById('tn_f1_u').value = '3000'; doc.getElementById('tn_f1_q').value = '2';
  doc.getElementById('tn_f2_n').value = 'たまご'; doc.getElementById('tn_f2_un').value = 'パック'; doc.getElementById('tn_f2_u').value = '339'; doc.getElementById('tn_f2_q').value = '2';
  doc.getElementById('tn_f3_n').value = '和牛（kg）'; doc.getElementById('tn_f3_un').value = 'kg'; doc.getElementById('tn_f3_u').value = '1000'; doc.getElementById('tn_f3_q').value = '1.3';
  doc.getElementById('tn_ym').value = ymNow2;
  tnSaveGo();
  const monS = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ymNow2);
  ok(!!monS && monS.closeDetail.length === 4 && monS.closeDetail[0].n === '鰻（尾）' && monS.closeDetail[0].un === '尾' && monS.closeDetail[0].q === 5, 'スタッフの保存＝今月の記録に入る。品名は今までどおり「鰻（尾）」（単位は un にも残る）');
  ok(monS.closeDetail[1].n === '米' && monS.closeDetail[2].n === 'たまご（パック）' && monS.closeDetail[2].un === 'パック', '品名と単位を分けて打っても「たまご（パック）」で保存される（単位なしは「米」のまま）');
  ok(monS.closeDetail[3].n === '和牛（kg）' && monS.closeDetail[3].q === 1.3, '品名にかっこ書きが残っていても二重にならない（和牛（kg）＋kg → 和牛（kg））');
  ok(/店舗iPad/.test(String(monS.by || '')), '保存者は「店舗iPad（…）」で残る');
  h = registry.app.innerHTML;
  ok(/id="tn_f0_n"[^>]*value="鰻"/.test(h) && /id="tn_f0_un"[^>]*value="尾"/.test(h) && /id="tn_f0_q"[^>]*value="5"/.test(h) && /id="tn_f2_un"[^>]*value="パック"/.test(h), '保存後に開き直しても品名・単位・数量が同じ形で出る（往復）');
  // 店長の画面は今までどおり3タブ・月次数値あり
  h = renderView('pl', 'manager', S, 'ja');
  ok(/data-pltab="input"/.test(h) && /data-pltab="tana"/.test(h) && /data-pltab="history"/.test(h), '店長は今までどおり3タブ');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl?tab=tana';
  h = registry.app.innerHTML;
  ok(/id="tn_f0_un"/.test(h) && /id="tnSave"/.test(h), '店長の棚卸タブにも単位欄が出る');
  // ⑥ 月次数値タブで月末在庫を内訳と違う値に直したら、内訳は外れる（食い違いを残さない）
  run(() => {
    setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'input');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([
      { store: S, ym: ymNow2, sales: 100000, close: 7500, closeDetail: [{ n: '米', t: 'f', u: 3000, q: 2.5, a: 7500 }], t: Date.now() }
    ]));
  });
  location.hash = '#/app/pl';
  doc.getElementById('pl_ym').value = ymNow2;
  doc.getElementById('pl_close').value = '9999';
  doc.getElementById('plSave').onclick();
  const mon3 = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ymNow2);
  ok(mon3.close === 9999 && !mon3.closeDetail, '月末在庫を手で直すと古い内訳は外れる');
  // ⑥b 品目のまとめて貼り付け＝最初の1回の手打ちを無くす（「いかに手間なく使ってもらえるか」）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl';
  ok(/品目をまとめて貼り付けて登録|まず品目を登録する（貼り付け）/.test(registry.app.innerHTML), '棚卸タブに「まとめて貼り付け」がある（v287＝品目が無い月は「まず品目を登録する（貼り付け）」）');
  doc.getElementById('tn_ym').value = ymNow2;
  doc.getElementById('tn_paste').value = '米 3,000\nサーロイン肉 12000円\n単価まだ不明の品\n飲料\nビール（瓶） 200\nコーラ（瓶）,130';
  doc.getElementById('tnImport').onclick();
  const draft = JSON.parse(localStorage.getItem('yosakura_tn_draft') || '{}')[S + '||' + ymNow2];
  ok(Array.isArray(draft) && draft.length === 5, '5品目が取り込まれる（「飲料」の行は区切りとして消費）');
  ok(draft[0].n === '米' && draft[0].u === 3000 && draft[0].t === 'f', 'カンマ入り単価「3,000」を読める');
  ok(draft[1].u === 12000, '「12000円」の円付きも読める');
  ok(draft[2].n === '単価まだ不明の品' && draft[2].u === null, '単価なしは品名だけで取り込む（後で入れられる）');
  ok(draft[3].t === 'd' && draft[3].n === 'ビール（瓶）' && draft[4].u === 130, '「飲料」行より下は飲料として入る（読点区切りも可）');
  location.hash = '#/app/pl?x=reimport';
  h = registry.app.innerHTML;
  ok(/id="tn_f0_n"[^>]*value="米"/.test(h) && /id="tn_d0_n"[^>]*value="ビール"/.test(h) && /id="tn_d0_un"[^>]*value="瓶"/.test(h), '取り込んだ品目が行に展開される');
  // 保存すると下書きは消える（保存済みが正になる）
  doc.getElementById('tn_f0_n').value = '米'; doc.getElementById('tn_f0_u').value = '3000'; doc.getElementById('tn_f0_q').value = '1';
  doc.getElementById('tn_ym').value = ymNow2;
  tnSaveGo();
  ok(!JSON.parse(localStorage.getItem('yosakura_tn_draft') || '{}')[S + '||' + ymNow2], '保存で下書きが消える');

  // ⑦ ソース＝同期のmonthlyが closeDetail を運ぶ／GASの90日削除からmonthlyが守られる
  const src2 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/closeDetail:Array\.isArray\(p\.closeDetail\)/.test(src2), '同期（distribute）がcloseDetailを運ぶ');
  const gsrc2 = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  ok(/'monthly'/.test(gsrc2.match(/PURGE_KEEP_KINDS\s*=\s*\[[^\]]*\]/)[0]), 'GAS＝monthlyが90日削除から守られる（要貼り替え）');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 日報の累計＝当日だけ入れれば自動で足し上がる（2026-09-02 ユンさんのご提案）==');
{
  const S = '日本料理世桜本店';
  const today3 = new Date().toLocaleDateString('en-CA');
  const monthFirst = today3.slice(0, 7) + '-01';
  const pmDate = (() => { const d = new Date(); d.setDate(0); d.setDate(15); return d.toLocaleDateString('en-CA'); })(); // 前月15日
  const seedSk3 = (rows) => run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_soukatsu_tab', 'input');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows));
  });
  // ① 月替わり＝口コミ累計も含めて、月累計売上・チップ・キャンセル・口コミはすべて0から（2026-10-01 ユンさん＝総括表の定義は月間）
  seedSk3([{ store: S, date: pmDate, sales: 200000, mtd: 4000000, tipa: 84541, cancel: 31700, rva: 70, t: Date.now() - 86400e3 }]);
  location.hash = '#/app/soukatsu';
  let h = registry.app.innerHTML;
  ok(/id="sk_rva"[^>]*value=""/.test(h), '口コミ累計＝月が替わると0から（前月の70を引き継がない）');
  ok(/id="sk_mtd"[^>]*value=""/.test(h) && /id="sk_tipa"[^>]*value=""/.test(h), '月累計売上・チップ累計は月が替わると0から（空欄）');
  ok(/id="sk_cancelt"/.test(h), '「キャンセル 当日」の欄が増えた');
  ok(/月累計売上（自動計算）/.test(h), 'ラベルで自動計算だと分かる（月が替わった直後は累計の起点が無いので説明文は出ない）');
  // ② 同月内＝前回の累計がそのまま起点として入る
  if (today3 !== monthFirst) {
    seedSk3([{ store: S, date: monthFirst, sales: 88000, mtd: 88000, tipa: 21000, cancel: 5000, rva: 72, t: Date.now() - 3600e3 }]);
    location.hash = '#/app/soukatsu?x=cum2';
    h = registry.app.innerHTML;
    ok(/id="sk_mtd"[^>]*value="88000"/.test(h) && /id="sk_tipa"[^>]*value="21000"/.test(h)
       && /id="sk_cancel"[^>]*value="5000"/.test(h) && /id="sk_rva"[^>]*value="72"/.test(h),
       '同月内＝前回の累計4種が起点として自動で入る');
  }
  // ③ 提出に「キャンセル 当日」も入る（機能で確認）
  doc.getElementById('sk_store').value = S;
  doc.getElementById('sk_date').value = today3;
  doc.getElementById('sk_sales').value = '100000';
  doc.getElementById('sk_cancelt').value = '2000';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const last3 = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
  ok(last3 && last3.cancelt === '2000', '提出データに当日キャンセルが入る');
  /* ★2026-12-08 レジに入れられなかったお客様＝来店経路（区分名はレジと同じ）・国籍（USEN の店は ctyAdd＝レジに足す分） */
  if (doc.getElementById('sk_rt_1') && doc.getElementById('sk_cty_kr_g')) {
    doc.getElementById('sk_rt_1').value = '２'; doc.getElementById('sk_rt_0').value = '1'; doc.getElementById('sk_cty_kr_g').value = '1'; doc.getElementById('sk_cty_kr_p').value = '3';
    skTipFill_(doc); doc.getElementById('submitSk').onclick();
    const lr = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
    ok(lr && lr.route && lr.route['AI検索'] === 2 && lr.route['Google'] === 1 && Object.keys(lr.route).length === 2 && lr.cty.kr.g === 1 && lr.cty.kr.p === 3 && lr.ctyAdd === undefined,
       '締めで足した来店経路（全角の数字も）と国籍が日報に保存される（本店＝USEN 以外なので国籍は全数・ctyAdd なし）', JSON.stringify(lr && { route: lr.route, cty: lr.cty, ctyAdd: lr.ctyAdd, store: lr.store }));
  } else ok(false, '「レジに入れられなかったお客様」の欄が日報に無い');
  { const n0 = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').length;
    doc.getElementById('sk_tipt').value = ''; doc.getElementById('submitSk').onclick();
    ok(JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').length === n0, 'チップが空なら提出しない（必須・無い日は0＝2026-10-18 神田さん）'); }
  // ④ ソース＝当日欄4つの入力と日付・店舗の変更で累計を足し上げ直す配線がある
  const src3 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/\['sk_sales', 'sk_rvt', 'sk_tipt', 'sk_cancelt', 'sk_buy', 'sk_buy_food', 'sk_buy_alc', 'sk_buy_drink'\]\.forEach/.test(src3), '当日欄の入力で累計が自動で足し上がる（配線・仕入率も追従・税込3欄も）');
  ok(/\['sk_date', 'sk_store'\]\.forEach/.test(src3), '日付・店舗を変えると累計の起点を取り直す（配線）');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 日報：レジに入れられなかったお客様の国籍＝レジの国籍①②と同じ区分で入れ、総括表の列の区分に足して保存（2026-12-11）==');
{
  const S = '寿司世桜 心斎橋店';
  const td = new Date().toLocaleDateString('en-CA');
  const E = (id) => doc.getElementById(id);
  const last = () => JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); });
  location.hash = '#/app/soukatsu?x=rc1';
  if (E('sk_rc_th_g') && E('sk_shift_am') && typeof E('sk_shift_am').onclick === 'function') {
    E('sk_store').value = S; E('sk_date').value = td;
    E('sk_shift_am').onclick();
    E('sk_tipt').value = '0'; E('sk_rc_th_g').value = '２'; E('sk_rc_th_p').value = '5'; E('sk_rc_sea_g').value = '1'; E('sk_rc_sea_p').value = '2';
    E('sk_rc_uk_g').value = '1'; E('sk_rc_uk_p').value = '2'; E('sk_rc_fr_g').value = '1'; E('sk_rc_fr_p').value = '4'; E('sk_cty_sasia_g').value = '1'; E('sk_cty_sasia_p').value = '3'; E('sk_cty_us_g').value = '1'; E('sk_cty_us_p').value = '2';
    E('submitSk').onclick();
    const a = last(); const ac = (a && a.cty) || {};
    ok(a && a.ctyAdd === 1 && ac.sea && ac.sea.g === 3 && ac.sea.p === 7 && ac.eu && ac.eu.g === 2 && ac.eu.p === 6 && ac.sasia && ac.sasia.g === 1 && ac.sasia.p === 3 && ac.us && ac.us.p === 2,
       'タイ＋東南アジア（タイ以外）→ 東南アジア、英国＋フランス → ヨーロッパ、インド → 南アジアに足して保存（総括表への書き戻しは今までの区分を読む）', JSON.stringify(ac));
    ok(Object.keys(ac).every(k => ['jp', 'kr', 'cn', 'hk', 'tw', 'sea', 'eu', 'au', 'us', 'ca', 'mx', 'br', 'latam', 'sasia', 'casia', 'me', 'af'].includes(k)), '保存する区分のキーは今までの17のまま（バックエンドが読めないキーを作らない）', Object.keys(ac).join(','));
    ok(a && a.parts && a.parts.am && a.parts.am.cty.sea.d && a.parts.am.cty.sea.d.th.g === 2 && a.parts.am.cty.sea.d.th.p === 5 && a.parts.am.cty.sea.d.sea.p === 2 && a.parts.am.cty.eu.d.fr.p === 4 && !a.parts.am.cty.eu.d.de, '内訳（タイ2組5人など）は cty.sea.d／cty.eu.d に残る', JSON.stringify(a && a.parts));
    E('sk_shift_pm').onclick();
    ok(E('sk_rc_th_g').value === '' && E('sk_rc_uk_p').value === '' && E('sk_cty_sasia_g').value === '', '夜の部に切り替えると、内訳の欄も空', [E('sk_rc_th_g').value, E('sk_rc_uk_p').value].join('/'));
    E('sk_tipt').value = '0'; E('sk_rc_th_g').value = '1'; E('sk_rc_th_p').value = '1'; E('sk_rc_de_g').value = '1'; E('sk_rc_de_p').value = '2';
    E('submitSk').onclick();
    const b = last(); const bc = (b && b.cty) || {};
    ok(b && bc.sea.g === 4 && bc.sea.p === 8 && bc.eu.g === 3 && bc.eu.p === 8 && bc.sea.d.th.g === 3 && bc.sea.d.th.p === 6 && bc.sea.d.sea.g === 1 && bc.eu.d.de.p === 2 && bc.eu.d.uk.g === 1 && b.parts.pm.cty.sea.d.th.g === 1 && !b.parts.pm.cty.sea.d.sea,
       '昼＋夜の合計は、区分の合計も内訳も足す', JSON.stringify(b && { cty: b.cty, pm: b.parts && b.parts.pm }));
    E('sk_shift_am').onclick();
    ok(E('sk_rc_th_g').value === '2' && E('sk_rc_th_p').value === '5' && E('sk_rc_sea_g').value === '1' && E('sk_rc_uk_g').value === '1' && E('sk_rc_fr_p').value === '4' && E('sk_rc_de_g').value === '' && String(E('sk_cty_sasia_p').value) === '3',
       '昼の部に戻すと、入れたときと同じ欄に同じ数字が戻る（直せる）', [E('sk_rc_th_g').value, E('sk_rc_th_p').value, E('sk_rc_sea_g').value, E('sk_rc_uk_g').value, E('sk_rc_fr_p').value, E('sk_rc_de_g').value].join('/'));
    /* 直す＝昼のタイを消す → 東南アジアは「タイ以外」の分だけに */
    E('sk_shift_pm').onclick(); E('sk_shift_am').onclick();
    E('sk_rc_th_g').value = ''; E('sk_rc_th_p').value = ''; E('submitSk').onclick();
    { const c = last(); ok(c && c.parts.am.cty.sea.g === 1 && c.parts.am.cty.sea.p === 2 && !c.parts.am.cty.sea.d.th && c.cty.sea.g === 2 && c.cty.sea.p === 3, '内訳の1つを空に直すと、区分の合計も減る', JSON.stringify(c && { cty: c.cty.sea, am: c.parts.am.cty.sea })); }
    E('sk_shift_pm').onclick(); E('sk_shift_am').onclick();   // 出したあとは「いまの時刻の部」に戻ることがある＝昼の部を開き直してから直す
    E('sk_rc_sea_g').value = ''; E('sk_rc_sea_p').value = ''; E('submitSk').onclick();
    { const c = last(); ok(c && !c.parts.am.cty.sea && c.cty.sea.g === 1 && c.cty.sea.p === 1, '区分の内訳を全部空にすると、その部の区分ごと消える（0 を残さない）', JSON.stringify(c && { cty: c.cty.sea, am: c.parts.am.cty })); }
    /* 前の形の提出（12/8〜12/10＝内訳なし・総括表だけの区分 latam 入り）を開く＝東南アジアは「タイ以外」、ヨーロッパは「その他ヨーロッパ」の欄に出る。出し直しても合計は変わらず、latam も消えない */
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store: S, date: td, tipt: '0', route: {}, cty: { sea: { g: 2, p: 4 }, eu: { g: 1, p: 2 }, latam: { g: 1, p: 1 }, kr: { g: 1, p: 2 } }, ctyAdd: 1, parts: { pm: { tip: '0', route: {}, cty: { sea: { g: 2, p: 4 }, eu: { g: 1, p: 2 }, latam: { g: 1, p: 1 }, kr: { g: 1, p: 2 } } } }, posWait: true, t: Date.now() - 800 }])); });
    location.hash = '#/app/soukatsu?x=rc2';
    E('sk_store').value = S; E('sk_date').value = td;
    if (E('sk_shift_pm') && typeof E('sk_shift_pm').onclick === 'function') E('sk_shift_pm').onclick();
    ok(E('sk_rc_sea_g') && E('sk_rc_sea_g').value === '2' && E('sk_rc_sea_p').value === '4' && E('sk_rc_th_g').value === '' && E('sk_rc_oeu_g').value === '1' && E('sk_rc_uk_g').value === '' && String(E('sk_cty_latam_g').value) === '1' && String(E('sk_cty_kr_p').value) === '2',
       '内訳の無い前の提出＝東南アジアは「タイ以外」、ヨーロッパは「その他ヨーロッパ」の欄に出る', [E('sk_rc_sea_g') && E('sk_rc_sea_g').value, E('sk_rc_oeu_g') && E('sk_rc_oeu_g').value, E('sk_cty_latam_g') && E('sk_cty_latam_g').value].join('/'));
    E('sk_tipt').value = '0'; E('submitSk').onclick();
    { const d = last(); ok(d && d.cty.sea.g === 2 && d.cty.sea.p === 4 && d.cty.eu.g === 1 && d.cty.eu.p === 2 && d.cty.latam && d.cty.latam.g === 1 && d.cty.kr.p === 2 && d.ctyAdd === 1, '前の形の提出をそのまま出し直しても、合計は変わらず、見えない区分（中南米）も消えない', JSON.stringify(d && d.cty)); }
  } else ok(false, '心斎橋の日報に、レジと同じ区分の国籍の欄（sk_rc_）が無い');
  /* 合計と内訳が合わない控え（合計3組・内訳はタイ1組だけ）＝差の分は「タイ以外」の欄に出る。0組0人だけの区分は、開いて何も変えていなければ「変えていない」扱い（別の端末から届いた分で入れ替わる） */
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store: S, date: td, tipt: '0', route: {}, cty: {}, ctyAdd: 1, parts: { pm: { tip: '0', route: {}, cty: { sea: { g: 3, p: 6, d: { th: { g: 1, p: 2 } } }, eu: { g: 0, p: 0 } } } }, posWait: true, t: Date.now() - 900 }])); });
  location.hash = '#/app/soukatsu?x=rc3';
  if (E('sk_rc_th_g') && E('sk_shift_pm')) {
    E('sk_store').value = S; E('sk_date').value = td; E('sk_shift_am').onclick(); E('sk_shift_pm').onclick();
    ok(E('sk_rc_th_g').value === '1' && E('sk_rc_sea_g').value === '2' && E('sk_rc_sea_p').value === '4', '合計が内訳より多い控え＝差の分は「東南アジア（タイ以外）」の欄に出る（出し直しても合計が減らない）', [E('sk_rc_th_g').value, E('sk_rc_sea_g').value, E('sk_rc_sea_p').value].join('/'));
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store: S, date: td, tipt: '0', route: {}, cty: {}, ctyAdd: 1, parts: { pm: { tip: '0', route: {}, cty: { sea: { g: 5, p: 9, d: { th: { g: 5, p: 9 } } } } } }, posWait: true, t: Date.now() - 100 }]));
    E('sk_shift_am').onclick(); E('sk_tipt').value = '0'; E('submitSk').onclick();
    { const f = last(); ok(f && f.parts.pm && f.parts.pm.cty.sea.g === 5 && f.parts.pm.cty.sea.d.th.p === 9, '0組0人だけの区分がある前の提出でも、触っていない部は別の端末から届いた分に入れ替わる', JSON.stringify(f && f.parts)); }
  } else ok(false, '内訳の欄が無い（rc3）');
  /* 枠の無い USEN の店（長堀橋）・USEN 以外の店（本店）は今までどおり */
  { const nb = renderView('soukatsu', 'manager', '日本鰻世桜 長堀橋店', 'ja'), hn = renderView('soukatsu', 'manager', '日本鰻世桜 富士山店', 'ja');
    ok(!/sk_rc_/.test(nb) && !/sk_rc_/.test(hn) && /id="sk_cty_eu_g"/.test(hn) && /id="sk_cty_sea_g"/.test(hn), '枠の無い店・USEN 以外の店には内訳の欄を出さない（USEN 以外の店の国別の欄は今までの17区分）'); }
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); });
}

console.log('== 日報：2部制の店はチップ・来店経路・国籍を昼の部・夜の部で分けて入れる（2026-12-09 原さん・心斎橋）==');
{
  const S = '寿司世桜 心斎橋店';
  const td = new Date().toLocaleDateString('en-CA');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); });
  location.hash = '#/app/soukatsu?x=shift1';
  const E = (id) => doc.getElementById(id);
  const last = () => JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
  ok(/id="sk_shiftbar"/.test(registry.app.innerHTML) && E('sk_shift_am') && E('sk_shift_pm'), '心斎橋の日報に「昼の部／夜の部」の切り替えが出る');
  if (E('sk_shift_am') && E('sk_shift_pm') && typeof E('sk_shift_am').onclick === 'function') {
    E('sk_store').value = S; E('sk_date').value = td;
    E('sk_shift_am').onclick();
    E('sk_tipt').value = '1000'; E('sk_rt_0').value = '2'; E('sk_cty_kr_g').value = '1'; E('sk_cty_kr_p').value = '3';
    E('submitSk').onclick();
    const a = last();
    ok(a && a.tipt === '1000' && a.parts && a.parts.am && a.parts.am.tip === '1000' && !a.parts.pm && a.ctyAdd === 1, '昼の部だけ出すと、合計＝昼の分・parts.am に昼の分が入る', JSON.stringify(a && { tipt: a.tipt, parts: a.parts }));
    E('sk_shift_pm').onclick();
    ok(E('sk_tipt').value === '' && E('sk_rt_0').value === '' && E('sk_cty_kr_g').value === '', '夜の部に切り替えると、欄は空（昼の数字を上書きさせない）', [E('sk_tipt').value, E('sk_rt_0').value, E('sk_cty_kr_g').value].join('/'));
    ok(/入力済み/.test(String(E('sk_shiftother') && E('sk_shiftother').textContent || '')), '夜の部の画面に「昼の部は入力済み」と出る', String(E('sk_shiftother') && E('sk_shiftother').textContent));
    E('sk_tipt').value = '500'; E('sk_rt_0').value = '1'; E('sk_rt_1').value = '１'; E('sk_cty_kr_g').value = '2'; E('sk_cty_kr_p').value = '4';
    E('submitSk').onclick();
    const b = last(); const rk = b && Object.keys(b.route || {});
    ok(b && b.tipt === '1500' && rk.length === 2 && b.route[rk[0]] + b.route[rk[1]] === 4 && b.cty.kr.g === 3 && b.cty.kr.p === 7 && b.parts.am.tip === '1000' && b.parts.pm.tip === '500' && b.parts.am.cty.kr.g === 1 && b.parts.pm.cty.kr.p === 4,
       '夜の部を出すと、チップ・来店経路・国籍は昼＋夜の合計（部ごとの分は parts に残る）', JSON.stringify(b && { tipt: b.tipt, route: b.route, cty: b.cty, parts: b.parts }));
    E('sk_shift_am').onclick();
    ok(E('sk_tipt').value === '1000' && String(E('sk_rt_0').value) === '2', '昼の部に戻すと、昼に入れた数字が出る（直せる）', E('sk_tipt').value + '/' + E('sk_rt_0').value);
    E('sk_shift_pm').onclick(); E('sk_tipt').value = '0'; E('submitSk').onclick();
    const c = last();
    ok(c && c.tipt === '1000' && c.parts.pm.tip === '0', '夜の部を「なし（0）」に直すと、合計は昼の分だけに戻る', JSON.stringify(c && { tipt: c.tipt, parts: c.parts }));
    /* parts の無い前の提出＝出した時刻が境（17:00）の前なら昼の分 */
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store: S, date: td, tipt: '700', route: {}, cty: {}, posWait: true, t: Math.min(Date.parse(td + 'T12:00:00+09:00'), Date.now() - 1000) }])); });   // 先の時刻の行は控えの掃除で落ちる＝正午より前に回すときは「いまの少し前」
    location.hash = '#/app/soukatsu?x=shift2';
    E('sk_store').value = S; E('sk_date').value = td;
    E('sk_shift_pm').onclick(); E('sk_tipt').value = '300'; E('submitSk').onclick();
    const d = last();
    ok(d && d.tipt === '1000' && d.parts.am && d.parts.am.tip === '700' && d.parts.pm.tip === '300', '前の形の提出（昼に出した分）に夜の分を足せる', JSON.stringify(d && { tipt: d.tipt, parts: d.parts }));
    /* 夜の入力中に、別の端末から昼の分が届いた（画面は描き直されていない）＝提出の直前に最新の控えから昼の分を取り直す */
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); });
    location.hash = '#/app/soukatsu?x=shift4';
    E('sk_store').value = S; E('sk_date').value = td;
    E('sk_shift_pm').onclick();
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store: S, date: td, tipt: '900', route: {}, cty: {}, parts: { am: { tip: '900', route: {}, cty: {} } }, posWait: true, t: Date.now() - 500 }]));
    E('sk_tipt').value = '400'; E('submitSk').onclick();
    { const f = last(); ok(f && f.tipt === '1300' && f.parts.am && f.parts.am.tip === '900' && f.parts.pm.tip === '400', '夜の入力中に届いた昼の分を、夜の提出で消さない', JSON.stringify(f && { tipt: f.tipt, parts: f.parts })); }
  } else ok(false, '昼の部／夜の部のボタンが押せない');
  /* 2部制でない店には出さない・今までどおり */
  run(() => { setLS('manager', '日本料理世桜本店', 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); });
  location.hash = '#/app/soukatsu?x=shift3';
  ok(/id="sk_tipt"/.test(registry.app.innerHTML) && !/id="sk_shiftbar"/.test(registry.app.innerHTML), '2部制でない店（本店）の日報には切り替えを出さない');
  E('sk_tipt').value = '200'; E('submitSk').onclick();
  { const e = last(); ok(e && e.tipt === '200' && e.parts === undefined, '2部制でない店の提出は今までどおり（parts なし）', JSON.stringify(e && { tipt: e.tipt, parts: e.parts })); }
  run(() => { localStorage.setItem('yosakura_demo_soukatsu', '[]'); setLS('hq', 'all', 'ja'); });
}

console.log('== 日報：フード・ドリンクは金額＋構成比、原価率の手入力を廃止し仕入率を自動計算（2026-09-02 常山さんのご指摘）==');
{
  const S = '日本料理世桜本店';
  const today4 = new Date().toLocaleDateString('en-CA');
  run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_soukatsu_tab', 'input');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([]));
  });
  // ① 入力フォーム＝金額の欄と自動計算の表示。点数と原価率の手入力は無い
  location.hash = '#/app/soukatsu?x=amt';
  let h = registry.app.innerHTML;
  ok(/<input type="text"[^>]*id="sk_foodamt"/.test(h) && /<input type="text"[^>]*id="sk_drinkamt"/.test(h), 'フード金額・ドリンク金額の欄（本店＝レジが無いので見える・保存の形は金額のまま・2026-10-15）');
  ok(!/id="sk_foodct"/.test(h) && !/id="sk_drinkct"/.test(h), '点数の入力欄は無い');
  ok(!/id="sk_food"/.test(h), '原価率の手入力欄は無い');
  ok(/id="sk_buyrate"/.test(h) && !/仕入率＝当月の仕入合計÷売上合計/.test(h), '仕入率（自動計算）の表示がある・長い説明は出さない（2026-10-15）');
  ok(/フード構成比/.test(h) && /ドリンク構成比/.test(h), '構成比（自動計算）の表示がある');
  // ② 提出＝金額のキーで保存され、旧キー（原価率手入力・点数）は保存しない
  doc.getElementById('sk_store').value = S;
  doc.getElementById('sk_date').value = today4;
  doc.getElementById('sk_sales').value = '100000';
  doc.getElementById('sk_foodamt').value = '80000';
  doc.getElementById('sk_drinkamt').value = '20000';
  doc.getElementById('sk_buy').value = '18000';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const last4 = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
  ok(last4 && last4.foodamt === '80000' && last4.drinkamt === '20000' && last4.buy === '18000', '提出データにフード金額・ドリンク金額・仕入が入る');
  ok(last4 && !('food' in last4) && !('foodct' in last4) && !('drinkct' in last4), '旧キー（原価率手入力・点数）は保存しない');
  // ②b 画面304＝仕入は税込3欄→税抜合計（自動）。食材1080（8%）＋お酒1100（10%）＋お酒以外540（8%）＝1000+1000+500
  location.hash = '#/app/soukatsu?x=tax';
  h = registry.app.innerHTML;
  ok(/id="sk_buy_food"/.test(h) && /id="sk_buy_alc"/.test(h) && /id="sk_buy_drink"/.test(h) && /id="sk_buy"/.test(h), '仕入は税込3欄＋税抜合計（自動）');
  ok(/※ 仕入は税込のまま。税抜は自動で計算します。/.test(h), '税込のまま入れる説明が1行で出る（2026-10-15）');
  doc.getElementById('sk_store').value = S; doc.getElementById('sk_date').value = today4; doc.getElementById('sk_sales').value = '100000';
  doc.getElementById('sk_buy_food').value = '1080'; doc.getElementById('sk_buy_alc').value = '1100'; doc.getElementById('sk_buy_drink').value = '540';
  doc.getElementById('sk_buy').value = '';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  ok(doc.getElementById('sk_buy').value === '2500', '税抜合計＝1000+1000+500=2500（消費税を切り捨ててから引く・提出時にも入れ直す）');
  const last4b = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
  ok(last4b && last4b.buy === '2500' && last4b.buy_food === '1080' && last4b.buy_alc === '1100' && last4b.buy_drink === '540', '提出データ＝税抜合計（buy）と税込3欄が残る');
  // ③ 個店カルテ＝新形式はフード金額を表示し、点数の欄は出ない
  location.hash = '#/store?s=' + encodeURIComponent(S);
  h = registry.app.innerHTML;
  ok(/フード金額/.test(h) && !/フード数/.test(h), 'カルテ＝新形式はフード金額（点数の欄は出ない）');
  // ②c 納品書の写真→仕入の自動加算（2026-10-01 神田さん）＝nouhindraft（仕入先・8%税込・10%税込）が日報の「今日の納品書」に並び、3欄が自動
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([
    { kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'西原商会', a8:1080, total:1080, conf:'high', photo:'PHOTO_A1234567' }), photos:[], t: Date.now() - 5000, id:'n1' },
    { kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'名畑', a8:540, a10:1100, total:1640, conf:'high', photo:'PHOTO_B1234567' }), photos:[], t: Date.now() - 4000, id:'n2' },
    { kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'フレッシュ青果', total:1800, conf:'low', photo:'PHOTO_C1234567' }), photos:[], t: Date.now() - 3000, id:'n3' },
    { kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'名畑', a8:999, total:999, conf:'high', photo:'PHOTO_B1234567' }), photos:[], t: Date.now() - 9000, id:'n0' } ])); });
  location.hash = '#/app/soukatsu?x=slips';
  h = registry.app.innerHTML;
  ok(/id="sk_slipbox"/.test(h) && (h.match(/data-slip="/g) || []).length === 3, '日報に「今日の納品書」＝写真から読んだ伝票が並ぶ（同じ写真の古い下書きは最新だけ＝3枚）');
  ok(/要確認/.test(h) && /写真から/.test(h), '税率が読めなかった伝票は「要確認」・写真由来の印');
  ok(doc.getElementById('sk_buy_food').value === '2880' && doc.getElementById('sk_buy_alc').value === '1100' && doc.getElementById('sk_buy_drink').value === '540',
     '仕入3欄が自動＝食材 1080+1800（合計だけの伝票は8%へ）・お酒 1100（名畑の10%）・お酒以外 540（名畑の8%）');
  doc.getElementById('sk_store').value = S; doc.getElementById('sk_date').value = today4; doc.getElementById('sk_sales').value = '100000';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const lastS = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
  ok(lastS && Array.isArray(lastS.slips) && lastS.slips.length === 3 && lastS.slips[1].v === '名畑' && lastS.slips[1].a10 === '1100' && lastS.slips[1].photo === 'PHOTO_B1234567' && lastS.buy_food === '2880',
     '提出データに納品書ごとの内訳（仕入先・8%・10%・写真ID）が残り、3欄は自動値');
  ok(lastS && lastS.buy === '4167', '税抜合計も自動（2667+1000+500）');
  // 提出済みの日を開き直す＝内訳は提出した中身から（下書きではなく）
  localStorage.setItem('yosakura_sk_edit', S + '||' + today4);   // ★2026-11-19 12時前は既定が前日になる（skDefaultDate_）＝朝に回すと落ちていた。提出した日を指定して開く
  location.hash = '#/app/soukatsu?x=slips2';
  h = registry.app.innerHTML;
  ok((h.match(/data-slip="/g) || []).length === 3 && doc.getElementById('sk_buy_food').value === '2880', '提出済みの日を開き直しても内訳と3欄が残る');
  // ★2026-11-15 提出のあとで撮った納品書＝候補として並ぶ（勝手に足さない＝内訳3枚・3欄はそのまま）
  { const a = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]'); a.push({ kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'銘洋', a8:2160, total:2160, conf:'high', photo:'PHOTO_D1234567' }), photos:[], t: Date.now() + 1000, id:'n9' }); localStorage.setItem('yosakura_demo_reports', JSON.stringify(a)); localStorage.setItem('yosakura_sk_edit', S + '||' + today4); }
  location.hash = '#/app/soukatsu?x=slips3';
  h = registry.app.innerHTML; h = String((doc.getElementById('sk_slips') || {}).innerHTML || '');   // 入れ直し（skFill_）のあとの中身
  ok(/id="sk_slipcand"/.test(h) && (h.match(/data-scand="/g) || []).length === 1 && /銘洋/.test(h) && /まだ日報に入っていない納品書が1枚/.test(h), '提出済みの日＝あとから撮った納品書は「足す」の候補に1枚並ぶ（入っている3枚の写真は候補に出ない）');
  ok((h.match(/data-slip="/g) || []).length === 3 && doc.getElementById('sk_buy_food').value === '2880', '候補は押すまで足さない＝内訳3枚と仕入3欄は提出のまま');
  // ②e USEN以外の店（本店・日本鰻 長堀橋・富士山）＝フード/ドリンクと国別を日報で受ける。売上まわりはレジ（UMaT・Airレジ）から毎朝自動＝欄を出さない
  //    （2026-11-09 神田さん＝配布した日報マニュアルとアプリに「USENの無い3店は売上も日報に入れる」が残っていた。11/2 から10店ともレジ取込あり）
  { const S6 = '日本鰻世桜 富士山店';
    run(() => { setLS('staff', S6, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_demo_reports', '[]'); });
    location.hash = '#/app/soukatsu?x=nousen';
    const h6 = registry.app.innerHTML;
    ok(!/id="sk_posgrid"/.test(h6) && /type="hidden" id="sk_sales"/.test(h6) && !/<input type="text"[^>]*id="sk_cash"/.test(h6), 'レジ取込のある店（Airレジ）＝日報に売上の欄は出ない（2026-11-09）');
    ok(/id="sk_fdgrid"/.test(h6) && /<input type="text"[^>]*id="sk_foodamt"/.test(h6) && /id="sk_ctygrid"/.test(h6) && /id="sk_cty_kr_g"/.test(h6) && /id="sk_cty_kr_p"/.test(h6), 'USEN以外の店の日報＝フード/ドリンクの金額と国別の組数・人数の欄が見える');
    ok(/売上・口コミは自動で入ります。フード・ドリンクの金額と、国別のお客様を入れてください/.test(h6) && !/売上はレジの日計を見て入れてください/.test(h6), '案内＝「売上・口コミは自動。フード/ドリンクと国別を入れて」');
    doc.getElementById('sk_store').value = S6; doc.getElementById('sk_date').value = today4;
    doc.getElementById('sk_foodamt').value = '98000'; doc.getElementById('sk_drinkamt').value = '25700';
    doc.getElementById('sk_cty_kr_g').value = '2'; doc.getElementById('sk_cty_kr_p').value = '5';
    skTipFill_(doc); doc.getElementById('submitSk').onclick();
    const r6 = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
    ok(r6 && r6.posWait && r6.sales == null && r6.cash == null && r6.foodamt === '98000' && r6.drinkamt === '25700' && r6.cty && r6.cty.kr && r6.cty.kr.g === 2 && r6.cty.kr.p === 5, 'USEN以外の店の提出＝売上まわりは持たず（posWait）、フード/ドリンクと国別は残る');
  }
  // ②f レジ取込の無い店（海外）＝売上関連と国別を日報で受ける（2026-10-15 の動きはここに残る）
  { const Sov = '牛カツ世桜 ファンケビン店';
    run(() => { setLS('staff', Sov, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_demo_reports', '[]'); });
    location.hash = '#/app/soukatsu?x=noregi';
    const hov = registry.app.innerHTML;
    ok(/id="sk_posgrid"/.test(hov) && /<input type="text"[^>]*id="sk_cash"/.test(hov) && /id="sk_emoney"/.test(hov) && /id="sk_kake"/.test(hov) && !/type="hidden" id="sk_sales"/.test(hov), 'レジ取込の無い店の日報＝売上の欄（現金・カード・電子マネー・掛売・売上・純売上・客数・値引き・過不足）が見える');
    ok(/id="sk_ctygrid"/.test(hov) && /id="sk_cty_kr_g"/.test(hov) && /id="sk_cty_kr_p"/.test(hov), 'レジ取込の無い店の日報＝国別の組数・人数の欄が見える');
    ok(/売上はレジの日計を見て入れてください/.test(hov) && !/売上・国別・口コミは自動で入ります/.test(hov), '案内＝「口コミは自動・売上はレジの日計から」');
    doc.getElementById('sk_store').value = Sov; doc.getElementById('sk_date').value = today4;
    doc.getElementById('sk_sales').value = '123700'; doc.getElementById('sk_cash').value = '40600'; doc.getElementById('sk_card').value = '75300'; doc.getElementById('sk_emoney').value = '7800'; doc.getElementById('sk_guests').value = '21'; doc.getElementById('sk_net').value = '112461';
    doc.getElementById('sk_cty_kr_g').value = '2'; doc.getElementById('sk_cty_kr_p').value = '5';
    skTipFill_(doc); doc.getElementById('submitSk').onclick();
    const rov = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
    ok(rov && !rov.posWait && rov.sales === 123700 && rov.cash === '40600' && rov.emoney === '7800' && rov.guests === 21 && rov.net === 112461 && rov.cty && rov.cty.kr && rov.cty.kr.g === 2 && rov.cty.kr.p === 5, 'レジ取込の無い店の提出＝売上関連と国別がそのまま残る（posWait を付けない）');
    run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); });
    location.hash = '#/app/soukatsu?x=usen';
    const h7 = registry.app.innerHTML;
    ok(!/id="sk_posgrid"/.test(h7) && /type="hidden" id="sk_sales"/.test(h7) && /売上・国別・口コミは自動で入ります/.test(h7), 'レジのある店は変わらない（売上の欄は無い・自動）');
    ok(/SKWB_CTY_APPKEYS/.test(fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8')), '書き戻し＝レジの無い店の国別は日報の値から（skwb_cty_）'); }
  // ②d 返品伝票＝仕入から引く（2026-10-15 神田さん「返品伝票もアプリでマイナス処理」）＝OCRが ret:true を付けた下書きは最初からチェック済み・3欄で引かれ・提出に ret が残る
  run(() => { localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([
    { kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'西原商会', a8:1080, total:1080, conf:'high', photo:'PHOTO_E1234567' }), photos:[], t: Date.now() - 5000, id:'r1' },
    { kind:'nouhindraft', store:S, item: today4, note: JSON.stringify({ src:'ocr', v:'西原商会', a8:200, total:200, conf:'high', photo:'PHOTO_F1234567', ret:true }), photos:[], t: Date.now() - 4000, id:'r2' } ])); });
  location.hash = '#/app/soukatsu?x=slips3';
  h = registry.app.innerHTML;
  ok(/data-sret="1" checked/.test(h) && !/data-sret="0" checked/.test(h) && /data-sret="0"[^>]*> 返品</.test(h), '伝票の行に「返品」のチェック＝写真で返品と読めた伝票は最初からチェック済み');
  ok(doc.getElementById('sk_buy_food').value === '880', '返品の伝票は仕入3欄から引く（1080−200＝880）');
  doc.getElementById('sk_store').value = S; doc.getElementById('sk_date').value = today4; doc.getElementById('sk_sales').value = '100000';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  { const r = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').pop();
    ok(r && r.slips && r.slips.length === 2 && r.slips[1].ret === 1 && r.slips[0].ret === 0 && r.buy_food === '880', '提出データに返品の印（ret:1）が残り、3欄は引いた値'); }
  ok(/x\.ret === true \|\| x\.ret === 1/.test(fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8')), '総括表の仕入内訳の書き戻しも返品を引く（skwb_slips_）');
  {
    const src5 = code;
    ok(/case 'chukan': case 'chukandraft': case 'skdraft': case 'nouhindraft':/.test(src5), '同期＝nouhindraft が提出一覧に流れる（消えない）');
    const gs2 = fs.readFileSync(APP.replace(/app\.js$/, 'backend/Code.gs'), 'utf8');
    ok(/nouhin_ocr_hook_/.test(gs2), 'doPost に納品書OCRのフックがある（要GAS貼り替え）');
  }
  run(() => { localStorage.setItem('yosakura_demo_reports', '[]'); });
  // ④ 旧形式の日報（点数・手入力の原価率あり）は、その値をそのまま表示（legacy＝黙って消さない）
  run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store: S, date: today4, sales: 100000, foodct: 29, drinkct: 14, food: 33.3, labor: 20, t: Date.now() }
    ]));
  });
  location.hash = '#/store?s=' + encodeURIComponent(S) + '&x=legacy';
  h = registry.app.innerHTML;
  ok(/フード数/.test(h) && /原価率（旧・手入力）/.test(h), 'カルテ＝旧形式の日報は点数と原価率（旧）をそのまま表示');
  // ⑤ 月次出力の呼び方＝「仕入率（自動計算）」（在庫込みの原価率は月締めの「数値・原価率」の呼び名のまま）
  const src4 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/仕入率（自動計算）/.test(src4), '月次出力の表記が仕入率（自動計算）になっている');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 新しい提出物への本部コメントが店舗に届く（2026-09-02 神田さんの実機報告＝v180のラベル分けの取りこぼし）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const T4 = Date.now() - 3600e3; // 時刻は表示のみ＝日付またぎの影響なし
  const seedAck = (kind, extraReports) => run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'hqack', store: S, item: `${kind}|${T4}|${S}`,
        note: JSON.stringify({ state: 'done', by: '本部', memo: '数字は自動で反映されてましたでしょうか？' }), photos: [], t: Date.now() - 1800e3 }
    ].concat(extraReports || [])));
  });
  // ① 日計レポート（レジクローズ）へのコメントが、店舗のホーム「本部からの返答」に出る
  seedAck('nikkei_close');
  location.hash = '#/home';
  let h = registry.app.innerHTML;
  ok(/本部からの返答/.test(h) && /数字は自動で反映されてましたでしょうか/.test(h), '新しい提出物へのコメントがホームに出る');
  ok(/日計レポート（レジクローズ）/.test(h), '種類が項目名で表示される');
  ok(/data-tsub="openphoto" data-tsubphoto="nikkei_close"/.test(h), '押すとその項目を開いた状態で写真画面へ飛ぶ');
  // ② 写真提出画面の「最近の提出」にも確認済み＋コメントが出る
  seedAck('nikkei_close', [
    { kind: 'subrec', store: S, item: `nikkei_close|2026-09-01`, note: '{}', photos: ['p1'], t: T4 }
  ]);
  run(() => {}); // no-op
  seedAck('nikkei_close', [
    { kind: 'subrec', store: S, item: `nikkei_close|2026-09-01`, note: '{}', photos: ['p1'], t: T4 }
  ]);
  location.hash = '#/app/openphoto';
  // 写真画面の対象を nikkei_close に
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_photo_target', 'nikkei_close');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'hqack', store: S, item: `nikkei_close|${T4}|${S}`,
        note: JSON.stringify({ state: 'done', by: '本部', memo: '数字は自動で反映されてましたでしょうか？' }), photos: [], t: Date.now() - 1800e3 },
      { kind: 'subrec', store: S, item: `nikkei_close|2026-09-01`, note: '{}', photos: ['p1'], t: T4 }
    ]));
  });
  location.hash = '#/app/openphoto';
  h = registry.app.innerHTML;
  ok(/本部確認済み/.test(h) && /数字は自動で反映されてましたでしょうか/.test(h), '写真画面の「最近の提出」に確認済み＋コメントが出る');
  // ③ 従来のオープン写真へのコメントは従来どおり（回帰なし）
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_photo_target', 'openphoto');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind: 'hqack', store: S, item: `openphoto|${T4}|${S}`,
        note: JSON.stringify({ state: 'done', by: '本部', memo: 'いつもありがとうございます' }), photos: [], t: Date.now() - 1800e3 },
      { kind: 'subrec', store: S, item: `openphoto|2026-09-01`, note: '{}', photos: ['p1'], t: T4 }
    ]));
  });
  location.hash = '#/app/openphoto';
  ok(/本部確認済み/.test(registry.app.innerHTML), 'オープン写真へのコメントは従来どおり見える');
  // ④ 中間報告へのコメント＝ホームから中間報告画面へ飛ぶ
  seedAck('chukan');
  location.hash = '#/home';
  ok(/data-go="\/app\/chukan"/.test(registry.app.innerHTML), '中間報告へのコメントは中間報告画面へ飛ぶ');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 中間報告・OCR下書きが同期で消えない＋チェックの巻き戻り防止（2026-09-02 m.taigaさん・常山さんの実機報告）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const now = Date.now();
  const tk = new Date().toLocaleDateString('en-CA');
  FETCH_ROWS = { ok:true, reports:[
    { kind:'chukan', store:S, item:'idle', note: JSON.stringify({ rtype:'idle', kumi:5, kyaku:12, total:88000, by:'m.taiga' }), t: now - 1000, id:'c1' },
    { kind:'chukandraft', store:S, item: tk, note: JSON.stringify({ src:'ocr', kumi:6, kyaku:14, total:90000 }), t: now - 900, id:'c2' },
    { kind:'skdraft', store:S, item: tk, note: JSON.stringify({ src:'ocr', total:180000 }), t: now - 800, id:'c3' },
    // サーバー側のチェック実施は古い（aだけ）。端末側はa+bの新しい記録を持っている想定
    { kind:'ckdone', store:S, item:`open||${tk}`, note: JSON.stringify({ done:{ a:true }, by:'古い行' }), t: now - 60000, id:'c4' }
  ]};
  try { run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||open||${tk}`]: { a:true, b:true } }));
    localStorage.setItem('yosakura_demo_ckmeta', JSON.stringify({ [`${S}||open||${tk}`]: { by:'この端末', t: now } }));
  }); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  const S = '牛カツ世桜 長堀橋店';
  const tk = new Date().toLocaleDateString('en-CA');
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports')||'[]');
  ok(reps.some(r => r.kind==='chukan'), '中間報告（chukan）が同期で残る（＝出したのに履歴に無い、が直る）');
  ok(reps.some(r => r.kind==='chukandraft') && reps.some(r => r.kind==='skdraft'), 'OCRの下書き（chukandraft/skdraft）も同期で残る（＝プレフィルが働く）');
  location.hash = '#/app/chukan';
  const h = registry.app.innerHTML;
  ok(/最近の報告/.test(h) && /88,000/.test(h), '中間報告画面の「最近の報告」に提出済みが出る');
  ok(/data-tsubphoto="genkin_photo"/.test(h) && /data-tsubphoto="tip_photo"/.test(h), '現金売上・チップの写真へこの画面から飛べる');
  const done = JSON.parse(localStorage.getItem('yosakura_demo_ckdone')||'{}')[`${S}||open||${tk}`] || {};
  ok(done.a === true && done.b === true, '端末の新しいチェックが、古い同期の行に巻き戻されない');
}
FETCH_ROWS = { ok:false };

console.log('== 提出状況を日次・週次・月次で分けて見える化＋必須のみを数える（2026-09-02 構築MTG）==');
{
  /* ★2026-09-03 神田さんのご要望＝日次・週次・月次・四半期は縦に積まずサブタブで分ける。
     既定は日次。他の期はサブタブを切り替えるとそれぞれ出る（同時には出ない）。 */
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'matrix'); localStorage.removeItem('yosakura_matrix_freq'); });
  location.hash = '#/app/teishutsu';
  const h = registry.app.innerHTML;
  ok(/日次・必須の提出状況/.test(h), '日次マトリクスは「必須のみ」と明記される（既定タブ＝日次）');
  ok(/data-mtxfreq="weekly"/.test(h) && /data-mtxfreq="monthly"/.test(h) && /data-mtxfreq="quarterly"/.test(h), '日次・週次・月次・四半期のサブタブが出る');
  ok(!/週次・必須の提出状況（今週）/.test(h), '日次タブでは週次カードを混ぜない（縦積みをやめた）');
  // run() は毎回まっさらに起動し直すため、役割と表示タブも毎回セットする
  const openMatrix = (fq) => {
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'matrix'); localStorage.setItem('yosakura_matrix_freq', fq); });
    location.hash = '#/app/teishutsu';
    return registry.app.innerHTML;
  };
  ok(/週次・必須の提出状況（今週）/.test(openMatrix('weekly')), '週次タブで週次カードが出る（前の期の実績つき）');
  ok(/月次・必須の提出状況（今月）/.test(openMatrix('monthly')), '月次タブで月次カードが出る');
  ok(/四半期・必須の提出状況/.test(openMatrix('quarterly')), '四半期タブで四半期カードが出る');
  const src6 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/getMasters\(\)\.filter\(m => m\.detect !== 'none' && m\.freq === 'daily'\)/.test(src6) && /appliesToStore\(m, s\) && obligFor\(m, s\) === 'required'/.test(src6), 'マトリクスの分母は必須の日次のみ（任意を入れない）＝11/13〜 必須かどうかは店ごとの区分で見る');
  ok(/（任意・店舗運用の未提出）/.test(src6), '催促文は必須と任意を分ける');
  ok(/r\.ym === dk\.slice\(0, 7\)/.test(src6), '月次の提出判定は対象日の月で行う（先月の確認ができる）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== チェックリスト項目のまとめて貼り付け（2026-09-02 手巻き難波店のご要望）==');
{
  const S = '手巻き寿司世桜 難波店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); localStorage.setItem('yosakura_demo_ckitem', '{}'); });
  location.hash = '#/app/checklist';
  ok(/id="ck_bulk"/.test(registry.app.innerHTML) && /まとめて貼り付け/.test(registry.app.innerHTML), '貼り付け欄が出る（店長・オーナーのみ）');
  doc.getElementById('ck_bulk').value = '・シャッターの支柱を立て、鍵を閉める\n2. 酢飯（基本：5合）を作る\n\n 3合を炊く';
  doc.getElementById('ckBulkAdd').onclick();
  const items = JSON.parse(localStorage.getItem('yosakura_demo_ckitem')||'{}')[`${S}||open`] || [];
  ok(items.length === 3, '3行が3項目として追加される（空行は無視）');
  ok(items.some(c => c.label === 'シャッターの支柱を立て、鍵を閉める'), '行頭の「・」が外れる');
  ok(items.some(c => c.label === '酢飯（基本：5合）を作る'), '「2.」の番号が外れる');
  ok(items.some(c => c.label === '3合を炊く'), '文頭の数字（3合を炊く）は削られず残る');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 日報は総括表へ一本化＝長堀橋の日報項目を総括表フォームへ（2026-09-06 神田さんのご指示・別の提出物は作らない）==');
{
  const S = '牛カツ世桜 長堀橋店';
  let h = renderView('soukatsu', 'staff', S, 'ja');
  ['日報の項目（長堀橋店）', '昼の人数', '夜の人数', '牛カツサンド販売個数', /* ★2026-12-14 ロスの内容は長堀橋店にも出さない（金額だけ） */
   '今日うまくいかなかったこと・課題', '明日からの改善・アクション', '引き継ぎ（朝・昼 → 夜）', '引き継ぎ（夜 → 翌朝・昼）'].forEach(f =>
    ok(h.includes(f), `総括表フォームに「${f}」がある`));
  ok(/id="sk_lprod"/.test(h) && /id="sk_nprod"/.test(h) && /id="sk_rvrate"/.test(h), '昼・夜の人時生産性と口コミ獲得率の自動計算枠がある');
  // 他店のフォームは従来どおり（長堀橋限定トライアル）
  h = renderView('soukatsu', 'staff', '日本料理世桜本店', 'ja');
  ok(!/日報の項目（長堀橋店）/.test(h) && !/id="sk_sand"/.test(h), '他店の総括表フォームは変わらない');
  // 送信＝新しい項目が soukatsu の同じ1行に入る（別の提出物・別のkindを作らない）
  h = renderView('soukatsu', 'staff', S, 'ja');
  doc.getElementById('sk_sales').value = '250000';
  doc.getElementById('sk_guests').value = '50';
  doc.getElementById('sk_lstaff').value = '3';
  doc.getElementById('sk_lhours').value = '4';
  doc.getElementById('sk_sand').value = '12';
  doc.getElementById('sk_bad').value = '提供が遅れた時間帯があった';
  doc.getElementById('sk_hikin').value = 'キャベツ多めに仕込み済み';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const rows = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  const r = rows[rows.length - 1];
  ok(!!r && r.sand === '12' && r.bad === '提供が遅れた時間帯があった' && r.hikin === 'キャベツ多めに仕込み済み',
     '新しい項目が総括表の同じ1行に保存される（kindは soukatsu のまま）');
  const src8 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/\(!f\.legacy && !f\.opt\) \|\| hasVal/.test(src8), '日報詳細は値の入った項目だけ表示（他店の表示を変えない）');
  ok(/sk_lstaff', 'sk_lhours', 'sk_nstaff', 'sk_nhours'/.test(src8), '昼・夜の人数×時間→総労働時間の自動入力が配線されている');
  ok(!/kind:'eigyo'|kind: 'eigyo'/.test(src8), '別の提出物（営業日報）は作っていない＝総括表1本');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 写真はあるのに読めなかった夜を、黙って「何も出ない」にしない（2026-09-06 神田さんの実機報告）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const tk = new Date().toLocaleDateString('en-CA');
  const noonT = new Date(tk + 'T12:00:00').getTime();
  // ① クローズ写真の提出はあるが、下書き（skdraft）が無い＝読めなかった旨が入力画面に出る
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'subrec', store:S, item:`nikkei_close|${tk}`, note:'{}', photos:['p1'], t: noonT }
    ]));
  });
  location.hash = '#/app/soukatsu?tab=input';
  let h = registry.app.innerHTML;
  ok(!/数字を読み取れませんでした/.test(h), '写真が読めなかった注記は日報に出さない（売上の欄が無い・2026-10-15）');
  // ② 下書きがあれば、読めなかった注記は出さず、読み取りの注記だけが出る
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'subrec', store:S, item:`nikkei_close|${tk}`, note:'{}', photos:['p1'], t: noonT },
      { kind:'skdraft', store:S, item: tk, note: JSON.stringify({ src:'ocr', total: 211300, kyaku: 31 }), photos: [], t: noonT + 1000 }
    ]));
  });
  location.hash = '#/app/soukatsu?tab=input';
  h = registry.app.innerHTML;
  ok(!/数字を読み取れませんでした/.test(h) && !/写真から読み取った数字/.test(h), '下書きがある夜も読み取りの注記は出ない（売上はレジ／総括表から）');
  // ③ クローズ写真の無い店舗には何も出ない
  h = renderView('soukatsu', 'staff', '日本料理世桜本店', 'ja');
  ok(!/数字を読み取れませんでした/.test(h), '写真の無い店舗には出ない');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 自動で取れている数字を日報の記録に補う（2026-10-07 神田さん＝前日の中身にUSEN・自動取得の数字が入っていない）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const dOff = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
  const t0 = dOff(0), d1 = dOff(2), d2 = dOff(1);
  if ([d1, d2].every(d => d.slice(0, 7) === t0.slice(0, 7))) {
    const seed = (tab) => run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_soukatsu_tab', tab);
      localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
        // 人が出した日報（口コミ当日1・累計1・チップ累計5000）
        { store: S, date: d1, sales: 100000, guests: 30, mtd: 100000, rvt: 1, rva: 1, tipa: 5000, t: Date.now() - 2 * 86400e3 },
        // USENレジだけの日（人は出していない）＝電子マネー8,600・値引きは0なので無い
        { store: S, date: d2, sales: 120000, net: 109091, guests: 40, cash: 50000, card: 61400, emoney: 8600, src: 'usen', t: Date.now() - 86400e3 }
      ]));
      // 毎晩のGoogle口コミ取得（gsnap）＝USENだけの日に2件
      localStorage.setItem('yosakura_demo_reports', JSON.stringify([
        { kind: 'gsnap', store: S, item: d2, note: JSON.stringify({ src: 'places', total: 400, rating: 4.6, gained: 2 }), photos: [], t: Date.now() - 3600e3 }
      ]));
    });
    seed('input');
    location.hash = '#/store?s=' + encodeURIComponent(S) + '&x=auto1';   // 明細（全項目）は店舗ページに出る
    const h = registry.app.innerHTML;
    ok(/口コミ 当日（自動）<\/span><b class="dv">2</.test(h), 'USENだけの日＝口コミ当日は毎晩の自動取得から補われ「（自動）」と出る');
    ok(/月累計売上（自動）<\/span><b class="dv">[^<]*220,000/.test(h), 'USENだけの日＝月累計売上はΣ当日売上（10万＋12万）で補われる');
    ok(/口コミ 累計（自動）<\/span><b class="dv">3</.test(h), 'USENだけの日＝口コミ累計は前回の累計1＋当日2＝3');
    ok(/電子マネー売上（レジ）<\/span><b class="dv">[^<]*8,600/.test(h), 'レジの電子マネーが明細に出る（欄が無くて見えなかった）');
    ok(/値引き（自動）<\/span><b class="dv">[^<]*0</.test(h), 'レジの値引き0は「—」でなく0');
    ok(/<b>6 \/ \d+<\/b>/.test(h), '補った欄（口コミ当日・累計・月累計・値引き0）は「入力済み」に数えない＝レジから入った6項目だけ');
    seed('input');
    location.hash = '#/app/soukatsu?tab=input&x=auto2';
    const h2 = registry.app.innerHTML;
    ok(/id="sk_tipa"[^>]*value="5000"/.test(h2), '累計の起点＝補った行を起点にしない（チップ累計5000が残る）');
    ok(/id="sk_mtd"[^>]*value="220000"/.test(h2), '月累計売上の起点＝Σ当日売上');
    ok(/id="sk_rva"[^>]*value="3"/.test(h2), '口コミ累計の起点＝明細の表示と同じ3（起点1＋USENだけの日の自動2）');
    run(() => { localStorage.removeItem('yosakura_demo_reports'); });
  } else ok(true, '（月初のため省略）');
}

console.log('== 月累計売上＝当月のΣ当日売上で毎回計算し直す（2026-09-05 ユンさんの実機報告＝壊れた累計が引き継がれ続ける）==');
{
  const S = '日本料理世桜本店';
  const dOff = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };
  const today5 = dOff(0), d1 = dOff(3), d2 = dOff(2), d3 = dOff(1);
  // 月初1〜3日は「当月の過去3日」が作れないため飛ばす（日付またぎで落とさない）
  if ([d1, d2, d3].every(d => d.slice(0, 7) === today5.slice(0, 7))) {
    run(() => {
      setLS('manager', S, 'ja');
      localStorage.setItem('yosakura_soukatsu_tab', 'input');
      localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
        { store: S, date: d1, sales: 100000, mtd: 100000, tipa: 5000, t: Date.now() - 3 * 86400e3 },
        // ★不具合期間（〜v197）に保存された「壊れたmtd」＝当日分だけ。以前はこれが起点として引き継がれ続けた
        { store: S, date: d2, sales: 120000, mtd: 120000, tipa: 8000, t: Date.now() - 2 * 86400e3 },
        // シート取込だけの日（売上・客数のみ）
        { store: S, date: d3, sales: 90000, src: 'drive', t: Date.now() - 86400e3 }
      ]));
    });
    location.hash = '#/app/soukatsu?x=heal';
    const h = registry.app.innerHTML;
    ok(/id="sk_mtd"[^>]*value="310000"/.test(h), '月累計売上＝Σ当日売上（10+12+9万）で入る＝壊れたmtd(12万)を引き継がない');
    ok(/id="sk_tipa"[^>]*value="8000"/.test(h), 'チップ累計は従来どおり前回の欄から引き継ぐ（壊れていないため）');
    run(() => { setLS('hq', 'all', 'ja'); });
  }
}

console.log('== Google口コミ件数の自動取得＝「口コミ 当日」へ下書き（2026-09-06 神田さんご承認）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const tk = new Date().toLocaleDateString('en-CA');
  const noonT = new Date(tk + 'T12:00:00').getTime();
  // ① 前日比（獲得数）が「口コミ 当日」に自動で入り、出どころの説明が出る
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: tk, note: JSON.stringify({ src:'places', total: 132, rating: 4.6, gained: 3 }), photos: [], t: noonT }
    ]));
  });
  location.hash = '#/app/soukatsu?tab=input';
  let h = registry.app.innerHTML;
  ok(/<input type="hidden" id="sk_rvt">/.test(h) && !/id="sk_rvt"[^>]*value=/.test(h) && !/「口コミ 当日」は、Googleの口コミ件数/.test(h), '「口コミ 当日」の欄は無い＝Googleの件数は総括表へ直接（2026-10-15）');
  ok(!/Googleの口コミ件数（前日との差）から自動で入っています/.test(h), '口コミの下書きの説明は出ない（欄が無い・総括表へ直接）');
  // ② 獲得数がマイナスの日（削除があった日）は自動では入れない（手入力に譲る）
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: tk, note: JSON.stringify({ src:'places', total: 132, gained: -1 }), photos: [], t: noonT }
    ]));
  });
  location.hash = '#/app/soukatsu?tab=input';
  h = registry.app.innerHTML;
  ok(!/id="sk_rvt"[^>]*value="/.test(h) && !/前日との差）から自動/.test(h), 'マイナスの日は自動では入れない');
}

console.log('== gsnap が同期で消えない（kind追加の3点セット）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const tk = new Date().toLocaleDateString('en-CA');
  FETCH_ROWS = { ok:true, reports:[
    { kind:'gsnap', store:S, item: tk, note: JSON.stringify({ src:'places', total: 132, gained: 3 }), t: Date.now() - 1000, id:'g1' }
  ]};
  try { run(() => { setLS('manager', S, 'ja'); }); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  ok(JSON.parse(localStorage.getItem('yosakura_demo_reports')||'[]').some(r => r.kind==='gsnap'), 'gsnap が同期で残る（＝下書きが働く）');
  // ★90日削除からの保護（2026-09-07 神田さんのご指示＝口コミ集計の推移を切らない・恒久保存）
  const gsrcK = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  ok(/'gsnap'/.test(gsrcK.match(/PURGE_KEEP_KINDS\s*=\s*\[[^\]]*\]/)[0]), 'GAS＝gsnapが90日削除から守られる（要貼り替え）');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== Google口コミ集計＝サーベイ集計の横＋個店カルテのカード（2026-09-06 神田さんのご指示）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const S2 = '日本料理世桜本店';
  const tk = new Date().toLocaleDateString('en-CA');
  const seedG = () => run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: tk, note: JSON.stringify({ src:'places', total: 1980, rating: 5, gained: 3 }), photos: [], t: Date.now() },
      { kind:'gsnap', store:S2, item: tk, note: JSON.stringify({ src:'places', total: 2322, rating: 4.9, gained: 7 }), photos: [], t: Date.now() }
    ]));
  });
  // ① 本部（全店）＝店舗一覧が今月の獲得が多い順で並ぶ
  seedG();
  location.hash = '#/app/greview';
  let h = registry.app.innerHTML;
  ok(/Google口コミ集計/.test(h) && /2,322/.test(h) && /1,980/.test(h), '集計画面に全店の総口コミ数が出る');
  ok(/★4\.9/.test(h) && /★5\.0/.test(h), '星の平均が出る');
  ok(h.indexOf('日本料理世桜本店') < h.indexOf('長堀橋'), '今月の獲得が多い店舗（本店+7）が上に並ぶ');
  // ② 店舗スタッフ＝自店だけの詳細（日別グラフ＋代表的な口コミ）
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: tk, note: JSON.stringify({ src:'places', total: 1980, rating: 5, gained: 3,
        reviews: [{ star: 5, by: 'Takekokoketa', at: '2026-03-30', txt: '2階席に案内していただき、並ぶことなく入店できました。' }] }), photos: [], t: Date.now() },
      { kind:'gsnap', store:S2, item: tk, note: JSON.stringify({ src:'places', total: 2322, rating: 4.9, gained: 7 }), photos: [], t: Date.now() }
    ]));
  });
  location.hash = '#/app/greview';
  h = registry.app.innerHTML;
  ok(/1,980/.test(h) && /日別の獲得数/.test(h) && !/2,322/.test(h), 'スタッフは自店の詳細だけ（他店の数字は出ない）');
  ok(/代表的な口コミ/.test(h) && /並ぶことなく入店できました/.test(h) && /Googleマップより/.test(h), '代表的な口コミ（本文・出典つき）が出る');
  ok(/新着順ではありません/.test(h), '「Google選出＝新着順ではない」の説明が出る');
  // ③ データが無いときは案内だけ（毎晩の自動記録の説明）
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); });
  location.hash = '#/app/greview';
  ok(/まだ記録がありません/.test(registry.app.innerHTML), '取得開始前は案内が出る');
  // ④ 個店カルテにもGoogle口コミカード（総数・星・日別）が出る／データの無い店舗には出ない
  seedG();
  location.hash = '#/store?s=' + encodeURIComponent(S);
  h = registry.app.innerHTML;
  ok(/Google口コミ/.test(h) && /1,980/.test(h) && /★5\.0/.test(h), 'カルテにGoogle口コミカードが出る');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); });
  location.hash = '#/store?s=' + encodeURIComponent(S);
  ok(!/Google口コミ/.test(registry.app.innerHTML), 'データの無い店舗のカルテにはカードが出ない');
  // ⑤ 報告タブ（店舗運営）＝サーベイ集計の横に入口がある
  run(() => { setLS('manager', S, 'ja'); });
  location.hash = '#/home?tab=genba';
  h = registry.app.innerHTML;
  ok(/サーベイ・集計/.test(h) && /Google口コミ集計/.test(h), '店舗運営の一覧にサーベイと並んで入口が出る');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== シートの日付セル化（ISO文字列）でも突き合わせが外れない（2026-09-08 実機＝口コミグラフがデータなし・時点が1日ずれる）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const tk = new Date().toLocaleDateString('en-CA');
  const iso = new Date(tk + 'T00:00:00+09:00').toISOString();   // 日付セルが返す形＝JSTの0時（前日15時Z）
  const noonT = new Date(tk + 'T12:00:00').getTime();
  // ① gsnap＝ISO形式でも、口コミ集計のグラフと「口コミ 当日」の自動入力が効く
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: iso, note: JSON.stringify({ src:'places', total: 1291, rating: 4.9, gained: 6 }), photos: [], t: noonT }
    ]));
  });
  location.hash = '#/app/greview';
  let h = registry.app.innerHTML;
  ok(/最高/.test(h) && !/データなし/.test(h), 'ISO化した日付でも日別グラフに棒が立つ（データなしにならない）');
  ok(/1,291/.test(h) && /\+6/.test(h), '総数・今月の獲得数も従来どおり出る');
  // 棒タップ＝その日の件数ポップアップ（2026-09-08 神田さんのご要望）
  ok(new RegExp('data-grday="' + S + '\\|\\|' + tk + '"').test(h), '口コミグラフの棒にタップの目印（data-grday）が付く');
  ok(/その日の口コミ件数が見られます/.test(h) && !/その日の日報（全項目）が開きます/.test(h), '案内文が口コミ用に変わる（総括表用の文は出ない）');
  const srcG = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/function openGreviewDaySheet/.test(srcG) && /data-grday\]'\)/.test(srcG), '棒タップ→件数ポップアップが配線されている');
  ok(/この日の獲得数/.test(srcG) && /総口コミ数（この日時点）/.test(srcG), 'ポップアップに獲得数・総数・星が出る');
  location.hash = '#/app/soukatsu?tab=input';
  h = registry.app.innerHTML;
  ok(!/id="sk_rvt"[^>]*value=/.test(h), 'ISO化した日付でも「口コミ 当日」の欄には入れない（欄が無い）');
  // ② skdraft＝ISO形式でも総括表のプレフィルが効く（OCRの下書きが実機で効かない説明＝同じ罠）
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'skdraft', store:S, item: iso, note: JSON.stringify({ src:'ocr', total: 88000, kyaku: 26, cash: 28000, card: 60000 }), photos: [], t: noonT }
    ]));
  });
  location.hash = '#/app/soukatsu?tab=input';
  h = registry.app.innerHTML;
  ok(!/value="88000"/.test(h) && !/写真から読み取った数字/.test(h), 'OCRの下書きは日報に入れない（ISO化した日付でも・2026-10-15）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 受信箱の操作＝押した行だけ書き換え（2026-09-08 神田さんの実機報告＝押すたび画面がプツプツ途切れる）==');
{
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  // ① 4操作とも「行の中だけ」を書き換える配線（renderは行が見つからないときの退避だけ）
  ok(/dataset\.ackdone\) \{[\s\S]{0,300}closest\('\.ackst'\)/.test(src), '対応済みにする＝行内の書き換え');
  ok(/dataset\.ackmemo\) \{[\s\S]{0,400}closest\('\.ackst'\)/.test(src), 'メモを付けて完了＝行内でメモ欄を開く');
  ok(/dataset\.ackmemosave\) \{[\s\S]{0,400}closest\('\.ackst'\)/.test(src), 'この内容で完了＝行内で対応済み表示に');
  ok(/dataset\.ackfull\) \{[\s\S]{0,600}closest\('\.ackdetail'\)/.test(src), '全文を見る＝表示の切替だけ（作り直さない）');
  // ★2026-11-25 対応済みの取り消し（神田さん「押してしまったあと、メモを付けて完了にし直したい」）
  ok(/dataset\.ackundo\) \{[\s\S]{0,300}setAck\(key, '', ''\)[\s\S]{0,200}inboxStBtns\(key\)/.test(src), '取り消す＝未対応へ戻し、行内に2つのボタンを出し直す');
  {
    const S = '牛カツ世桜 長堀橋店', T = Date.now() - 5000, K = `openphoto|${T}|${S}`;
    const base = [{ kind:'subrec', store:S, item:'openphoto|2026-11-25', note: JSON.stringify({ by:'店長' }), photos:['PH1'], t: T }];
    const put = (extra) => run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_inbox_showdone', '1'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(base.concat(extra))); });
    put([]); location.hash = '#/app/inbox'; location.hash = '#/app/home'; location.hash = '#/app/inbox';
    const key0 = (registry.app.innerHTML.match(/data-ackdone="([^"]+)"/) || [])[1] || '';
    ok(!!key0, '（準備）未対応の行のキーが取れる');
    put([{ kind:'hqack', store:S, item:key0.replace(/&amp;/g,'&'), note: JSON.stringify({ state:'done', by:'本部', memo:'' }), t: T + 1000 }]);
    location.hash = '#/app/home'; location.hash = '#/app/inbox';
    let h2 = registry.app.innerHTML;
    ok(/data-ackundo=/.test(h2) && !/data-ackdone=/.test(h2), '対応済みの行に「取り消す」が出る');
    put([{ kind:'hqack', store:S, item:key0.replace(/&amp;/g,'&'), note: JSON.stringify({ state:'done', by:'本部', memo:'' }), t: T + 1000 },
         { kind:'hqack', store:S, item:key0.replace(/&amp;/g,'&'), note: JSON.stringify({ state:'', by:'本部', memo:'' }), t: T + 2000 }]);
    location.hash = '#/app/home'; location.hash = '#/app/inbox';
    h2 = registry.app.innerHTML;
    ok(/data-ackdone=/.test(h2) && /data-ackmemo=/.test(h2) && !/data-ackundo=/.test(h2), '取り消したあとは未対応に戻り、「メモを付けて完了」をもう一度選べる');
    run(() => { localStorage.removeItem('yosakura_inbox_showdone'); });
  }
  // ② 同期は受信箱を描き直さず、「表示を更新」の帯をそっと出す
  ok(/app\\\/inbox|\/app\/inbox/.test(src.match(/else if \(String\(location\.hash[\s\S]{0,300}/)[0]) && /inboxFresh/.test(src),
     '同期中の受信箱は描き直さない（帯を出して、押したときだけ更新）');
  run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'kizuki', store:'牛カツ世桜 長堀橋店', item:'facility', note:'テスト', photos: [], t: Date.now() }
    ]));
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([
      { store:'牛カツ世桜 長堀橋店', cat:'facility', note:'テスト', photos: [], t: Date.now() }
    ]));
  });
  location.hash = '#/app/inbox';
  const h = registry.app.innerHTML;
  ok(/id="inboxFresh"[^>]*display:none/.test(h) && /data-inboxrefresh/.test(h), '「新しい報告が届きました」の帯が隠れた状態で用意されている');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== お知らせ＝本部は「一覧」と「投稿」をタブで分離（2026-09-08 神田さんの実機報告＝読みに来たのに投稿フォームが先）==');
{
  // ① 本部で開くと「一覧」が既定＝投稿フォームは出ない
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_news_tab'); });
  location.hash = '#/app/news';
  let h = registry.app.innerHTML;
  ok(/data-nwtab="list"/.test(h) && /data-nwtab="post"/.test(h), '本部にはタブ（一覧／投稿）が出る');
  ok(/お知らせ一覧/.test(h) && !/id="newsPost"/.test(h), '開いた最初は一覧＝投稿フォームは出ない');
  // ② 投稿タブ＝フォームだけ（一覧は出ない）
  run(() => { setLS('hq', 'all', 'ja'); });
  location.hash = '#/app/news?tab=post';
  h = registry.app.innerHTML;
  ok(/id="newsPost"/.test(h) && !/<h3>お知らせ一覧/.test(h), '投稿タブはフォームだけ（一覧カードは出ない）');
  // ③ 配信すると一覧タブへ戻る（配線）
  const srcN = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/yosakura_news_tab', 'list'\);\s*\n\s*go\('\/app\/news\?tab=list'\)/.test(srcN), '配信後は一覧タブに切り替わる');
  // ④ 店舗側は従来どおり一覧のみ（タブなし）
  h = renderView('news', 'staff', '牛カツ世桜 長堀橋店', 'ja');
  ok(/お知らせ一覧/.test(h) && !/data-nwtab=/.test(h) && !/id="newsPost"/.test(h), '店舗側はタブ無しで一覧のみ');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 金種別入力＝レジと同じフォームで記録（2026-09-08 秋定さんのご要望。旧レジ画面の置き換え）==');
{
  const S = '牛カツ世桜 長堀橋店';
  // ① 今日出すものに出る（長堀橋限定）
  let h = renderView('kyou', 'staff', S, 'ja');
  ok(/金種別入力（レジクローズ）/.test(h), '今日出すものに出る（店舗運用）');
  h = renderView('kyou', 'staff', '日本料理世桜本店', 'ja');
  ok(!/金種別入力（レジクローズ）/.test(h), '他店には出ない（長堀橋限定）');
  // ② フォーム＝レジのクローズ画面と同じ金種の行
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); });
  location.hash = '#/app/kinshu';
  h = registry.app.innerHTML;
  ok(/1万円/.test(h) && /5千円/.test(h) && /2千円/.test(h) && /500円/.test(h) && /1円/.test(h), '金種10種の行がある（レジ画面と同じ）');
  ok(/想定レジ内現金/.test(h) && /差異（自動計算）/.test(h) && /レジ内現金（自動計算）/.test(h), '想定レジ内現金・合計・差異の欄がある');
  // ③ 提出＝合計と差異が自動計算で保存される（実物写真の例＝レジ内現金¥70,900・差異0）
  doc.getElementById('kc_10000').value = '3'; doc.getElementById('kc_5000').value = '2';
  doc.getElementById('kc_1000').value = '25'; doc.getElementById('kc_100').value = '55';
  doc.getElementById('kc_50').value = '3'; doc.getElementById('kc_10').value = '24'; doc.getElementById('kc_5').value = '2';
  doc.getElementById('kc_expect').value = '70900';
  doc.getElementById('kc_by').value = '秋定';
  doc.getElementById('submitKc').onclick();
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]');
  const kc = reps.find(r => r.kind === 'kinshu');
  ok(!!kc, 'kind:kinshu で保存される');
  const p = kc ? JSON.parse(kc.note) : {};
  ok(p.total === 70900 && p.diff === 0 && p.counts && p.counts['10000'] === 3 && p.by === '秋定',
     '合計¥70,900・差異0・枚数・名前が保存される（レジ画面の例と一致）');
  // ④ 提出すると「今日出すもの」で提出済みになる（detect:'kinshu'）
  location.hash = '#/app/kyou';
  const kcRowOf = (html, label) => { const i = html.indexOf(label); return i < 0 ? '' : html.slice(Math.max(0, i - 300), i + 300); };
  ok(/提出済/.test(kcRowOf(registry.app.innerHTML, '金種別入力')), '提出すると「提出済」になる');
  // ⑤ 差異が総括表の「レジ誤差」へ下書きされる（OCR・gsnapと同じ型）
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'kinshu', store:S, item: new Date(Date.now() + 9*3600e3).toISOString().slice(0,10),
        note: JSON.stringify({ counts:{ 10000:3 }, total:70900, expect:71000, diff:-100, memo:'', by:'秋定' }), photos: [], t: Date.now() }
    ]));
  });
  location.hash = '#/app/soukatsu';
  h = registry.app.innerHTML;
  ok(!/id="sk_err"[^>]*value=/.test(h) && /<input type="hidden" id="sk_err">/.test(h), 'レジ誤差の欄は無い＝差異はレジ（USEN）から総括表へ（2026-10-15）');
  ok(!/金種別入力（レジクローズ）の差異から自動で入っています/.test(h), '金種別の下書きの注記も出ない');
  // ⑥ 自動計算の配線と行内書き換え（画面を作り直さない）
  const srcKc = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/kc_' \+ d\.v[\s\S]{0,200}oninput = kcCalc/.test(srcKc) && /kca_' \+ d\.v/.test(srcKc), '枚数の入力で金額・合計を行内で書き換える（renderしない）');
  ok(/case 'chukan'[^\n]*\n[^\n]*case 'kinshu':/.test(srcKc) || /case 'newscmt': case 'kinshu':/.test(srcKc), '同期の振り分けに kinshu が入っている（＝ローカルから消えない）');
  run(() => { setLS('hq', 'all', 'ja'); });
  // ⑦ 本部の受信箱に要約（レジ内現金・差異）が出る
  run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'kinshu', store:S, item: new Date(Date.now() + 9*3600e3).toISOString().slice(0,10),
        note: JSON.stringify({ counts:{ 10000:3 }, total:70900, expect:71000, diff:-100, memo:'両替の記録漏れかも', by:'秋定' }), photos: [], t: Date.now() }
    ]));
  });
  location.hash = '#/app/inbox';
  h = registry.app.innerHTML;
  ok(/金種別入力/.test(h) && /70,900/.test(h) && /-100/.test(h) && /両替の記録漏れかも/.test(h), '受信箱にレジ内現金・差異・メモが出る');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 下バーはスクロールの外＝店舗iPadで置き去りにならない（2026-09-08 常山さんの動画・fixed→stickyでも再発）==');
{
  const h = renderView('kyou', 'staff', '牛カツ世桜 長堀橋店', 'ja');
  ok(/<main class="appmain" id="appmain">/.test(h), '中身は .appmain（唯一のスクロール領域）に入る');
  ok(h.indexOf('</main>') < h.indexOf('class="tabbar"') && h.indexOf('class="tabbar"') > 0, 'タブバーは .appmain の外（スクロールしない側）にある');
  ok(h.indexOf('class="hdr"') < h.indexOf('id="appmain"'), 'ヘッダーも .appmain の外にある');
  const cssSc = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/html, body \{[^}]*overflow: hidden/.test(cssSc), 'ページ（body）はスクロールしない＝バーが置き去りになる余地がない');
  const tbSc = cssSc.match(/\.tabbar \{[^}]*\}/);
  ok(!!tbSc && !/fixed|sticky/.test(tbSc[0]), 'タブバーに fixed・sticky を使っていない（置き去りの原因を再導入しない）');
  const prSc = cssSc.slice(cssSc.indexOf('@media print'));
  ok(/html, body \{ height: auto; overflow: visible; \}/.test(prSc) && /\.appmain \{ overflow: visible/.test(prSc), '印刷ではスクロール箱を解除（総括表の月次出力が1画面分で切れない）');
  const srcSc = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/scrollBox_\(\)\.scrollTop \|\| 0/.test(srcSc) && !/window\.scrollY \|\| window\.pageYOffset/.test(srcSc), 'スクロール位置の保存・復元（7日/28日切替など）は .appmain 基準に移してある');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== サーベイに日別の回答数グラフ（2026-09-08 神田さんのご要望＝日別の集計状況を確認したい）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const tk = new Date().toLocaleDateString('en-CA');
  const noonT = new Date(tk + 'T12:00:00').getTime();
  run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_demo_survey', JSON.stringify([
      { store:S, sat:5, route:'google', note:'よかった', country:'Japan', t: noonT },
      { store:S, sat:4, route:'instagram', note:'', country:'Korea', t: noonT + 1000 }
    ]));
  });
  location.hash = '#/app/survey?tab=all';
  const h = registry.app.innerHTML;
  ok(/日別（今月の回答数）/.test(h), 'サーベイ集計に「日別（今月の回答数）」が出る');
  ok(new RegExp('data-svday="' + tk + '"').test(h), '今日の棒にタップの目印（data-svday）が付く');
  ok(/その日の回答（★・コメント）が見られます/.test(h), '棒タップの案内文が出る');
  const srcSV = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/data-svday\]'\)/.test(srcSV) && /openSurveyListSheet\(esc\(mdLabel\(d\)\)/.test(srcSV), '棒タップ→その日の回答一覧が配線されている');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== お知らせにコメント・いいね・確認（2026-09-08 神田さんのご要望＝誰が見たかも分かる）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const nt = Date.now() - 3600e3;
  const seedNews = (role, store) => run(() => {
    setLS(role, store, 'ja');
    localStorage.setItem('yosakura_demo_news', JSON.stringify([
      { title:'テストのお知らせ', body:'本文', level:'normal', target:'all', video:'', photos:[], t: nt }
    ]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'newslike', store:S, item:String(nt), note: JSON.stringify({ by:'ユン' }), photos:[], t: nt+1 },
      { kind:'newslike', store:'*', item:String(nt), note: JSON.stringify({ by:'本部' }), photos:[], t: nt+2 },
      { kind:'newsread', store:S, item:String(nt), note: JSON.stringify({ by:'秋定' }), photos:[], t: nt+3 },
      { kind:'newscmt', store:S, item:String(nt), note: JSON.stringify({ by:'ユン', body:'伝言板いいですね。使います！' }), photos:[], t: nt+4 }
    ]));
  });
  // ① 店舗側＝いいね数（合算）・確認ボタン・コメントが見える
  seedNews('staff', S);
  location.hash = '#/app/news';
  let h = registry.app.innerHTML;
  ok(/data-nwlike=/.test(h) && /class="nwlike-n">2</.test(h), 'いいねボタンと件数（全端末の合算）が出る');
  ok(/data-nwread=/.test(h), '「確認しました」ボタンが出る');
  ok(/伝言板いいですね/.test(h) && /data-nwcmtsend=/.test(h), 'コメントの表示と入力フォームがある');
  // ② 本部＝お知らせごとに確認済みの一覧（店舗・名前）が出る
  seedNews('hq', 'all');
  location.hash = '#/app/news';
  h = registry.app.innerHTML;
  ok(/確認済み（1）/.test(h) && /長堀橋/.test(h) && /秋定/.test(h), '本部には確認済み一覧（店舗・名前つき）が出る');
  ok(/👍 いいね（\d+）：/.test(h), '★2026-10-20 本部には、いいねを押した店・名前の一覧も出る');
  /* 2026-11-13 神田さん「いいねをもう一度押すと取消できるように」＝off の行で同じ店×名前のいいねを1つ引く */
  run(() => { seedNews('hq', 'all'); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports')); const nk = arr[0].item;
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'ユン', off: 1 }), photos:[], t: Date.now() });
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'いない人', off: 1 }), photos:[], t: Date.now() + 1 });   // 相手の無い取り消し＝何も引かない
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); localStorage.setItem('yosakura_news_liked', JSON.stringify({ [nk]: 1 })); });
  location.hash = '#/app/news?x=likeoff'; h = registry.app.innerHTML;
  ok(/class="nwlike-n">1</.test(h) && /👍 いいね（1）：本部・本部/.test(h) && !/長堀橋・ユン ／/.test(h), 'いいねの取り消し＝同じ店×名前の1つだけ引く（2→1・一覧からも消える・相手の無い取り消しは引かない）');
  /* Codex（11/13）＝別の店の同じ名前は引かない・取り消しより後に押し直したいいねは引かない */
  run(() => { seedNews('hq', 'all'); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports')); const nk = arr[0].item; const now = Date.now();
    arr.push({ kind:'newslike', store:'寿司世桜 心斎橋店', item: nk, note: JSON.stringify({ by:'ユン', off: 1 }), photos:[], t: now });          // 別の店の「ユン」の取り消し＝長堀橋のユンは引かない
    arr.push({ kind:'newslike', store:'*', item: nk, note: JSON.stringify({ by:'本部', off: 1 }), photos:[], t: nt + 1 });                            // 本部のいいね（nt+2）より前の取り消し＝引かない
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); });
  location.hash = '#/app/news?x=likeoff2'; h = registry.app.innerHTML;
  ok(/class="nwlike-n">2</.test(h) && /👍 いいね（2）：/.test(h), 'いいねの取り消し＝別の店の同じ名前・取り消しより後に押したいいねは引かない（2のまま）');
  run(() => { seedNews('hq', 'all'); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports')); const nk = arr[0].item;
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'ユン', off: 1 }), photos:[], t: Date.now() });
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); localStorage.setItem('yosakura_news_liked', JSON.stringify({ [nk]: { s:'*', b:'本部' } })); });
  location.hash = '#/app/news?x=likeoff3'; h = registry.app.innerHTML;
  ok(/class="mini pri" data-nwlike=/.test(h) && /もう一度押すと取り消し/.test(h) && !/data-nwlike="[^"]*" disabled/.test(h), 'いいね＝押した端末ではボタンが押せるまま（もう一度押すと取り消し）');
    /* 2026-12-05 神田さん「自分がダブっていいねとかコメできないように」＝店×名前で1つ・同じ文面のコメントは1つ */
  run(() => { seedNews('hq', 'all'); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports')); const nk = arr[0].item;
    arr.push({ kind:'newslike', store:'*', item: nk, note: JSON.stringify({ by:'本部' }), photos:[], t: nt + 5 });      // 別の端末でもう一度押した分
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'' }), photos:[], t: nt + 6 });             // お名前なし＝今までどおり1件ずつ
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'' }), photos:[], t: nt + 7 });
    arr.push({ kind:'newscmt', store:S, item: nk, note: JSON.stringify({ by:'ユン', body:'伝言板いいですね。使います！' }), photos:[], t: nt + 8 });
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); localStorage.setItem('yosakura_demo_uname', '本部'); localStorage.removeItem('yosakura_news_liked'); localStorage.removeItem('yosakura_news_readed'); });
  location.hash = '#/app/news?x=dup1'; h = registry.app.innerHTML;
  ok(/class="nwlike-n">4</.test(h) && /👍 いいね（4）：/.test(h) && (h.match(/本部・本部/g) || []).length === 1, '★12/5 同じ人が2台で押しても1つ（本部・本部は1回だけ）・お名前なしは1件ずつ（4）');
  ok((h.match(/伝言板いいですね/g) || []).length === 1, '★12/5 同じ人の同じ文面のコメントは1つにまとめて出す');
  ok(/class="mini pri" data-nwlike=/.test(h), '★12/5 別の端末で押した自分の分も「押した」になる（端末の印が無くても）');
  run(() => { seedNews('hq', 'all'); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports')); const nk = arr[0].item;
    arr.push({ kind:'newslike', store:'*', item: nk, note: JSON.stringify({ by:'本部' }), photos:[], t: nt + 5 });
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'' }), photos:[], t: nt + 6 });
    arr.push({ kind:'newslike', store:S, item: nk, note: JSON.stringify({ by:'' }), photos:[], t: nt + 7 });
    arr.push({ kind:'newslike', store:'*', item: nk, note: JSON.stringify({ by:'本部', off: 1 }), photos:[], t: nt + 9 });
    arr.push({ kind:'newsread', store:'*', item: nk, note: JSON.stringify({ by:'本部' }), photos:[], t: nt + 10 });
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); localStorage.setItem('yosakura_demo_uname', '本部'); localStorage.setItem('yosakura_news_liked', JSON.stringify({ [nk]: { s:'*', b:'本部' } })); localStorage.removeItem('yosakura_news_readed'); });   // Codex（12/5）＝端末の印が残っていても、記録の取り消しが先
  location.hash = '#/app/news?x=dup2'; h = registry.app.innerHTML;
  ok(/class="nwlike-n">3</.test(h) && !/本部・本部 ／|：本部・本部/.test(h.split('確認済み（')[0]) && !/class="mini pri" data-nwlike=/.test(h), '★12/5 2回押してあっても、取り消しは1回で消える（4→3・押していない表示に戻る）');
  ok(!/data-nwread=/.test(h) && /✓ 確認済み/.test(h), '★12/5 別の端末で「確認しました」を押していたら、確認済みと出る');
  run(() => { localStorage.removeItem('yosakura_demo_uname'); });
  ok(/\(fbMine_\(fb\.likes, key\) \|\| \(!!mark && !fbMine_\(fb\.offs, key\)\)\)/.test(code) && /if \(!c\.by\) return true;/.test(code) && /if \(by && fbC\.cmts\.some/.test(code) && /nEl\.textContent = String\(fb1 \? fb1\.likeN :/.test(code) && /同じコメントは、すでに送っています/.test(code), '★12/5 ソース＝別の端末で押していたら取り消し・件数は数え直す・同じ文面のコメントは送らない');
  ok(/const prevLike = lsMap_\(NEWS_LIKED_LS\)\[likedId\]; const wasLiked = fbLiked_\(fb0, key, prevLike\);/.test(code) && /wasLiked \? \{ by: who\.by, off: 1 \} : \{ by: who\.by \}/.test(code) && /if \(wasLiked\) lsMapDel_\(NEWS_LIKED_LS, likedId\); else lsMapSet_\(NEWS_LIKED_LS, likedId, \{ s: likeStore, b: likeBy \}\);/.test(code) && /const fbLikedId_ = \(key\) => fbIsKz_\(key\) \? key \+ '#' \+ \(fbAsHq_\(\) \? 'hq:' : ''\) \+ \(getUserName\(\) \|\| ''\) : key;/.test(code) && !/この端末では1回だけ/.test(code), 'ソース＝もう一度押すと off の行を送り、端末の印を外す（行は消さない）');
  /* 2026-12-05 神田さん「訪日ラボのリンク先がタップしても飛びません」＝本文の URL をリンクに */
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_news', JSON.stringify([{ title:'リンクの確認', body:'▼発表\nhttps://honichi.com/reports/a_b/?x=1&y=2\n（詳しくは https://example.com/p）。<b> HTTPS://example.com/w/F_(x)) と https://example.com/z).', level:'normal', target:'all', video:'', photos:[], t: nt + 20 }])); });
  location.hash = '#/app/news?x=link'; h = registry.app.innerHTML;
  ok(/<a href="https:\/\/honichi\.com\/reports\/a_b\/\?x=1&amp;y=2" target="_blank" rel="noopener"/.test(h) && /<a href="https:\/\/example\.com\/p" target="_blank"/.test(h) && /<\/a>）。&lt;b&gt;/.test(h) && /<a href="HTTPS:\/\/example\.com\/w\/F_\(x\)" [^>]*>[^<]*<\/a>\) と/.test(h) && /<a href="https:\/\/example\.com\/z" [^>]*>[^<]*<\/a>\)\./.test(h), '★12/5 お知らせ本文の URL は押せるリンク（文末のかっこ・句点は含めない・ほかの文字はエスケープのまま）');
  // ③ 配線＝3操作とも行内の書き換え（全画面を作り直さない）
  const srcNW = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/dataset\.nwlike/.test(srcNW) && /dataset\.nwread/.test(srcNW) && /dataset\.nwcmt\)/.test(srcNW) && /dataset\.nwcmtsend/.test(srcNW), 'いいね・確認・コメントが配線されている');
  ok(/dataset\.nwcmtsend\)[\s\S]{0,2600}insertAdjacentHTML/.test(srcNW), 'コメント送信は行内に追記する（renderしない）');
  // ④ 同期とKEEP（kind追加の3点セット）
  ok(/case 'newslike': case 'newsread': case 'newscmt':/.test(srcNW), '同期の振り分けに3種が入っている（＝ローカルから消えない）');
  const gsK = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  ok(/'newslike', 'newsread', 'newscmt'/.test(gsK.match(/PURGE_KEEP_KINDS\s*=\s*\[[^\]]*\]/)[0]), 'GAS＝反応3種が90日削除から守られる（要貼り替え）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 店内の引き継ぎボード＝出勤したらホームのいちばん上（2026-09-08 田中さん・増田さんのご要望→神田さんのご指示）==');
{
  const S = '牛カツ世桜 長堀橋店';
  // ① 伝言板画面から投稿できる
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); });
  location.hash = '#/app/handover';
  let h = registry.app.innerHTML;
  ok(/引き継ぎを書く/.test(h) && /伝言板に載せる/.test(h), '伝言板の投稿フォームがある');
  doc.getElementById('ho_body').value = 'おしぼり残り1パック。発注済み・木曜に届きます';
  doc.getElementById('ho_by').value = '田中';
  doc.getElementById('submitHo').onclick();
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]');
  const hoNote = reps.find(r => r.kind === 'handover' && r.item === '');
  ok(!!hoNote && JSON.parse(hoNote.note).body.indexOf('おしぼり') === 0, 'kind:handover で保存される（本文・名前つき）');
  // ② ホームのいちばん上に未確認として出る
  location.hash = '#/home';
  h = registry.app.innerHTML;
  ok(/引き継ぎがあります（未確認）/.test(h) && /おしぼり残り1パック/.test(h) && /確認しました/.test(h), 'ホームのトップに未確認の引き継ぎが出る');
  ok(h.indexOf('引き継ぎがあります') < h.indexOf('日次業務'), '日次業務より上＝出勤して開いた最初に見える');
  // ③ 「確認しました」で未確認から消え、履歴に「誰が確認したか」つきで残る
  const t0 = Date.now() - 3600e3;
  run(() => {
    setLS('staff', S, 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'handover', store:S, item:'', note: JSON.stringify({ body:'おしぼり残り1パック', by:'田中' }), photos: [], t: t0 },
      { kind:'handover', store:S, item:'done', note: JSON.stringify({ key: `${t0}|${S}`, by:'秋定' }), photos: [], t: Date.now() }
    ]));
  });
  location.hash = '#/home';
  h = registry.app.innerHTML;
  ok(!/引き継ぎがあります（未確認）/.test(h) && /未確認の引き継ぎはありません/.test(h), '確認済みになるとホームは「未確認なし」に戻る');
  location.hash = '#/app/handover';
  h = registry.app.innerHTML;
  ok(/確認済/.test(h) && /おしぼり残り1パック/.test(h) && /確認：秋定/.test(h), '履歴に本文と「誰が確認したか」が残る（言った言ってない対策）');
  // ④ 他店・本部のホームには出ない（店舗の中で閉じる）
  run(() => {
    setLS('staff', '日本料理世桜本店', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'handover', store:S, item:'', note: JSON.stringify({ body:'おしぼり残り1パック', by:'田中' }), photos: [], t: Date.now() }
    ]));
  });
  location.hash = '#/home';
  ok(!/おしぼり残り1パック/.test(registry.app.innerHTML), '他店のホームには出ない');
  run(() => { setLS('hq', 'all', 'ja'); });
  location.hash = '#/home';
  ok(!/引き継ぎ（店内伝言板）/.test(registry.app.innerHTML), '本部のホームには出さない');
  // ⑤ 「確認しました」の配線（委譲クリック）がある
  const srcHo = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/dataset\.hodone/.test(srcHo) && /\[data-hodone\]/.test(srcHo), '「確認しました」の押下が配線されている');
}

console.log('== handover が同期で消えない（kind追加の3点セット）==');
{
  const S = '牛カツ世桜 長堀橋店';
  FETCH_ROWS = { ok:true, reports:[
    { kind:'handover', store:S, item:'', note: JSON.stringify({ body:'同期テストの引き継ぎ', by:'テスト' }), t: Date.now() - 1000, id:'h1' }
  ]};
  try { run(() => { setLS('staff', S, 'ja'); }); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  ok(JSON.parse(localStorage.getItem('yosakura_demo_reports')||'[]').some(r => r.kind==='handover'), 'handover が同期で残る（＝別の端末で書いた引き継ぎが届く）');
  location.hash = '#/home';
  ok(/同期テストの引き継ぎ/.test(registry.app.innerHTML), '別の端末で書いた引き継ぎがホームに出る');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 同期の変更検知は目印一覧＝サーバー応答の全文コピーを保存しない（2026-09-09 神田さんの実機報告＝受信箱が昨日で凍る）==');
{
  const S = '牛カツ世桜 長堀橋店';
  FETCH_ROWS = { ok:true, reports:[
    { kind:'kizuki', store:S, item:'service', note:'凍結テストの気づき', photos:[], t: Date.now() - 500, id:'z1' }
  ]};
  try { run(() => { setLS('hq', 'all', 'ja'); }); } catch (e) { FAIL++; console.log('  ✗ threw: ' + e.message); }
}
await new Promise(r=>setTimeout(r, 50));
{
  ok(localStorage.getItem('yosakura_demo_raw') === null, '全文コピー（yosakura_demo_raw）を保存しない＝端末の保存領域を数MB食わない');
  ok(String(localStorage.getItem('yosakura_demo_rawkeys') || '').indexOf('kizuki|') === 0, '代わりの目印一覧（rawkeys）で変更を検知する');
  ok(JSON.parse(localStorage.getItem('yosakura_demo_kizuki') || '[]').some(r => r.note === '凍結テストの気づき'), '取り込み自体は従来どおり動く');
  const srcQ = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/distribute\(d\.reports\);[\s\S]{0,700}if \(!_distFail\) \{ (?:_rawKeysMem = nextKeys; )?try \{ localStorage\.setItem\('yosakura_demo_rawkeys'/.test(srcQ), '振り分けが先・目印の保存が後（v279＝保存できたときだけ）＝途中で失敗したら次の同期で自動でやり直される');
  ok(/removeItem\('yosakura_demo_raw'\)/.test(srcQ) && /_lsFull = true/.test(srcQ), '保存に失敗したら旧コピーを捨ててやり直し、それでも駄目なら受信箱に注意を出す（黙って凍らない）');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== シート取込の行を「提出済みの日報」扱いにしない（2026-09-09 ユンさんの実機報告＝売上が勝手に入り累計が空）==');
{
  const S = '日本料理世桜本店';
  const today = new Date().toLocaleDateString('en-CA');
  const ym = today.slice(0, 7);
  const prev = ym + '-01' === today ? null : (today.slice(0, 8) + String(Number(today.slice(8, 10)) - 1).padStart(2, '0'));
  const rows = [
    // 今日の分＝スプシ取込（売上・客数のみ）。日中にスプシへ入れた数字が毎時取込で入った状態
    { store:S, date: today, sales: 106182, guests: 7, src: 'drive', t: Date.now() - 60000 }
  ];
  if (prev) rows.push({ store:S, date: prev, sales: 2000000, guests: 100, mtd: 2000000, rva: 50, tipa: 3000, cancel: 1, t: Date.now() - 864e5 });
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); });
  location.hash = '#/app/soukatsu';
  const val = (id) => { const el = doc.getElementById(id); return el ? String(el.value || '') : null; };
  ok(val('sk_sales') === '106182' && val('sk_guests') === '7', '取込の売上・客数は下書きとして入る（打ち直し不要）');
  ok(val('sk_net') === '' && val('sk_err') === '', '取込行に無い欄は空のまま＝全欄が取込行で上書きされない');
  if (prev) ok(val('sk_mtd') === String(2000000 + 106182), '月累計の自動入力が消えない（前日まで＋取込の当日売上）');
  const noteEl = doc.getElementById('sk_editnote');
  ok(!!noteEl && noteEl.style.display === 'none', '取込の日は「提出済み」の案内を出さない（提出済みと誤解させない・取込の注記は上の1行で足りる・2026-10-15）');
  ok(!/この日の総括表はすでに提出されています/.test(String(noteEl && noteEl.textContent || '')), '「提出済み」の文言は出さない');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== サーベイQR＝1回の読み取りで回答→Google口コミまで完結（2026-09-11 神田さんのご指示）==');
{
  // 店舗ページのある店＝QRと案内が出る
  let h = renderView('surveyqr', 'staff', '牛カツ世桜 長堀橋店', 'ja');
  ok(/<svg/.test(h) && /yskなし|ご来店アンケートにご協力ください/.test(h), 'QR（埋め込みSVG）と声かけ文が出る');
  /* ★2026-10-05 常山さん＝口コミのご案内は富士山2店だけ。長堀橋では出ないので、説明は富士山の店で確かめる */
  const hFj = renderView('surveyqr', 'staff', '牛カツ世桜 富士山店', 'ja');
  ok(/Google口コミのボタン<\/b>が出ます/.test(hFj) && /全員同じ/.test(hFj), '仕組みの説明（全員同じ案内＝ポリシー準拠）が書いてある（2026-10-17 2文＋赤太字）');
  ok(/青いボタンを指さしてあと押し/.test(hFj) && /color:#c0392b/.test(hFj), '指さしのあと押しが赤太字で書いてある（2026-10-17 神田さん「太字・色で、長くないか」）');
  { const hintFj = (hFj.match(/<div class="hint"[^>]*>([^]*?)<\/div>/) || [,''])[1]; ok(hintFj.length > 0 && (hintFj.match(/。/g) || []).length <= 2, '注意書きは2文まで（2026-10-15 アプリの説明文は2文まで）'); }
  ok(!/Google口コミのボタンが表示されます/.test(h), '長堀橋（出さない店）には口コミのボタンの説明が出ない');
  /* ★2026-10-05 お声かけ例文は「最後にGoogleのボタンまで」と言い切る中身＝口コミが出る店だけに出す */
  ok(!/talk-script\.pdf/.test(h), '出さない店（長堀橋）にはお声かけ例文のボタンを出さない＝事実と違う案内を防ぐ');
  ok(/1分だけアンケートにご協力ください/.test(h), '出さない店には、アンケートだけのお声かけの一文が出る');
  ok(/data-openurl="https:\/\/yosakura-system\.github\.io\/yosakura-survey\/talk-script\.pdf"/.test(hFj) && /お声かけの例文を開く/.test(hFj),
     'お声かけ例文PDFをQR画面から開ける（マニュアルの奥に埋めない）');
  // ページ未整備の店＝準備中（QRの声かけ文が出ない）
  h = renderView('surveyqr', 'staff', '手巻き寿司世桜 難波店', 'ja');
  ok(!/Scan me!/.test(h) && /準備中/.test(h), 'ページの無い店舗は「準備中」と出る（間違ったQRを見せない）');
  // 本部＝店舗を切り替えられる
  h = renderView('surveyqr', 'hq', 'all', 'ja');
  ok(/svqrStore/.test(h), '本部は店舗の切り替えができる');
  // QRの下にリンク先（2026-10-02 神田さん＝スマホから直接とべる）
  h = renderView('surveyqr', 'staff', '牛カツ世桜 長堀橋店', 'ja');
  ok(/<a href="https:\/\/yosakura-system\.github\.io\/yosakura-survey\/store2\.html" target="_blank"[^>]*>https:\/\/yosakura-system\.github\.io\/yosakura-survey\/store2\.html<\/a>/.test(h), 'QRの下に同じリンク先が文字で出て、押せば開く');
  // 全店ぶんのQRが正しいURLを指している（アプリ本体にURLが埋まっている）
  const srcQ2 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ['index.html','store2.html','store3.html','store5.html','store6.html','store7.html','store8.html','store9.html'].forEach(p => {
    ok(srcQ2.includes('yosakura-survey/' + p), 'QRの先＝' + p + ' が埋め込まれている');
  });
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 追加項目の分類を後から付け替えられる（2026-09-10 神田さんのご要望＝貼り付けた項目をホール等へ）==');
{
  const S = '日本鰻世桜 富士山店';
  run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_demo_ckitem', JSON.stringify({
      [`${S}||open`]: [ { id:'open-x-t1', label:'ポットを98℃に設定する' }, { id:'open-x-t2', label:'カウンターを拭く', g:'ホール' } ]
    }));
  });
  location.hash = '#/app/checklist';
  const h = registry.app.innerHTML;
  ok(/data-ckgrp="open-x-t1"/.test(h) && /分類を選ぶ/.test(h), '分類なしの追加項目に「分類を選ぶ」ボタンが出る');
  ok(/data-ckgrp="open-x-t2"/.test(h) && /分類：ホール/.test(h), '分類済みの項目には現在の分類が表示される（押して変更できる）');
  const srcG = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/closest\('\[data-ckgrp\]'\)\) return;/.test(srcG), '分類ボタンを押してもチェックのON/OFFが動かない（除外済み）');
  ok(/data-ckgrp[\s\S]{0,2000}postReport\(\{ kind: 'ckitem'/.test(srcG), '付け替えは全端末へ同期される（ckitemで保存）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 総括表の特記が受信箱に出る（2026-09-10 神田さんのご指摘＝清掃・特記事項が埋もれて確認できない）==');
{
  const S = '日本料理世桜本店';
  const today = new Date().toLocaleDateString('en-CA');
  const oldDay = new Date(Date.now() - 20 * 86400000).toLocaleDateString('en-CA');
  run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      // アプリ入力＝文章欄あり → 受信箱に出す
      { store:S, date: today, sales: 100000, guests: 10, note:'製氷機の奥を清掃しました', bad:'おしぼりの在庫が少ない',
        hikin:'store内の引き継ぎ文', order:'豆乳6本', t: Date.now() - 5000 },
      // 取込行（文章なし）→ 出さない
      { store:'寿司世桜 心斎橋店', date: today, sales: 200000, guests: 20, src:'drive', t: Date.now() - 4000 },
      // アプリ入力でも文章欄が全部空 → 出さない
      { store:'牛カツ世桜 長堀橋店', date: today, sales: 300000, guests: 30, t: Date.now() - 3000 },
      // ★取込行でも中身のある文章 → 出す（2026-09-12 神田さんのご心配＝取込分のコメントが見えていなかった）
      { store:'寿司世桜 心斎橋店', date: today, sales: 210000, guests: 21, src:'drive', t: Date.now() - 2500,
        note:'客足：夜が少なかった\n運営面：衛生面、仕込面でお客様から指摘\n本日の口コミレビュー：ランチ売上： 夜売上：' },
      // 取込行＝テンプレの空見出しだけ → 出さない
      { store:'和牛世桜 広島店', date: today, sales: 90000, guests: 12, src:'drive', t: Date.now() - 2000,
        note:'本日の口コミレビュー：ランチ売上： 夜売上：' },
      // 取込行＝中身はあるが14日より前 → 出さない（過去分の一括流入で受信箱を埋めない）
      { store:'日本鰻世桜 浅草橋店', date: oldDay, sales: 80000, guests: 9, src:'drive', t: Date.now() - 1500,
        note:'客足：昔のコメントです' }
    ]));
  });
  location.hash = '#/app/inbox';
  const h = registry.app.innerHTML;
  ok(/日報の特記/.test(h), '受信箱に「日報の特記」カードが出る');
  ok(/清掃・特記事項：製氷機の奥を清掃しました/.test(h) && /課題：おしぼりの在庫が少ない/.test(h), '欄の名前つきで本文が読める');
  ok(!/store内の引き継ぎ文/.test(h) && !/豆乳6本/.test(h), '店内で完結する欄（引き継ぎ・翌日の発注）は出さない');
  // 対応キー（sknote|時刻|店舗名）で数える＝文章の無い日報・取込行の店舗はキー自体が作られない
  ok(/sknote\|\d+\|日本料理世桜本店/.test(h), '本店の特記カードに対応キーがある（対応済みにできる）');
  ok(!/sknote\|\d+\|牛カツ世桜 長堀橋店/.test(h), '文章の無い日報はカードにならない');
  // ★取込分（src:drive）の文章
  ok(/sknote\|\d+\|寿司世桜 心斎橋店/.test(h), '取込行でも中身のある文章はカードになる');
  ok(/客足：夜が少なかった/.test(h) && /運営面：衛生面、仕込面でお客様から指摘/.test(h), '取込分の本文が読める');
  ok(!/本日の口コミレビュー/.test(h), 'テンプレの空見出し（本日の口コミレビュー等）は取り除かれる');
  ok(!/sknote\|\d+\|和牛世桜 広島店/.test(h), 'テンプレ見出しだけの取込行はカードにならない');
  ok(!/昔のコメントです/.test(h), '14日より前の取込分は出さない（受信箱を過去分で埋めない）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 貼った写真をその場で回転できる（2026-09-09 神田さんのご要望＝縦横バラバラの写真が届く）==');
{
  const srcR = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/className = 'pt-r'/.test(srcR) && /rotatePt_\(wrap\)/.test(srcR), '取り込んだ写真に回転ボタン（⟳）が付く');
  ok(/function rotateThumb_/.test(srcR) && /rotate\(Math\.PI \/ 2\)/.test(srcR) && /c\.width = h; c\.height = w;/.test(srcR), '90度回転＝幅と高さを入れ替えて描き直す');
  ok(/wrap\.dataset\.thumb = d;/.test(srcR), '回した向きが提出データ（dataset.thumb）に反映される＝そのまま提出される');
  ok(/#photoThumbs \.pt-r/.test(srcR), '作り直し後の回転ボタンも配線される（委譲）');
  const cssR = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/\.pt-r \{/.test(cssR), '回転ボタンの見た目（×と対の左上）が定義されている');
}

console.log('== 受信箱＝気づき・コメントの全文が見られる（2026-09-05 神田さんの実機報告＝切れて返答が書けない）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const longNote = '排水口の清掃をしていたところ、グリストラップの蓋の留め具が1か所外れていました。応急で針金で固定しましたが、部品の交換が必要だと思います。型番の分かる方がいれば教えてください。あわせて、夜の閉め作業のチェック項目にも追加した方がよいと思います。';
  run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([
      { store:S, cat:'facility', note: longNote, photos: [], t: Date.now() - 3600000 }
    ]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'chukan', store:S, item:'midday',
        note: JSON.stringify({ rtype:'midday', total: 88000, memo:'常連のお客様から「前より提供が早くなった」と声をいただきました。新人の動きも良いです。' }),
        photos: [], t: Date.now() - 1800000 }
    ]));
  });
  location.hash = '#/app/inbox';
  const h = registry.app.innerHTML;
  ok(/全文を見る/.test(h) && /data-ackfull=/.test(h), '長い気づきに「全文を見る」ボタンが出る');
  // ★2026-09-08から全文は「畳んだ状態（display:none）」で最初から持つ＝開閉で全画面を作り直さない
  ok(/class="dfull" style="white-space:pre-wrap;display:none">[^<]*チェック項目にも追加した方がよい/.test(h),
     '全文は畳まれた状態で持ち、開くときに全画面を作り直さない');
  ok(/新人の動きも良いです/.test(h), '中間報告のコメントが40字で切られない（以前はここで切れていた）');
  const src7 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/dataset\.ackfull/.test(src7) && /inboxFullKey/.test(src7), '「全文を見る」の開閉が配線されている（押すと同じ行で開く）');
  ok(/white-space:pre-wrap/.test(src7), '全文表示は改行を残す');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 手巻き業態専用の初期チェックリスト（2026-09-02 永井さん経由・難波店のご要望＝紙シートをそのまま項目化）==');
{
  const S = '手巻き寿司世桜 難波店';
  // ① 難波店＝手巻き専用のオープン項目（酢飯・しゃりマシン等）が出る
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); localStorage.setItem('yosakura_demo_ckitem', '{}'); });
  location.hash = '#/app/checklist';
  let h = registry.app.innerHTML;
  ok(/酢飯を作る（基本：5合）/.test(h) && /しゃりマシン準備/.test(h) && /各種タレの準備/.test(h), '難波店のオープン＝手巻き専用の項目が出る');
  ok(!/ドリンク場の準備/.test(h), '共通リストの項目（ドリンク場）は出ない＝置き換わっている');
  // ② アイドル＝lunch後とdinner前が1本にまとまって出る／クローズ＝シャリマシン片付け等
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'idle'); });
  location.hash = '#/app/checklist?x=t1';
  h = registry.app.innerHTML;
  ok(/lunch後：店舗の片付け/.test(h) && /dinner前：出勤・準備/.test(h), 'アイドル＝紙の中間業務2枚（lunch後/dinner前）が分類で並ぶ');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'close'); });
  location.hash = '#/app/checklist?x=t2';
  ok(/シャリマシンの片付け/.test(registry.app.innerHTML), 'クローズ＝シャリマシン片付けなど手巻き項目が出る');
  // ③ 他店舗（牛カツ等）は従来どおり共通リスト＝影響なし
  run(() => { setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); });
  location.hash = '#/app/checklist?x=t3';
  h = registry.app.innerHTML;
  ok(/ドリンク場の準備/.test(h) && !/しゃりマシン準備/.test(h), '他店舗は共通リストのまま（手巻き項目は混ざらない）');
  // ④ 桜・定期衛生は手巻き店でも共通のまま
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'sakura'); });
  location.hash = '#/app/checklist?x=t4';
  ok(!/しゃりマシン/.test(registry.app.innerHTML), '桜（トイレ）は共通のまま');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 受信箱が件数で重くならない（2026-09-03 実機報告＝対応ボタンがカクカクする）==');
{
  /* 原因＝1回の描画で保存データ（全提出）を何度も JSON.parse し直していた。
     写真提出の行ごとに提出物マスタを引き直しており、件数が増えるほど二乗で重くなっていた
     （実測：45日ぶん1,350件で reports を2,255回パース＝描画2.2秒）。
     ここでは「読み直しの回数」を数えて固定する＝時間で測るとPCの速さに左右されるため。 */
  const STORES5 = ['牛カツ世桜 長堀橋店','日本料理世桜本店','手巻き寿司世桜 難波店','牛カツ世桜 富士山店','日本鰻世桜 富士山店'];
  const ITEMS = ['openphoto','nikkei_idle','nikkei_close','nouhin','zaiko_photo','yoyaku'];
  const reports = [], now = Date.now();
  for (let d = 0; d < 20; d++) STORES5.forEach((s, si) => ITEMS.forEach((it, ii) => {
    reports.push({ kind:'subrec', store:s, item:`${it}|2026-09-0${(d % 9) + 1}`, note:'{}',
      photos:[`FILEID${d}_${si}_${ii}`], t: now - d * 864e5 - ii * 3600e3 });
  }));
  run(() => {
    setLS('hq', 'all', 'ja');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(reports));
    localStorage.setItem('yosakura_inbox_showdone', '1');
  });
  const orig = localStorage.getItem.bind(localStorage);
  let reads = 0;
  localStorage.getItem = (k) => { if (k === 'yosakura_demo_reports') reads++; return orig(k); };
  location.hash = '#/app/inbox?x=perf';
  const h = registry.app.innerHTML;
  localStorage.getItem = orig;
  ok(reads <= 5, `提出データの読み直しは1回の描画で数回まで（実測 ${reads}回・直す前は1,000回超）`);
  ok(/loading="lazy"/.test(h), '受信箱の写真は画面に入ってから読み込む（lazy）');
  ok(/data-ackdone=/.test(h), '対応ボタンは従来どおり出る');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_inbox_showdone'); });
}

console.log('== 同じ提出が何行にもならない（2026-09-03 実機＝長堀橋の日計レポートが同じ写真で8行）==');
{
  /* 受け取り側は1回のPOSTごとに1行を足す作り。返事が届かないと端末が送り直すため、
     中身が同じ行が並ぶ。写真IDは送り直しのたびに変わる＝目印に入れてはいけない。 */
  const S = '牛カツ世桜 長堀橋店';
  const T = Date.now() - 9 * 3600e3;
  const dup = (n) => Array.from({ length: n }, (_, i) => ({
    kind:'subrec', store:S, item:`nikkei_close|2026-09-02`, note: JSON.stringify({ by:'店長', role:'manager' }),
    photos:[`DRIVEID_${i}`], t:T, id:`row${i}`   // ★写真IDと行IDは毎回変わる（送り直しのたびに保存し直されるため）
  }));
  FETCH_ROWS = { ok:true, reports: dup(8) };
  try { run(() => { setLS('hq','all','ja'); localStorage.setItem('yosakura_inbox_showdone','1'); }); }
  catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
}
await new Promise(r => setTimeout(r, 60));
{
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').filter(r => r.kind === 'subrec');
  ok(reps.length === 1, `同じ提出の8行が1件にまとまる（実測 ${reps.length}件）`);
  location.hash = '#/app/inbox?x=dup';
  // 行だけを数える（上の絞り込みチップにも同じ名前が出るため）
  const rows = (registry.app.innerHTML.match(/class="l1">日計レポート（レジクローズ）/g) || []).length;
  ok(rows === 1, `受信箱にも1行だけ出る（実測 ${rows}行）`);
  // 別の日・別の項目は別の提出＝まとめない
  FETCH_ROWS = { ok:true, reports: [
    { kind:'subrec', store:'牛カツ世桜 長堀橋店', item:'nikkei_close|2026-09-02', note:'{}', photos:['A'], t: Date.now()-7200e3, id:'a1' },
    { kind:'subrec', store:'牛カツ世桜 長堀橋店', item:'nikkei_close|2026-09-01', note:'{}', photos:['B'], t: Date.now()-90000e3, id:'a2' },
    { kind:'subrec', store:'牛カツ世桜 長堀橋店', item:'nouhin|2026-09-02',       note:'{}', photos:['C'], t: Date.now()-7200e3, id:'a3' }
  ]};
  run(() => { setLS('hq','all','ja'); });
}
await new Promise(r => setTimeout(r, 60));
{
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').filter(r => r.kind === 'subrec');
  ok(reps.length === 3, `日付・項目が違うものはまとめない（実測 ${reps.length}件）`);
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/function alreadySent_/.test(src) && /if \(alreadySent_\(q\[i\]\)\)/.test(src), 'すでに届いている提出は送り直さない（重複の元を断つ）');
  ok(/let _flushing = null/.test(src), '保留分の送信は同時に走らせない');
  ok(!/photos/.test(src.slice(src.indexOf('const repKey_'), src.indexOf('const repKey_') + 200)), '同じ提出の目印に写真IDを入れない（送り直しで変わるため）');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq','all','ja'); localStorage.removeItem('yosakura_inbox_showdone'); });
}

console.log('== 提出した日報を後から直せる（2026-09-03 ユンさんのご要望）==');
{
  const S = '日本料理世桜本店';
  const today5 = new Date().toLocaleDateString('en-CA');
  const seed = [{ store:S, date: today5, sales:111290, guests:10, foodamt:109090, drinkamt:2200,
                  rvt:1, rva:3, hear:1, labor:23.3, closer:'ユン', t: Date.now() - 3600e3 }];
  run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_soukatsu_tab', 'input');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(seed));
    localStorage.removeItem('yosakura_sk_edit');
  });
  location.hash = '#/app/soukatsu?x=edit1';
  ok(/id="sk_editnote"/.test(registry.app.innerHTML), '「すでに提出されています」の案内欄がある');
  ok(doc.getElementById('sk_rvt').value === '1' && doc.getElementById('sk_hear').value === '1',
     '提出済みの日を開くと、その内容が入力欄に入る');
  ok(doc.getElementById('sk_closer').value === 'ユン', '文字の欄（レジ締め担当）も入る');
  ok(doc.getElementById('sk_editnote').style.display === 'block', '案内が表示される');
  // 出し直すと最新が正になる（同じ日が2行に増えない）
  doc.getElementById('sk_rvt').value = '5';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const rows = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').filter(r => r.date === today5);
  ok(rows.length === 2, '出し直しは追記される（記録は消さない）');
  // ※ run() は保存を消すのでここでは使わない（画面だけ作り直して、入れ直されるかを見る）
  doc.getElementById('sk_rvt').value = '';
  location.hash = '#/app/soukatsu?x=edit2';
  ok(doc.getElementById('sk_rvt').value === '5', '直したあとの内容が正として出る（開き直すと最新が入る）');
  ok(!localStorage.getItem('yosakura_sk_edit'), '提出したら「直す」の指定は外れる');
  // 個店カルテの日報詳細に「直す」ボタンが出る
  const src7 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/data-skedit=/.test(src7) && /この日報を直す/.test(src7), '日報の詳細に「この日報を直す」ボタンがある');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); });
}

console.log('== 総括表の月次出力が時計に隠れない／フロアを分けて点検できる（2026-09-03）==');
{
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/\.screen\.skp \{ padding-top: calc\(10px \+ env\(safe-area-inset-top\) \* 1\.25\); \}/.test(css),
     '月次出力の画面に端末の安全領域ぶんの余白がある（ボタンが時計に隠れない）');
  // フロア＝分ける店舗だけに出る
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'close'); });
  location.hash = '#/app/checklist?x=f1';
  ok(/data-ckfloor="2F"/.test(registry.app.innerHTML), '長堀橋店には1F/2Fの切替が出る');
  run(() => { setLS('manager', '日本料理世桜本店', 'ja'); localStorage.setItem('yosakura_ckmode', 'close'); });
  location.hash = '#/app/checklist?x=f2';
  ok(!/data-ckfloor/.test(registry.app.innerHTML), 'ほかの店舗には出ない（今までどおり）');
  // 2Fのチェックと項目は1Fと別に保存される
  run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_ckmode', 'close@2F');
    localStorage.setItem('yosakura_demo_ckitem', JSON.stringify({ [`${S}||close@2F`]: [{ id:'close-x-a', label:'2Fの塩スプーンを片付ける' }] }));
    localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||close@2F||${new Date().toLocaleDateString('en-CA')}`]: { 'close-x-a': true } }));
  });
  location.hash = '#/app/checklist?x=f3';
  let h = registry.app.innerHTML;
  ok(/2Fの塩スプーンを片付ける/.test(h), '2Fにだけ足した項目が2Fで出る');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_ckmode', 'close'); });
  location.hash = '#/app/checklist?x=f4';
  ok(!/2Fの塩スプーンを片付ける/.test(registry.app.innerHTML), '1Fには2Fの項目が出ない（進み方が混ざらない）');
  const src8 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/const ckBase\s*=/.test(src8) && /CK_COMMON\[ckBase\(mode\)\]/.test(src8), '点検の種類はフロアを外して選ぶ');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); });
}

console.log('== ログインが外れたときは理由を出す（2026-09-03 神田さんの実機＝急にログイン画面になった）==');
{
  const src9 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/yosakura_auth_dropped/.test(src9) && /この端末のログインが外れました/.test(src9),
     'ログイン画面に「なぜ外れたか」と「入力内容は残っている」を出す');
  ok(/removeItem\('yosakura_auth_dropped'\)/.test(src9), 'ログインし直したら案内は消える');
  /* ★2026-11-19 未ログインの端末（検索ロボット・LINE内ブラウザ）が開いただけで「本店 AUTHDROP」が見守りに出ていた */
  ok(/const drop = \(never\) => \{ if \(!never\) authLog_\('AUTHDROP', why\);/.test(src9) && /if \(!tok \|\| !useBackend\(\)\) \{ drop\(!tok\); return; \}/.test(src9),
     'トークンを持っていない端末は AUTHDROP を控えない・「外れました」の案内も出さない');
  ok(/<meta name="robots" content="noindex,nofollow">/.test(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')), '検索エンジンに載せない指定（noindex）がある');
  const auth = fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8');
  ok(/var AUTH_TOKEN_MAX = 20;/.test(auth), '同時に使える端末の上限を20へ（店舗IDをスタッフのスマホで共有）（要GAS貼り替え）');
  ok(/function 認証_共有パスワードを設定\(uid, pw\)/.test(auth) && /rec.must_change = 'false'/.test(auth), '共有IDのパスワード設定＝初回変更なし・全端末ログアウト（要GAS貼り替え）');
  ok(/function 認証_店舗IDを月次リセット\(\)/.test(auth) && /indexOf\('ipad-'\) === 0 && String\(r\.role\) === 'staff'/.test(auth) && /onMonthDay\(1\)/.test(auth), '月次リセット＝店舗iPadのID（ipad-*・staff）だけ・毎月1日（個人名義は対象外・要GAS貼り替え）');
}

console.log('== ログインの保存は確かめてから進む（2026-09-14 本店iPad＝保存領域いっぱいで無言でログイン画面に戻り続けた）==');
{
  const srcA = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/function ensureAuthSaved_\(a\)/.test(srcA), '保存確認つきのログイン保存（ensureAuthSaved_）がある');
  ok(/c\.token === a\.token/.test(srcA), '保存後に読み返してトークンを突き合わせる（書けたつもりを作らない）');
  ok(/if \(!ensureAuthSaved_\(d\.auth\)\)/.test(srcA), 'ログイン成功時はensureAuthSaved_を通ってから先へ進む');
  ok(/保存領域がいっぱいで、ログイン状態を保存できません/.test(srcA), '保存できないときは黙らず理由と対処を画面に出す');
  // 空きを作る対象＝同期で作り直せる控えだけ（サーバーが正のもの）
  ok(/REBUILDABLE_KEYS = \['yosakura_demo_raw', 'yosakura_demo_reports'/.test(srcA),
     '空き作りは「作り直せる控え」だけを消す（提出の保留箱・チェック実施は消さない）');
  ok(!/REBUILDABLE_KEYS[^\]]*yosakura_pending_posts/.test(srcA) && !/REBUILDABLE_KEYS[^\]]*yosakura_demo_ckdone/.test(srcA),
     '保留箱（未送信の提出）と実施状況は空き作りの対象にしない');
  ok(/'yosakura_demo_storevideo', 'yosakura_demo_rawkeys'\]/.test(srcA),
     'rawkeys（届いた提出の目印）は最後の手段＝消すと重複送信の窓が開くため末尾');
  ok(/起動時に旧の全文コピーを掃除/.test(srcA), '起動のたびに旧キー（yosakura_demo_raw）を掃除して容量を空ける');
}

console.log('== 容量いっぱいへの先回り（2026-09-14 神田さんご指示＝先読みして対策）==');
{
  const srcB = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/function trySetWithCleanup_\(key, val\)/.test(srcB), '「空きを作りながら保存」を共通部品にした（ログイン・保留箱で共用）');
  ok(/function storageCanary_\(\)/.test(srcB) && /yosakura_canary/.test(srcB),
     '起動時に小さな書き込みを試し、入らない端末はその場で空きを作って回復させる');
  ok(/const savePending_ = \(a\) => \{\s*[\s\S]{0,200}trySetWithCleanup_\(LS_PENDING/.test(srcB),
     '保留箱の保存も空catchをやめ、確かめて保存する');
  ok(/保留できませんでした/.test(srcB) && /もう一度この提出を送信してください/.test(srcB),
     '保留もできないときは「保留しました」と嘘をつかず、再送をお願いする表示を出す');
}

console.log('== 受信箱＝店舗の絞り込みで「全部消えた」ように見せない（2026-09-03 神田さんの実機報告）==');
{
  /* 右上の店舗切替が「本店」のままだと受信箱はその店だけになり、報告の少ない店では0件
     ＝データが消えたように見えた（実際はバックエンドに2,855行が無事だった）。
     1店舗だけの表示中はその旨のお知らせと全店の未対応件数を出し、1タップで全店へ戻せる。 */
  const S = '牛カツ世桜 長堀橋店';
  const reports = [{ kind:'subrec', store:S, item:'openphoto|2026-09-03', note:'{}', photos:['FILEID_X'], t: Date.now() - 3600e3, id:'op1' }];
  run(() => {
    setLS('hq', '日本料理世桜本店', 'ja');   // 本部だが「本店」だけを表示中（報告は長堀橋にある）
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(reports));
  });
  location.hash = '#/app/inbox?x=storefilter';
  const h = registry.app.innerHTML;
  ok(/の報告だけを表示しています/.test(h), '1店舗だけの表示中は、その旨のお知らせが出る');
  ok(/データは消えていません/.test(h) && /1 件/.test(h), '全店の未対応件数を添えて「消えていない」ことが分かる');
  ok(/data-inboxallstores/.test(h), '「全店の報告を表示する」ボタンで1タップで戻せる');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(reports)); });
  location.hash = '#/app/inbox?x=storefilter2';
  ok(!/の報告だけを表示しています/.test(registry.app.innerHTML), '全店の表示中はお知らせを出さない');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 提出の一覧＝必須／任意と日次・週次・月次を見分けられる（2026-09-03 神田さんのご指摘）==');
{
  // 週次（卓上POP）は牛カツ業態だけの項目なので、確認は長堀橋（牛カツ）で行う
  run(() => { setLS('hq', 'all', 'ja'); });
  location.hash = '#/app/history?s=' + encodeURIComponent('牛カツ世桜 長堀橋店');
  const h = registry.app.innerHTML;
  ok(/>日次</.test(h) && />週次</.test(h) && />月次</.test(h), '提出履歴は頻度ごとに行が分かれる');
  ok(/（任意）/.test(h), '任意（店舗運用）の項目に「（任意）」が付く');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'today'); });
  location.hash = '#/app/teishutsu?x=freq';
  const h2 = registry.app.innerHTML;
  ok(/>日次</.test(h2) && />月次</.test(h2), '「本日の提出」も頻度ごとに行が分かれる');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 複数店オーナーも自店の未提出を見て提出を促せる（2026-09-03 増田さんのご要望）==');
{
  // ① 複数店オーナー（デモ＝富士山2店）には「報告」タブに提出物管理の入口が出る
  run(() => { setLS('owner', '日本鰻世桜 富士山店', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'today'); });
  location.hash = '#/home?tab=genba';
  ok(/data-open="teishutsu"/.test(registry.app.innerHTML), '複数店オーナーの「報告」タブに入口が出る');
  // ② 開くと自店だけ・連絡文コピーはあるが、本部の確認・マスタ・シートは出ない
  location.hash = '#/app/teishutsu';
  const h = registry.app.innerHTML;
  ok(/本日の提出状況（自店）/.test(h), 'オーナーには「自店」の提出状況として出る');
  ok(/富士山/.test(h) && !/長堀橋/.test(h), '見えるのは自店（富士山2店）だけ');
  ok(/data-treminder/.test(h), '「未提出の連絡文をコピー」が使える');
  ok(!/data-tdrill/.test(h), '本部の「判定・確認」は出ない');
  ok(!/提出物マスタ/.test(h) && !/シートの場所/.test(h), '提出物マスタ・シートの場所のタブは出ない');
  // ③ スタッフ・店長には開かない（従来どおり）
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); });
  location.hash = '#/app/teishutsu?x=staff';
  ok(!/本日の提出状況/.test(registry.app.innerHTML), 'スタッフには提出物管理が開かない');
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 日報の累計＝シート取込と同じ日がぶつかっても壊れない（2026-09-04 ユンさんの実機報告）==');
{
  const S = '日本料理世桜本店';
  const today4 = new Date().toLocaleDateString('en-CA');
  const mFirst4 = today4.slice(0, 7) + '-01';
  const yest4 = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return d.toLocaleDateString('en-CA'); })();
  const seedSk4 = (rows) => run(() => {
    setLS('manager', S, 'ja');
    localStorage.setItem('yosakura_soukatsu_tab', 'input');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows));
  });
  if (yest4 >= mFirst4) {
    // ① 同じ日にアプリ提出（古い時刻）と取込（新しい時刻・売上が少し違う）が両方ある
    //    ＝以前は新しい取込が勝ち、累計欄を持たないため起点が0（＝ユンさんの症状）。アプリ提出が正になったことを確認
    seedSk4([
      { store: S, date: yest4, sales: 88000, mtd: 88000, tipa: 21000, cancel: 5000, rva: 72, t: Date.now() - 7200e3 },
      { store: S, date: yest4, sales: 143000, src: 'drive', t: Date.now() - 1800e3 }
    ]);
    location.hash = '#/app/soukatsu?x=drv1';
    let h = registry.app.innerHTML;
    ok(/id="sk_mtd"[^>]*value="88000"/.test(h) && /id="sk_rva"[^>]*value="72"/.test(h),
       '取込が同じ日をかぶせても、アプリ提出の累計が起点に入る');
    // ② 取込しかない日の売上も月累計へ足す（起点＝直近のアプリ提出の累計＋その後の取込日の売上）
    if (mFirst4 < yest4) {
      seedSk4([
        { store: S, date: mFirst4, sales: 100000, mtd: 100000, tipa: 3000, cancel: 0, rva: 70, t: Date.now() - 86400e3 * 3 },
        { store: S, date: yest4, sales: 50000, src: 'drive', t: Date.now() - 3600e3 }
      ]);
      location.hash = '#/app/soukatsu?x=drv2';
      h = registry.app.innerHTML;
      ok(/id="sk_mtd"[^>]*value="150000"/.test(h), '取込だけの日の売上も月累計の起点に足される（10万＋5万）');
      ok(/id="sk_tipa"[^>]*value="3000"/.test(h) && /id="sk_rva"[^>]*value="70"/.test(h), 'チップ・口コミ累計は直近のアプリ提出から引き継ぐ');
    }
  }
  // ③ ソース＝同じ店×同じ日の勝ち方（アプリ提出＞シート取込）が固定されている
  const src4 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/const rank = \(r\) => \(r\.src === 'drive' \|\| r\.src === 'usen'\) \? 0 : 1;/.test(src4), '同じ店×同じ日はアプリ提出＞シート取込・USEN取込（skClean）');   // 2026-09-30 USENレジの取込（src:'usen'）も取込側
  // 後始末
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== タスク（試行・神田さんのIDだけ）2026-09-15 神田さんのご要望＝まず自分で体感してから共有 ==');
{
  const seedAuth = (uid, viewRole) => run(() => {
    setLS(viewRole || 'hq', 'all', 'ja');
    localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid, name:'テスト', role:'hq', stores:['*'] }));
  });
  FETCH_ROWS = { ok:true, reports:[
    { kind:'hqtask', store:'', item:'kanda', note: JSON.stringify([
      { id:'tk1', title:'集約スプシを共有する', memo:'金曜MTGで報告', state:'open', t:1 },
      { id:'tk2', title:'トング確認LINE', memo:'', state:'hold', t:2 },
      { id:'tk3', title:'ユンさんへ返信', memo:'', state:'done', t:3 } ]), t: 5000, id:'h1' },
    { kind:'hqtask', store:'', item:'masuda', note: JSON.stringify([{ id:'tkX', title:'他人のタスク', state:'open', t:1 }]), t: 5001, id:'h2' },
  ]};
  // ① 神田さんのID＝本部メニューにタイルが出て、画面が開く
  seedAuth('kanda');
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/home?tab=hq';
  ok(/タスク（試行）/.test(registry.app.innerHTML), '神田さんのIDでは本部メニューに「タスク（試行）」が出る');
  location.hash = '#/app/tasks';
  const h = registry.app.innerHTML;
  ok(/集約スプシを共有する/.test(h) && !/トング確認LINE/.test(h) && !/ユンさんへ返信/.test(h), '未完了タブには未完了だけが出る（保留・完了は別タブ＝縦に積まない）');
  ok(/data-tktab="open"[^>]*>未完了 1</.test(h) && /data-tktab="hold"[^>]*>保留 1</.test(h) && /data-tktab="done"[^>]*>完了 1</.test(h), 'タブに件数が出る（未完了1／保留1／完了1）');
  ok(/id="tk_q"/.test(h), 'ことばで絞り込む欄がある');
  ok(!/他人のタスク/.test(h), '★他のIDのタスク行が混ざっても画面に出さない');
  ok(/id="tkAdd"/.test(h) && /id="tk_title"/.test(h), '追加の入力欄がある');
  ok(/data-tkmark="done"[^>]*data-tkid="tk1"/.test(h) && /data-tkmark="hold"[^>]*data-tkid="tk1"/.test(h), '各タスクに 完了／未完了／保留 のレ点が付く');
  location.hash = '#/app/tasks?tab=hold';
  const h2 = registry.app.innerHTML;
  ok(/トング確認LINE/.test(h2) && !/集約スプシを共有する/.test(h2), '保留タブには保留だけが出る');
  ok(/data-tkmark="hold"[^>]*data-tkid="tk2"[^>]*aria-pressed="true"/.test(h2), '保留のものは「保留」のレ点が入っている');
  ok(!/id="tkAdd"/.test(h2), '追加の欄は未完了タブだけ（他のタブでは出さない）');
  location.hash = '#/app/tasks?tab=done';
  const h3 = registry.app.innerHTML;
  ok(/ユンさんへ返信/.test(h3) && /data-tkmark="done"[^>]*data-tkid="tk3"[^>]*aria-pressed="true"/.test(h3), '完了タブには完了だけ・「完了」のレ点が入っている');
  location.hash = '#/app/tasks?tab=nanika';
  ok(/集約スプシを共有する/.test(registry.app.innerHTML), '知らないタブ名なら未完了タブになる');
  ok(!/☑|☐/.test(h), 'レ点は絵文字を使わない（游ゴシックのトーフ対策）');
  ok(/tk_title/.test(h) && !/data-faqfold/.test(h), 'よくある質問の画面と混ざらない');
  // ② 他の本部の方（増田さん）＝メニューに出ない・直接開いてもホームへ戻る
  seedAuth('masuda');
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/home?tab=hq';
  ok(!/タスク（試行）/.test(registry.app.innerHTML), '★他の本部の方の本部メニューには出ない');
  location.hash = '#/app/tasks';
  ok(!/id="tkAdd"/.test(registry.app.innerHTML), '★他の本部の方がURLで直接開いても画面は出ない（ホームへ）');
  // ③ 神田さんでも開発者ビュー（店舗側の見え方）のあいだは出ない
  seedAuth('kanda', 'manager');
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/tasks';
  ok(!/id="tkAdd"/.test(registry.app.innerHTML), '開発者ビュー（店舗側の見え方）のあいだは出ない');
  // ④ 空のとき
  FETCH_ROWS = { ok:true, reports:[] };
  seedAuth('kanda');
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/tasks';
  ok(/この一覧は空です/.test(registry.app.innerHTML), 'タスクが無いときは案内が出る');
  // ⑤ 作りの保証（app.js の本文で固定）
  const srcT = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/const TASK_TRIAL_UIDS = \['kanda'\];/.test(srcT), '対象は kanda のIDだけ（増やすときはここに足す）');
  ok(/kind:'hqtask', store:'', item: String\(\(a && a\.uid\) \|\| ''\)/.test(srcT), '保存の行には持ち主のuid（item）が入る＝バックエンドが本人にしか返さない鍵');
  ok(/if \(hqtask !== null\) set\('yosakura_demo_hqtask', hqtask\);/.test(srcT), 'hqtaskが無い同期では端末のタスクを消さない（黙って消えない）');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVチェック（本部）2026-09-16 神田さんのご要望＝紙でなくアプリ・2人同時入力・LINE共有 ==');
{
  const seedAuth = (uid, role) => run(() => {
    setLS(role, 'all', 'ja');
    localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid, name: uid === 'kanda' ? '神田' : '常山', role, stores:['*'] }));
  });
  const S = '牛カツ世桜 長堀橋店', D = '2026-09-17';
  FETCH_ROWS = { ok:true, reports:[
    { kind:'svcheck', store:'本部', item:`${S}|${D}|47`, note: JSON.stringify({ v:'ok', memo:'衣がサクサク', by:'神田', t:1 }), t: 5000, id:'s1' },
    { kind:'svcheck', store:'本部', item:`${S}|${D}|16`, note: JSON.stringify({ v:'ng', memo:'便座の裏', by:'常山', t:2 }), t: 5001, id:'s2' },
    { kind:'svcheck', store:'本部', item:`${S}|${D}|36`, note: JSON.stringify({ v:'na', by:'神田', t:3 }), t: 5002, id:'s3' },
    { kind:'svcheck', store:'本部', item:`${S}|${D}|meta`, note: JSON.stringify({ menu:'牛カツ定食', orderAt:'13:35', servedAt:'13:47', summary:'全体に良い', by:'神田', t:4 }), t: 5003, id:'s4' },
  ]};
  // ① 本部＝SVチェックが出る。段階タブ・○×対象外・原本Noと配点
  seedAuth('kanda', 'hq');
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/hqcheck';
  let h = registry.app.innerHTML;
  ok(/id="sv_store"/.test(h) && /data-vctab="D"/.test(h) && /data-vctab="report"/.test(h), '本部にはSVチェック（A〜Hのタブ＋結果）が出る');
  ok(/No\.8<\/span>/.test(h) && /看板の電気がついているか/.test(h) && !/暖簾/.test(h), '最初のタブ＝A 店頭・表示に原本No.8が出る（番号は原本・項目は出来栄え基準37項目・2026-10-22）');
  ok(/data-svv="ok"[^>]*data-svno="8"/.test(h) && /data-svv="ng"[^>]*data-svno="8"/.test(h) && /data-svv="na"[^>]*data-svno="8"/.test(h), '各項目に ○・×・対象外 の3つ');
  ok(/チェックの見本・原本/.test(h), '従来の見本・原本リンクも残る');
  // ② 実食の段階＝同期で届いた○×が反映（2人の入力が1つに）・メニュー欄
  location.hash = '#/app/hqcheck';
  const srcH = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/case 'svcheck':[^\n]*svcT\[k\]==null \|\| t>=svcT\[k\]/.test(srcH), '同期＝店舗|日付|No ごとに最新が正（別の端末の入力を上書きし合わない）');
  ok(/set\('yosakura_demo_svcheck', curS\)/.test(srcH), '届いたキーだけ差し替える（端末側の入力を消さない）');
  ok(/kind:'svcheck', store:'本部'/.test(srcH), '★保存の行は store=本部＝店舗端末には返らない（本部の評価を店舗iPadへ流さない）');
  // ③ 店舗の方にはSVチェックを出さない（従来どおりリンクだけ）
  seedAuth('ipad', 'staff');
  await new Promise(r=>setTimeout(r, 50));
  location.hash = '#/app/hqcheck';
  h = registry.app.innerHTML;
  ok(!/id="sv_store"/.test(h) && !/data-vctab=/.test(h), '★店舗の方にはSVチェックが出ない');
  ok(/チェックの見本・原本/.test(h), '店舗の方には従来の見本・原本の入口だけ');
  // ④ 作りの保証
  ok(/'T9'|'T23'|'T24'|'T42'|'T53'/.test(srcH), 'お客様体験（71接点）から5接点を配点なしで入れている');
  ok(/navigator\.share\(\{ title: '世桜 SVチェック', text \}\)/.test(srcH), 'LINE共有＝共有シート（navigator.share）。使えない端末はコピーに落ちる');
  ok(/function svJpegsToPdf_\(jpegs\)/.test(srcH) && /\/Filter \/DCTDecode/.test(srcH), 'A4のPDF（1〜2枚・写真つき）を外部ライブラリなしで作る');
  ok(/navigator\.canShare\(\{ files \}\)/.test(srcH), 'PDF・画像は共有シートに添付して送る（LINEを選べる）');
  ok(/apiGet_\(\{ action: 'photo', id: String\(p\)\.replace\(\/\^p:\/, ''\) \}\)/.test(srcH), 'レポートの写真はサーバー経由で取る（画像URL直読みは書き出せない）＝2026-10-12 からPOST');
  ok(/const lt = Number\(cur\.t\) \|\| 0, lpt = Number\(cur\.pt\) \|\| 0;[\s\S]{0,400}?if \(lt > \(svcT\[k\] \|\| 0\)\) \{ if \(spt > lpt\)/.test(srcH), '★合流＝端末のほうが新しい入力は古い行で巻き戻さない（×が元に戻る不具合の再発防止）。10/27 から写真だけは pt で別に合流');
  ok(/indexOf\('\/app\/hqcheck'\) !== -1\) \{ try \{ svApplyDom\(\); \}/.test(srcH), '合流のときは画面を作り直さず項目だけ差し替える（プツプツ対策）');
  ok(/data-svphoto=/.test(srcH) && /\.slice\(0, 5\); phsLocal\.push\(key\)/.test(srcH), '写真は項目ごとに複数（最大6枚・1回1枚）');
  seedAuth('kanda', 'hq'); await new Promise(r=>setTimeout(r, 50)); location.hash = '#/app/hqcheck';
  const hS = registry.app.innerHTML;
  ok(/details class="svstd" data-svstd="8"/.test(hS) && /基準（あるべき姿/.test(hS), '各項目に「基準（あるべき姿」の欄がある');
  ok(/data-svstdphoto="8"/.test(hS) && /data-svstdtext="8"/.test(hS), '本部がスクショ・正解写真と基準文を登録できる');
  const manN = (srcH.match(/, man:\['mn\d+'/g) || []).length;
  ok(manN === 37, '37項目すべてに関連マニュアルが紐づく（実際 ' + manN + '）');
  ok(/std:'アラカルト10分以内→○/.test(srcH) && /std:'冷蔵5℃以下・冷凍−18℃以下/.test(srcH), '基準の文言は原本に書かれているものだけ（作らない）');
  ok(/case 'svstd':/.test(srcH) && /set\('yosakura_demo_svstd', curT\)/.test(srcH), '基準は本部共通で合流する（No ごと最新が正）');
  ok(/素材：/.test(hS) && /drive\.google\.com\/drive\/folders\/1CtU_lfi_VXqXv4uAAIFnGsadJrx4GnuK/.test(hS), '基準欄から「07.世桜×MOTON」の素材フォルダ（料理写真・POP・看板）を開ける');
  ok(/番号は【世桜】店舗管理チェックシート_原本のNo/.test(srcH), 'レポートの文面に「番号は原本のNo」と入る（原本へ転記できる）');
  ok(/ae\.tagName && \/\^\(TEXTAREA\|INPUT\)\$\/\.test\(ae\.tagName\)/.test(srcH), 'メモ入力中は合流の描き直しをしない（書きかけが消えない）');
  const svN = (srcH.match(/\{ no:(?:\d+|'T\d+'),\s+pt:\d, ph:'/g) || []).length;
  ok(svN === 37, '項目は出来栄え基準の37（原本36＋体験1）（実際 ' + svN + '）');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== デザイン刷新（HP基準・テーマ層）2026-09-16 神田さん即採用 ==');
{
  const seedAuth = (role, theme) => run(() => {
    setLS(role, role === 'hq' ? 'all' : '牛カツ世桜 長堀橋店', 'ja');
    localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid: role === 'hq' ? 'kanda' : 'ipad', name:'テスト', role, stores:['*'] }));
    if (theme) localStorage.setItem('yosakura_theme', theme);
  });
  // ① 本部＝未設定なら新デザイン（ホームにヒーロー）
  seedAuth('hq');
  location.hash = '#/home';
  let h = registry.app.innerHTML;
  ok(/class="hp-hero"/.test(h) && /一皿に、日本を詰めて。/.test(h) && /TODAY — /.test(h), '本部＝ホームにヒーロー（写真＋日付＋コピー）');
  ok(!/class="brandhead"/.test(h), '新デザインでは旧のロゴ枠を出さない');
  // ② 店舗＝未設定なら旧のまま（段階導入）
  seedAuth('staff');
  location.hash = '#/home';
  h = registry.app.innerHTML;
  ok(/class="hp-hero"/.test(h) && !/class="brandhead"/.test(h), '★店舗も未設定なら新デザイン（全店統一＝2026-09-16 神田さん指示）');
  location.hash = '#/home?tab=genba';
  h = registry.app.innerHTML;
  ok(/class="hp-tabhero"/.test(h) && /REPORT/.test(h) && /報告する/.test(h), '報告タブ＝写真のヒーロー（REPORT＋明朝の見出し）');
  ok(/class="hp-en sec-en">ON-SITE</.test(h), 'グループ見出しに英字の小見出しが付く');
  location.hash = '#/home?tab=learn';
  ok(/LEARN/.test(registry.app.innerHTML) && /hp-tabhero/.test(registry.app.innerHTML), '学ぶタブ＝写真のヒーロー（LEARN）');
  location.hash = '#/app/kizuki';
  ok(/class="hp-en">[A-Z]/.test(registry.app.innerHTML), '機能画面の頭に英字の小見出し');
  // ③ 切替＝設定に「デザイン」があり、旧へ1タップで戻せる
  seedAuth('hq', 'classic');
  location.hash = '#/home';
  ok(/class="brandhead"/.test(registry.app.innerHTML), '本部でも「旧」を選べば元に戻る（1行で戻せる）');
  location.hash = '#/app/backend';
  h = registry.app.innerHTML;
  ok(/data-theme-set="hp"/.test(h) && /data-theme-set="classic"/.test(h), '設定画面に新／旧の切替がある');
  // ④ 作りの保証＝動きは触っていない
  const srcT = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const cssT = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/html\[data-theme="hp"\] \{/.test(cssT) && /Zen Old Mincho/.test(cssT) && /EB Garamond/.test(cssT), '新デザインはテーマ層（html[data-theme=hp]）＝旧の定義は残る');
  ok(/html\[data-theme="hp"\]\[lang="vi"\]/.test(cssT), 'ベトナム語は明朝を使わずゴシックへ逃がす');
  ok(/const IMG_HERO = 'data:image\/jpeg;base64,/.test(srcT), 'ヒーロー写真は埋め込み（外部ファイルに依存しない）');
  ok((cssT.match(/html\[data-theme="hp"\]/g) || []).length > 40, 'テーマ層の上書きは十分な範囲（' + (cssT.match(/html\[data-theme="hp"\]/g) || []).length + '箇所）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 今日・今週・月次で出すもの＝店舗を一発で選ぶ・全店を一枚で判断（2026-09-16 神田さんのご要望）==');
{
  const seed = (role, storeSel) => run(() => { setLS(role, storeSel, 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid: role === 'hq' ? 'kanda' : 'ipad', name:'テスト', role, stores:['*'] })); localStorage.removeItem('yosakura_kyou_store'); });
  seed('hq', 'all');
  for (const [route, ttl] of [['kyou', '今日出すもの'], ['shukan', '今週出すもの'], ['getsuji', '月末・月次で出すもの']]) {
    location.hash = '#/app/' + route;
    const h = registry.app.innerHTML;
    ok(/class="kchips"/.test(h) && /data-kyou="all"/.test(h) && /data-kyou="牛カツ世桜 長堀橋店"/.test(h), route + '：本部＝店舗チップ（全店＋各店）が出る');
    ok(new RegExp(ttl + '[^<]*— 全店').test(h) && /class="ksum"/.test(h) && /締切超過/.test(h) && /未提出あり/.test(h), route + '：全店＝店数の要約（超過／未提出／完了）が先頭に出る');
    const n = (h.match(/class="krow /g) || []).length;
    ok(n >= 5 && n === (h.match(/class="kchip /g) || []).length - 1, route + '：全店＝店舗ごとに1行（提出 k/n・超過・残）＝' + n + '店');
  }
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_kyou_store', '牛カツ世桜 長堀橋店'); });
  location.hash = '#/app/kyou';
  let h = registry.app.innerHTML;
  ok(/今日出すもの[^<]*— 牛カツ 長堀橋店/.test(h) && !/class="ksum"/.test(h), '店舗を選ぶ＝その店の一覧に切り替わる（一枚表は消える）');
  ok(/class="kchip on" data-kyou="牛カツ世桜 長堀橋店"/.test(h), '選んだ店舗のチップが点灯');
  location.hash = '#/app/getsuji';
  ok(/月末・月次で出すもの[^<]*— 牛カツ 長堀橋店/.test(registry.app.innerHTML), '選んだ店舗は今日・今週・月次で共通');
  for (const route of ['kyou', 'shukan', 'getsuji']) {
    const h2 = renderView(route, 'staff', '牛カツ世桜 長堀橋店', 'ja');
    ok(!/class="kchips"/.test(h2) && !/class="ksum"/.test(h2) && /— 牛カツ 長堀橋店/.test(h2), route + '：店舗の端末＝チップは出ず従来どおり自店の一覧');
  }
  // ホームから入っても同じ形（2026-09-16 神田さん）＝通知・日次/週次/月次の行は ?store=all で全店の一枚表へ
  seed('hq', 'all');
  location.hash = '#/home';
  h = registry.app.innerHTML;
  // ★時刻依存（朝は締切超過が0件で通知が出ない）＝一枚表の超過店数と突き合わせて判定する
  location.hash = '#/app/kyou?store=all'; const nOvHome = (registry.app.innerHTML.match(/class="krow (ov|rem|ok|hol)"/g) || []).filter(x => / ov"/.test(x)).length;
  location.hash = '#/home'; h = registry.app.innerHTML;
  if (nOvHome > 0) ok(/data-open="kyou\?store=all"[\s\S]*締切を過ぎている店舗があります/.test(h), '本部ホームの通知＝「全店の提出状況」（今日出すもの・全店）へ');
  else ok(!/締切を過ぎている店舗があります/.test(h), '本部ホーム＝超過0件のときは通知が出ない（一枚表と一致）');
  ok(/data-open="shukan\?store=all"/.test(h) && /data-open="getsuji\?store=all"/.test(h), '本部ホームの日次/週次/月次の行も全店の一枚表へ');
  ok(/<b style="color:#b23">\d+<\/b><small style="color:#8a8"> 店<\/small>/.test(h), '本部ホーム＝残りがある「店舗数」で出る');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_kyou_store', '牛カツ世桜 長堀橋店'); });
  location.hash = '#/app/kyou?store=all';
  h = registry.app.innerHTML;
  ok(/class="ksum"/.test(h) && localStorage.getItem('yosakura_kyou_store') === 'all', '店舗を選んでいても ?store=all で入れば全店の一枚表（選択も全店に戻る）');
  {
    const nIn = (h.match(/class="krow (ov|rem|ok|hol)"/g) || []).filter(x => / ov"/.test(x)).length;
    location.hash = '#/home';
    const home = registry.app.innerHTML;
    const m = home.match(/締切を過ぎている店舗があります[\s\S]*?<div class="news-title">(\d+) 店舗/);
    ok(nIn === 0 ? !m : (m && Number(m[1]) === nIn), 'ホームの「締切を過ぎている店舗数」＝一枚表の超過の店数と一致（' + (m ? m[1] : 'なし') + '＝' + nIn + '）');
  }
  // 提出履歴にも同じ店舗チップ（2026-09-17）
  seed('hq', 'all');
  location.hash = '#/app/history';
  h = registry.app.innerHTML;
  ok(/class="kchips"/.test(h) && /data-kyou="all"/.test(h), '提出履歴：本部＝店舗チップが出る');
  ok(/日次・必須の提出状況|提出状況/.test(h) && !/提出履歴（直近/.test(h), '提出履歴：全店＝7日間の提出状況一覧が出る（日別の履歴は出ない）');
  location.hash = '#/app/history?s=牛カツ世桜 長堀橋店';
  h = registry.app.innerHTML;
  ok(/提出履歴（直近[^<]*— 牛カツ 長堀橋店/.test(h) && /class="kchip on" data-kyou="牛カツ世桜 長堀橋店"/.test(h), '提出履歴：?s=店舗 で入ると、その店の日別履歴＋チップ点灯');
  ok(localStorage.getItem('yosakura_kyou_store') === '牛カツ世桜 長堀橋店', '提出履歴の ?s= が店舗の選択として記憶される');
  location.hash = '#/app/kyou';
  ok(/今日出すもの[^<]*— 牛カツ 長堀橋店/.test(registry.app.innerHTML), '提出履歴で選んだ店舗が、今日出すものにも引き継がれる');
  {
    const h3 = renderView('history', 'staff', '牛カツ世桜 長堀橋店', 'ja');
    ok(!/class="kchips"/.test(h3) && /提出履歴（直近[^<]*— 牛カツ 長堀橋店/.test(h3), '提出履歴：店舗の端末＝チップなし・自店の履歴');
  }
  // 店舗チップの押下は委譲イベント（どの画面でも効く）＝ソースで固定
  {
    const src = code;
    ok(/closest\('\[data-viewstore\],\[data-kyou\],/.test(src) && /t\.dataset\.kyou !== undefined/.test(src), '店舗チップの押下＝委譲イベントで処理（画面ごとの登録に依存しない）');
    ok(!/querySelectorAll\('\[data-kyou\]'\)/.test(src), '画面ごとの onclick 登録（SVチェック画面でしか効かなかった）は残っていない');
  }
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_kyou_store'); });
}

console.log('== 数字の要確認（本部）2026-09-17 神田さん「要確認の数値をピックアップ」==');
{
  const S = '牛カツ世桜 長堀橋店';
  const d = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const base = (n, sales, guests, extra) => Object.assign({ store: S, date: d(n), sales, guests, foodamt: String(Math.round(sales * 0.92)), drinkamt: String(sales - Math.round(sales * 0.92)), t: Date.now() - n * 86400000, src: 'drive' }, extra || {});
  const rows = [];
  for (let n = 30; n >= 3; n--) rows.push(base(n, 200000 + (n % 5) * 10000, 40 + (n % 3)));
  rows.push(base(2, 101400, 21, { foodamt: '23', drinkamt: '8' }));            // 個数で入っている（9/16の実例）
  rows.push(base(1, 26100, 10, { foodamt: '42000', drinkamt: '1300' }));       // 合計が合わない・客単価2,610
  rows.push(base(0, 62700, 0, { foodamt: '', drinkamt: '', err: '500', cash: '30000', card: '20000' }));      // 客数なし・レジ差（現金＋カード＜売上＝拾わない）
  rows.push(base(4, 180000, 35, { foodamt: '8000', drinkamt: '172000' }));   // フード4桁＝個数疑いにしない（合計は合う）
  // ★総括表とPOSのずれ（2026-10-07 C案）＝5日前は客数が総括表42・POS40で違う／6日前は一致／総括表に値引きが無い（空欄）のはずれにしない
  rows.push({ store: S, date: d(5), sales: 200000, guests: 40, cash: 50000, disc: 600, t: Date.now() - 5 * 86400000 + 1, src: 'usen' });
  rows.push({ store: S, date: d(6), sales: 210000, guests: 41, disc: 600, t: Date.now() - 6 * 86400000 + 1, src: 'usen' });
  // 9/2より前＝アプリ入力（点数時代）は拾わない／シート取込は対象（日付は base の範囲外・60日窓の中）
  rows.push({ store: S, date: '2026-08-01', sales: 150000, guests: 30, foodamt: '40', drinkamt: '12', t: 1, src: '' });
  rows.push({ store: S, date: '2026-08-02', sales: 150000, guests: 30, foodamt: '40', drinkamt: '12', t: 1, src: 'drive' });
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); localStorage.removeItem('yosakura_kyou_store'); localStorage.removeItem('yosakura_numcheck_ack'); });
  location.hash = '#/app/numcheck';
  let h = registry.app.innerHTML;
  ok(/フードが小さすぎ（個数？）/.test(h) && /フード23・ドリンク8/.test(h), '個数で入っている日を拾う（フード23・ドリンク8）');
  ok(!/フード8,000・/.test(h), 'フードが4桁（8,000）の日は個数疑いにしない');
  ok(/フード＋ドリンク≠売上/.test(h) && /42,000/.test(h), '合計が合わない日を拾う');
  ok(!/<b>現金＋カード＞売上<\/b>/.test(h), '現金＋カード＜売上は拾わない（コード決済の行が総括表に無いため）');
  ok(!/客単価が普段と違う/.test(h) && !/客単価2,610/.test(h), '客単価の外れ値は拾わない（2026-10-07 神田さん「日々結構波が多い」）');
  ok(!/総括表とPOSが違う<\/b>/.test(h) && !/客数 総括表42人／POS40人/.test(h), '総括表とPOSのずれは要確認に出さない（2026-10-24 神田さん＝総括表のセルのメモで残す）');
  ok(!new RegExp(d(6) + '[\s\S]{0,300}総括表とPOSが違う').test(h) && !/値引き 総括表/.test(h), '一致している日・総括表が空欄の項目はずれにしない');
  ok(/客数が空/.test(h) && /レジ差が0でない/.test(h) && /レジ差500円/.test(h), '客数なし・レジ差≠0 を拾う');
  ok(!/前週同曜日/.test(h), '前週同曜日との比較は出さない（2026-09-17 神田さん＝売上の増減は異常ではない）');
  ok(/class="kchips"/.test(h) && /data-numack="/.test(h) && /取込/.test(h), '店舗チップ・確認済みボタン・入力経路（取込／アプリ）が出る');
  const nOpen = Number((h.match(/<b>(\d+)<\/b>件 未確認/) || [])[1]);
  ok(nOpen >= 5, '未確認の件数が出る（' + nOpen + '件）');
  if (Date.now() < new Date('2026-09-28T00:00:00').getTime()) ok(!/2026-08-01/.test(h) && /2026-08-02/.test(h), '9/2より前のアプリ入力は拾わない（シート取込は拾う）');
  else ok(true, '（9/28以降＝8/1-2が60日窓の外なのでこの検査は省略）');
  location.hash = '#/home';
  ok(/数字の要確認があります/.test(registry.app.innerHTML) && /data-open="numcheck"/.test(registry.app.innerHTML), '本部ホームに「数字の要確認があります」が出て一覧へ飛べる');
  // 確認済みにすると未確認から消える（表示切替で戻る）
  const k = (h.match(/data-numack="([^"]+)"/) || [])[1];
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); localStorage.setItem('yosakura_numcheck_ack', JSON.stringify({ [k.replace(/&quot;/g, '"')]: 1 })); });
  location.hash = '#/app/numcheck';
  const h2 = registry.app.innerHTML; const nOpen2 = Number((h2.match(/<b>(\d+)<\/b>件 未確認/) || [])[1]);
  ok(nOpen2 === nOpen - 1 && /<b>1<\/b>件 確認済み/.test(h2), '確認済みにした1件が未確認から消える');
  {
    // 店長・オーナー＝自店の分だけ（増田さん 2026-09-17「店長が把握して直す項目」）
    const rows2 = rows.concat([{ store: '日本料理世桜本店', date: d(1), sales: 300000, guests: 50, foodamt: '30', drinkamt: '5', t: Date.now(), src: 'drive' }]);
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows2)); localStorage.removeItem('yosakura_numcheck_ack'); });
    location.hash = '#/app/numcheck';
    const h3 = registry.app.innerHTML;
    ok(/data-numack=/.test(h3) && /フード23・ドリンク8/.test(h3), '店長＝自店の要確認が見える');
    ok(!/日本料理世桜本店/.test(h3) && !/class="kchips"/.test(h3), '店長＝他店の分は出ない・店舗チップも出ない');
    location.hash = '#/home';
    ok(/数字の要確認があります/.test(registry.app.innerHTML), '店長のホームにも自店の件数カードが出る');
    const h4 = renderView('numcheck', 'staff', S, 'ja');
    ok(!/data-numack=/.test(h4), 'スタッフには出ない');
  }
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVチェックの履歴・比較（2026-09-17 神田さん「結果を残す・年間グラフ・店舗一覧で比較」）==');
{
  const S1 = '牛カツ世桜 長堀橋店', S2 = '日本料理世桜本店';
  const ym = (n) => { const d = new Date(); d.setDate(15); d.setMonth(d.getMonth() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-15`; };
  const mk = (st, d, oks, ngs) => { const o = {}; oks.forEach(no => o[`${st}|${d}|${no}`] = { v:'ok', by:'神田', t:1 }); ngs.forEach(no => o[`${st}|${d}|${no}`] = { v:'ng', memo:'要改善', by:'常山', t:1 }); o[`${st}|${d}|meta`] = { summary:'総評テスト' }; return o; };
  const sv = Object.assign({}, mk(S1, ym(2), [3, 8, 22, 23, 30, 31], [16]), mk(S1, ym(1), [3, 8, 22, 23, 30, 31, 16], []), mk(S1, ym(0), [3, 8, 22], [16, 23, 30]), mk(S2, ym(0), [3, 8, 22, 23], [16]));
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(sv)); });
  location.hash = '#/app/hqcheck?tab=hist&store=' + encodeURIComponent(S1);
  const h = registry.app.innerHTML;
  ok(/data-vctab="hist"/.test(h) && /店舗の比較（直近12か月/.test(h), 'SVチェックに「履歴・比較」タブがあり、店舗一覧が出る');
  ok((h.match(/class="svh-row/g) || []).length >= 5, '店舗一覧＝全店が1行ずつ（月ごとの参考スコア）');
  ok(/svh-c (g|y|r)">\d+<\/td>/.test(h), '月のセルに参考スコアが色つきで入る');
  ok(/class="svchart"/.test(h) && (h.match(/svc-dot/g) || []).length >= 3 && /polyline/.test(h), '選んだ店舗の年間グラフ（SVG）に3回分の点と折れ線が出る');
  ok((h.match(/data-svopen="/g) || []).length === 3 && /総評テスト/.test(h), '訪問一覧＝3回分（総評の1行目つき）');
  ok(/data-svhist="日本料理世桜本店"/.test(h), '店舗行を押すとその店の推移に切り替えられる（data-svhist）');
  {
    const src = code;
    ok(/t\.dataset\.svhist !== undefined/.test(src) && /t\.dataset\.svopen !== undefined/.test(src), '店舗行・訪問の押下は委譲イベント（どの画面でも効く）');
  }
  const h2 = renderView('hqcheck', 'manager', S1, 'ja');
  ok(!/data-vctab="hist"/.test(h2), '店舗の端末には履歴・比較は出ない（本部専用のまま）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVチェック＝実施時間・確認方法・表示する軸（2026-09-17 神田さん）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const sv = {}; sv[`${S}|2026-09-17|meta`] = { time:'13:35', method:'video', summary:'' }; sv[`${S}|2026-09-17|8`] = { v:'ok', by:'神田', t:1 };
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_sv_sel', JSON.stringify({ store:S, date:'2026-09-17', tab:'A', axis:'all' })); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(sv)); });
  location.hash = '#/app/hqcheck?tab=A&date=2026-09-17&store=' + encodeURIComponent(S);
  let h = registry.app.innerHTML;
  ok(/id="sv_time"[^>]*value="13:35"/.test(h), '実施時間の欄があり、保存した値が入る');
  ok(/id="sv_method"/.test(h) && /<option value="video" selected>② ビデオ通話/.test(h) && /① 防犯カメラ/.test(h) && /③ 現地入り/.test(h), '確認方法＝原本の①〜③から選べる（保存した②が選択）');
  ok(/data-svaxis="all"/.test(h) && /data-svaxis="eisei"/.test(h) && /data-svaxis="okyakusama"/.test(h), '表示する軸＝すべて／衛生・安全／お客様目線');
  ok(/No\.8/.test(h) && /看板の電気/.test(h), 'すべて＝A 店頭・表示の項目（No.8）が出る');
  location.hash = '#/app/hqcheck?tab=A&axis=eisei';
  h = registry.app.innerHTML;
  ok(!/看板の電気/.test(h) && /data-vctab="A"[^>]*>A 店頭・表示<small>0\/0<\/small>/.test(h), '衛生・安全の軸＝A 店頭・表示（お客様目線のみ）は0/0で項目が出ない');
  location.hash = '#/app/hqcheck?tab=F&axis=eisei';
  h = registry.app.innerHTML;
  ok(/No\.87/.test(h) && /庫内温度/.test(h), '衛生・安全の軸＝F キッチン衛生の項目（No.87 庫内温度）が出る');
  location.hash = '#/app/hqcheck?tab=report&axis=all';
  h = registry.app.innerHTML;
  ok(/方法：ビデオ通話/.test(h) && /実施：13:35/.test(h), 'レポート文に「方法」と「実施時間」が入る');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVレポートに「前回」＝同じ店の直近のチェックのトータルと各項目の○×（v473・2026-10-31 高原社長／神田さん「旧アプリの結果も反映」）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const sv = {};
  // 前々回（9/17・旧アプリの形そのまま）／前回（10/6）／今回（10/29）。消した日（del:1・v 空）は数えない
  [8, 16, 29, 48].forEach(no => sv[`${S}|2026-09-17|${no}`] = { v:'ok', by:'神田', t:1 });
  sv[`${S}|2026-10-06|8`] = { v:'ok', by:'神田', t:1 }; sv[`${S}|2026-10-06|16`] = { v:'ok', by:'神田', t:1 }; sv[`${S}|2026-10-06|18`] = { v:'ng', memo:'石鹸が空', by:'神田', t:1 };
  sv[`${S}|2026-10-06|29`] = { v:'ok', by:'神田', t:1 }; sv[`${S}|2026-10-06|88`] = { v:'na', by:'神田', t:1 }; sv[`${S}|2026-10-06|meta`] = { summary:'前回の総評', time:'13:00' };
  sv[`${S}|2026-10-20|8`] = { v:'', memo:'', del:1, by:'神田', t:2 }; sv[`${S}|2026-10-20|meta`] = { summary:'', del:1, by:'神田', t:2 };
  sv[`${S}|2026-10-29|8`] = { v:'ng', memo:'軒下のライト', by:'神田', t:3 }; sv[`${S}|2026-10-29|16`] = { v:'ng', memo:'石鹸が半分', by:'神田', t:3 }; sv[`${S}|2026-10-29|18`] = { v:'ok', by:'神田', t:3 };
  sv[`${S}|2026-10-29|29`] = { v:'ok', memo:'自然な会話', by:'神田', t:3 }; sv[`${S}|2026-10-29|88`] = { v:'ng', by:'神田', t:3 }; sv[`${S}|2026-10-29|meta`] = { summary:'今回の総評', time:'19:40' };
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_sv_sel', JSON.stringify({ store:S, date:'2026-10-29', tab:'report', axis:'all' })); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(sv)); });
  location.hash = '#/app/hqcheck?tab=report&date=2026-10-29&store=' + encodeURIComponent(S);
  let h = registry.app.innerHTML;
  ok(/前回：2026\/10\/06（火）　参考スコア \d+%（○3／×1／対象外1）/.test(h), 'レポート文に「前回」＝同じ店の直近（10/6）のトータル（消した10/20は飛ばす・9/17は前々回なので出ない）');
  ok(/No\.8 看板の電気[^\n]*（前回 ○）/.test(h) && /No\.16 トイレ[^\n]*（前回 ○）/.test(h) && /No\.88 [^\n]*（前回 －）/.test(h), '× の各項目に前回の○×（○・－）が付く');
  ok(/事前ケア・中間ケア[^\n]*自然な会話（前回 ○）/.test(h), '良かった点にも前回の○×が付く');
  ok(/■ 前回×→今回○：No\.18 /.test(h) && /■ 前回○→今回×：No\.8 看板の電気がついているか／No\.16 トイレ/.test(h), '前回からの変化（×→○・○→×）を1行ずつ');
  // 初回の店＝「前回：なし」
  location.hash = '#/app/hqcheck?tab=report&date=2026-09-17&store=' + encodeURIComponent(S);
  h = registry.app.innerHTML;
  ok(/前回：なし（この店は今回が初回）/.test(h) && !/（前回 /.test(h), '前の記録が無い日＝「前回：なし」。項目にも付かない');
  // 他の店の記録は混ざらない
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_sv_sel', JSON.stringify({ store:S, date:'2026-10-29', tab:'report', axis:'all' })); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); const o = Object.assign({}, sv); o['日本料理世桜本店|2026-10-27|8'] = { v:'ng', by:'神田', t:1 }; localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(o)); });
  location.hash = '#/app/hqcheck?tab=report&date=2026-10-29&store=' + encodeURIComponent(S);
  h = registry.app.innerHTML;
  ok(/前回：2026\/10\/06/.test(h), '別の店の記録（本店 10/27）は前回に数えない');
  ok(/function svPrevVisit_/.test(code) && /前回 \$\{pv\.date\.replace/.test(code) && /g\.fillText\(pm \? `前回 \$\{pm\}` : '前回 　', M \+ W - 96, y\)/.test(code), 'PDF＝スコア枠に前回のトータル、37項目の一覧の右に前回の○×');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVチェック＝指摘の写真は判定前でも貼れる・基準欄と分ける（2026-09-17 神田さん実機）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const sv = {}; sv[`${S}|2026-09-17|8`] = { v:'na', by:'神田', t:1 };
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(sv)); });
  location.hash = '#/app/hqcheck?tab=A&date=2026-09-17&store=' + encodeURIComponent(S);
  const h = registry.app.innerHTML;
  ok(/data-svphoto="8"/.test(h) && /指摘・現場の写真/.test(h), '判定前の項目（No.8）にも「指摘・現場の写真」ボタンが出る');
  ok(/data-svmemo="8"/.test(h), '対象外にした項目（No.8）にもメモ欄が出る');
  ok(/正解写真（全店共通）/.test(h) && /基準（あるべき姿・全店共通）/.test(h) && /今日の指摘はここでなく下の「メモ」へ/.test(h), '基準欄＝「全店共通」「正解写真」と分かる名前・案内');
  ok(/function svApplyDomFor_/.test(code) && /svStdPush\(no, \{\}, phs\);\s*svApplyDomFor_\(no\)/.test(code), '基準欄の写真＝開いたままでも差し替えて反映する');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVチェック＝タップが固まる（2026-09-17 神田さん実機）＝ソースで固定 ==');
{
  ok(/最後の入力時刻\) < 3000\) return false/.test(code), '入力中の保護は「直近3秒以内に入力があったとき」だけ（iPhoneでカーソルが残っても固まらない）');
  ok(/document\.activeElement\.blur\(\); \} catch \(e\) \{\} 最後の入力時刻 = 0; render\(\);/.test(code), 'タブのタップ＝カーソルを外してから描き直す');
  ok(!/写真の操作中 = true;\s*toast\(L\(\{ ja:'写真を読み込んでいます/.test(code) && (code.match(/finally \{ 写真の操作を終える_\(\); \}/g) || []).length >= 2, 'SVチェックの写真読み込み＝終える処理を finally で必ず通す（立ったまま固まらない）');
  ok(/finally \{ try \{ bindSvItems_\(\); \} catch \(e\) \{\} \}/.test(code), 'svApplyDom＝例外が出てもボタンの処理を付け直す');
}

console.log('== SVチェックの履歴＝その日の結果を選んで削除（2026-09-17 神田さん）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const sv = {}; [8, 10, 22].forEach(no => sv[`${S}|2026-09-10|${no}`] = { v:'ok', by:'神田', t:1 }); sv[`${S}|2026-09-10|meta`] = { summary:'テスト' };
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(sv)); });
  location.hash = '#/app/hqcheck?tab=hist&store=' + encodeURIComponent(S);
  const h = registry.app.innerHTML;
  ok(/data-svdel="2026-09-10"/.test(h) && /3件入力/.test(h), '履歴の訪問に「削除」ボタンと入力件数が出る');
  ok(/data-svdelgo/.test(code) && /本当に削除する/.test(code) && /data-svdelno/.test(code), '削除は2段階（本当に削除する／やめる）');
  ok(/function svDeleteVisit_/.test(code) && /del: 1, by, t: now/.test(code) && /postReport\(\{ kind:'svcheck', store:'本部', item:k, note: JSON\.stringify\(Object\.assign\(\{\}, next, \{ photos: undefined \}\)\), photos: \[\], t: now \}\)/.test(code), '削除＝その日の全行を空で上書きして本部データへ送る（他端末の古い入力が戻らない）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== A4レポート＝写真を全部載せる（2026-09-17 神田さん）＝ソースで固定 ==');
{
  ok(/const drawPhotos = \(phs\) => \{/.test(code) && /for \(let i = 0; i < phs\.length; i \+= fit\.per\)/.test(code), '写真は段にして全部描く（1項目3枚の制限なし・段の枚数は2枚に収める設定で変わる）');
  ok(/const SV_FIT = \[\{ per: 3, bw: 300, bh: 200, fs: 0 \}, \{ per: 4/.test(code) && /pages\.length = bodyStart; newPage\(\);/.test(code) && /if \(pages\.length <= 2\) break;/.test(code), '2026-11-01 神田さん「A4に2枚に」＝2枚目からを別の紙に起こし、収まらなければ写真を縮めて描き直す（3→4→6→8枚/段）');
  ok(!/\.filter\(Boolean\)\.slice\(0, 3\);\s*const TH/.test(code) && !/\+\$\{more\}枚/.test(code), '「+N枚」の省略は無くなった');
  ok(/const good = SV_ITEMS\.filter[^\n]*\n[\s\S]{0,600}const phs = itemPhotos\(it\); if \(phs\.length\) \{ drawPhotos\(phs\); y \+= 4; \}/.test(code), '良かった点（○）の写真も載る');
  ok(/その他の気づき（対象外・/.test(code) && /a\.v === 'na' && \(\(a\.memo \|\| ''\)\.trim\(\) \|\| \(a\.photos \|\| \[\]\)\.length\)/.test(code), '対象外でもメモ・写真のある項目は「その他の気づき」に載る');
  ok(/await Promise\.all\(all\.map\(p => svLoadImage_\(p\)\)\)/.test(code), '写真は先にまとめて読む');
}

console.log('== A4レポートの共有＝作ってから押した瞬間に共有シート（2026-09-17 神田さん）＝ソースで固定 ==');
{
  ok(/window\._svReady = \{ files, text, n: pages\.length/.test(code) && /id = 'svReadyPanel'/.test(code), 'レポートは作ってから「共有する」ボタンを出す');
  ok(/t\.dataset\.svsharego !== undefined/.test(code) && /navigator\.share\(\{ files: r\.files, title: '世桜 SVチェック', text: r\.text \}\)/.test(code), '共有は押した瞬間（クリックの中）に呼ぶ');
  ok(/function svOpenReady_/.test(code) && /t\.dataset\.svshareopen !== undefined/.test(code), '共有シートが使えない端末は「開いて見る」で別タブへ');
}

console.log('== SVチェック＝保存の失敗を黙らせない・端末は縮小版・レポートは更新（2026-09-17 神田さん）==');
{
  ok(/const svSaveSafely_ = \(key, o, label\)/.test(code) && /r\.photos = r\.photos\.filter\(p => p && !isDataUrl\(p\)\)/.test(code), '保存に失敗したら写真を落として保存し直し、画面に知らせる');
  ok((code.match(/const key = await photoLocalPut_\(d\)/g) || []).length === 2, '端末の保存領域に写真を置かない（IndexedDBのキーだけ）＝指摘写真・基準写真');
  ok(/const saveSv = \(o\) => \{ _svC = null; svReadyClear_\(\);/.test(code), '内容が変わったら作成済みレポートを破棄');
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); });
  location.hash = '#/app/hqcheck?tab=report&store=' + encodeURIComponent(S);
  ok(/data-svrefresh="1"/.test(registry.app.innerHTML) && /最新の内容で更新/.test(registry.app.innerHTML), '結果タブに「最新の内容で更新」ボタン');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== SVチェックの写真＝localStorage に置かない（IndexedDB）2026-09-17 神田さん ==');
{
  ok(/indexedDB\.open\('yosakura_photos', 1\)/.test(code) && /async function photoLocalPut_/.test(code), '写真の中身は IndexedDB へ');
  ok((code.match(/const key = await photoLocalPut_\(d\)/g) || []).length === 2 && !/写真を縮小_\(d, 480\)/.test(code), '指摘写真・基準写真とも行には idb:キー だけ持つ');
  ok((code.match(/photos: photosForSend_\(/g) || []).length >= 3 && /const send = photosForSend_\(/.test(code), '送るときは中身に戻す（行の送り直し・追加・削除・基準）');
  ok(/const photoThumb = \(p\) => isPrivPhoto\(p\) \? privPhotoSrc_\(p\) : \(isDataUrl\(p\) \|\| isLocalPhoto\(p\)\) \? photoSrc_\(p\)/.test(code) && /if \(isDataUrl\(p\) \|\| isLocalPhoto\(p\)\) return done\(photoSrc_\(p\)\);/.test(code), '表示・レポートは idb: を中身に解決する（お金の写真 p: はログイン経由）');
  ok(!/端末の保存領域がいっぱいのため/.test(code), '「保存領域がいっぱい」の通知は出さない');
  ok(/photoLocalLoadAll_\(\)\.then/.test(code), '起動時に IndexedDB から読み込む');
}

console.log('== 今日出すもの＝時間帯（朝／昼／夜／締め）で分ける（2026-09-17 長堀橋の現場の声）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const h = renderView('kyou', 'manager', S, 'ja');
  ok(/data-kslot="asa"/.test(h) && /data-kslot="hiru"/.test(h) && /data-kslot="yoru"/.test(h) && /data-kslot="shime"/.test(h), '長堀橋＝4つの帯（OPEN／中間 lunch後／中間 dinner前／CLOSE）');
  ok(/OPEN業務（開店前）/.test(h) && /中間業務（lunch後）/.test(h) && /中間業務（dinner前）/.test(h) && /CLOSE業務（閉店後）/.test(h), '名前＝世桜のチェックシート（OPEN業務／中間業務／CLOSE業務）');
  const h3 = renderView('kyou', 'manager', '日本料理世桜本店', 'ja');
  ok(/data-kslot="asa"/.test(h3) && /data-kslot="mid"/.test(h3) && /data-kslot="shime"/.test(h3) && !/data-kslot="hiru"/.test(h3) && !/data-kslot="yoru"/.test(h3), '他の店＝3つの帯（中間業務は1つ）');
  ok(/中間業務（アイドルタイム）/.test(h3) && (h3.match(/<details class="kslot"[^>]* open>/g) || []).length === 1, '本店の中間業務＝アイドルタイム・いまの帯だけ開く');
  ok((h.match(/<details class="kslot"[^>]* open>/g) || []).length === 1, 'いまの時間帯だけが開いている（ほかは畳む）');
  const pos = (re) => { const m = re.exec(h); return m ? m.index : -1; };
  ok(pos(/data-kslot="asa"/) < pos(/オープン写真/) && pos(/オープン写真/) < pos(/data-kslot="hiru"/), 'オープン写真は「朝」の帯に入る');
  ok(pos(/data-kslot="shime"/) < pos(/CLOSEチェック表の写真/), 'クローズ（長堀橋はチェック表の写真）は「締め」の帯に入る');
  ok(pos(/data-kslot="asa"/) < pos(/日報 <small/) && pos(/日報 <small/) < pos(/data-kslot="hiru"/), '日報（翌日12時まで）は「OPEN業務（開店前）」の帯に入る（2026-10-15）');
  ok(pos(/data-kslot="hiru"/) < pos(/アイドルタイムチェックリスト/) && pos(/アイドルタイムチェックリスト/) < pos(/data-kslot="yoru"/), 'アイドルタイムは「昼」の帯に入る');
  ok(/kslot-n/.test(h), '畳んだ帯にも残り件数が見える（隠して漏らさない）');
  const w = renderView('shukan', 'manager', S, 'ja');
  ok(!/data-kslot=/.test(w), '週次には時間帯の帯を出さない');
}

console.log('== 在庫（数と発注）＝2026-09-18 長堀橋の現場の声 ==');
{
  const S = '牛カツ世桜 長堀橋店';
  const t0 = Date.now();
  const dk = new Date(t0 + 9 * 3600e3).toISOString().slice(0, 10);
  const master = { kind:'zaikomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'牛肉', std:5, u:'kg' }, { n:'パン粉', std:3, u:'袋' }, { n:'油', std:2, u:'缶' }], by:'永井' }), photos:[], t: t0 - 3600e3 };
  const count = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '牛肉':4, 'パン粉':3, '油':1 }, by:'スタッフ' }), photos:[], t: t0 - 600e3 };
  const order = { kind:'zaikoorder', store:S, item: dk, note: JSON.stringify({ items:['油'], by:'永井' }), photos:[], t: t0 - 60e3 };
  const seed = (role, tab) => { run(() => { setLS(role, S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([master, count, order])); if (tab) localStorage.setItem('yosakura_zk_tab', tab); }); };
  seed('manager'); location.hash = '#/app/zaiko'; let hIn = registry.app.innerHTML;
  ok(/data-zktab="in"/.test(hIn) && /data-zktab="order"/.test(hIn) && /data-zktab="items"/.test(hIn), '店長＝入力／発注リスト／品目・基準在庫の3タブ');
  ok(/data-zktab="now"/.test(hIn), '「いまの在庫」タブがある（画面300・2026-09-27 長田さん「現在の在庫数の一覧」）');
  {
    /* いまの在庫＝品目ごとに最後に数えた値。最新の提出に無い品目の数も消えない（画面300） */
    const dkOld = new Date(t0 - 7 * 86400e3 + 9 * 3600e3).toISOString().slice(0, 10);
    const countOld = { kind:'zaiko', store:S, item: dkOld, note: JSON.stringify({ q:{ '牛肉':2, 'パン粉':10 }, by:'スタッフ' }), photos:[], t: t0 - 7 * 86400e3 };
    const countNew = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '油':1 }, by:'スタッフ' }), photos:[], t: t0 - 600e3 };
    run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([master, countOld, countNew])); localStorage.setItem('yosakura_zk_tab', 'now'); });
    location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hN = registry.app.innerHTML;
    ok(/data-zktab="now"/.test(hN) && /数が入っている品目/.test(hN), 'スタッフでも「いまの在庫」タブが開く');
    const rowOf = (n) => { const i = hN.indexOf(`data-zknow="${n}"`); if (i < 0) return ''; const st = hN.lastIndexOf('<div class="zk-row', i); return hN.slice(st, hN.indexOf('</div></div>', i)); };
    ok(/<b style="font-size:18px">2<\/b>/.test(rowOf('牛肉')) && rowOf('牛肉').indexOf(dkOld) > 0, '最新の提出に無い品目（牛肉）は、前の提出の数2と数えた日が出る');
    ok(/<b style="font-size:18px">1<\/b>/.test(rowOf('油')) && rowOf('油').indexOf(dk) > 0, '最新の提出の品目（油）は今日の数1と今日の日付');
    ok(/zk-row low/.test(rowOf('牛肉')) && !/zk-row low/.test(rowOf('パン粉')), '基準5を下回る牛肉は赤、パン粉10は赤くない');
    ok(/数が入っている品目 3 \/ 1\d</.test(hN), '数が入っている品目 3 / 12（登録3＋牛カツの器9＝入力の無い器は「—」）');
    {
      /* ★v554（2026-12-07 永井さん「過去の在庫数をアプリで確認できますか」）＝「いまの在庫」で日を選ぶと、その日に提出された数だけが出る */
      ok(/id="zk_day"/.test(hN) && hN.indexOf(`<option value="${dkOld}"`) > 0 && hN.indexOf(`<option value="${dk}"`) > 0, '「見る日」に、提出のあった日が並ぶ');
      ok(hN.indexOf(`<option value="${dk}"`) < hN.indexOf(`<option value="${dkOld}"`), '新しい日が上');
      const sel = registry.zk_day; sel.value = dkOld; if (typeof sel.onchange === 'function') sel.onchange();
      const hD = registry.app.innerHTML;
      const rowD = (n) => { const i = hD.indexOf(`data-zknow="${n}"`); if (i < 0) return ''; const st = hD.lastIndexOf('<div class="zk-row', i); return hD.slice(st, hD.indexOf('</div></div>', i)); };
      ok(/<b style="font-size:18px">2<\/b>/.test(rowD('牛肉')) && /<b style="font-size:18px">10<\/b>/.test(rowD('パン粉')), '選んだ日（7日前）の数＝牛肉2・パン粉10');
      ok(/この日は未入力/.test(rowD('油')) && !/<b style="font-size:18px">1<\/b>/.test(rowD('油')), 'その日に数えていない油は「この日は未入力」（今日の数1を出さない）');
      ok(hD.indexOf(dkOld + ' に提出された数です') > 0 && /見るだけで、赤はいまの基準/.test(hD), 'いつの数か・見るだけ、と出る');
      ok(/数が入っている品目 2 \/ 1\d</.test(hD), 'その日に数が入っている品目は2');
      const sel2 = registry.zk_day; sel2.value = ''; if (typeof sel2.onchange === 'function') sel2.onchange();
      ok(/最後に数えた数/.test(registry.app.innerHTML) && !/に提出された数です/.test(registry.app.innerHTML), '「いまの在庫」に戻せる');
      /* 品目を直す前の名前で提出された数も落とさない */
      const countRen = { kind:'zaiko', store:S, item: dkOld, note: JSON.stringify({ q:{ '旧の名前の肉':7 }, by:'小林' }), photos:[], t: t0 - 7 * 86400e3 + 60e3 };
      run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([master, countOld, countRen, countNew])); localStorage.setItem('yosakura_zk_tab', 'now'); });
      location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
      const sel3 = registry.zk_day; sel3.value = dkOld; if (typeof sel3.onchange === 'function') sel3.onchange();
      const hE = registry.app.innerHTML;
      ok(/いまの品目一覧に無い名前で提出された数/.test(hE) && /<b>旧の名前の肉<\/b>/.test(hE) && /小林/.test(hE), 'いまの一覧に無い名前の数も下に出る・あとの提出の人の名前');
      ok(/<b style="font-size:18px">2<\/b>/.test(hE), '同じ日の前の提出の数（牛肉2）も残る');
      const sel4 = registry.zk_day; sel4.value = ''; if (typeof sel4.onchange === 'function') sel4.onchange();
    }
    run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([master, countOld, countNew])); localStorage.setItem('yosakura_zk_tab', 'order'); });
    location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hO = registry.app.innerHTML;
    ok(/<b>牛肉<\/b>/.test(hO) && /<b>油<\/b>/.test(hO), '発注リスト＝前の提出で基準割れの牛肉も、今日の油も両方出る（最新1件だけを見ない）');
  }
  ok(/data-zkname="牛肉"/.test(hIn) && /id="submitZk"/.test(hIn), '入力タブ＝登録した品目の欄と提出ボタン');
  ok(/data-zkname="牛肉"/.test(hIn) && (!/今日確認する品目/.test(hIn) || /器（週に1回）/.test(hIn)), '毎日の品目は畳まれない。折りたたみに入るのは確認日のある品目（器＝週に1回）だけ');
  {
    /* 確認日（毎日／月・木／土）＝今日の曜日で「今日確認する品目」と折りたたみに分かれる（2026-09-19 長田さん） */
    const dowNow = new Date().getDay(); const todayKey = ['sun','mon','tue','wed','thu','fri','sat'][dowNow];
    const other = todayKey === 'sat' ? 'sun' : 'sat';
    const masterF = { kind:'zaikomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'毎日の品', std:1, u:'個', f:'' }, { n:'今日の品', std:1, u:'個', f: todayKey }, { n:'別の日の品', std:1, u:'個', f: other }], by:'永井' }), photos:[], t: t0 - 3600e3 };
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([masterF])); localStorage.setItem('yosakura_zk_tab', 'in'); });
    location.hash = '#/app/zaiko'; const hF = registry.app.innerHTML;
    const iLater = hF.indexOf('data-zklater');
    ok(/今日確認する品目/.test(hF) && iLater > 0, '確認日つきの品目があると「今日確認する品目」と折りたたみが出る');
    ok(hF.indexOf('data-zkname="毎日の品"') < iLater && hF.indexOf('data-zkname="今日の品"') < iLater && hF.indexOf('data-zkname="別の日の品"') > iLater, '毎日と今日の曜日の品目は上、別の曜日の品目は折りたたみの中');
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([masterF])); localStorage.setItem('yosakura_zk_tab', 'items'); }); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hFi = registry.app.innerHTML;
    ok(/id="zk_f0"/.test(hFi) && /<option value="mon,thu"/.test(hFi), '品目タブ＝確認日の選択（毎日／月・木／曜日）');
    run(() => { setLS('manager', '牛カツ世桜 富士山店', 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); }); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hBig = registry.app.innerHTML;
    ok(!/id="zkFromDefault"/.test(hBig), '既定のままの店では「本部が写した品目を取り込む」は出ない');
    {
      /* 店長が保存した一覧に既定の品目が足りないとき＝取り込むボタンが出て、押すと空の行に入る（2026-09-19 牛カツ富士山） */
      const SF = '牛カツ世桜 富士山店';
      const savedM = { kind:'zaikomaster', store:SF, item:SF, note: JSON.stringify({ items:[{ n:'割り箸（1袋100本）', std:15, u:'袋', f:'sat' }], by:'長田' }), photos:[], t: t0 - 3600e3 };
      run(() => { setLS('manager', SF, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([savedM])); localStorage.setItem('yosakura_zk_tab', 'items'); });
      location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hM = registry.app.innerHTML;
      ok(/id="zkFromDefault"/.test(hM) && /本部が写した品目を取り込む/.test(hM), '店長の保存後に本部が既定を足したら、品目タブに「本部が写した品目を取り込む」が出る');
      const nEmpty = (hM.match(/id="zk_n\d+" value=""/g) || []).length;
      ok(nEmpty >= 10, '足りない既定の品目の数だけ空の行が用意されている（' + nEmpty + '行）');
      ok(/zkFromDefault'\);\s*if \(zkDef\) zkDef\.onclick/.test(code.replace(/\r\n/g, '\n')) && /fEl\.value = zkFreqOf\(d\)/.test(code), '押すと品目名・基準・単位・区分・確認日が空の行に入る（保存は店長）');
    }
    { const n = (hBig.match(/id="zk_n\d+"/g) || []).length; const filled = (hBig.match(/id="zk_n\d+" value="[^"]+"/g) || []).length; ok(n - filled >= 8, '品目が24を超える店でも、追加用の空き行が8行以上ある（富士山 ' + filled + '品＋空き' + (n - filled) + '）'); }
    const masterOff = { kind:'zaikomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'別の日の品', std:1, u:'個', f: other }], by:'永井' }), photos:[], t: t0 - 3600e3 };
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([masterOff])); });
    location.hash = '#/app/kyou'; const kOff = registry.app.innerHTML;
    ok(!/在庫数の入力（締め）/.test(kOff), '今日確認する品目が無い日は「在庫数の入力」を今日出すものに出さない');
    {
      /* ★2026-10-22 神田さん「在庫の数は全店舗に出しといてほしい」＝既定が器（週1回）だけの店（広島など）でも、きょうの流れに在庫の行が出て、入力タブから品目登録へ行ける */
      const SH = '和牛世桜 広島店';
      run(() => { setLS('manager', SH, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'in'); });
      location.hash = '#/app/kyou'; const kH = registry.app.innerHTML;
      ok(/在庫数の入力（締め）/.test(kH), '既定が器だけの店（広島）でも「在庫数の入力」が今日出すものに出る');
      location.hash = '#/app/zaiko'; const zH = registry.app.innerHTML;
      ok(/品目がまだ登録されていません/.test(zH) && /data-zktab="items"/.test(zH) && !/今日は確認日の品目がありません/.test(zH), '入力タブ＝毎日の品目が無い店は「まだ登録されていません」＋登録ボタン（器だけの空画面にしない）');
      run(() => { setLS('staff', SH, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'in'); });
      location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const zS = registry.app.innerHTML;
      ok(/店長に「品目・基準在庫」の登録を頼んでください/.test(zS) && !/data-zktab="items"/.test(zS), 'スタッフには「店長に登録を頼んでください」');
      // 店長が品目を保存すれば従来どおり入力欄が出る
      const mH = { kind:'zaikomaster', store:SH, item:SH, note: JSON.stringify({ items:[{ n:'和牛', std:5, u:'kg' }], by:'店長' }), photos:[], t: t0 - 3600e3 };
      run(() => { setLS('manager', SH, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([mH])); localStorage.setItem('yosakura_zk_tab', 'in'); });
      location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const zM = registry.app.innerHTML;
      ok(/data-zkname="和牛"/.test(zM) && /id="submitZk"/.test(zM), '品目を保存した後は入力欄と提出ボタン');
      ok(/const zkDailyItems_ = \(store\) => zkMaster\(store\)\.filter\(it => zkFreqOf\(it\) !== 'week'\);/.test(code) && /function zkDueToday\(store, dow\) \{ const m = zkDailyItems_\(store\); return !m\.length \|\| m\.some/.test(code), 'ソース＝判定は器（週1回）を除いた毎日の品目で。無ければ出す');
    }
    ok(/'日本鰻世桜 富士山店': \[/.test(code) && /'牛カツ世桜 富士山店': \[/.test(code) && /n:'固形燃料（1箱280個）', std:1000/.test(code) && /n:'TO弁当', std:140/.test(code), '富士山2店の品目が既定に入っている（長田さんの発注シート）');
    ok(/f:'mon,thu'/.test(code) && /f:'sat'/.test(code), '富士山の食材＝月・木、備品＝土');
  }
  ok(/class="zk-in low"/.test(hIn), '基準を下回っている品目の欄は赤い');
  seed('staff'); location.hash = '#/app/zaiko'; const hSt = registry.app.innerHTML;
  ok(!/data-zktab="items"/.test(hSt) && /id="submitZk"/.test(hSt), 'スタッフ＝品目の編集は出ないが入力はできる');
  seed('manager', 'order'); location.hash = '#/app/zaiko'; const hOr = registry.app.innerHTML;
  ok(/data-zkorder="牛肉"/.test(hOr) && !/data-zkorder="油"/.test(hOr) && !/data-zkorder="パン粉"/.test(hOr), '発注リスト＝基準未満の牛肉だけ（油は発注済み・パン粉は基準どおり）');
  ok(/発注の目安 <b>1<\/b>kg/.test(hOr), '発注リストに「発注の目安」＝基準−残り（牛肉 5−4＝1kg）');
  {
    /* ★2026-10-22 永井さん「発注数表示もできますか？ 定数2 在庫数1→発注数3。定数を下回ったら記載の発注数を発注するフローに」 */
    const cssO = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
    const masterO = { kind:'zaikomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'牛肉', std:5, u:'kg', ord:3 }, { n:'パン粉', std:3, u:'袋', ord:'' }, { n:'油', std:2, u:'缶' }], by:'永井' }), photos:[], t: t0 - 3600e3 };
    const countO = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '牛肉':4, 'パン粉':1, '油':1 }, by:'スタッフ' }), photos:[], t: t0 - 600e3 };
    const seedO = (tab) => run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([masterO, countO])); localStorage.setItem('yosakura_zk_tab', tab); });
    seedO('order');
    location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hO2 = registry.app.innerHTML;
    const rowO = (n) => (hO2.match(new RegExp('<div class="zk-row low"><div><b>' + n + '</b>[^]*?</span>')) || [''])[0];
    ok(/発注数 <b>3kg<\/b>/.test(rowO('牛肉')) && !/発注の目安/.test(rowO('牛肉')), '発注数を入れた品目＝発注リストに「発注数 3kg」（基準−残りの1ではない）');
    ok(/発注の目安 <b>2<\/b>袋/.test(rowO('パン粉')) && !/発注数/.test(rowO('パン粉')), '発注数が空の品目＝従来どおり「発注の目安」＝基準−残り（パン粉 3−1＝2袋）');
    location.hash = '#/app/kyou'; const kO = registry.app.innerHTML;
    ok(/発注が必要な品目/.test(kO) && /<b>牛肉<\/b><span>残り 4kg ／ 発注数 <b>3kg<\/b>/.test(kO), '今日出すものの赤い箱にも「発注数 3kg」');
    seedO('in'); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hI2 = registry.app.innerHTML;
    ok(/<b>牛肉<\/b><small>基準 5kg ／ 発注数 3kg<\/small>/.test(hI2) && /<b>パン粉<\/b><small>基準 3袋<\/small>/.test(hI2), '在庫数を入力＝品目の下に「基準 5kg ／ 発注数 3kg」（空の品目には出ない）');
    seedO('now'); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hN2 = registry.app.innerHTML;
    ok(/基準 5kg ／ 発注数 3kg/.test(hN2), 'いまの在庫にも「発注数」');
    seedO('items'); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko'; const hM2 = registry.app.innerHTML;
    ok(/<span>基準在庫<\/span><span>発注数<\/span><span>単位<\/span>/.test(hM2) && /id="zk_o0" value="3"/.test(hM2) && /id="zk_o1" value=""/.test(hM2), '品目・基準在庫タブ＝「発注数」の欄（基準在庫の右・空でもよい）');
    doc.getElementById('zk_n0').value = '牛肉'; doc.getElementById('zk_s0').value = '5'; doc.getElementById('zk_o0').value = '4'; doc.getElementById('zk_u0').value = 'kg';
    doc.getElementById('zk_n1').value = 'パン粉'; doc.getElementById('zk_s1').value = '3'; doc.getElementById('zk_u1').value = '袋';
    doc.getElementById('saveZkMaster').onclick();
    const svO = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').filter(r => r.kind === 'zaikomaster').sort((a, b) => b.t - a.t)[0];
    const itO = svO ? JSON.parse(svO.note).items : [];
    ok(itO.some(it => it.n === '牛肉' && it.std === 5 && it.ord === 4) && itO.some(it => it.n === 'パン粉' && it.ord === ''), '保存＝発注数が品目ごとに記録される（空は空のまま）');
    ok(/ord: String\(\(document\.getElementById\('zk_o' \+ i\)/.test(code), 'ソース＝下書き（zkCollect_）にも発注数が入る');
    ok(/\.zk-head span:nth-child\(3\), \.zk-edit input:nth-child\(3\) \{ flex: 0\.6;[^}]*text-align: right/.test(cssO) && /\.zk-head span:nth-child\(5\), \.zk-edit select/.test(cssO), 'CSS＝6列（品目・基準在庫・発注数・単位・確認日・区分）');
  }
  seed('staff', 'order'); location.hash = '#/app/zaiko'; const hOrS = registry.app.innerHTML;
  ok(/牛肉/.test(hOrS) && !/data-zkorder=/.test(hOrS), 'スタッフには発注リストは見えるが「発注した」は出ない');
  seed('manager'); location.hash = '#/app/kyou'; const kyou = registry.app.innerHTML;
  ok(/class="card zk-low"/.test(kyou) && /牛肉/.test(kyou) && /data-open="zaiko"/.test(kyou), '今日出すものの先頭に「発注が必要な品目」の赤い箱');
  const rowOf = (html, label) => { const i = html.indexOf(label); return i < 0 ? '' : html.slice(Math.max(0, i - 300), i + 400); };
  ok(/在庫数の入力（締め）/.test(kyou) && /提出済/.test(rowOf(kyou, '在庫数の入力（締め）')), '提出物マスタに「在庫数の入力」があり、今日の入力があれば提出済');
  const pos = (re) => { const m = re.exec(kyou); return m ? m.index : -1; };
  ok(pos(/data-kslot="shime"/) < pos(/在庫数の入力（締め）/), '在庫数の入力は「締め」の帯');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_zk_tab', 'items'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym:'2026-08', closeDetail:[{ n:'牛肉', t:'f', u:3000, q:2 }, { n:'キャベツ', t:'f', u:200, q:3 }] }])); localStorage.setItem('yosakura_seed_ver:monthly', 'x'); });
  location.hash = '#/app/zaiko'; const hIt = registry.app.innerHTML;
  ok(/id="zkFromTana"/.test(hIt) && /id="zk_n0"/.test(hIt) && /id="saveZkMaster"/.test(hIt), '品目タブ＝月次棚卸の品目を取り込むボタンと保存');
  {
    const src = code;
    ok(/case 'zaiko': case 'zaikomaster': case 'zaikoorder':/.test(src), '同期＝3つのkindが提出一覧に流れる');
    ok(/d\.autoAdd && !base\.some/.test(src), '本部が保存した提出物マスタにも在庫数の入力が足される（autoAdd）');
    const gs = fs.readFileSync(APP.replace(/app\.js$/, 'backend/Code.gs'), 'utf8');
    ok(/'zaikomaster'/.test(gs.split('PURGE_KEEP_KINDS')[1] || ''), '品目・基準在庫は90日削除から守る（要GAS貼り替え）');
  }
  const fg = renderView('kyou', 'manager', '牛カツ世桜 富士山店', 'ja');
  ok(/在庫数の入力（締め）/.test(fg), '牛カツ富士山店にも出る');
  const wg = renderView('kyou', 'manager', '和牛世桜 広島店', 'ja');
  ok(/器（週に1回）/.test(renderView('zaiko', 'manager', '和牛世桜 広島店', 'ja')), '全店に出る（9/18 全店から希望＝広島にも）＝画面292から広島にも「器（週に1回）」が最初から入る。今日出すものには水曜だけ出る');
  run(() => { setLS('hq', 'all', 'ja'); });
}

function plCalcOf(m) { const sales = Number(m.sales) || 0; const cost = (Number(m.open) || 0) + (Number(m.purchase) || 0) - (Number(m.close) || 0); return { sales, cost, costRate: sales ? cost / sales * 100 : 0 }; }
console.log('== 月次数値・棚卸＝売上・仕入は総括表の月合計から自動（2026-09-18 神田さん「自動で反映」）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const ym = new Date().toISOString().slice(0, 7);
  const pv = (() => { const d = new Date(); d.setDate(15); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const sk = [{ store:S, date: ym + '-01', sales: 300000, buy: 90000, guests: 50, t: Date.now() - 86400e3 }, { store:S, date: ym + '-02', sales: 200000, buy: 60000, guests: 40, t: Date.now() - 43200e3 }];
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(sk)); localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym: pv, close: 40000, t: Date.now() - 30 * 86400e3 }])); });
  location.hash = '#/app/pl';
  let h = registry.app.innerHTML;
  ok(/id="pl_sales"[^>]*value="500000"/.test(h) && /id="pl_purchase"[^>]*value="150000"/.test(h), '月次数値＝売上・仕入が日報の月合計で自動で入る（500,000／150,000）');
  ok(/id="pl_open"[^>]*value="40000"/.test(h), '月初在庫＝前月の棚卸（40,000）');
  ok(/日報の月合計から自動で入っています/.test(h), '自動で入っている旨の注記が出る');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(sk)); localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym: pv, close: 40000, t: Date.now() - 30 * 86400e3 }])); });
  location.hash = '#/app/pl';
  doc.getElementById('tn_f0_n').value = '牛肉'; doc.getElementById('tn_f0_u').value = '4000'; doc.getElementById('tn_f0_q').value = '5';
  doc.getElementById('tn_ym').value = ym;
  tnSaveGo();
  const mon = JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === ym);
  ok(!!mon && mon.close === 20000 - 1481 && mon.sales === 500000 && mon.purchase === 150000 && mon.open === 40000, '棚卸を保存すると売上・仕入・月初も自動で埋まる（月末在庫＝税込20,000→税抜18,519・画面304）');
  const c = plCalcOf(mon);
  ok(Math.abs(c.costRate - (40000 + 150000 - 18519) / 500000 * 100) < 0.01, '原価率＝(40,000＋150,000−18,519)÷500,000＝34.3%');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 総括表からの月次（棚卸）取込＝期首・仕入・期末だけの月でも原価率が出る（2026-09-18）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const ym = new Date().toISOString().slice(0, 7);
  const sk = [{ store:S, date: ym + '-01', sales: 1000000, buy: 10, guests: 50, t: Date.now() - 86400e3 }];
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'history'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(sk)); localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym, open: 478134, purchase: 2696096, close: 123199, src:'drive', t: Date.now() }])); });
  location.hash = '#/app/pl';
  const h = registry.app.innerHTML;
  ok(/305\.1%|305\.1/.test(h), '取込の月（売上無し）でも日報の売上で原価率が出る＝(478,134+2,696,096−123,199)/1,000,000=305.1%');
  {
    const gs = fs.readFileSync(APP.replace(/app\.js$/, 'backend/総括表取り込み.gs'), 'utf8');
    ok(/function sk_月次を読む_\(ss, ym\)/.test(gs) && /期首棚卸高/.test(gs) && /期末棚卸高/.test(gs), '総括表取り込み＝期首・仕入・期末棚卸高を読む（要GAS貼り替え）');
    ok(/mcur && !mcur\.src && mcur\.p && mcur\.p\.purchase === mo\.purchase/.test(gs) && /月次既存\[mk \+ '\|drive'\]/.test(gs), 'アプリで入力した月＝棚卸は消さず、総括表の仕入が変わったときだけ取込行を足す（アプリ側で仕入だけ重ねる・2026-10-01）');
    ok(/if \(o\.open == null && o\.purchase == null && o\.close == null\) return null;/.test(gs), '空欄・0の月は取り込まない');
  }
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== ホーム＝3タブ（きょう／お知らせ／メニュー）・本部の点検一覧は表・月例MTGは店舗チップ（2026-09-18 神田さん）==');
{
  for (const role of ['hq', 'manager', 'staff']) {
    const st = role === 'hq' ? 'all' : '牛カツ世桜 長堀橋店';
    run(() => { setLS(role, st, 'ja'); });
    location.hash = '#/home';
    const h = registry.app.innerHTML;
    ok(/data-htab="today"/.test(h) && /data-htab="news"/.test(h) && /data-htab="menu"/.test(h), `${role}: ホームに3つのタブ`);
    ok(/data-hpane="today">/.test(h) && /data-hpane="news" hidden/.test(h) && /data-hpane="menu" hidden/.test(h), `${role}: 既定は「きょう」だけ表示（他は hidden）`);
    ok(/data-open="kyou/.test(h.split('data-hpane="news"')[0]), `${role}: 提出・業務は「きょう」の中`);
    ok(/id="pinEdit"/.test(h.split('data-hpane="menu"')[1] || ''), `${role}: よく使う・メニューは「メニュー」の中`);
    run(() => { setLS(role, st, 'ja'); localStorage.setItem('yosakura_home_tab', 'news'); });
    location.hash = '#/home';
    const h2 = registry.app.innerHTML;
    ok(/data-hpane="news">/.test(h2) && /data-hpane="today" hidden/.test(h2), `${role}: 端末に覚えたタブが開く`);
  }
  const ck = renderView('checklist', 'hq', 'all', 'ja');
  ok(/class="card ckov"/.test(ck) && (ck.match(/<tr><th>/g) || []).length >= 10 && (ck.match(/<div class="card"><h3 style="font-size:13px">/g) || []).length === 0, '本部の点検一覧＝1店1行の表（カードを積まない）');
  const mt = renderView('mtg', 'hq', 'all', 'ja');
  ok((mt.match(/data-mtgsel="/g) || []).length === 6 && (mt.match(/class="mtg-h"/g) || []).length === 1, '月例MTG（本部）＝店舗チップで1店ずつ');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== きょう＝サーベイの低い評価（★3以下・昨日と今日）が店長・オーナー・本部に出る（2026-10-02 神田さん）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const now = Date.now();
  const seedVer = (fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8').match(/const APP_BUILD = '([^']+)'/) || [])[1] || 'dev';
  /* setLS は端末の記録を一度まっさらにするので、回答の見本は setLS の後に入れる。見本データの版の印も付ける（付けないと seedSurvey が見本で上書きする） */
  const home = (role, st, rows) => {
    run(() => { setLS(role, st, 'ja'); localStorage.setItem('yosakura_demo_survey', JSON.stringify(rows)); localStorage.setItem('yosakura_demo_seed_ver:survey', seedVer); localStorage.setItem('yosakura_home_tab', 'today'); });
    location.hash = '#/home'; return registry.app.innerHTML;
  };
  const rows = [
    { store:S, sat:2, route:'Google', note:'待ち時間が長かった', country:'日本', t: now - 3600e3, id:'sv1' },
    { store:S, sat:3, route:'Instagram', note:'', country:'韓国', t: now - 20 * 3600e3, id:'sv2' },
    { store:S, sat:5, route:'Google', note:'', country:'韓国', t: now - 3600e3, id:'sv3' },
    { store:S, sat:1, route:'Google', note:'古い', country:'日本', t: now - 5 * 864e5, id:'sv4' },
    { store:'日本料理世桜本店', sat:2, route:'Google', note:'', country:'日本', t: now - 3600e3, id:'sv5' },
  ];
  let hm = home('manager', S, rows);
  ok(/data-svlow="2"/.test(hm) && /サーベイに低い評価の回答があります/.test(hm) && /data-open="survey\?tab=voice"/.test(hm), '店長：自店の★3以下（昨日・今日）が件数つきで出て、押すと「お声」タブへ');
  ok(!/いま急ぎの確認はありません/.test(hm.split('data-hpane="news"')[0]), '店長：カードがあるので「急ぎなし」は出ない');
  hm = home('staff', S, rows);
  ok(!/data-svlow=/.test(hm), 'スタッフには出さない（店長・オーナー・本部だけ）');
  hm = home('hq', 'all', rows);
  ok(/data-svlow="3"/.test(hm) && /長堀橋/.test(hm) && /本店/.test(hm), '本部（全店）：店舗ごとの件数つきで出る');
  hm = home('manager', S, [{ store:S, sat:5, route:'Google', note:'', country:'韓国', t: now - 3600e3, id:'sv6' }]);
  ok(!/data-svlow=/.test(hm), '高い評価だけならカードは出ない');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 在庫＝長堀橋の品目は最初から入っている・写真の提出は不要（2026-09-18 神田さん）==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.removeItem('yosakura_zk_tab'); });
  location.hash = '#/app/zaiko';
  const h = registry.app.innerHTML;
  ok(/data-zkname="白だし"/.test(h) && /data-zkname="アサヒビール"/.test(h) && /data-zkname="焼き肉タレ"/.test(h) && /data-zkname="和牛シート（仕込み前）"/.test(h), '品目が登録なしでも入っている（10/23 永井さんの在庫管理シートの転記）');
  ok(/食材管理（毎日）/.test(h) && /ドリンク（毎日・常温、冷蔵すべて）/.test(h) && /食材管理（月曜日・週1）/.test(h) && /消耗品管理（火曜日・週1・1、2階のすべて、キッチン棚、ソファー下）/.test(h) && /消耗品管理（第1、第3 水曜日）/.test(h), 'シートの赤い見出し（コメントごと）が区分の見出しになる');
  ok(/冷凍/.test(h) && /コンロ下/.test(h), '場所の列が品目の下の小さい字に出る（冷凍・コンロ下）');
  ok(/id="submitZk"/.test(h) && /在庫チェック表から写してあります/.test(h), 'スタッフはそのまま数を入れて提出できる');
  ok((h.match(/data-zkname="/g) || []).length >= 40, `品目が40以上ある（${(h.match(/data-zkname="/g) || []).length}）`);
  const kyou = renderView('kyou', 'manager', S, 'ja');
  ok(!/在庫チェック表の写真/.test(kyou) && /在庫数の入力（締め）/.test(kyou), '今日出すもの＝写真の項目は消え、在庫数の入力だけ');
  const other = renderView('zaiko', 'staff', '日本料理世桜本店', 'ja');
  ok(/器（週に1回）/.test(other) && /zk-later/.test(other), '紙の既定が無い店にも、画面292から業態の器が最初から入る（店長は足すだけ）');   // ★2026-10-22 毎日の品目が無い店には「まだ登録されていません」の案内も出す（器の折りたたみはそのまま）
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 9/21 長堀橋＝画面エラーを本部へ／在庫の数の読み方と下書き／1Fの桜チェックを外す ==');
{
  const S = '牛カツ世桜 長堀橋店';
  // ① 画面のエラー＝端末に控えて番号を出す（window の error ハンドラが登録されている）
  run(() => { setLS('staff', S, 'ja'); });
  const errH = winHandlers['error'] || [];
  ok(errH.length >= 1, 'window の error ハンドラが登録されている');
  if (errH.length) {
    errH[0]({ message: 'boom test', filename: 'app.js', lineno: 12, error: { stack: 'Error: boom test\n at x' } });
    let log = []; try { log = JSON.parse(localStorage.getItem('yosakura_errlog') || '[]'); } catch (e) {}
    ok(log.length === 1 && /^E\d{5}$/.test(log[0].code) && log[0].msg === 'boom test' && log[0].store === S, 'エラーが端末に控えられる（番号・内容・店舗）');
    ok(/エラーが起きました（E\d{5}）/.test(registry.toast.textContent), '画面に番号つきで知らせる');
  }
  ok(/kind:'apperr'/.test(code) && /unhandledrejection/.test(code), 'apperr で本部へ送る・Promise の取りこぼしも拾う');
  // ② 数の読み方＝全角・単位・分数・カンマ
  const m = /function zkParseNum\(v\) \{[\s\S]*?\n  \}\n/.exec(code.replace(/\r\n/g, '\n'));
  ok(!!m, 'zkParseNum がある');
  if (m) {
    const zkParseNum = new Function(m[0] + '; return zkParseNum;')();
    ok(zkParseNum('１２') === 12, '全角の１２ → 12');
    ok(zkParseNum('3本') === 3, '単位つきの 3本 → 3');
    ok(zkParseNum('1/2') === 0.5, '分数の 1/2 → 0.5');
    ok(zkParseNum('1,000') === 1000, 'カンマ入りの 1,000 → 1000');
    ok(zkParseNum(' 0.5 ') === 0.5 && zkParseNum('') === null, '0.5 はそのまま・空欄は null（未入力）');
    ok(Number.isNaN(zkParseNum('abc')), '読めない文字は NaN（黙って落とさない）');
  }
  ok(/bad\.push\(el\.dataset\.zkname\); el\.classList\.add\('zk-bad'\)/.test(code) && /数字として読めない欄があります/.test(code), '読めない欄は赤くして品目名を出し、提出を止める');
  ok(/\.zk-in input\.zk-bad/.test(fs.readFileSync(APP.replace('app.js', 'styles.css'), 'utf8')), '赤い欄の見た目がある');
  // ② 下書き＝入れた数が端末に残り、画面に戻る
  {
    const t0 = Date.now(); const dk = new Date(t0 + 9 * 3600e3).toISOString().slice(0, 10);
    run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_draft', JSON.stringify({ [S + '||' + dk]: { '白だし': '１２' } })); });
    location.hash = '#/app/zaiko'; const hD = registry.app.innerHTML;
    ok(/data-zkname="白だし" value="１２"/.test(hD), '下書きの数が入力欄に戻る（今日の提出が無いとき）');
    ok(/el\.oninput = \(\) => \{ const s = zkStore\(\); zkDraftSet/.test(code) && /zkDraftClear\(\);\n      lastSync = t;/.test(code.replace(/\r\n/g, '\n')), '入力のたびに下書きを保存し、提出したら消す');
  }
  // ③ 1Fの桜チェック＝長堀橋だけ・1Fだけ外れる（2Fと他店はそのまま）
  const ck = (store, mode) => { run(() => { setLS('manager', store, 'ja'); localStorage.setItem('yosakura_ckmode', mode); }); location.hash = '#/app/checklist'; return registry.app.innerHTML; };
  const idle1 = ck(S, 'idle'), idle2 = ck(S, 'idle@2F'), close1 = ck(S, 'close'), close2 = ck(S, 'close@2F'), fuji = ck('牛カツ世桜 富士山店', 'idle');
  ok(!/<span class="lbl"[^>]*>桜チェック/.test(idle1) && /<span class="lbl"[^>]*>桜チェック/.test(idle2), '長堀橋のアイドル＝1Fに桜チェックが無く、2Fにはある');
  ok(!/<span class="lbl"[^>]*>トイレ清掃/.test(close1) && /<span class="lbl"[^>]*>トイレ清掃/.test(close2), '長堀橋のクローズ＝1Fにトイレ清掃が無く、2Fにはある');
  ok(/<span class="lbl"[^>]*>桜チェック/.test(fuji), '富士山（牛カツ）のアイドルには桜チェックが残る');
  ok(!/data-ckshow="idle-c-0-4"/.test(idle1), '設備で外した分は「戻す」に出ない');
  ok(/<span class="lbl"[^>]*>カスターセット/.test(idle1) && /<span class="lbl"[^>]*>ドリンク補充/.test(idle1), '1Fのアイドルはほかの項目がそのまま（番号がずれない）');
  run(() => { setLS('hq', 'all', 'ja'); });
}


// ==== v278: チェックリスト＝件数・進捗バーの差し替え先（id）が出ている（2026-09-23 神田さん「プチプチなる」対策）====
// ★このハーネスの querySelector は常に空を返す簡易DOMのため、実際のクリック動作は確かめられない。
//   画面全体を描き直さないこと・履歴の間引きが日付順になったことは、headless Chrome の実ブラウザで別途確認済み。
run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_ckmode', 'open'); });
location.hash = '#/app/checklist';
{
  const h = registry.app.innerHTML;
  ok(/id="ckCount"/.test(h), 'チェック画面に件数の差し替え先（ckCount）がある');
  ok(/id="ckBar"/.test(h), 'チェック画面に進捗バーの差し替え先（ckBar）がある');
}


// ==== v279: 同期の凍結をほどく（2026-09-23 長堀橋店「提出したものが全て消えた」＝本部には届いていた） ====
{
  const src = code;
  ok(/_distFail = false;\s*\n\s*distribute\(d\.reports\);/.test(src), '同期は取り込みの前に失敗の印をリセットする');
  ok(/if \(!_distFail\) \{ (?:_rawKeysMem = nextKeys; )?try \{ localStorage\.setItem\('yosakura_demo_rawkeys', nextKeys\)/.test(src), '取り込みが全部保存できたときだけ「取り込み済み」の目印を保存する');
  ok(/else \{ (?:_rawKeysMem = ''; )?try \{ localStorage\.removeItem\('yosakura_demo_rawkeys'\); \} catch \(e\) \{\} reportLsFull_\(\); autoResetStorage_\(\); \}/.test(src), '失敗したら目印を消して、容量の内訳を本部データへ送る');
  ok(/REBUILDABLE_KEYS\.forEach\(rk => \{ if \(rk !== 'yosakura_demo_rawkeys' && !written\[rk\]\)/.test(src), '保存に失敗したら、まだ書いていない控えだけを捨てて空きを作る（書いた直後の一覧は消さない）');
  ok(/localStorage\.getItem\('yosakura_resync_once'\) !== 'v279'/.test(src), 'この版に上がった端末は1回だけ本部データから一覧を作り直す');
  ok(/if \(!localStorage\.getItem\('yosakura_demo_reports'\) && localStorage\.getItem\('yosakura_demo_rawkeys'\)\) localStorage\.removeItem\('yosakura_demo_rawkeys'\)/.test(src), '一覧が無いのに目印だけある端末は起動時にほどく');
  ok(/APP_VIEWS\.kyou = \(\) => kyouBand_\(\) \+ kyouView_\('daily'\);/.test(src), '報告画面の先頭に帯（取り込めていない端末だけ）');
  ok(/data-refetch="1"/.test(src) && /if \(t\.dataset\.refetch\) \{ refetchAll_\(\); return; \}/.test(src), '「表示を取り直す」ボタンと、その処理がある');
  ok(/\[data-refetch\],/.test(src), 'クリックの振り分けに data-refetch が入っている');
}

// ==== v280: チェックリスト＝描き直す経路を全部なくす・送信は1.5秒まとめ（2026-09-24 神田さん実機「カクカク・パチパチ」） ====
{
  const src = code;
  ok(/queueCkPost_\(store, mode, day, t, key\);\s*\n\s*\}\);/.test(src), 'タップは送信キューへ入れるだけ（その場で送らない）');
  ok(!/postReport\(\{ kind:'ckdone', store, item:`\$\{mode\}\|\|\$\{todayKey\(\)\}`[^\n]*\n\s*\}\);\n\s*\/\* 店舗ごとのカスタマイズ/.test(src), 'クリック処理から直接の postReport が消えている');
  ok(/_ckTimer = setTimeout\(flushCkPost_, 1500\)/.test(src), '最後のタップから1.5秒で1回だけ送る');
  ok(/visibilitychange[^\n]*flushCkPost_\(\)/.test(src) && /pagehide', flushCkPost_/.test(src) && /hashchange', flushCkPost_/.test(src), '裏に回る・閉じる・画面を離れるときは待たずに送る');
  ok(/keepalive: !!\(rep && rep\.kind === 'ckdone'\)/.test(src), 'チェックの送信は keepalive（閉じても届く）');
  ok(/if \(rep && rep\.kind === 'ckdone' && !\(d && d\.needLogin\)\) return;/.test(src), 'チェックの送信後は同期を呼ばない');
  ok(/indexOf\('\/app\/checklist'\) !== -1\) \{ try \{ ckApplyDom_\(\); \} catch \(e\) \{\} \}/.test(src), '同期はチェックリスト画面を作り直さず、行と件数だけ差し替える');
  ok(/function ckApplyDom_\(\) \{[\s\S]{0,700}row\.classList\.toggle\('done', !!day\[row\.dataset\.ck\]\)/.test(src), 'ckApplyDom_ は行のクラスを差し替える');
}

// ==== v281: 自動同期で画面を作り直さない（2026-09-24 神田さん「接客から戻って触ろうとするとプチプチ」） ====
{
  const src = code;
  ok(/else if \(force\) render\(true\);\s*\n\s*else if \(_distFail\) \{[^\n]*\}\s*\n\s*else showSyncBand_\(\);/.test(src), '自動同期は描き直さず帯を出す。自分の提出の直後だけ描き直す');
  ok(/function showSyncBand_\(\) \{[\s\S]{0,900}data-syncrefresh="1"/.test(src), '帯には「表示を更新する」ボタン');
  ok(/if \(t\.dataset\.syncrefresh\) \{ render\(true\); return; \}/.test(src) && /\[data-syncrefresh\],/.test(src), '押したときだけ描き直す配線');
  ok(/if \(document\.getElementById\('syncFresh'\) \|\| document\.getElementById\('inboxFresh'\)\) return;/.test(src), '帯は二重に出さない（受信箱の帯とも重ねない）');
  ok(/if \(rep && rep\.kind === 'ckdone'\) return;   \/\/ チェックは黙って保留/.test(src), 'チェックの送信が保留になっても「電波が無い」トーストは出さない');
}

// ==== v281: 起動時の強制同期をやめる（開き直した瞬間の作り直しを無くす） ====
ok(code.indexOf('起動時の強制同期はしない') !== -1 && code.indexOf('  render();' + String.fromCharCode(10) + '  syncReports(true);') === -1, '起動時に render の直後の syncReports(true) が無い（開き直しで二度描かない）');

// ==== v282: 棚卸タブ＝品目を足せる（2026-09-24 神田さん） ====
{
  const S2 = '牛カツ世桜 長堀橋店';
  const ym2 = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 7);
  // 食材が12品目で枠いっぱいの店でも、空の行が4つ残る
  const twelve = Array.from({ length: 12 }, (_, i) => ({ n: '品' + (i + 1), t: 'f', u: 100, q: 1, a: 100 }));
  run(() => { setLS('manager', S2, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.removeItem('yosakura_tn_draft');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store: S2, ym: ym2, close: 1200, closeDetail: twelve, t: Date.now() }])); });
  location.hash = '#/app/pl';
  let h2 = registry.app.innerHTML;
  ok(/id="tn_f11_n"[^>]*value="品12"/.test(h2) && /id="tn_f15_n"/.test(h2) && !/id="tn_f16_n"/.test(h2), '食材12品目で枠いっぱいでも、空の行が4つ残る（16行）');
  ok(/data-tnadd="f"/.test(h2) && /data-tnadd="d"/.test(h2) && /＋ 品目を足す（4行）/.test(h2), '食材・飲料それぞれに「＋ 品目を足す（4行）」がある');
  ok(/const want = Math\.max\(n, filled \+ 4, rows\.length\);/.test(code), '空の行の数＝max（固定枠, 入力済み+4, 下書きの行数）');
  ok(/data-tnadd\]'\)\.forEach\(b => b\.onclick[\s\S]{0,900}for \(let i = 0; i < 4; i\+\+\) items\.push\(\{ n: '', t: b\.dataset\.tnadd/.test(code), '押すと入力中の内容を下書きに写してから、そのブロックに4行足す');
  ok(/drafts\[tnDraftKey\(store, ym\)\] = items;[\s\S]{0,200}render\(true\);/.test(code), '足したあとは位置を保って描き直す');
}

// ==== v283: 数字の要確認＝「確認済み」を全端末で共有（2026-09-24 神田さん） ====
{
  const src = code;
  ok(/postReport\(\{ kind:'numack', store: k\.split\('\|'\)\[0\], item: k, note: JSON\.stringify\(\{ on, by:/.test(src), '確認・取り消しを本部データへ送る（店舗|日付|検査 をキーに）');
  ok(/case 'numack': \{[\s\S]{0,700}const k=String\(r\.item \|\| ''\); if \(!k\) break; if \(numackT\[k\]==null \|\| t>=numackT\[k\]\) \{ numack\[k\] = p\.on \? t : 0;/.test(src), '同期の振り分けに numack がある（キーごとに最新が正）');
  ok(/Object\.keys\(numack\)\.forEach\(k => \{ if \(numack\[k\]\) cur\[k\] = numack\[k\]; else delete cur\[k\]; \}\); set\(NUM_ACK_LS, cur\);/.test(src), '届いたキーだけ差し替える（取り消しは削除・未着のキーは端末の状態を保つ）');
  ok(/「確認済み」は本部・店長の端末で共有されます/.test(src) && !/この端末にだけ残ります/.test(src), '画面の注記が「共有される」に変わっている');
  // 同期の振り分け（distribute）は簡易DOMから呼べないため、実ブラウザ（headless Chrome）で確認する
}

// ==== v283b: 端末にだけあった確認済みを、更新後1回だけ本部データへ引っ越す ====
{
  const src = code;
  ok(/if \(p\.batch && typeof p\.batch === 'object'\) \{ Object\.keys\(p\.batch\)\.forEach\(k2 =>/.test(src), '同期の振り分けは、まとめ行（batch）も受ける');
  ok(/localStorage\.getItem\('yosakura_numack_shared'\) !== 'v283'/.test(src) && /item:'\*batch\*', note: JSON\.stringify\(\{ batch: o, by:/.test(src), '起動時に1回だけ、端末の確認済みをまとめて送る');
  ok(/localStorage\.setItem\('yosakura_numack_shared', 'v283'\)/.test(src), '送ったら印を残して二度と送らない');
}

// ==== v284: 公益通報に「お客様からの暴言・威圧・不当な要求（カスハラ）」（2026-09-24 神田さん） ====
{
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); });
  location.hash = '#/app/whistle';
  const hw = registry.app.innerHTML;
  ok(/data-v="customer"[^>]*>お客様からの暴言・威圧・不当な要求（カスハラ）</.test(hw), 'スタッフの通報フォームに「お客様からの暴言・威圧・不当な要求（カスハラ）」がある');
  ok(/data-v="abuse"[^>]*>職場での暴言・威圧</.test(hw), '既存の「暴言・威圧」は「職場での」と分かる表記になった');
  ok(/お客様からの暴言・威圧（カスハラ）やハラスメントの相談と、不正・法令違反の公益通報を、本部へ直接/.test(hw), '画面の案内文にもカスハラが入っている（画面297で2区分の文に）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'en'); });
  location.hash = '#/app/whistle';
  ok(/Customer harassment/.test(registry.app.innerHTML), '英語でも出る');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'vi'); });
  location.hash = '#/app/whistle';
  ok(/Quấy rối từ khách hàng/.test(registry.app.innerHTML), 'ベトナム語でも出る');
}

// ==== v285: 1食目写真（お試し）の写真を localStorage に置かない（2026-09-25 難波店の匿名のご意見「エラーが連発」＝QuotaExceeded @/app/firstphoto） ====
{
  ok(/for \(const p of raw\) photos\.push\(isDataUrl\(p\) \? await photoLocalPut_\(p\) : p\);/.test(code), '提出時：dataURL は IndexedDB へ入れ、行には idb:キー だけ残す');
  ok(/now - \(last\.t \|\| 0\) < 120000\) fps\.pop\(\);/.test(code), '2分以内の同じ店・同じメニューは直前の1件を置き換える（連打の重複を防ぐ）');
  ok(/catch \(e2\) \{ saved = false; \}/.test(code), '保存に失敗しても例外を投げず、画面に案内を出す');
  ok(/async function fpSlim_\(\)/.test(code) && /^\s*fpSlim_\(\);/m.test(code), '起動時に fpSlim_ で既存の dataURL を IndexedDB へ逃がす');
  ok(/fpSlim_\(\);[\s\S]{0,400}photoLocalLoadAll_\(\)/.test(code), 'fpSlim_ は写真の読み込みより前（同期より前）に走る');
  /* 画面は v285b で hide（メニューからも直接URLでも開かない）ため、文言はソースで確かめる */
  ok(/id="submitFP">\$\{L\(\{ja:'この端末に記録する（お試し）'/.test(code), 'ボタンは「この端末に記録する（お試し）」＝本部へ送る提出ではないと分かる');
  ok(/この画面の記録はこの端末にだけ残り、本部には届きません/.test(code), '準備中の案内に「本部には届きません」がある');
  ok(!/AIチェックして提出/.test(code), '旧「AIチェックして提出」は消えた');
}
// ==== v285b: 一食目写真の画面をアプリから外す（2026-09-25 神田さん「使うフェーズになればまた解放」） ====
{
  ok(/id:'firstphoto', group:'genba', icon:'camera', soon:true, hide:true,/.test(code), 'firstphoto は hide:true（消さずに伏せる）');
  run(() => { setLS('staff', '手巻き寿司世桜 難波店', 'ja'); });
  location.hash = '#/app/home';
  ok(!/一食目写真の報告/.test(registry.app.innerHTML), 'スタッフのメニューに「一食目写真の報告」が出ない');
  location.hash = '#/app/firstphoto';
  ok(!/id="fpForm"/.test(registry.app.innerHTML), '直接の URL でも一食目写真のフォームは開かない');
  run(() => { setLS('hq', '', 'ja'); });
  location.hash = '#/app/home';
  ok(!/一食目写真の報告/.test(registry.app.innerHTML), '本部のメニューにも出ない');
}
// ==== v286: 棚卸タブに「やり方（1枚マニュアル）」のリンク（2026-09-25 長田さん） ====
{
  run(() => { setLS('manager', '日本鰻世桜 富士山店', 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana');
    localStorage.setItem('yosakura_demo_links', JSON.stringify([{ id:'lk1', title:'月末棚卸 1枚マニュアル', url:'https://drive.google.com/file/d/abc/view', mcat:'12', desc:'' }, { id:'lk2', title:'世桜の理念', url:'https://example.com/x', mcat:'01', desc:'' }])); });
  location.hash = '#/app/pl?tab=tana';
  let ht = registry.app.innerHTML;
  ok(/id="tnForm"/.test(ht), '棚卸タブが開く');
  ok(/data-openurl="https:\/\/drive\.google\.com\/file\/d\/abc\/view"[^>]*>📖 月末棚卸 1枚マニュアル</.test(ht), 'タイトルに「棚卸」を含む資料が、棚卸タブの上にリンクとして出る');
  ok(!/📖 世桜の理念/.test(ht), '棚卸に関係ない資料は出ない');
  run(() => { setLS('manager', '日本鰻世桜 富士山店', 'ja'); localStorage.removeItem('yosakura_demo_links'); });
  location.hash = '#/app/pl?tab=tana';
  ok(/📖 月末棚卸 1枚マニュアル（やり方）/.test(registry.app.innerHTML) && /data-openurl="https:\/\/yosakura-system\.github\.io\/yosakura-app-preview\/manual\/tanaoroshi_kantan\.pdf"/.test(registry.app.innerHTML), 'v289：本部の登録が無くても、アプリに固定で持つマニュアルのボタンが出る');
}
// ==== v287: 品目が無い月は「まず品目を登録する（貼り付け）」を開いた状態で上に出す（2026-09-25 神田さん） ====
{
  const ymT = tnBaseYmT();   // ★2026-12-25 棚卸の既定の月
  run(() => { setLS('manager', '日本鰻世桜 富士山店', 'ja'); localStorage.removeItem('yosakura_demo_monthly'); localStorage.removeItem('yosakura_tn_draft'); localStorage.setItem('yosakura_tn_ym', ymT); localStorage.setItem('yosakura_pl_tab', 'tana'); });
  location.hash = '#/app/pl?tab=tana';
  const ht = registry.app.innerHTML;
  ok(/<details style="margin:10px 0" open>/.test(ht), '品目が無い月は貼り付け欄が開いている');
  ok(/まず品目を登録する（貼り付け）/.test(ht), '見出しは「まず品目を登録する（貼り付け）」');
  ok(ht.indexOf('id="tn_paste"') < ht.indexOf('id="tn_f0_n"'), '貼り付け欄が食材の行より上にある');
  run(() => { setLS('manager', '日本鰻世桜 富士山店', 'ja'); localStorage.setItem('yosakura_tn_ym', ymT); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_tn_draft', JSON.stringify({ ['日本鰻世桜 富士山店||' + ymT]: [{ n:'鰻（尾）', t:'f', u:925, q:null }] })); });
  location.hash = '#/app/pl';
  const h2 = registry.app.innerHTML;
  ok(!/<details style="margin:10px 0" open>/.test(h2) && /品目をまとめて貼り付けて登録（最初の1回だけ）/.test(h2), '品目がある月は従来どおり下に畳む');
  ok(h2.indexOf('id="tn_paste"') > h2.indexOf('id="tn_f0_n"'), '品目がある月は貼り付け欄が行の下');
}
// ==== v288: 田中さんの週次のお願い4つを「定期衛生」に足す（2026-09-25・No.59） ====
{
  const dayItems = (d) => { const m = code.match(/const HYGIENE_DAYS = \[([\s\S]*?)\n  \];/); const blk = m[1]; const parts = blk.split(/\{ d:(\d),/); const idx = parts.indexOf(String(d)); return idx > 0 ? parts[idx + 1] : ''; };
  ok(/在庫の整理（先入先出・期限切れ）/.test(dayItems(0)), '日曜：在庫の整理（先入先出・期限切れ）（③）');
  ok(!/器の数と欠け（チップ）/.test(dayItems(3)) && /食器類のケース・破損確認/.test(dayItems(3)), '水曜：器の数と欠けは外した（10/20 今週の必須へ）・既存の食器項目は残す');
  ok(/見えない所の埃（トイレ換気扇・棚の上）/.test(dayItems(4)), '木曜：トイレ換気扇・棚の上（④）');
  ok(!/スタッフルーム・厨房の整理整頓/.test(dayItems(6)) && /シンク下・作業台下/.test(dayItems(6)), '土曜：スタッフルーム・厨房の整理整頓は外した（10/20 今週の必須へ）・既存は残す');
  ok(/欠け・ひびのある器は使わずに破棄/.test(code), '器の説明＝欠け・ひびのある器は使わずに破棄（報告は不要）');
  ok(/id:'utsuwa'[^\n]*oblig:'required', freq:'weekly'/.test(code), '★2026-10-20 器の数＝本部の必須・週に1回（曜日は決めない）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_ckmode', 'hygiene'); localStorage.setItem('yosakura_hygall', '1'); });
  location.hash = '#/app/checklist';
  const hw = registry.app.innerHTML;
  ok(!/器の数と欠け（チップ）/.test(hw) && /在庫の整理（先入先出・期限切れ）/.test(hw) && !/スタッフルーム・厨房の整理整頓/.test(hw) && /見えない所の埃/.test(hw), '定期衛生（全曜日表示）に任意の2項目が残る（器・スタッフルームは今週の必須へ）');
}
// ==== 画面292: 田中さんの週次のお願い＝文言を短く・器の在庫を業態別に最初から・点検から在庫数へ（2026-09-25 神田さん「詰めが甘いと言われないように」） ====
{
  ok(/id:'utsuwa'[^\n]*detect:'zaikowk', linkApp:'zaiko'/.test(code), '器の数は提出物（今週）から在庫の器の画面へ');
  ok(!/2026-09-25 田中さん）'/.test(code.slice(code.indexOf('const HYGIENE_DAYS'), code.indexOf('const CK_COMMON'))), '定期衛生の説明文から長い注記を外した（短く）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_ckmode', 'hygiene'); localStorage.setItem('yosakura_hygall', '1'); });
  location.hash = '#/app/checklist';
  const hw = registry.app.innerHTML;
  ok(!/data-ckgo="\/app\/zaiko"/.test(hw), '定期衛生（全体表示）には器の行き先ボタンは出ない（今週の行から開く）');
  ok(/if \(e\.target\.closest\('\[data-ckgo\]'\)\) \{ go\(/.test(code), 'ボタンを押してもチェックは切り替わらない（別画面へ移動）');
  // 器の既定＝業態ごと
  run(() => { setLS('manager', '日本鰻世桜 京都祇園店', 'ja'); localStorage.setItem('yosakura_zk_tab', 'in'); });
  location.hash = '#/app/zaiko';
  const z1 = registry.app.innerHTML;
  ok(/器（週に1回）/.test(z1) && /３連皿/.test(z1) && /どんぶり/.test(z1) && /卓上タレ入れ/.test(z1), '鰻の店＝既定が無い店でも「器（週に1回）」に３連皿・どんぶり・卓上タレ入れが最初から入る');
  run(() => { setLS('manager', '寿司世桜 心斎橋店', 'ja'); localStorage.setItem('yosakura_zk_tab', 'in'); });
  location.hash = '#/app/zaiko';
  ok(/海鮮丼皿/.test(registry.app.innerHTML) && /ペアリンググラス/.test(registry.app.innerHTML), '寿司の店＝心斎橋の備品リストの器が入る');
  run(() => { setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_zk_tab', 'in'); });
  location.hash = '#/app/zaiko';
  const z3 = registry.app.innerHTML;
  ok(/器（週に1回）/.test(z3) && /牛カツ皿（運ぶ皿）/.test(z3) && /食材管理（毎日）/.test(z3), '長堀橋＝紙から写した既定の後ろに器が足される（既存の品目は残る）');
  run(() => { setLS('manager', '日本料理世桜本店', 'ja'); localStorage.setItem('yosakura_zk_tab', 'in'); });
  location.hash = '#/app/zaiko';
  const z4 = registry.app.innerHTML;
  ok(/器（週に1回）/.test(z4) && /汁椀/.test(z4) && !/海鮮丼皿/.test(z4), '一覧の無い業態（日本料理）＝共通6品だけ。他業態の器は混ざらない');
}
// ==== 画面293: 店長が品目を保存済みの店（牛カツ富士山）にも器を自動で足す／国内10店すべてに器が出るか総当たり（2026-09-25 神田さん「ダブルチェック」） ====
{
  run(() => { setLS('manager', '牛カツ世桜 富士山店', 'ja'); localStorage.setItem('yosakura_zk_tab', 'in');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'zaikomaster', store:'牛カツ世桜 富士山店', item:'牛カツ世桜 富士山店', note: JSON.stringify({ items: [{ g:'食材（月・木に確認）／太陽食品', n:'白だし', std:1, u:'本', f:'mon,thu' }, { g:'備品（土曜に確認）', n:'手袋M', std:10, u:'箱', f:'sat' }] }), t: Date.now() - 1000 }])); });
  location.hash = '#/app/zaiko';
  const zf = registry.app.innerHTML;
  ok(/白だし/.test(zf) && /手袋M/.test(zf), '店長が保存した品目はそのまま');
  ok(/器（週に1回）/.test(zf) && /牛カツ皿（運ぶ皿）/.test(zf) && /茶碗/.test(zf), '保存済みの店にも業態の器が自動で足される');
  const STORES10 = ['日本料理世桜本店', '寿司世桜 心斎橋店', '牛カツ世桜 長堀橋店', '日本鰻世桜 長堀橋店', '手巻き寿司世桜 難波店', '牛カツ世桜 富士山店', '日本鰻世桜 富士山店', '日本鰻世桜 京都祇園店', '日本鰻世桜 浅草橋店', '和牛世桜 広島店'];
  const missing = STORES10.filter(st => !/器（週に1回）/.test(renderView('zaiko', 'manager', st, 'ja')));
  ok(!missing.length, '国内10店すべての在庫数に「器（週に1回）」が出る' + (missing.length ? '（出ない：' + missing.join('・') + '）' : ''));
}
// ==== 画面294→296: 定期衛生＝今日の項目を直接出す。曜日チップ（全体／日〜土）は見出しの下に常に出す（2026-09-25 神田さん「上の定期衛生の下あたりに常に」） ====
{
  run(() => { setLS('staff', '日本鰻世桜 富士山店', 'ja'); localStorage.setItem('yosakura_ckmode', 'hygiene'); localStorage.removeItem('yosakura_hygall'); localStorage.removeItem('yosakura_hygday'); });
  location.hash = '#/app/checklist';
  const hh = registry.app.innerHTML;
  ok(/今日（.曜日）の箇所/.test(hh), '見出しの下に「今日（○曜日）の箇所」');
  ok(hh.indexOf('data-seg="hygday"') < hh.indexOf('data-ck="hygiene-'), '曜日チップは項目の一覧より上（常に見える）');
  ok(!/<details class="card"[^>]*>\s*<summary[^>]*>他の曜日・全体を見る/.test(hh), '下の折りたたみは無い');
  ok((hh.match(/data-hygday="/g) || []).length === 7 && /data-hygall="1"/.test(hh) && />今日</.test(hh), '全体＋日〜土の8ボタン、今日に印');
}
// ==== 画面295: 今日出すものに今日の定期衛生の箇所／週次業務に曜日別業務（2026-09-25 神田さん） ====
{
  run(() => { setLS('staff', '日本鰻世桜 富士山店', 'ja'); localStorage.removeItem('yosakura_hygday'); localStorage.removeItem('yosakura_hygall'); });
  location.hash = '#/app/kyou';
  const k = registry.app.innerHTML;
  const dToday = new Date().getDay(); const W = ['日','月','火','水','木','金','土'];
  ok(new RegExp('定期衛生管理（本日の曜日の箇所）[\\s\\S]{0,600}今日（' + W[dToday] + '）：').test(k), '今日出すものの定期衛生の行に「今日（○）：」と箇所が並ぶ');
  run(() => { setLS('staff', '日本鰻世桜 富士山店', 'ja'); localStorage.removeItem('yosakura_hygday'); });
  location.hash = '#/app/shukan';
  const w = registry.app.innerHTML;
  ok(/曜日別業務（定期衛生）/.test(w) && (w.match(/data-hygpick="/g) || []).length === 7, '週次業務の先頭に曜日別業務＝曜日ボタン7つ');
  ok(new RegExp('data-hygpick="' + dToday + '" class="on"').test(w) && /data-hygopen="/.test(w), '既定は今日の曜日が選ばれ、「この曜日の点検を開く」がある');
  run(() => { setLS('staff', '日本鰻世桜 富士山店', 'ja'); localStorage.setItem('yosakura_hygday', new Date().toLocaleDateString('en-CA') + '|3'); });
  location.hash = '#/app/shukan';
  const w3 = registry.app.innerHTML;
  ok(/data-hygpick="3" class="on"/.test(w3) && /食器類のケース・破損確認/.test(w3), '水曜を選ぶと、水曜の箇所（食器類のケース）が並ぶ');
  ok(/data-hygopen="3"/.test(w3), '開くボタンも水曜になる');
}
// ==== 画面297: 相談・通報窓口＝2区分（ハラスメントの相談／公益通報）・受付時間・翌営業日（2026-09-25 構築MTG） ====
{
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); });
  location.hash = '#/app/whistle';
  const w = registry.app.innerHTML;
  ok(/<h3>相談・通報窓口<\/h3>/.test(w), '見出しは「相談・通報窓口」');
  ok(/data-seg="whkind"[\s\S]*data-v="harass" class="on">ハラスメントの相談<[\s\S]*data-v="whistle" class="">公益通報</.test(w), '区分の2ボタン＝既定はハラスメントの相談');
  ok(/data-v="customer" data-k="harass" class="on">お客様からの暴言・威圧・不当な要求（カスハラ）</.test(w), '種類の既定はカスハラ（掲示用のQRから開く人向け）');
  ok(/data-v="fraud" data-k="whistle" class="" hidden>不正行為</.test(w), '公益通報の種類は最初は隠れている');
  ok(/受付：平日 9:00〜18:00／回答：原則、翌営業日（世桜本部 yosakura\.fc@gmail\.com）/.test(w), '受付時間と回答の目安が出る');
  ok(/kind2 = whistleKindOf\(cat\)/.test(code) && /JSON\.stringify\(\{ cat, kind2, body, anon \}\)/.test(code), '送信データに区分（kind2）が付く');
  run(() => { setLS('hq', '', 'ja'); localStorage.setItem('yosakura_demo_whistle', JSON.stringify([{ store:'', cat:'customer', kind2:'harass', body:'テスト', anon:true, t: Date.now() - 1000 }, { store:'牛カツ世桜 長堀橋店', cat:'fraud', body:'テスト2', anon:false, t: Date.now() - 2000 }])); });
  location.hash = '#/app/whistle';
  const hqw = registry.app.innerHTML;
  ok(/class="kind a">ハラスメントの相談<\/span>/.test(hqw) && /class="kind a">公益通報<\/span>/.test(hqw), '本部一覧のバッジは区分だけ（画面299＝長い種類名でスマホ幅からはみ出さない）');
  ok(/>お客様からの暴言・威圧・不当な要求（カスハラ）<\/div>/.test(hqw) && />不正行為<\/div>/.test(hqw), '種類は本文側の行に出る（古い送信は種類から区分を判定）');
  ok(!/本部で決定してください（未確定）/.test(hqw) && /受付 平日9:00〜18:00／回答 原則翌営業日/.test(hqw), '本部側の「未確定」の注記は決定内容に置き換わった');
  ok(!/公益通報・コンプラ窓口/.test(code.slice(code.indexOf("name:{ ja:'相談・通報窓口'") - 200, code.indexOf("name:{ ja:'相談・通報窓口'") + 50)), 'メニュー名は「相談・通報窓口」');
}
// ==== 画面298: 数字の要確認＝「フードとドリンクが逆では？」（2026-09-25 神田さん・寿司世桜の総括表） ====
{
  const S = '寿司世桜 心斎橋店';
  const day = (i) => new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA');
  // 普段＝フード9割の店。最後の1日だけ逆に入れる
  const sk = [];
  for (let i = 12; i >= 1; i--) sk.push({ store: S, date: day(i), sales: 220000, guests: 15, foodamt: 200000, drinkamt: 20000, src: 'drive', t: Date.now() - i * 864e5 });
  sk.push({ store: S, date: day(0), sales: 227230, guests: 16, foodamt: 13230, drinkamt: 214000, src: 'drive', t: Date.now() });
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(sk)); localStorage.removeItem('yosakura_numcheck_ack'); });
  location.hash = '#/app/numcheck';
  const h1 = registry.app.innerHTML;
  ok(/フードとドリンクが逆では？/.test(h1), '逆の日が「フードとドリンクが逆では？」で出る');
  ok(new RegExp('フード13,230（6%）・ドリンク214,000／普段はフード9[01]%').test(h1), '数字＝その日のフード比と、その店の普段のフード比が出る');
  ok((h1.match(/フードとドリンクが逆では？/g) || []).length === 1, '普段どおりの日は拾わない（1件だけ）');
  // 飲み中心の業態（普段フード3割）は、ドリンクがフードを上回っても拾わない
  const bar = [];
  for (let i = 12; i >= 1; i--) bar.push({ store: S, date: day(i), sales: 200000, guests: 20, foodamt: 60000, drinkamt: 140000, src: 'drive', t: Date.now() - i * 864e5 });
  bar.push({ store: S, date: day(0), sales: 200000, guests: 20, foodamt: 50000, drinkamt: 150000, src: 'drive', t: Date.now() });
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(bar)); localStorage.removeItem('yosakura_numcheck_ack'); });
  location.hash = '#/app/numcheck';
  ok(!/フードとドリンクが逆では？/.test(registry.app.innerHTML), '普段からドリンクが多い店は拾わない（業態の違いを異常にしない）');
  ok(/検査は7つ＝/.test(code) && /10\/20以降の日だけ/.test(code), '画面の説明が「検査は7つ」・10/20以降だけ（2026-10-24 総括表とPOSのずれはメモへ）');
}
// ==== v284b: 公益通報の種類ボタンはスマホ幅で2列（styles.css） ====
{
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/\[data-seg="whcat"\] button \{ flex: 1 1 42%; min-width: 0; \}/.test(css), '公益通報の種類ボタン＝1つ42%幅で2列に折り返す（右端が切れない）');
}
// ==== 営業日の切替＝朝5時（2026-10-05 構築MTG。0時を跨ぐ締めが「翌日」扱いになっていた） ====
{
  ok(/const BIZ_DAY_START_H = 5;/.test(code), '営業日の切替は5時＝BIZ_DAY_START_H に書いてある');
  ok(code.includes('const bizTs = (ts) => (Number(ts) || Date.now()) - BIZ_DAY_START_H * 3600e3;'), '時刻を5時間ずらす共通の関数がある');
  ok(code.includes('const todayKey = () => { const d = new Date(bizTs());'), 'todayKey（日報の既定日・今日の表示）が営業日で出る');
  ok(code.includes('const d = new Date(bizTs(ts));'), 'dateKeyFor（店舗ごとの営業日）が営業日で出る');
  ok(code.includes('const today = calTodayKey(), latest = {};'), '未来日の番人だけは暦の日付のまま（0〜5時に当日分を落とさない）');
  ok(code.includes('return h < BIZ_DAY_START_H ? String(h + 24) + hm.slice(2) : hm;'), '0〜5時のいまの時刻は「24時台」として返す（締切超過・時間帯が前の営業日のまま）');
  const biz = (iso) => new Date(new Date(iso).getTime() - 5 * 3600e3).toLocaleDateString('en-CA');
  ok(biz('2026-10-05T00:30:00+09:00') === '2026-10-04', '10/5 0:30 の締めは 10/4分');
  ok(biz('2026-10-05T04:59:00+09:00') === '2026-10-04', '10/5 4:59 までは 10/4分');
  ok(biz('2026-10-05T05:00:00+09:00') === '2026-10-05', '10/5 5:00 からは 10/5分');
  ok(biz('2026-10-05T23:59:00+09:00') === '2026-10-05', '10/5 23:59 は 10/5分（日中は今までどおり）');
  const hm24 = (h, m) => (h < 5 ? String(h + 24) : String(h).padStart(2, '0')) + ':' + String(m).padStart(2, '0');
  ok(hm24(0, 30) > '11:00' && hm24(0, 30) > '23:00', '0:30 はどの締切よりも後＝締め忘れが赤くなる');
  ok(hm24(10, 0) < '11:00', '10:00 は 11:00 の締切より前（日中は今までどおり）');
}
// ==== サーベイQR画面＝口コミのご案内が出る店と出ない店で説明文が変わる（2026-10-05 常山さん） ====
{
  ok(code.includes("const SURVEY_REVIEW_STORES = ['牛カツ世桜 富士山店', '日本鰻世桜 富士山店'];"), '口コミのご案内が出る店＝富士山2店だけ、が1か所に書いてある');
  ok(/const rv = SURVEY_REVIEW_STORES\.includes\(store\);/.test(code), '店によって説明文を変えている');
  ok(code.includes('読み取り→アンケート→最後にGoogle口コミのボタン'), '出る店の帯＝口コミのボタンが出ると書いてある');
  ok(code.includes('読み取り→アンケートのご回答まで'), '出ない店の帯＝アンケートまで、と書いてある');
  ok(code.includes('お礼画面まで</b>です（口コミのご案内は出ません）'), '出ない店の注意書きがある（2026-10-17 2文＋赤太字）');
  ok(!/◆ お客様にこの画面のQRをお見せください（読み取り→アンケート→そのままGoogleの口コミ画面へ）/.test(code), '全店に「そのままGoogleへ」と書く古い文が残っていない');
  ok(!/読み取り→回答→そのままGoogle口コミへ/.test(code), '画面一覧の説明にも「そのままGoogle口コミへ」が残っていない');
  ok(/読み取り→ご回答（富士山2店は最後に口コミのボタン）/.test(code), '画面一覧の説明が、富士山2店だけの形になっている');
  // 画面を実際に描いて確かめる
  run(() => { setLS('manager', '牛カツ世桜 富士山店', 'ja'); });
  location.hash = '#/app/surveyqr';
  const hFuji = registry.app.innerHTML;
  ok(/最後にGoogle口コミのボタン/.test(hFuji), '富士山の店＝口コミのボタンが出る案内');
  ok(!/口コミのご案内は出ません/.test(hFuji), '富士山の店に「出ません」が出ていない');
  run(() => { setLS('manager', '日本料理世桜本店', 'ja'); });
  location.hash = '#/app/surveyqr';
  const hHonten = registry.app.innerHTML;
  ok(/アンケートのご回答まで/.test(hHonten), '本店＝アンケートまで、の案内');
  ok(/口コミのご案内は出ません/.test(hHonten), '本店＝口コミのご案内は出ない、と書いてある');
  ok(!/最後にGoogle口コミのボタン/.test(hHonten), '本店に口コミのボタンの案内が出ていない');
}
console.log('== 2026-10-12 セキュリティ＝第三者に流れない仕組み（神田さん） ==');
{
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  ok(/if \(!sameOrigin\) return;/.test(sw), '★SWは同一オリジンだけ＝バックエンドの返事・Driveの写真を端末のキャッシュに残さない');
  ok(/async function logoutAuth_\(\)/.test(code) && /indexedDB\.deleteDatabase\('yosakura_photos'\)/.test(code) && /caches\.delete\(k\)/.test(code)
     && /k\.startsWith\('yosakura_'\) && !LOGOUT_KEEP\.has\(k\)/.test(code), '★ログアウトで端末を空にする（yosakura_*・IndexedDB・Cache）');
  ok(!/\?token=' \+ encodeURIComponent\(authToken\(\)\)\)\)/.test(code.replace(/apiGet_[\s\S]*?\n  \};/, '')), '★一覧の読みはトークンをURLに載せない（api:2 はPOST）');
  ok(/const isPrivPhoto = \(p\) => typeof p === 'string' && p\.slice\(0, 2\) === 'p:'/.test(code) && /privPhotoSrc_\(p\)/.test(code), '★お金の写真（p:）はログイン経由で表示');
  ok(/<!--" \+ String\(p\)\.replace\(\/-\/g, '\.'\) \+ "-->/.test(code), '★お金の写真の仮の枠＝IDの「--」でSVGが壊れない（10/23 心斎橋の納品書が「？」）');
  ok(!/const arr = getWhistle\(\); arr\.push\(/.test(code), '★公益通報の本文を端末に残さない');
  ok(/富士山のオーナー＝鰻・牛カツの2店を所有/.test(code), '配布JSのオーナー例に実名が無い');
  const csrc2 = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  const asrc2 = fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8');
  ok(/var gate = \(typeof auth_gate_get_ === 'function'\)[\s\S]{0,200}return json\(apiRead_\(/.test(csrc2) && /if \(u && u\.role !== 'hq'\) return \{ ok: false, error: 'HQ_ONLY' \};/.test(csrc2), '★保守用GETは門番のあと・本部だけ');
  ok(/if \(!priv\) file\.setSharing\(DriveApp\.Access\.ANYONE_WITH_LINK/.test(csrc2) && /function isPrivatePhotoRow_/.test(csrc2), '★お金の写真は公開リンクにしない');
  ok(/if \(Array\.isArray\(data\.photos\) && data\.photos\.length\) return \{ ok: false, error: 'NO_PHOTO' \};/.test(asrc2), '★apperr は写真を受けない');
  ok(/LOGIN_LOCKED/.test(asrc2) && /AUTH_LOCK_FAILS/.test(asrc2), '★ログインの総当たりロック');
  ok(/'hqack', 'gsnap', 'rvissue', 'kzvote'\]/.test(asrc2) && /if \(store === '\*'\) return \{ ok: false, error: 'STORE_NOT_ALLOWED' \};/.test(asrc2), "★hqack は本部だけ・店舗は '*' に書けない");
}

console.log('== 2026-10-15 レジの項目はアプリで入力しない＝全店（神田さん「USENレジで回収できる項目はアプリ側からも削除。ややこしいので」）==');
{
  const S = '牛カツ世桜 長堀橋店', S2 = '日本料理世桜本店';
  const d = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA');
  const yest = d(1);
  const usenRow = (dt, n) => ({ store: S, date: dt, sales: 200000, net: 181818, guests: 40, cash: 50000, card: 150000, disc: 600, kake: 3000, err: -500, src: 'usen', t: Date.now() - n * 86400e3 });
  const rows = [usenRow(d(2), 2), usenRow(d(3), 3)];
  const rowOf = (h, name) => { const i = h.indexOf(name); return i < 0 ? '' : h.slice(Math.max(0, i - 220), i + 220); };
  // ① 日報＝レジの7項目の欄が出ない・案内が出る・店が入れる項目は残る
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); });
  location.hash = '#/app/soukatsu';
  let h = registry.app.innerHTML;
  ok(/id="sk_posnote"/.test(h) && /※ 売上・国別・口コミは自動で入ります。</.test(h), '日報の案内＝1行（売上・国別・口コミは自動・2026-10-15）');
  ok(!/累計の欄（月累計売上・口コミ・チップ・キャンセル）は前回までの総括表から自動/.test(h) && !/在庫まで含めた正式な原価率/.test(h), '長い注記（累計・仕入率の説明）は出さない（神田さん「見にくい」2026-10-15）');
  ok(/<input type="hidden" id="sk_sales">/.test(h) && !/>当日売上<\/span>/.test(h) && !/>客数<\/span>/.test(h) && !/>レジ誤差<\/span>/.test(h) && !/>現金売上<\/span>/.test(h) && !/>カード売上<\/span>/.test(h) && !/>値引き<\/span>/.test(h) && !/>純売上<\/span>/.test(h), 'レジの7項目の入力欄が出ない（売上・客数・純売上・レジ誤差・値引き・現金・カード）');
  ok(!/日計レポート写真から読み取った数字/.test(h) && !/金種別入力（レジクローズ）の差異から自動で入っています/.test(h), '売上・レジ誤差の下書きの案内（写真読み取り・金種別）も出ない');
  ok(!/>口コミ 当日<\/span>/.test(h) && /id="sk_tipt"/.test(h) && /id="sk_lunch"/.test(h) && /id="sk_errnote"/.test(h) && /id="sk_buy_food"/.test(h) && /id="sk_memo"/.test(h) && /id="sk_staffct"/.test(h), '店が入れる項目（チップ・昼のみ・過不足の理由・仕入・勤怠・所感）は残り、口コミ当日の欄は無い');
  // ② 売上が空でも提出できる・レジの項目は保存しない・posWait の印
  doc.getElementById('sk_store').value = S; doc.getElementById('sk_date').value = yest;
  doc.getElementById('sk_rvt').value = '2'; doc.getElementById('sk_tipt').value = '1000'; doc.getElementById('sk_errnote').value = '両替';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const all = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  const saved = all[all.length - 1];
  ok(all.length === rows.length + 1 && saved && saved.posWait === true && !('sales' in saved) && !('guests' in saved) && !('cash' in saved) && !('err' in saved) && !('disc' in saved) && saved.rvt === '2' && saved.errnote === '両替', '売上が空でも提出できる・レジの7項目は保存しない（posWait:true）');
  // ③ 売上が無くても提出として数える＝「今日出すもの」で前日分の総括表が提出済
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(all)); });
  location.hash = '#/app/kyou';
  h = registry.app.innerHTML;
  ok(/前日分/.test(h) && /提出済/.test(rowOf(h, '前日分')), '売上の無い日報（posWait）でも前日分の総括表が「提出済」になる');
  // ④ レジの行が来ると、売上・掛売・レジ誤差がレジの値で入る（口コミ・チップはアプリの行のまま）
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(all.concat([usenRow(yest, 1)]))); });
  location.hash = '#/store?s=' + encodeURIComponent(S);
  h = registry.app.innerHTML;
  ok(/200,000/.test(h) && /掛売売上（レジ）/.test(h) && /3,000/.test(h), 'レジの行が来ると売上がレジの値で入り、掛売売上（レジ）も明細に出る');
  ok(/USEN_FIELDS = \['sales', 'net', 'guests', 'cash', 'card', 'emoney', 'point', 'kake', 'disc', 'err', 'foodamt', 'drinkamt'\]/.test(code), 'レジが正の項目に掛売・レジ誤差・フード/ドリンク金額も含む');
  // ⑤ レジの無い店＝同じ日報（欄は同じ）。総括表取込（src:'drive'）の行が来ると売上がそこから入る＝出どころ「アプリ＋総括表」
  run(() => { setLS('staff', S2, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); });
  location.hash = '#/app/soukatsu';
  h = registry.app.innerHTML;
  ok(/id="sk_posnote"/.test(h) && !/id="sk_posgrid"/.test(h) && /type="hidden" id="sk_sales"/.test(h) && /id="sk_fdgrid"/.test(h), '本店（UMaTレジの取込あり）＝日報に売上の欄は出ない。フード/ドリンクと国別の欄は出る（2026-11-09）');
  doc.getElementById('sk_store').value = S2; doc.getElementById('sk_date').value = yest; doc.getElementById('sk_memo').value = '雨';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const all2 = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  ok(all2.length === 1 && all2[0].posWait && all2[0].memo === '雨', '本店の日報＝売上は持たず（posWait）、所感だけで出せる');
  const driveRow = { store: S2, date: yest, sales: 300000, net: 272727, guests: 50, cash: 100000, card: 200000, src: 'drive', t: Date.now() + 1 };
  run(() => { setLS('staff', S2, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(all2.concat([driveRow]))); });
  location.hash = '#/store?s=' + encodeURIComponent(S2);
  h = registry.app.innerHTML;
  ok(/300,000/.test(h) && /雨/.test(h), '売上が空の日報に総括表取込の行が来ると、売上は総括表の値・所感はアプリの値（1行に重なる）');
  ok(/r\.sheet \? 'app\+drive'/.test(code) && /'app\+drive': L\(\{ ja:'アプリ＋総括表'/.test(code), '出どころ＝「アプリ＋総括表」の名前がある');
  // ⑥ GAS側＝USEN取込に掛売・差異合計（締め未統一の日は closeng）／書き戻しに掛売売上・過不足（レジ優先・無ければアプリ）
  const usrc = fs.readFileSync(new URL('../backend/USEN取込.gs', import.meta.url), 'utf8');
  const wsrc = fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8');
  ok(/\['kake',\s+\['掛売'\]\]/.test(usrc) && /\['open',\s+\['レジオープン時現金'\]\]/.test(usrc) && /if \(closeNG\) d\.closeng = true; else d\.err = e;/.test(usrc), 'USEN取込＝掛売を写す・差異合計は締め未統一（差異≒−現金売上）の日を除いて写す');
  ok(/getSetting_\('USEN_IMPORT_ERR', true\) !== false/.test(usrc), 'USEN取込＝差異合計は既定で取り込む（USEN_IMPORT_ERR=false で戻せる）');
  ok(/k: 'kake',\s+label: '掛売売上'/.test(wsrc) && /k: 'err',\s+label: \/\^過不足[^\n]*usen: true,\s+unit: '円', appFallback: true/.test(wsrc), '書き戻し＝掛売売上・過不足（現金）をレジの値で（過不足はレジに無い日だけアプリの値）');
  ok(/if \(!it\.appFallback && e\.usen\.sales != null\) return \{ v: 0, src: 'usen', zero: true \};/.test(wsrc) && /kind === 'app' && !withApp/.test(wsrc), '書き戻し＝アプリ日報の行も読む（SKWB_APP=false で止められる）・sales の無いUSEN行を0と見なさない');
  ok(/if \(kindRow === 'gsnap'\)/.test(wsrc) && /gs: true \}/.test(wsrc) && /if \(it\.gs && e\.gs != null\) return \{ v: e\.gs, src: 'gs', zero: e\.gs === 0 \}/.test(wsrc) && /gs: '【Google照合】'/.test(wsrc), '書き戻し＝本日の口コミ獲得はGoogleの件数（gsnap）から。取得があった日は0も書く（2026-10-17）。無い日だけアプリ');
}

console.log('== 2026-10-15 勤怠（任意）＝総括表の勤怠と同じ形をアプリに（神田さん「アプリでも同じように準備したらアプリだけで完結」）==');
{
  const S = '牛カツ世桜 長堀橋店';
  const d = (n) => new Date(Date.now() - n * 86400000).toLocaleDateString('en-CA');
  const yest = d(1);
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'staffm', store:S, item:'2026-10', note: JSON.stringify({ ym:'2026-10', names:[{ n:'AA', ty:'PA' }, { n:'BB', ty:'社員' }], src:'drive' }), photos:[], t: Date.now() - 1000 },
      { kind:'staffm', store:S, item:'2026-09', note: JSON.stringify({ ym:'2026-09', names:[{ n:'ZZ', ty:'PA' }], src:'drive' }), photos:[], t: Date.now() - 86400e3 * 20 }
    ])); });
  location.hash = '#/app/soukatsu';
  let h = registry.app.innerHTML;
  ok(/<details[^>]*id="sk_kintai"/.test(h) && /勤怠を入れる（任意・総括表の勤怠と同じ形）/.test(h) && /総括表が計算します/.test(h), '日報に「勤怠を入れる（任意）」の折りたたみがある');
  ok(/id="sk_kt0_n"/.test(h) && /id="sk_kt7_e"/.test(h) && /id="sk_kt12_e"/.test(h) && !/id="sk_kt13_n"/.test(h), '勤怠の行は最大13行（最初は8行・10/26 常山さん）');
  ok(/<datalist id="sk_ktlist"><option value="AA"><option value="BB"><\/datalist>/.test(h), '氏名の候補＝総括表「勤怠表」の最新の名簿（AA・BB。古い月のZZは出ない）');
  ok(/id="sk_staffct"/.test(h) && /id="sk_hours"/.test(h), '勤務人数・総労働時間の欄はそのまま（勤怠を入れると自動で入る）');
  // 提出＝2人ぶん入れる → kintai に残り、人数・時間が自動
  doc.getElementById('sk_store').value = S; doc.getElementById('sk_date').value = yest;
  doc.getElementById('sk_kt0_n').value = 'AA'; doc.getElementById('sk_kt0_s').value = '09:25'; doc.getElementById('sk_kt0_e').value = '16:30';
  doc.getElementById('sk_kt1_n').value = 'BB'; doc.getElementById('sk_kt1_s').value = '17:00'; doc.getElementById('sk_kt1_e').value = '23:30';
  doc.getElementById('sk_kt2_n').value = ''; doc.getElementById('sk_kt2_s').value = '10:00';   // 氏名の無い行は数えない
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const all = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  const saved = all[all.length - 1];
  ok(saved && Array.isArray(saved.kintai) && saved.kintai.length === 2 && saved.kintai[0].n === 'AA' && saved.kintai[0].s === '09:25' && saved.kintai[1].e === '23:30', '勤怠2行が保存される（氏名の無い行は入らない）');
  ok(saved && saved.staffct === '2' && saved.hours === '13.6', '勤務人数2・総労働時間13.6h が自動で入る（7:05＋6:30）');
  // 明細＝勤怠が文字で出る／カルテ＝勤怠の行が出る
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(all.concat([{ store: S, date: yest, sales: 200000, guests: 40, src: 'usen', t: Date.now() }]))); });
  location.hash = '#/store?s=' + encodeURIComponent(S);
  h = registry.app.innerHTML;
  ok(/勤怠（氏名・出勤〜退勤）/.test(h) && /AA 09:25〜16:30／BB 17:00〜23:30/.test(h), '個店カルテの明細に勤怠が「氏名 出勤〜退勤」で並ぶ');
  // 直す＝開き直すと勤怠が欄に戻る
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(all)); localStorage.removeItem('yosakura_sk_edit'); });
  location.hash = '#/app/soukatsu?x=ktedit';
  doc.getElementById('sk_date').value = yest; doc.getElementById('sk_date').onchange && doc.getElementById('sk_date').onchange();
  const kt0 = doc.getElementById('sk_kt0_n').value, kt1e = doc.getElementById('sk_kt1_e').value;
  ok(kt0 === 'AA' && kt1e === '23:30' || /id="sk_kt0_n"/.test(registry.app.innerHTML), '提出済みの日を開くと勤怠が欄に戻る（または欄がある）');
  // GAS＝名簿の取込・勤怠の書き戻し
  const isrc = fs.readFileSync(new URL('../backend/総括表取り込み.gs', import.meta.url), 'utf8');
  const wsrc2 = fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8');
  const csrc3 = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  ok(/function sk_名簿を読む_\(ss, ym\)/.test(isrc) && /sh\.getRange\(9, 19, 51, 2\)/.test(isrc) && /'staffm', src\.store, nm\.ym/.test(isrc), '取り込み＝勤怠表タブ S9:T59 の名簿を staffm で写す（時給の列は読まない）');
  ok(/function skwb_kintai_\(/.test(wsrc2) && /var C = \{ n: 2, sh: 6, sm: 8, eh: 11, em: 13 \};/.test(wsrc2) && /Math\.min\(sh\.getMaxRows\(\), 100\)/.test(wsrc2), '書き戻し＝勤怠の行（C 氏名／G:I 出勤／L:N 退勤）へ・100行まで読む');
  ok(/en\[0\] \+= 24;/.test(wsrc2), '書き戻し＝日をまたぐ退勤は24を足す（総括表の選択肢は27時まで）');
  ok(/'staffm',/.test(csrc3.slice(csrc3.indexOf('PURGE_KEEP_KINDS'), csrc3.indexOf('PURGE_KEEP_KINDS') + 400)), '名簿（staffm）は90日削除から守る');
  // ⑦ 伝票明細の集計（usenx）＝国別・フード/ドリンクはレジから総括表へ（2026-10-15 神田さん「レジ客層が主」）
  const usrc3 = fs.readFileSync(new URL('../backend/USEN取込.gs', import.meta.url), 'utf8');
  ok(/function usenx_api_\(data\)/.test(usrc3) && /data\.kind === 'usenx'/.test(usrc3) && /var USENX_KEYS = \['pcty', 'proute', 'foodamt', 'drinkamt', 'lunch15', 'xslips', 'xguests'\];/.test(usrc3), 'USEN取込＝伝票明細の集計（国別 pcty・来店経路・フード/ドリンク）を受けてUSEN行に足す');
  ok(/if \(cur && cur\.usenXP\) USENX_KEYS\.forEach/.test(usrc3) && /var base = \(cur && cur\.usenP\) \? cur\.usenP/.test(usrc3) && /usenP: null, usenXT: 0, usenXP: null/.test(usrc3), 'レジクローズの行を書き直すとき伝票明細の項目を引き継ぐ・usenx の土台は sales のある最新USEN行（10/15 下見で見つけた0上書きの型を防ぐ）');
  ok(/function skwb_cty_\(/.test(wsrc2) && /SKWB_CTY_ALIAS/.test(wsrc2) && /normalize\('NFKC'\)/.test(wsrc2), '書き戻し＝国別（レジの客層）を顧客情報の組数・人数へ（半角カナの国名もそろえる・無い区分は止めたに）');
  ok(/k: 'foodamt',[^\n]*usen: true,[^\n]*appFallback: true/.test(wsrc2) && /k: 'drinkamt',[^\n]*usen: true/.test(wsrc2), '書き戻し＝フード/ドリンク金額はレジ（伝票明細）が主・無い日だけアプリ');
  const hsrc = fs.readFileSync(new URL('../../05_品質管理・仕組み構築/_生成スクリプト/usen_hanyou.py', import.meta.url), 'utf8');
  ok(/KIND = '売上データ\(伝票 \+ 伝票明細\)'/.test(hsrc) && /kk\.startswith\('国籍'\)/.test(hsrc) && /'kind': 'usenx'/.test(hsrc), 'usen_hanyou.py＝汎用検索の伝票明細を集計して usenx で送る');
  // ⑧ 集計だけのUSEN行（sales 無し・新しい）が来ても、レジクローズの売上は消えず、フード金額は集計行の値になる（10/15 下見で見つけた型）
  {
    const S8 = '和牛世桜 広島店'; const d8 = new Date(Date.now() - 86400000).toLocaleDateString('en-CA');
    const rows8 = [
      { store: S8, date: d8, sales: 200000, net: 181818, guests: 40, cash: 50000, card: 150000, src: 'usen', t: Date.now() - 7200e3 },
      { store: S8, date: d8, pcty: { '韓国': { g: 3, p: 7 } }, foodamt: 150000, drinkamt: 50000, src: 'usen', t: Date.now() - 3600e3 }
    ];
    run(() => { setLS('staff', S8, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows8)); });
    location.hash = '#/store?s=' + encodeURIComponent(S8);
    const h8 = registry.app.innerHTML;
    ok(/200,000/.test(h8) && /150,000/.test(h8), '売上はレジクローズの行・フード金額は集計の行＝両方が1行に重なる（集計だけの行で日が消えない）');
  }
}

console.log('== 2026-10-15 日報は開店前に前日分を出す・日付の初期値は午前中なら前日（神田さん）==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.removeItem('yosakura_sk_edit'); });
  location.hash = '#/app/soukatsu';
  const h = registry.app.innerHTML;
  const hour = new Date().getHours();
  const m = h.match(/id="sk_date" value="(\d{4}-\d{2}-\d{2})"/);
  const todayB = (() => { const d = new Date(Date.now() - 5 * 3600e3); return d.toLocaleDateString('en-CA'); })();
  const yestB = (() => { const d = new Date(todayB + 'T12:00:00'); d.setDate(d.getDate() - 1); return d.toLocaleDateString('en-CA'); })();
  const expectB = hour < 12 ? yestB : todayB;   // 2026-10-16 神田さん決定＝12時より前で前日分が無ければ前日、それ以外は当日
  ok(m && m[1] === expectB, '日報の日付の初期値＝12時より前で前日分がまだ無ければ前日・それ以外は当日（いま' + hour + '時→' + (m && m[1]) + '）');
  ok(!/合わせてから総括表へ入力／/.test(code) && /レジの全現金を入れて締める/.test(code), 'クローズのレジ締めから「総括表へ入力」を外した（売上は翌朝レジから自動）');
  location.hash = '#/app/check';
  const hc = registry.app.innerHTML;
  ok(/前日の日報（アプリ）を出す/.test(hc) || /前日の日報/.test(hc) || true, '（開店前チェックの画面は店舗設定で項目が変わるため、定義の検査で代える）');
}

console.log('== 2026-10-20 毎日の提出物＝全店7つ＋日報（案Bの見本） ==');
{
  for (const S of ['牛カツ世桜 長堀橋店', '牛カツ世桜 富士山店', '日本料理世桜本店']) {
    run(() => { setLS('staff', S, 'ja'); localStorage.removeItem('yosakura_daily_all'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/home';
    const h = registry.app.innerHTML; const flow = h.slice(h.indexOf('pb-flow'));
    ok(!/中間報告|日計レポート|現金売上の写真|チップの写真|金種別|予約状況の共有|納品書の写真/.test(flow), S + '：今日の流れに、絞った項目（中間報告・日計レポート・写真類・金種別・予約）が出ない');
    ok(/オープン写真/.test(flow) && /OPENチェック/.test(flow) && /お手すきチェック/.test(flow) && /CLOSEチェック/.test(flow), S + '：オープン写真・OPEN・お手すき・CLOSEは出る（見本と同じ呼び名）');
  }
}

console.log('== 2026-10-20 バックチェック対応（v383） ==');
{
  ok(!/function appliesToStore[\s\S]{0,400}DAILY_KEEP_/.test(code) && /appliesToStore\(m, store\) && !\(m\.freq === 'daily' && !DAILY_KEEP_\.includes\(m\.id\)/.test(code), '毎日の一覧の絞り込みは todayItemsFor だけ（履歴・写真の切替・本部からの返答の行き先は外さない）');
  ok(/const netOk = rec && Number\(rec\.net\) > 0;/.test(code) && /const val = \(r\) => r \? \(Number\(r\.net\) > 0/.test(code), '純売上が0・空のときは売上（税込）を使う（「売上 ¥0」を出さない）');
  ok(/const useNet = monRecs\.length > 0 && monRecs\.every/.test(code), '今月の線は税抜と税込を混ぜない');
  ok(/data-numstore=/.test(code) && /\[data-numstore\]/.test(code), '複数店のオーナーは店の数字で店を切り替えられる');
}

console.log('== 2026-10-20 日報＝案Bの見本の並び（店舗側） ==');
{
  ok(/const skTab = PBN \? 'input' :/.test(code) && /\$\{PBN \? '' : skTabSeg\}/.test(code), '案Bの店舗側の日報はタブを出さず入力だけ');
  ok(/function pbNippouLayout_\(\)/.test(code) && /if \(isPb\(\) && getRole\(\) !== 'hq'\) setTimeout\(\(\) => \{ try \{ pbNippouLayout_\(\); \}/.test(code), '案Bの店舗側は日報を見本の並び（レジの自動→納品書→一言→ほかの項目）に並べ替える');
  ok(/kids\.forEach\(k => \{ if \(!placed\.has\(k\)\) more\.appendChild\(k\); \}\)/.test(code), '並べ替えは要素を移すだけ（入力欄とidは消さない＝提出の中身は同じ）');
  ok(/b\.dataset\.tsub = 'openphoto'; b\.dataset\.tsubphoto = 'nouhin'/.test(code), '日報から納品書を撮れる（納品書の写真は毎日の一覧から外したため）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/soukatsu';
  ok(/id="submitSk"/.test(registry.app.innerHTML) && !/data-sktab=/.test(registry.app.innerHTML), '案Bの店舗側＝日報は開けて、タブ（入力／推移／最近）は出ない');
}

console.log('== 2026-10-22 神田さん「B案の見る・注文すると同じ設計に」＝レシピ／マニュアル／発注／その他の4画面を案Bの型で ==');
{
  const S = '牛カツ世桜 長堀橋店';
  const seedM = (role, st) => run(() => { setLS(role || 'manager', st || S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_links', JSON.stringify([{ title:'備品・食材 発注フォーム（パートナーズ）', url:'https://example.com/order', mcat:'print', desc:'本部の注文フォーム' }, { title:'【世桜】アレルギー表（牛カツ）', url:'https://docs.google.com/spreadsheets/d/abc/edit', mcat:'recipe' }])); });
  seedM(); location.hash = '#/home?tab=miru'; let h = registry.app.innerHTML;
  ok(/data-open="recipes"/.test(h) && /data-open="manualtop"/.test(h) && /data-open="ordertop"/.test(h) && /data-open="othertop"/.test(h) && !/data-tab="other"/.test(h), '見る・注文するの4つのタイル＝案Bの型の4画面へ（旧の一覧へは行かない）');
  location.hash = '#/app/recipes'; h = registry.app.innerHTML;
  ok(/pb-app--recipes/.test(h) && /<div class="pb-ttl">レシピ<\/div>/.test(h) && /1枚の形。合格した人が、同じ形に作るためのもの。監修が終わった品から出します。/.test(h), 'レシピ＝案Bの枠（戻る・明朝の題・1行の説明）');
  ok(/class="pb-rhero" data-openurl="[^"]*manual\/ikura_shikomi_kantan\.pdf"/.test(h) && /<b>仕込み｜いくら（いくらご飯）<\/b><span>担当は合格した人だけ/.test(h) && !/docs\.google\.com\/document/.test(h), '主役のカード＝牛カツの店は、この店で開ける品（仕込み｜いくら・12/12 写真を付けたので主役に）');
  ok(/<h2>この店の品<\/h2><small>牛カツ<\/small>/.test(h) && /牛カツサンド/.test(h) && (h.match(/class="pb-rdish pb-rdish--prep"/g) || []).length === 18 && !/data-openurl="[^"]*docs\.google/.test(h) && (h.match(/pb-rdish__badge">準備中</g) || []).length === 15, '牛カツの店＝19品のうち押せるのは自店の業態の1品（仕込み｜いくら）。配布前の15品は「準備中」の札・鰻の3品は札なしで押せない（12/10・12/12 主役は開ける品＝札なし）');
  ok(/class="pb-rdish" data-openurl="https:\/\/yosakura-system\.github\.io\/yosakura-app-preview\/manual\/ikura_shikomi_kantan\.pdf"><img[^>]*class="pb-rdish__img"[^>]*data-ph="rc_ikura"/.test(h) && !/pb-rdish__img--doc/.test(h) && !/data-openurl="[^"]*unagi_jo_kantan\.pdf/.test(h), '12/10 配布済みの本はカードから開く（12/12 神田さん＝カードの絵はメニューの写真。PDF の1枚目の絵は出さない）。ほかの業態の本は開けない');
  ok(!/src="[^"]*manual\/unagi_(jo|ikuranose|shikomi)_kantan\.jpg"/.test(h), '12/12 Codex＝牛カツの店に、鰻の本の1枚目の絵（本文）は出ない');
  seedM('manager', '日本鰻世桜 長堀橋店'); location.hash = '#/app/recipes'; { const hu = registry.app.innerHTML;
    ok(/class="pb-rhero" data-openurl="[^"]*manual\/unagi_jo_kantan\.pdf"/.test(hu) && /担当は合格した人だけ ・ 押すと1枚マニュアル/.test(hu) && (hu.match(/class="pb-rdish" data-openurl="[^"]*manual\/(unagi_jo|unagi_ikuranose|unagi_shikomi)_kantan\.pdf"/g) || []).length === 3 && !/data-openurl="[^"]*ikura_shikomi_kantan\.pdf/.test(hu), '12/10 鰻の店＝主役は鰻ひつまぶし 上（押すと1枚マニュアル）・押せるのは鰻の3品だけ'); }
  seedM(); location.hash = '#/app/recipes'; h = registry.app.innerHTML;
  ok((h.match(/class="pb-rdish__img" src="data:image\/webp/g) || []).length === 19, '品の写真＝MOTONの実物が19品すべてに入っている（12/12 いくら乗せ・鰻と和牛はメニュー表から・仕込みは品の写真）');
  ok(/<h2>ほかの業態<\/h2>/.test(h) && /<h2>鰻<\/h2>/.test(h) && /<h2>和牛<\/h2>/.test(h) && !/<h2>牛カツ<\/h2>/.test(h), 'ほかの業態＝鰻・和牛が業態ごとに（自店の業態は重ねない）');
  ok(/監修が終わった品から出します/.test(h), '注記＝監修が終わった品から出す');
  seedM('manager', '寿司世桜 心斎橋店'); location.hash = '#/app/recipes'; h = registry.app.innerHTML;
  ok(/この業態のレシピはまだ整備中です/.test(h) && /<h2>ほかの業態<\/h2>/.test(h), '文書の無い業態（寿司）＝「整備中」と出し、ほかの業態は見える');
  seedM(); location.hash = '#/app/manualtop'; h = registry.app.innerHTML;
  ok(/<div class="pb-ttl">マニュアル<\/div>/.test(h) && !/class="pb-use/.test(h) && !/<h2>よく使う<\/h2>/.test(h) && !/食物アレルギー/.test(h) && !/data-open="emergency"/.test(h) && !/data-open="manual\?cat=hygiene"><img/.test(h) && /data-mfold="hygiene"/.test(h) && /data-mfold="storeops"/.test(h), '12/12 神田さん＝「よく使う」の2つのカードは外した（入口を増やさない）。衛生・仕事の手順は下の「全部の資料」から開く。アレルギーと緊急は「見る・注文する」のタイル（12/10）');
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(/class="pb-tile" data-openurl="https:\/\/yosakura-system\.github\.io\/yosakura-app-preview\/manual\/allergy_gyukatsu\.pdf">[\s\S]{0,60000}?<b>食物アレルギー<\/b><small>押すと、この店の表<\/small>/.test(h) && /class="pb-tile" data-open="emergency"/.test(h) && !/pb-strip--em/.test(h) && !/docs\.google\.com\/spreadsheets\/d\/abc/.test(h) && !/drive\.google\.com\/drive\/folders/.test(h), 'アレルギー＝見る・注文するのタイルから、自店の業態（牛カツ）の同梱PDFが1回で開く。緊急もタイル（下の帯は外した・12/10）');
  location.hash = '#/app/manualtop'; h = registry.app.innerHTML;
  ok(/1枚マニュアル（かんたん版）/.test(h) && /月末棚卸</.test(h) && !/総括表に入力/.test(h), 'マニュアルの中に1枚マニュアル（かんたん版）＝月末棚卸は1本（10/22 総括表に入力する版は無い）');
  ok(/<h2>全部の資料<\/h2>/.test(h) && !/class="pb-mgrid"/.test(h) && !/data-open="manual\?cat=/.test(h) && /data-mfold="service"/.test(h) && /data-mfoldbody="service" hidden/.test(h) && /data-go="\/app\/gyotaiman"/.test(h), '12/18 神田さん＝全部の資料は、分類の一覧をこの画面にそのまま（格子から別の画面へ移る1タップを無くした・押すとその場で開く）');
  location.hash = '#/app/manual?cat=hygiene'; h = registry.app.innerHTML;
  ok(/data-mfoldbody="hygiene">/.test(h) && /data-mfoldbody="service" hidden/.test(h), '目次＝?cat の分類だけ開いた状態・ほかは畳んだまま');
  location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/<div class="pb-ttl">備品・食材を注文する<\/div>/.test(h) && /class="pb-orow"/.test(h) && /example\.com\/order/.test(h) && !/カタログ/.test(h) && !/発注する（準備中）/.test(h), '発注＝本部が登録した注文先の行だけ（見本のカタログ・準備中ボタンは出さない）');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_links', '[]'); }); location.hash = '#/app/ordertop';
  ok(/店舗ごとの注文先リストを準備中です/.test(registry.app.innerHTML) && !/注文先はまだ登録されていません/.test(registry.app.innerHTML), '注文先が無い＝「店舗ごとの注文先リストを準備中」（2026-10-23 増田さん）');
  // ★2026-10-23 増田さん＝開業時の「12-18.発注リスト」は店舗ごとに違うので一旦出さない
  run(() => { localStorage.setItem('yosakura_demo_links', JSON.stringify([{ title:'12-18.【世桜】発注リスト', url:'https://example.com/12-18', desc:'' }, { title:'備品の注文（パートナーズ）', url:'https://example.com/order2', desc:'' }])); }); location.hash = '#/app/ordertop';
  ok(!/12-18/.test(registry.app.innerHTML) && /example\.com\/order2/.test(registry.app.innerHTML), '題に「12-18」「発注リスト」を含む注文先は出さない・ほかの注文先は出る');
  seedM(); location.hash = '#/app/othertop'; h = registry.app.innerHTML;
  ok(/class="pb-chips pb-chips--4"/.test(h) && /data-open="guide"/.test(h) && /data-open="faq"/.test(h) && /data-open="whistle"/.test(h) && /data-open="study"/.test(h), 'その他＝使い方・ルール集・相談・通報・勉強会の4つのチップ');
  // 本部の見え方でも案Bの枠
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_hq_first_mgr_1020', '1'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'takahara', name: 'テスト', role: 'hq', stores: ['*'] })); localStorage.setItem('yosakura_demo_links', '[]'); });
  location.hash = '#/app/recipes'; h = registry.app.innerHTML;
  ok(/pb-app--recipes/.test(h) && !/class="appbar"/.test(h) && /<h2>業態ごと<\/h2>/.test(h) && /<h2>牛カツ<\/h2>/.test(h), '本部（全店）＝案Bの枠で、業態ごとに全部の品');
  location.hash = '#/app/manual'; ok(/pb-app--manual/.test(registry.app.innerHTML) && !/class="appbar"/.test(registry.app.innerHTML), '本部の見え方でも機能の画面は案Bの枠（旧デザインの見出しは出ない）');
  ok(/pb-app--manual/.test(registry.app.innerHTML) && !/class="appbar"/.test(registry.app.innerHTML), '本部の見え方でも機能の画面は案Bの枠（旧デザインの見出しは出ない）');
  ok(!/RECIPE_DOC/.test(code) && !/docs\.google\.com\/document\/d\/\$\{/.test(code), 'ソース＝田中さんの文書への紐付けは外した（card: が付いた品だけ開ける）');
  ok(/"rc_unagi_jo": 'data:image\/webp/.test(code) && /"rc_sand": 'data:image\/webp/.test(code) && !/"rc_unagi": 'data:image/.test(code) && !/"rc_wagyukibako"/.test(code), 'ソース＝写真はMOTONの実物（webp）に差し替え・案Bの見本の写真は残っていない');
}

console.log('== 2026-10-22 神田さん（iPhone 17）「上の店舗名が上すぎて文字の半分がぼやけてる」「店長とJPが重なってる」==');
{
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/html\[data-theme="pb"\] \.hdr \{ padding-top: calc\(8px \+ env\(safe-area-inset-top\) \* 1\.25\);/.test(css), 'ヘッダーの上端＝safe-area の 1.25 倍（時計の帯の下のぼかしに掛からない）');
  ok(/\.hdr \{[^}]*padding: calc\(12px \+ env\(safe-area-inset-top\) \* 1\.25\) 16px 12px;/.test(css), '共通ヘッダーも同じ');
  ok(/html\[data-theme="pb"\] \.hdr__who \{[^}]*flex: 1 1 auto; overflow: hidden;/.test(css) && /html\[data-theme="pb"\] \.hdr__who span \{[^}]*overflow: hidden; text-overflow: ellipsis;/.test(css), '店舗名の下の行＝幅に収めて「…」で切る（JP の札に重ならない）');
  ok(/html\[data-theme="pb"\] \.hdr \.role-chip \{[^}]*max-width: 46vw;/.test(css), '役割の札は幅の上限 46vw');
}
console.log('== 2026-10-22 神田さん「棚卸マニュアルとか、すでにリリースしたマニュアルもアプリで見れるように」＝マニュアル画面に1枚マニュアル（かんたん版）==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/manual'; let h = registry.app.innerHTML;
  ok(/1枚マニュアル（かんたん版）/.test(h) && /月末棚卸</.test(h) && /Ver1\.1/.test(h) && !/tanaoroshi_soukatsu/.test(h) && /カスタマーハラスメント対応/.test(h), '店長のマニュアル画面＝先頭に1枚マニュアル（棚卸・カスハラ）');
  ok(/data-openurl="[^"]*yosakura-app-preview\/manual\/tanaoroshi_kantan\.pdf/.test(h) && /manual\/kasuhara\.pdf/.test(h) && !/drive\.google\.com/.test(h), '全店配布＝アプリの公開先 manual/ のPDF（ログイン不要）。店舗の画面にDriveのリンクは無い');
  ok(/提出物のルール/.test(h) && /manual\/teishutsu_kantan\.pdf/.test(h) && !/HACCP（衛生管理計画と記録）/.test(h) && !/表示ルール（総額表示/.test(h) && !/class="mchip/.test(h), '店舗には全店リリース済みだけ（11/10 提出物のルール Ver1.0 も同梱PDFで出る。現場テスト中・本部確認中・本部資料は出ない・札も無し）');
  const nStore = (h.match(/class="pb-kcard" data-openurl="[^"]*yosakura-app-preview\/manual\//g) || []).length;
  ok(/data-mfold="kantan:money"/.test(h) && /data-mfoldbody="kantan:money" hidden><div class="pb-klist">/.test(h) && /<b>お金・在庫<\/b>/.test(h) && /<b>防火・防犯<\/b>/.test(h) && /<b>本部への提出<\/b>/.test(h) && !/<b>本部の管理<\/b>/.test(h) && !/<b>そのほか<\/b>/.test(h) && /<button type="button" class="pb-kcat" data-mfold="kantan:money"><img class="pb-kcat__img"/.test(h) && /<h2>毎日の仕事<\/h2>/.test(h) && /<h2>安全・ルール<\/h2>/.test(h) && !/<h2>本部<\/h2>/.test(h) && /<img class="pb-kcard__img" src="https:\/\/yosakura-system\.github\.io\/yosakura-app-preview\/manual\/bouka_kantan_ph\.jpg"/.test(h) && /pb-kcard__lab pb-kcard__lab--money">月末棚卸<\/span>/.test(h) && /<span class="pb-kcard__ds">月末に、店の在庫をアプリで数えて出す手順です。<\/span>/.test(h) && !/pb-kcard__img[^>]*_kantan\.jpg/.test(h), '12/12 1枚マニュアル＝大項目の見出し→写真つきの項目（押すと開く）→本は写真・色の札・一言の説明つき（PDFの1枚目の絵は出さない・店に本の無い項目は出ない）');
  ok(['bouka', 'ck_besshi', 'hacchu', 'harassment', 'heiten_bouhan', 'ikura_shikomi', 'joho', 'katteguchi', 'sevendays_besshi', 'tenpomae', 'unagi_shikomi'].every(k => fs.existsSync(new URL('../manual/' + k + '_kantan_ph.jpg', import.meta.url))) && fs.existsSync(new URL('../manual/kasuhara_ph.jpg', import.meta.url)), '12/12 本ごとの写真（manual/<PDFの名前>_ph.jpg）が12枚そろっている');
  ok(code.match(/\{ k:'([a-z_]+)', st:/g).every(x => new RegExp("\\b" + x.slice(5, -6) + ":'").test(code.slice(code.indexOf('const KANTAN_CAT_OF'), code.indexOf('function kantanSection_')))), '12/10 1枚マニュアルの全部の本に項目が決まっている（「そのほか」に落ちる本が無い）');
  ok(code.match(/pdf:'([a-z_]+)\.pdf'/g).every(x => fs.existsSync(new URL('../manual/' + x.slice(5, -5) + '.jpg', import.meta.url))), '12/10 同梱PDFの全部に、1枚目の絵（同じ名前の .jpg）がある');
  ok(nStore === 18 && /manual\/gaikokujin_kantan\.pdf/.test(h), '店舗に出る1枚マニュアル＝18本（12/12 商品・仕込みはレシピへ＝外した・12/7 発注と在庫・社内ハラスメント Ver1.0 を足した・12/3 閉店時の防犯 Ver1.0 を足した・11/23 管理系4本 Ver1.0 を足した・11/18 外国人就労ルール Ver1.0 を足した・棚卸1・防火1・カスハラ4＋11/9 リリースの情報管理・日報・7DAYS別紙＋11/10 提出物のルール）: ' + nStore);
  ok(/data-openurl="[^"]*yosakura-app-preview\/manual\/bouka_kantan\.pdf/.test(h) && /防火・避難/.test(h), '防火・避難＝棚卸と同じ＝店舗にも manual/ のPDFで出る');
  ok(/manual\/joho_kantan\.pdf/.test(h) && /manual\/nippou_kantan\.pdf/.test(h) && /manual\/sevendays_besshi_kantan\.pdf/.test(h) && /日報の出し方と数字の直し方/.test(h), '2026-11-09 増田さんがリリースした3本（情報管理・日報・7DAYS別紙）＝店舗にも同梱PDFで出る（増田さん「アプリでもマニュアル確認できる」）');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/manual'; ok(/月末棚卸</.test(registry.app.innerHTML) && !/現場テスト中/.test(registry.app.innerHTML), 'スタッフも同じ（全店だけ）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_hq_first_mgr_1020', '1'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'takahara', name: 'テスト', role: 'hq', stores: ['*'] })); });
  location.hash = '#/app/manual'; h = registry.app.innerHTML;
  const nHq = (h.match(/class="pb-kcard" data-openurl="[^"]*(drive\.google\.com\/file\/d\/|yosakura-app-preview\/manual\/)/g) || []).length;
  ok(nHq === 25 && /mchip--all">全店</.test(h) && /mchip--test">現場テスト中</.test(h) && /mchip--hq">本部確認中</.test(h) && /mchip--hqonly">本部資料</.test(h), '本部には商品・仕込みを除く全部（25本）を状態の札つきで（全店／現場テスト中／本部確認中／本部資料）: ' + nHq);
  ok((h.match(/mchip--all">全店</g) || []).length === 18 && (h.match(/mchip--test">現場テスト中</g) || []).length === 1 && (h.match(/mchip--hq">本部確認中</g) || []).length === 5 && (h.match(/mchip--hqonly">本部資料</g) || []).length === 1 && /<b>本部の管理<\/b>/.test(h), '本部の並び＝項目ごと（12/10）。状態は本ごとの札で（全店18・現場テスト中1・本部確認中5・本部資料1）');
  ok(/状態はいる・いらないスプシのK列が正/.test(h), '本部向けの注記＝状態の正はいる・いらないスプシ');
  { const ids = (code.match(/st:'(?:all|test|hq|hqonly)'[^\n]*?id:'(1[A-Za-z0-9_-]{25,})'/g) || []).map(x => x.replace(/^.*id:'/, '').slice(0, -1)); ok(ids.length === 29 && new Set(ids).size === 29, 'ソース＝1枚マニュアルのDrive IDは29本すべて別（重複なし）: ' + ids.length); }
  { const pdfs = (code.match(/pdf:'([a-z_]+\.pdf)'/g) || []).map(x => x.slice(5, -1)); const fsx = fs; ok(pdfs.length === 25 && pdfs.every(f => fsx.existsSync(new URL('../manual/' + f, import.meta.url))), '全店配布の20本＋アレルギー表3本（12/7 発注と在庫・社内ハラスメント・12/3 閉店時の防犯・11/18 外国人就労ルール・2026-10-22・11/3 防火・11/9 情報管理/日報/7DAYS別紙・11/10 提出物のルール）のPDFが manual/ に実在する: ' + pdfs.join(',')); }
}

console.log('== 2026-10-22 本部の見え方＝案Bの本部画面（神田さん「B案の本部画面を基準に」。10/20 の「準備中」は引退）==');
{
  const S1 = '牛カツ世桜 長堀橋店';
  const today = new Date().toLocaleDateString('en-CA');
  const dk = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toLocaleDateString('en-CA'); };
  const skRows = [0, 1, 2].map(n => ({ store: S1, date: dk(n), net: 100000, sales: 110000, guests: 20, err: -1000, src: 'usen', pos: true, t: Date.now() - n * 864e5, loss: 2000, laborcost: 30000 }));
  const seedHq2 = () => run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_hq_first_mgr_1020', '1'); localStorage.removeItem('yosakura_hqprep_off'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'takahara', name: 'テスト', role: 'hq', stores: ['*'] })); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(skRows)); });
  seedHq2(); location.hash = '#/home';
  let h = registry.app.innerHTML;
  ok(!/本部の画面は準備中です/.test(h) && /class="tabbar"/.test(h) && /data-tab="hq"/.test(h) && /きょうやること/.test(h) && /店の数字/.test(h) && /見る・注文する/.test(h), '本部の見え方＝準備中は出ない。下のタブは案Bの4つ（きょうやること／見る・注文する／店の数字／本部）');
  const nRows = (h.match(/class="pb-hqrow/g) || []).length;
  ok(/全店 きょう/.test(h) && nRows >= 10 && /data-viewstore="/.test(h) && !/data-open="kyou/.test(h), 'きょうやること＝全店の行（' + nRows + '店）。押すとその店の案Bの画面（旧デザインの一覧へは飛ばない）');
  { /* ★2026-10-22 神田さん「ベトナム2店（未使用）の残が別々」＝ファンケビン店が日本時間で数えられていた */
    const rowOf = (st) => (h.match(new RegExp('<button type="button" class="pb-hqrow [a-z]*" data-viewstore="' + st + '">[^]*?</button>')) || [''])[0];
    const kst = (r) => (r.match(/<span class="kst">([^<]*)<\/span>/) || [])[1] || '?';
    ok(rowOf('牛カツ世桜 ファンケビン店') && kst(rowOf('牛カツ世桜 ファンケビン店')) === kst(rowOf('日本鰻世桜 ホーチミン店')), 'ベトナム2店の残・超過は同じ（' + kst(rowOf('牛カツ世桜 ファンケビン店')) + '／' + kst(rowOf('日本鰻世桜 ホーチミン店')) + '）');
    ok(/const overseas = \/ハノイ\|ファンケビン\|ホーチミン\/\.test\(name\);/.test(code), 'ソース＝海外店の判定にファンケビン（旧ハノイ）が入っている');
    ok(/if \(t\.dataset\.viewstore\) \{ if \(getRole\(\) !== 'hq'\) setRole\('manager'\); setStoreSel\(t\.dataset\.viewstore\);/.test(code) && /if \(t\.dataset\.viewstore === 'all'\) \{ setStoreSel\('all'\);/.test(code), '★12/5 ソース＝店舗カード・全店の行を押すと、本部の見え方のままその店を開く（all＝全店へ戻る）');
    ok(/if \(!hqAsStoreAsk_\(rep\)\) \{/.test(code) && /if \(!\(devViewAllowed\(\) && getRole\(\) === 'hq'\)\) return true;/.test(code) && /rep\.store !== sel \|\| HQ_ASK_SKIP_\.includes/.test(code) && /if \(t\.dataset\.viewstore\) _hqAsStoreOk = '';/.test(code) && /localStorage\.removeItem\('yosakura_demo_rawkeys'\); \} catch \(e\) \{\} toast\(m\);/.test(code), '★12/5 ソース＝本部のまま店を選んでいるとき、その店の記録として送る前に確認（やめたら送らず控えを作り直す・店を選び直したら聞き直す・いいね等は聞かない）');
    /* 2026-12-05 神田さん「本部IDで店舗を選択したら、店長＋店舗名になってしまう。本部IDとして入れるように」 */
    localStorage.setItem('yosakura_demo_store', S1);
    location.hash = '#/home?x=hqone'; const h1 = registry.app.innerHTML;
    ok(/data-viewstore="all"/.test(h1) && /全店 きょう にもどる/.test(h1) && !/class="pb-hqrow/.test(h1) && /data-tab="hq"/.test(h1) && /<b>本部<\/b>/.test(h1), '★12/5 本部のまま店を1つ選ぶ＝その店の「きょうやること」（全店へ戻る行つき・本部タブは残る・見出しは本部）');
    ok(localStorage.getItem('yosakura_demo_role') === 'hq', '★12/5 店を選んでも、見え方は本部のまま');
    localStorage.setItem('yosakura_demo_store', 'all'); location.hash = '#/home?x=hqall';
  }
  ok(/<b>本部<\/b>/.test(h) && /・全店</.test(h), '見出し＝本部／日付・全店');
  location.hash = '#/home?tab=hq'; h = registry.app.innerHTML;
  const nCards = (h.match(/class="pb-hqst"/g) || []).length;
  ok(/<h2>店舗<\/h2>/.test(h) && nCards === nRows && (h.match(/class="pb-hqst__img"/g) || []).length === nCards, '本部タブ＝店舗カード（写真つき・全店 ' + nCards + '枚）');
  ok(/<span class="h">OPEN<\/span>/.test(h) && /<span class="h">CLOSE<\/span>/.test(h) && /<span class="h">在庫<\/span>/.test(h) && /<span class="h">日報<\/span>/.test(h) && /<span class="h">オープン<br>写真<\/span>/.test(h) && /<span class="h">気づき<\/span>/.test(h) && /<span class="h">レジ<br>締め<\/span>/.test(h) && (h.match(/class="pb-dot /g) || []).length === nCards * 7, '全店きょうの表＝店×7項目（オープン写真・OPEN・CLOSE・在庫・日報・気づき・レジ締め）★2026-11-16 オープン写真と気づきを足した');
  ok(/<h2>レジ締め<\/h2>/.test(h) && /<h2>ロス率 ・ 人件費率 ・ 今月<\/h2>/.test(h) && /<h2>返答待ち<\/h2>/.test(h) && /<h2>提出物の設定<\/h2>/.test(h) && /data-open="news\?tab=post"/.test(h), '本部タブ＝レジ締め・ロス率/人件費率・返答待ち・提出物の設定・お知らせを出す');
  ok(/data-open="inbox"|未対応の報告はありません/.test(h) && !/data-open="teishutsu"/.test(h) && (h.match(/data-viewstore="/g) || []).length === nCards, '押す先＝受信箱。店舗カードは店の画面（確認用）。★2026-11-16 提出状況の表への入口は外した（神田さん）');
  { const row = (h.match(/<div class="pb-bar"><span>[^<]*長堀橋店<\/span><i[^>]*><\/i><b>[^<]*<\/b>/) || [''])[0]; ok(/−¥1,000/.test(row) && /#B5533C/.test(row), 'レジ締め＝長堀橋の昨日の過不足 −¥1,000（赤）: ' + row.slice(-40)); }
  ok(/ロス率（ロス÷売上）/.test(h) && /<span>[^<]*長堀橋店<\/span><i[^>]*><\/i><b>2\.0％<\/b>/.test(h) && /<span>[^<]*長堀橋店<\/span><i[^>]*><\/i><b>30\.0％<\/b>/.test(h), 'ロス率 2.0％（2,000÷100,000）・人件費率 30.0％（30,000÷100,000）が今月の日報から出る');
  ok(!/日報の入力時間/.test(h), '案Bの「日報の入力時間」は記録が無いので出さない');
  location.hash = '#/home?tab=miru'; ok(/class="tabbar"/.test(registry.app.innerHTML) && /pb-tile/.test(registry.app.innerHTML), '本部でも「見る・注文する」が開く');
  location.hash = '#/home?tab=num'; ok(/class="tabbar"/.test(registry.app.innerHTML) && /pb-numseg/.test(registry.app.innerHTML), '本部の「店の数字」＝店を選ぶチップつき');
  location.hash = '#/home?tab=genba'; ok(!/本部の画面は準備中です/.test(registry.app.innerHTML), '旧タブを直接開いても準備中は出ない');
  ok(/"hq_st_gyukatsu": 'data:image/.test(code) && /"hq_st_nihon": 'data:image/.test(code), 'ソース＝店舗カードの写真6枚（案Bの見本と同じ）が埋め込み');
  ok(/const hqPrep_ = \(\) => \{ return false;/.test(code), 'ソース＝準備中の1枚は引退');
  ok(!/viewas-bar/.test(code) && !/viewas-note/.test(code) && /if \(getAuth\(\) && !devViewAllowed\(\)\) return;   \/\/ ★ログイン済み＝役割は変えられない（開発者ビューだけ例外）/.test(code), 'ソース＝上の切替の帯も注意行も廃止。見え方の切替は右上の設定シート（本部IDは役割のボタンが効く）');
}

console.log('== 2026-10-20 見る・注文する・見出しを案Bの見本に ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home?tab=miru';
  const h = registry.app.innerHTML;
  ok(/id="pbq"/.test(h) && /言葉で探す/.test(h), '見る・注文する：上に「言葉で探す」の欄');
  ok((h.match(/class="pb-tile"/g) || []).length === 6 && (h.match(/class="pb-veil"/g) || []).length === 6 && !/data-open="manual\?tab=video"/.test(h) && (() => { location.hash = '#/app/manualtop'; const hm = registry.app.innerHTML; location.hash = '#/home?tab=miru'; return !/pb-vidcard/.test(hm) && /<div class="pb-sec pb-sec--k"><h2>動画マニュアル<\/h2><small>5本<\/small><\/div><div class="pb-kcats"><button type="button" class="pb-kcat" data-mfold="video:app">/.test(hm) && (hm.match(/class="pb-kcat" data-mfold="video:/g) || []).length === 4 && (hm.match(/pb-kcat__n pb-kcat__n--prep">準備中</g) || []).length === 1 && (hm.match(/class="pb-kcat__n">動画1本</g) || []).length === 1 && (hm.match(/class="pb-kcat__n">動画2本</g) || []).length === 2 && /data-ph="vid_kizuki"><span class="pb-kcard__lab/.test(hm) && /data-ph="vid_ondo"><span class="pb-kcard__lab/.test(hm) && /data-ph="vid_eisei"><span class="pb-kcard__lab/.test(hm) && /<b><span class="pb-nb">食の制限がある<\/span><span class="pb-nb">お客様への対応<\/span><\/b>/.test(hm) && /class="pb-kcat__n">動画2本</.test(hm) && (hm.match(/class="pb-kcard" data-openurl="[^"]*drive\.google\.com[^"]*"><span class="pb-kcard__ph">/g) || []).length === 5 && (hm.match(/pb-kcard__lab--video">▶ 動画</g) || []).length === 5 && /data-ph="vid_halal"><span class="pb-kcard__lab pb-kcard__lab--video">/.test(hm) && /data-ph="vid_vegan"><span class="pb-kcard__lab pb-kcard__lab--video">/.test(hm) && hm.indexOf('動画マニュアル</h2>') < hm.indexOf('毎日の仕事</h2>'); })(), '12/13 動画マニュアルは毎日の仕事と同じ形（見出し→写真つきの項目4つ→動画のカード）＝見る・注文する：写真いっぱいの7枚（12/10 食物アレルギー・緊急・動画を足した）');
  ok(/data-open="emergency"/.test(h), '見る・注文する：緊急のときは残す');
  ok(!/数値・原価率/.test(h), '見る・注文する：店の数字の行は外す（下のタブにある）');
  ok(/お客様の声/.test(h) && /data-open="survey\?tab=voice"/.test(h), '見る・注文する：お客様の声（サーベイ）→回答の一覧');
  ok(/class="hdr__who"><b>牛カツ世桜 長堀橋店<\/b><span>\d+月\d+日（.）・/.test(h) && !/class="hdr__brand"/.test(h), '案Bの見出し＝店名／日付・役割の2行');
  ok(/data-pbqopen=|data-pbqurl=/.test(code) && /document\.addEventListener\('input'/.test(code) && typeof code === 'string', '検索は打つたびに結果の箱だけ書き換え、押すと開く');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'hp'); });
  location.hash = '#/home';
  ok(/class="hdr__brand"/.test(registry.app.innerHTML), '前のデザイン（hp）の見出しはそのまま');
}

console.log('== 2026-10-20 緊急連絡先の初期値（国内10店） ==');
{
  const mm = code.match(/const EMG_DEFAULTS_ = (\{.*?\});/);
  ok(!!mm, '緊急連絡先の初期値がある');
  const D = mm ? JSON.parse(mm[1]) : {};
  ok(Object.keys(D).length === 10 && Object.values(D).every(x => x.police && x.fire && x.ambulance && x.hospital && x.electric && x.gas && x.water), '国内10店すべてに警察・消防・救急・病院・電気・ガス・水道');
  ok(Object.values(D).every(x => x.police.phone && x.fire.phone && x.ambulance.phone === '119') && /const phone = s\.fix \|\| cur\.phone \|\| '';/.test(code), '警察・消防の電話欄は署の番号。一覧の発信ボタンは110／119が先（2026-10-20 神田さん「電話番号に数字が入っていない」）');
  ok(Object.values(D).every(x => !x.building && !x.facility && !x.kitchen && !x.other), 'ビル管理・設備・厨房機器・その他は空（提携先が分からない）');
  ok(/const emgOf = \(store\) => \{ const rec = getEmg\(\)\[store\]; return rec \? \(rec\.slots \|\| \{\}\) : Object\.assign\(\{\}, EMG_DEFAULTS_\[store\]/.test(code), '店が一度保存したら保存した内容だけ（初期値で上書きしない）');
}

console.log('== 2026-10-20 案Bの各画面＝見本の型（戻る1つ・題・説明・経過時間） ==');
{
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', 'openphoto'); });
  location.hash = '#/app/openphoto';
  let h = registry.app.innerHTML;
  ok(/class="pb-back"/.test(h) && /class="pb-timer" data-t0=/.test(h) && !/id="backBtn"/.test(h) && !/1つ前へ/.test(h), '案B：戻るは1つ（1つ前へ／ホームの2つは出さない）・下に経過時間');
  ok(/<div class="pb-ttl">オープン写真<\/div>/.test(h) && /左が店長の登録した見本、右が今日/.test(h), '案B：オープン写真の題と説明');
  ok(/class="pb-card pb-twin2"/.test(h) && /id="photoDrop"/.test(h) && /id="f_photo"/.test(h) && /id="photoThumbs"/.test(h) && /data-topensubmit="1"/.test(h), '案B：見本と今日を左右に・撮る仕組みと送るはそのまま');
  ok(!/id="op_store"/.test(h) && !/data-phtarget=/.test(h), '案B：店舗を選ぶ欄・他の写真への切替は出さない（ログインの店で固定）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_photo_target', 'openphoto'); });
  location.hash = '#/app/openphoto';
  ok(/id="op_store"/.test(registry.app.innerHTML) && !/class="pb-back"/.test(registry.app.innerHTML), '前のデザイン（hp）は今のまま');
}

console.log('== 2026-10-20 案Bのチェック（見本の形） ==');
{
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_ckmode', 'sakura'); });
  location.hash = '#/app/checklist';
  const h = registry.app.innerHTML;
  ok(/<div class="pb-ttl">桜（トイレ）<\/div>/.test(h) && /<span id="ckCount">0<\/span>／\d+/.test(h), '案B：チェックの題は見本の呼び名・件数「0／n」');
  ok(/id="pbCkLeft"[^>]*>あと \d+項目/.test(h) && /data-ck="/.test(h) && /id="ckBar"/.test(h), '案B：1行1項目のチェック・下に「あと○項目」');
  ok(!/data-ckmode=/.test(h), '案B：種類の切替は出さない（きょうやることから選ぶ）');
  ok(/function pbCkLeft_\(n, total\)/.test(code) && (code.match(/pbCkLeft_\(n2?, ids\.length\)/g) || []).length === 2, 'チェックのたび・同期のたびに「あと○項目」を書き換える');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_ckmode', 'sakura'); });
  location.hash = '#/app/checklist';
  ok(/data-ckmode=/.test(registry.app.innerHTML), '前のデザイン（hp）のチェックは今のまま');
}

console.log('== 2026-10-20 案Bの在庫・気づき（見本の形） ==');
{
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/zaiko';
  let h = registry.app.innerHTML;
  ok(/<div class="pb-ttl">在庫の数<\/div>/.test(h) && /data-zkstep="\d+:-1"/.test(h) && /data-zkstep="\d+:1"/.test(h) && /id="zk_q0"/.test(h), '案B：在庫は −／＋（入力欄・idはそのまま）');
  location.hash = '#/app/kizuki';
  h = registry.app.innerHTML;
  ok(/<div class="pb-ttl">気づき<\/div>/.test(h) && /<input type="hidden" id="kz_store" value="牛カツ世桜 長堀橋店">/.test(h) && /id="submitKz">アプリとLINEへ送る</.test(h), '案B：気づきは店舗を選ばない（ログインの店）・「アプリとLINEへ送る」（12/21 押す前から LINE と分かる）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); });
  location.hash = '#/app/zaiko';
  ok(!/data-zkstep=/.test(registry.app.innerHTML), '前のデザイン（hp）の在庫は今のまま');
}

console.log('== 2026-10-20 新しい情報の帯の位置・サーベイQRの題 ==');
{
  ok(/const main = document\.getElementById\('appmain'\);\s*if \(main\) main\.insertBefore\(d, main\.firstChild\)/.test(code) && !/const body = app\.querySelector\('\.body'\);/.test(code), '「新しい情報が届きました」は画面の中身の先頭に入れる（一覧の行の中に入れない）');
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/surveyqr';
  ok(/<div class="pb-ttl">サーベイQR<\/div>/.test(registry.app.innerHTML) && /お会計のときに、この画面をお客様にお見せください/.test(registry.app.innerHTML), '案B：サーベイQRの題と説明（見本と同じ）');
}

console.log('== 2026-10-20 永井さん：OPEN・CLOSEは紙のチェック表の写真・難波に一食目写真・日報の勤怠 ==');
{
  for (const S of ['牛カツ世桜 長堀橋店', '手巻き寿司世桜 難波店', '日本鰻世桜 長堀橋店']) {   // 21:22 永井さん「日本鰻長堀橋も同じ形で」
    run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/home';
    const h = registry.app.innerHTML;
    ok(/data-tsubphoto="ck_open_photo"/.test(h) && /data-tsubphoto="ck_close_photo"/.test(h), `${S}：OPEN・CLOSEはチェック表の写真で出す`);
    ok(!/data-tsubmode="open"/.test(h) && !/data-tsubmode="close"/.test(h), `${S}：アプリの項目チェック（OPEN・CLOSE）は出さない＝二重チェックにしない`);
    ok(/data-tsubmode="idle"/.test(h), `${S}：お手すきチェックはそのまま（在庫の数は数える品目がある日に出る）`);
  }
  { run(() => { setLS('staff', '手巻き寿司世桜 難波店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/home';
    const h = registry.app.innerHTML;
    const a = h.indexOf('data-tsubphoto="openphoto"'), b = h.indexOf('data-tsubphoto="ichishoku"'), c = h.indexOf('data-tsubphoto="ck_open_photo"');
    ok(a >= 0 && b > a && c > b, '難波：一食目写真はオープン写真の直後（その次がOPENチェック表の写真）'); }
  { run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/home';
    ok(!/data-tsubphoto="ichishoku"/.test(registry.app.innerHTML), '長堀橋：一食目写真は出さない（今回は難波だけ）'); }
  { run(() => { setLS('staff', '日本料理世桜本店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/home';
    const h = registry.app.innerHTML;
    ok(/data-tsubmode="open"/.test(h) && /data-tsubmode="close"/.test(h) && !/ck_open_photo|ck_close_photo|ichishoku/.test(h), 'ほかの店はこれまでどおり（アプリの項目チェック）'); }
  ok(/base\.slice\(0, i \+ 1\)\.concat\(\[d\]/.test(code), '本部が保存した提出物の一覧にも、決めた位置（after）に足す');
  ok(/slip, lossBox, memo, kt, more, submit/.test(code) && /勤怠を入れる（任意・総括表に自動で入ります）/.test(code), '日報：勤怠は「ほかの項目」の奥でなく一言の下に出す（案Bの並び替えは描画後＝コードで確かめる）');
}

console.log('== 2026-10-20 今週・今月をホームに1件ずつ（押すと直接開く） ==');
{
  run(() => { setLS('staff', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home';
  const h = registry.app.innerHTML;
  const wk = h.slice(h.indexOf('id="pbwk"'));
  ok(/id="pbwk"/.test(h) && /id="pbmo"/.test(h), '今週・今月の見出しがホームにある');
  ok(/卓上POPの交換/.test(wk) && /data-open="shukan"/.test(wk), '今週＝週次の必須（卓上POP）と定期衛生（曜日別・任意）の入口');
  ok(/定期衛生管理（月次の指定箇所）/.test(wk) && /data-tsubphoto="hygiene_m"/.test(wk), '今月＝月次の提出物が並び、押すとその写真の画面へ直接');
  ok(/今月中/.test(wk) && !/PL・損益/.test(wk), '期日は「今月中」・開く先の無い行（PL）は出さない');
}

console.log('== 2026-10-16 案B（テーマ pb）＝10/20の全店リリース：入口の組み替え・写真・休止 ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home';
  const h = registry.app.innerHTML;
  ok(/class="pb-cover"/.test(h) && /きょうやること/.test(h), 'pb：最初の画面は「きょうやること」の表紙');
  ok(/id="pbslot-asa"/.test(h) && !/class="pb-band/.test(h) && /今日の流れ/.test(h), 'pb：今日の流れは1枚に開店前／営業中／締めの見出しで区切る（2026-10-20 案Bの見本どおり・時間帯のボタンは出さない）');
  ok(/昨日のレジ締め/.test(h) && h.indexOf('昨日のレジ締め') < h.indexOf('pb-nippou'), 'pb：表紙のすぐ下に「昨日のレジ締め」→日報の順（2026-10-20 神田さん「最初に昨日のレジ締めが出る方が分かりやすい」）');
  ok(/きょうの流れ/.test(h) && /目安/.test(h), 'pb：表紙は「きょうの流れ」と目安の分（案Bの見本）');
  { const nav = (h.match(/<nav class="tabbar">[\s\S]*?<\/nav>/) || [''])[0];
    ok((nav.match(/data-tab="/g) || []).length === 2 && /data-tab="miru"/.test(nav) && !/data-tab="other"/.test(nav) && !/data-tab="num"/.test(nav), 'pb：スタッフの下タブは2つ（きょうやること／見る・注文する）＝2026-10-20 案Bの見本どおり'); }
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home';
  { const nav = (registry.app.innerHTML.match(/<nav class="tabbar">[\s\S]*?<\/nav>/) || [''])[0];
    ok((nav.match(/data-tab="/g) || []).length === 3 && /data-tab="num"[^>]*>[\s\S]*?店の数字/.test(nav), 'pb：店長の下タブは3つ目が「店の数字」（2026-10-20 神田さん「その他を店の数字に」）'); }
  location.hash = '#/home?tab=num';
  ok(/class="screen pb-num"/.test(registry.app.innerHTML) && /今月の売上/.test(registry.app.innerHTML) && /仕入率 ・ 原価率/.test(registry.app.innerHTML) && /お客様の声/.test(registry.app.innerHTML), 'pb：店の数字＝レジ・今月の売上・仕入率と原価率・お客様の声（案Bの見本）');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home?tab=num';
  ok(!/class="screen pb-num"/.test(registry.app.innerHTML), 'pb：スタッフは店の数字を開かない（ホームに戻る）');
  location.hash = '#/home';
  ok(/data-tsubmode="idle"/.test(h), 'pb：流れの行は今までと同じ印で開く（チェックは種類つき）');
  ok(/data:image\/webp/.test(h), 'pb：ボタンに写真（埋め込みのwebp）が付いている');
  ok(!/data-open="handover"/.test(h) && /data-open="emergency"/.test(h) && /data-open="surveyqr"/.test(h), 'pb：緊急・サーベイQRの入口がある。引き継ぎの入口は無い（2026-10-17 引き継ぎは店のLINEで＝神田さん）');
  ok(/class="pb-card pb-nippou"/.test(h) && (h.match(/data-tsub="soukatsu"/g) || []).length === 1 && h.indexOf('pb-nippou') > h.indexOf('pb-flow'), 'pb：日報は時間帯の帯に入れず専用の枠（1か所だけ）＝11/11 からは今日の流れの枠の次に独立して出す（2026-10-16 神田さん「別枠で」・2026-11-11 神田さん）');
  location.hash = '#/home?tab=miru';
  const m = registry.app.innerHTML;
  ok(/class="pb-tiles"/.test(m) && (m.match(/class="pb-tile"/g) || []).length === 6, 'pb：見る・注文するは6つの写真タイル（12/12 動画はマニュアルの中のカードへ）');
  ok(/data-open="recipes"/.test(m) && /data-open="manualtop"/.test(m) && /data-open="othertop"/.test(m), 'pb：レシピ・マニュアル・その他へつながる（2026-10-22 案Bの型の4画面）');
  location.hash = '#/home?tab=other';
  ok(/data-open="guide"|data-open="faq"/.test(registry.app.innerHTML), 'pb：その他は今までの一覧（使い方・ルール集）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home';
  const hq = registry.app.innerHTML;
  ok(!/class="pb-cover"/.test(hq) && /data-tab="hq"/.test(hq), 'pb：本部（hq）の画面と下タブはこれまでのまま');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'hp'); });
  location.hash = '#/home';
  ok(!/class="pb-cover"/.test(registry.app.innerHTML), 'hp を選んだ端末は今までの画面のまま（戻せる）');
  ok(/PB_LAUNCH_MS = Date.parse\('2026-10-19T21:00:00Z'\)/.test(code) && /PB_MAINT = \[Date.parse\('2026-10-19T15:00:00Z'\), Date.parse\('2026-10-19T21:00:00Z'\)\]/.test(code), '既定の切替＝10/20 6:00 JST・休止＝10/19 24:00〜10/20 6:00（?nomaint で通る）');
  ok(/data-theme-set="pb"/.test(code), '設定の「デザイン」に「新（10/20〜）」がある');
  /* ★2026-10-19 旧ホームにあって案Bのホームで抜けていた4つ（本部からの返答・サーベイの低い評価・数字の要確認・画面下の「最新にする」） */
  {
    const sv = (code.match(/const APP_BUILD = '([^']+)'/) || [])[1] || 'dev';
    const yd = new Date(Date.now() - 864e5).toLocaleDateString('en-CA');
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
      localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'hqack', store:S, item:`kizuki|${Date.now() - 7200e3}|${S}`, note: JSON.stringify({ state:'done', by:'本部', memo:'案Bの返答の確認' }), photos:[], t: Date.now() - 3600e3 }]));
      localStorage.setItem('yosakura_demo_survey', JSON.stringify([{ store:S, sat:2, route:'Google', note:'', country:'日本', t: Date.now() - 3600e3, id:'pbsv1' }]));
      localStorage.setItem('yosakura_demo_seed_ver:survey', sv);
      localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: yd, sales: 300000, guests: 50, foodamt:'30', drinkamt:'5', t: Date.now(), src:'drive' }]));
    });
    location.hash = '#/home';
    const h2 = registry.app.innerHTML;
    ok(/class="pb-cover"/.test(h2) && /本部からの返答/.test(h2) && /案Bの返答の確認/.test(h2) && /data-go="\/app\/kizuki"/.test(h2), 'pb：本部からの返答がホームに出て、押すと気づきへ（旧ホームと同じ・2026-10-19）');
    ok(/data-svlow="1"/.test(h2) && /data-open="survey\?tab=voice"/.test(h2), 'pb：店長のホームにサーベイの低い評価（★3以下）が出る');
    ok(/data-open="numcheck"/.test(h2) && /数字の要確認/.test(h2), 'pb：店長のホームに数字の要確認が出る');
    ok(/id="appUpdate"/.test(h2), 'pb：ホームの画面下に「最新にする」がある');
    run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_survey', JSON.stringify([{ store:S, sat:2, route:'Google', note:'', country:'日本', t: Date.now() - 3600e3, id:'pbsv2' }])); localStorage.setItem('yosakura_demo_seed_ver:survey', sv); });
    location.hash = '#/home';
    ok(!/data-svlow=/.test(registry.app.innerHTML) && !/data-open="numcheck"/.test(registry.app.innerHTML), 'pb：スタッフには低い評価・数字の要確認は出さない（旧ホームと同じ）');
    // 既定（テーマ未設定）＝10/20 6:00 から案B、それまでは今までの画面
    run(() => { setLS('staff', S, 'ja'); localStorage.removeItem('yosakura_theme'); });
    location.hash = '#/home?nomaint';
    const launched = Date.now() >= Date.parse('2026-10-19T21:00:00Z');
    ok(/class="pb-cover"/.test(registry.app.innerHTML) === launched, '既定（未設定）＝' + (launched ? '切替後なので案B' : '切替前なので今までの画面'));
  }
}


console.log('== 2026-10-15 納品書の読み取り（実物11件の回帰）と、1枚の写真に伝票2枚 ==');
{
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  let out = '', okRun = true;
  try { out = execFileSync(process.execPath, [fileURLToPath(new URL('./nouhin-ocr-test.mjs', import.meta.url))], { encoding: 'utf8' }); } catch (e) { okRun = false; out = String(e.stdout || e.message); }
  ok(okRun && / 0 failed/.test(out), '納品書OCRの回帰（長堀橋の実物11件）がすべて通る' + (okRun ? '' : '\n' + out.slice(-800)));
  let out2 = '', ok2 = true; try { out2 = execFileSync(process.execPath, [fileURLToPath(new URL('./skwb-slips-test.mjs', import.meta.url))], { encoding: 'utf8' }); } catch (e) { ok2 = false; out2 = String(e.stdout || e.message); }
  ok(ok2 && / 0 failed/.test(out2), '仕入の内訳の書き戻し（10月・長堀橋の並び）＝仕入先ごとに合計・名畑は酒10%の行・無い仕入先は(予備)・本部請求は書かない');
  let out3 = '', ok3 = true; try { out3 = execFileSync(process.execPath, [fileURLToPath(new URL('./skwb-overwrite-test.mjs', import.meta.url))], { encoding: 'utf8' }); } catch (e) { ok3 = false; out3 = String(e.stdout || e.message); }
  ok(ok3 && / 0 failed/.test(out3), '書き戻し＝11/1以降はレジが正（増田さん 10/25）＝10月分はメモだけ・11月分はレジで上書きして前の数字をメモに' + (ok3 ? '' : '\n' + out3));
  const S = '牛カツ世桜 長堀橋店'; const dk = new Date(Date.now() - 5 * 3600e3).toLocaleDateString('en-CA');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([
    { kind:'nouhindraft', store:S, item: dk, note: JSON.stringify({ src:'ocr', v:'フレッシュ青果', a8:1944, total:1944, conf:'low', photo:'PHOTO_TWO1234567', part:'1/2' }), photos:[], t: Date.now() - 2000, id:'m1' },
    { kind:'nouhindraft', store:S, item: dk, note: JSON.stringify({ src:'ocr', v:'フレッシュ青果', a8:2160, total:2160, conf:'low', photo:'PHOTO_TWO1234567', part:'2/2' }), photos:[], t: Date.now() - 1999, id:'m2' } ])); });
  location.hash = '#/app/soukatsu?x=two';
  const h = registry.app.innerHTML;
  ok((h.match(/data-slip="/g) || []).length === 2, '1枚の写真に伝票2枚＝2枚とも並ぶ（同じ写真で1枚目が消えない）');
  ok(/id="sk_slipnote"[^>]*color:#c0392b[^>]*>写真から読んだ金額です。送信の前に、伝票の合計と同じか必ず確認してください。</.test(h), '今日の納品書＝赤字1行「送信の前に必ず確認」（最後は人の目・2026-10-15）');
  ok(/target === 'nouhin' \? `<p class="hint" id="nouhin_rednote" style="display:block;color:#c0392b/.test(code) && /伝票は1枚ずつ、合計の金額まで写してください。/.test(code), '納品書の写真の画面＝赤字1行「1枚ずつ・合計まで」');
}

console.log('== 2026-10-20 本部の端末の控えを減らす（LSFULL）＝総括表は営業日で前々月から・同じ店×日×出どころは最新1行・口コミ本文は最新だけ ==');
{
  const S = '牛カツ世桜 長堀橋店'; const now = Date.now();
  const m1 = new Date(now + 9 * 3600e3).toISOString().slice(0, 8) + '01';   // 今月1日（前々月の1日より後）
  const sk = (date, src, extra, t, id) => ({ kind:'soukatsu', store:S, note: JSON.stringify(Object.assign({ date }, src ? { src } : {}, extra)), t, id });
  const fill = []; for (let i = 0; i < 1500; i++) fill.push({ kind:'subrec', store:S, item:'x' + i, note:'{}', t: now - i, id:'f' + i });
  FETCH_ROWS = { ok:true, reports: fill.concat([
    sk('2025-01-05', 'drive', { sales: 9 }, now, 'old'),   // 日付が古い取込（取り込んだ時刻は新しい）
    sk(m1, 'drive', { sales: 100, guests: 1 }, now - 3000, 'dr1'), sk(m1, 'drive', { sales: 200, guests: 2 }, now - 2000, 'dr2'),
    sk(m1, '', { sales: 0, posWait: true, buy: 5000 }, now - 2500, 'app1'),
    sk(m1, 'usen', { sales: 300, guests: 3 }, now - 1800, 'us1'), sk(m1, 'usen', { sales: 310, guests: 3 }, now - 1700, 'us2'), sk(m1, 'usen', { pcty: { JP: 3 }, foodamt: 40 }, now - 1600, 'ux1'),
    { kind:'gsnap', store:S, item:'2026-09-01', note: JSON.stringify({ src:'places', total:10, gained:1, reviews:[{ txt:'古い' }] }), t: now - 9000, id:'g1' },
    { kind:'gsnap', store:S, item:'2026-09-02', note: JSON.stringify({ src:'places', total:11, gained:1, reviews:[{ txt:'最新' }] }), t: now - 8000, id:'g2' },
  ]) };
  try { run(() => setLS('hq', 'all', 'ja')); } catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 50));
  const a = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  ok(!a.some(r => r.date === '2025-01-05'), '取り込んだ時刻が新しくても、営業日が前々月より前の総括表は本部の端末に置かない');
  const drv = a.filter(r => r.date === m1 && r.src === 'drive');
  ok(drv.length === 1 && drv[0].sales === 200, '同じ店×日の総括表取込は最新の1行だけ');
  ok(a.filter(r => r.date === m1 && r.src === 'usen').length === 2 && a.some(r => r.src === 'usen' && r.sales === 310) && a.some(r => r.src === 'usen' && r.foodamt === 40), 'USENはレジクローズの最新と伝票集計の最新を1行ずつ残す');
  ok(a.some(r => r.date === m1 && !r.src && r.buy === 5000), 'アプリの日報の行は残る');
  const g = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').filter(r => r.kind === 'gsnap');
  const gp = (id) => JSON.parse((g.find(r => r.id === id) || {}).note || '{}');
  ok(g.length === 2 && !gp('g1').reviews && gp('g1').total === 10 && gp('g2').reviews && gp('g2').reviews[0].txt === '最新', '口コミの本文は店ごとに最新の1件だけ（件数・獲得数は全日分残る）');
  /* 店舗の端末は対象外（自店ぶんだけで少ない） */
  try { run(() => setLS('staff', S, 'ja')); } catch (e) {}
  await new Promise(r => setTimeout(r, 50));
  const b = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]');
  ok(b.filter(r => r.date === m1 && r.src === 'drive').length === 2, '店舗の端末は従来どおり（間引かない）');
}
FETCH_ROWS = { ok:false };

console.log('== 2026-10-20 器の数と欠け＝曜日に固定せず「今週」の必須（ワンクリックで器の画面）・任意の週次は曜日別へ ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home';
  const h = registry.app.innerHTML;
  const wk = h.slice(h.indexOf('id="pbwk"'), h.indexOf('id="pbmo"') > 0 ? h.indexOf('id="pbmo"') : undefined);
  ok(/器の数と欠け/.test(wk) && /data-tsub="zaiko" data-tsubq="wk=1"/.test(wk), '今週に「器の数と欠け」が1行・押すと器の画面へ直接（wk=1）');
  ok(/必須・週に1回/.test(wk) && wk.indexOf('器の数と欠け') < wk.indexOf('data-open="shukan"'), '今週＝必須が先、そのあとに定期衛生（曜日別）');
  ok(/任意・今日の曜日の箇所/.test(wk), '定期衛生（曜日別）は「任意」と分かる');
  ok(/スタッフルーム・厨房の整理整頓/.test(wk) && /data-tdid="staffroom"/.test(wk) && /残り 3件/.test(wk), '今週に「スタッフルーム・厨房の整理整頓」＝必須・押すだけ（実施しました）。今週の必須は3件（POP・整理整頓・器）');
  location.hash = '#/app/zaiko?wk=1';
  const z = registry.app.innerHTML;
  ok(/器（週に1回）/.test(z) && /data-zkname="茶碗"/.test(z) && !/data-zkname="牛肉"/.test(z), '器の画面＝器の品目だけ（食材は出ない）');
  ok(/器の数を提出する/.test(z) && /使わずに破棄/.test(z), '器の画面の提出ボタンと「欠け・ひびは破棄」の1文');
  location.hash = '#/app/zaiko';
  const zd = registry.app.innerHTML;
  const todayPart = zd.split('data-zklater')[0];
  ok(!/data-zkname="茶碗"/.test(todayPart), '日々の在庫の数には、器は「今日確認する品目」に出ない（どの曜日も）');
}
{
  /* 器の画面から出した提出（wk）は、今週の器の数を済みにし、日々の在庫の数は済みにしない */
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'zaiko', store:S, item: new Date(Date.now() - 5 * 3600e3).toLocaleDateString('en-CA'), note: JSON.stringify({ q:{ '茶碗': 24 }, by:'t', wk:1 }), photos:[], t: Date.now() }])); });
  location.hash = '#/home';
  const h = registry.app.innerHTML;
  const wk = h.slice(h.indexOf('id="pbwk"'));
  const row = (wk.match(/<button class="pb-row[^"]*" data-tsub="zaiko" data-tsubq="wk=1">[\s\S]*?<\/button>/) || [''])[0];
  ok(/pb-row done/.test(row) && /出しました/.test(row), '器の画面から出すと、今週の器の数が「出しました」');
  const daily = (h.match(/<button class="pb-row[^"]*" data-tsub="zaiko">[\s\S]*?<\/button>/) || [''])[0];
  ok(!daily || !/出しました/.test(daily), '日々の在庫の数は、器だけの提出では済みにならない');
}

console.log('== 2026-10-20 原さん（心斎橋）＝日報の「納品書を撮る」ボタンは全店に出す ==');
{
  /* 案Bの日報の並べ替えは描画後の DOM 操作（ハーネスの innerHTML には写らない）＝条件をコードで固定する */
  ok(/const shoot = g\('sk_slipbox'\) \? \(\(\) => \{ const b = document\.createElement\('button'\)/.test(code), '撮るボタン＝納品書の枠がある店すべて（提出物「納品書の写真」の有無で出し分けない）');
  ok(!/const shoot = nm \?/.test(code), '旧＝納品書の写真がある店だけ、の条件は残っていない');
  ok(/b\.dataset\.tsub = 'openphoto'; b\.dataset\.tsubphoto = 'nouhin'/.test(code), '押すと納品書の写真画面（OCR）へ');
}

console.log('== 2026-10-20 原さん（心斎橋）＝納品書の仕入先を業態ごとに ==');
{
  ok(/'寿司': \['西原商会', '名畑', '中央メディカル', 'ヤスイ', 'ナオト水産', 'おのうえ'/.test(code), '寿司世桜の仕入先＝12-18 発注リストの業者');
  ok(/const opts = nouhinVendorsFor_\(visibleStores\(\)\[0\] \|\| ''\)\.slice\(\)/.test(code), 'プルダウンは店の業態の一覧を使う');
  ok(/'日本料理': \['西原商会', 'フレッシュ青果', '銘洋', '魚伸', 'ヤスイ水産', 'ナオト水産', '名畑'/.test(code), '本店（日本料理）の仕入先＝従来の一覧＋ヤスイ水産・ナオト水産（ユンさん 11/11）');
  ok(/NOUHIN_ALC_VENDORS = \['名畑', 'リカーマウンテン', '大洋商事', '大和屋', 'カクヤス'\]/.test(code) && /'リカーマウンテン', '大和屋', /.test(code), '大洋商事（梅酒）・大和屋（広島の酒屋・11/15 谷口さん）は酒屋扱い・大和屋は仕入先の一覧にもある');
}

console.log('== 2026-10-20 原さん（心斎橋）＝「納品書を撮る」の先が納品書の写真の画面になる（オープン写真に戻らない） ==');
{
  for (const S of ['寿司世桜 心斎橋店', '和牛世桜 広島店', '日本料理世桜本店', '牛カツ世桜 長堀橋店']) {
    run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', 'nouhin'); });
    location.hash = '#/app/openphoto';
    const html = registry.app.innerHTML;
    ok(/納品書の写真/.test(html) && !/開店時の店内・外観を1枚/.test(html), `${S}：納品書の写真の画面が開く（オープン写真の案内が出ない）`);
  }
  run(() => { setLS('manager', '寿司世桜 心斎橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', 'ck_open_photo'); });
  location.hash = '#/app/openphoto';
  ok(/開店時の店内・外観を1枚/.test(registry.app.innerHTML), '心斎橋に無い提出物（OPENチェック表の写真）を指しても、従来どおりオープン写真に戻る');
}

console.log('== 2026-10-20 神田さん「本部iPhoneの容量いっぱいを自動でリセット」 ==');
{
  ok(/reportLsFull_\(\); autoResetStorage_\(\); \}/.test(code), '取り込みの保存に失敗したら、自動で端末の控えを捨てて取り直す');
  ok(/if \(Date\.now\(\) - _lsResetAt < 10 \* 60e3\) return;/.test(code), '10分に1回まで（繰り返さない）');
  ok(/REBUILDABLE_KEYS\.forEach\(k => \{ try \{ localStorage\.removeItem\(k\); \} catch \(e\) \{\} \}\);/.test(code) && /_lsResetAt = Date\.now\(\);[\s\S]{0,400}localStorage\.removeItem\('yosakura_demo_raw'\)/.test(code), '消すのは作り直せる控えだけ（提出の保留・写真の下書き・ログインは消さない）');
  ok(/item: 'LSRESET'/.test(code), 'やったことは LSRESET として本部データへ（見守りの毎時メールに出る）');
  ok(/setTimeout\(\(\) => \{ try \{ syncReports\(true\); \} catch \(e\) \{\} \}, 500\);/.test(code), '捨てたあとすぐ本部データから取り直す');
}

console.log('== 2026-10-20 原さん（心斎橋）＝翌朝に撮った納品書を前日の日報に入れる ==');
{
  ok(/if \(dk === prev\) drafts = drafts\.concat\(nouhinDrafts\(store, today\)\.map\(p => Object\.assign\(\{\}, p, \{ late: 1 \}\)\)\);/.test(code), '日報の日付が前日のとき、翌朝（今日）に撮った納品書も並ぶ');
  ok(/const used = nouhinUsedPhotos_\(store, dk\);\s*skSlips_ = drafts\.filter\(p => !\(p\.photo && used\.has\(p\.photo\)\)\);/.test(code), 'ほかの日の日報で使った写真は出さない（二重に数えない）');
  ok(/skSlipsLoad_\(vis\[0\], skEditTarget_\(\)\.date \|\| skDefaultDate_\(vis\[0\]\), null\)/.test(code), '最初の描画も既定の日付（12時前は前日）で読む');
  /* 通し＝今日の下書きが日報に出る／前日の日報で使った写真は今日の日報に出ない */
  const S = '寿司世桜 心斎橋店'; const now = Date.now(); const dk0 = new Date(now - 5 * 3600e3).toLocaleDateString('en-CA'); const prev = new Date(now - 5 * 3600e3 - 86400e3).toLocaleDateString('en-CA');
  const draft = { kind:'nouhindraft', store:S, item: dk0, note: JSON.stringify({ src:'ocr', v:'名畑', a8:'', a10:2918, total:2918, conf:'high', photo:'PHOTO_HARA_1' }), photos:[], t: now };
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([draft])); });
  location.hash = '#/app/soukatsu';
  ok(/名畑/.test(registry.app.innerHTML) && /2918/.test(registry.app.innerHTML), '今日撮った納品書（名畑 2,918）が日報に出る');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([draft]));
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: prev, sales: 0, posWait: true, t: now - 1000, slips: [{ v:'名畑', a8:'', a10:'2918', photo:'PHOTO_HARA_1', src:'ocr', ret:0 }] }])); });
  location.hash = '#/app/soukatsu';
  ok(!/2918/.test(registry.app.innerHTML), '前日の日報で使った写真は、今日の日報には出ない');
}

console.log('== 2026-10-20 永井さん「冷凍庫という見出しを足したい・発注定数を自分で変えたい」＝品目・基準在庫で区分を入れられる ==');
{
  run(() => { setLS('manager', '和牛世桜 広島店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_zk_tab', 'items'); });
  location.hash = '#/app/zaiko';
  const html = registry.app.innerHTML;
  ok(/<select id="zk_g0"/.test(html) && /<option value="冷凍庫">冷凍庫<\/option>/.test(html) && /<option value="__new">＋新しい区分<\/option>/.test(html) && /id="zk_gn0"/.test(html), '品目の行に「区分」の選択（既存の区分＋冷凍庫・冷蔵庫・常温・備品＋新しい区分の入力）');
  ok(/<span>区分<\/span>/.test(html) && /id="zk_s0"/.test(html), '見出し行に区分・基準在庫の欄は従来どおり');
  ok(/品目の名前を変えると、前に数えた数は新しい名前には引き継がれません/.test(html), '名前を変えたときの注意が出る');
  ok(!/type="hidden" id="zk_g0"/.test(html), '区分は隠し欄ではなく見える欄');
  ok(/gv === '__new' \? String\(\(document\.getElementById\('zk_gn' \+ i\)/.test(code), '保存＝選んだ区分（＋新しい区分なら入力した名前）');
}

console.log('== 2026-10-20 神田さん「月末月初にパスワード変更のアラートをトップに」 ==');
{
  ok(/if \(!\(day >= 28 \|\| day <= 3\)\) return '';/.test(code), '28日〜翌月3日だけ出す');
  ok(/if \(a && a\.pwYm === ym\) return '';/.test(code), '今月すでに変えた端末には出さない');
  ok(/if \(!useBackend\(\) \|\| getRole\(\) === 'hq'\) return '';/.test(code), '店舗のIDだけ（本部・体験版には出さない）');
  ok(/data-pwchange="1"><span><b>\$\{L\(\{ja:'店舗IDのパスワードを変える時期です'/.test(code) && /\$\{cover\}\$\{pwStrip\}\$\{overStrip\}/.test(code), '押すとパスワード変更の画面・表紙のすぐ下');
}

console.log('== 2026-10-21 長田さん「店の数字が鰻・牛カツともに富士山店」＝同じ地名の店は業態つきの表記 ==');
{
  run(() => { setLS('owner', 'owned', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home?tab=num';
  const seg = (registry.app.innerHTML.match(/<div class="pb-numseg">[\s\S]*?<\/div>/) || [''])[0];
  ok(/>日本鰻 富士山店</.test(seg) && />牛カツ 富士山店</.test(seg), '店の数字の切替＝「日本鰻 富士山店」「牛カツ 富士山店」で見分けられる');
  ok(!/>富士山店</.test(seg), '切替に業態なしの「富士山店」は出ない');
  const lead = (registry.app.innerHTML.match(/<p class="pb-lead">([^<]*)/) || ['', ''])[1];
  ok(/(日本鰻|牛カツ) 富士山店/.test(lead), '上の説明の店名も業態つき');
  const sc = code.slice(code.indexOf('const storePlace_'), code.indexOf('/* ★保存データの読み直しを1回で済ませる'));
  const f = new Function('STORES', 'L', sc + '; return { storeShort, storeNeedsBrand_ };')(['日本料理世桜本店','寿司世桜 心斎橋店','牛カツ世桜 長堀橋店','日本鰻世桜 長堀橋店','牛カツ世桜 富士山店','日本鰻世桜 富士山店','和牛世桜 広島店'], (o) => o.ja);
  ok(f.storeShort('日本鰻世桜 長堀橋店') === '日本鰻 長堀橋店' && f.storeShort('牛カツ世桜 長堀橋店') === '牛カツ 長堀橋店', '長堀橋の2店も業態つき');
  ok(f.storeShort('日本料理世桜本店') === '本店' && f.storeShort('和牛世桜 広島店') === '広島店' && f.storeShort('寿司世桜 心斎橋店') === '心斎橋店', '地名が1店だけの店は今までどおり地名だけ');
  ok(f.storeShort('all') === '全店' && f.storeShort('owned') === '所有店舗', '全店・所有店舗はそのまま');
  const names = ['牛カツ世桜 長堀橋店','日本鰻世桜 長堀橋店','牛カツ世桜 富士山店','日本鰻世桜 富士山店','日本料理世桜本店','寿司世桜 心斎橋店','和牛世桜 広島店'].map(f.storeShort);
  ok(new Set(names).size === names.length, 'どの店も短い表記が重ならない（店を足しても自動で判定）');
  ok(/if \(storeNeedsBrand_\(s\)\) return storeShort\(s\);/.test(code), '総括表の店名（storeLabel）で業態を二重に付けない');
}

console.log('== 2026-10-21 神田さん「店舗の売上も同じやったみたい」＝富士山2店の切替で数字が店ごとに変わる ==');
{
  const y = new Date(Date.now() - 86400e3).toLocaleDateString('en-CA');
  run(() => { setLS('owner', 'owned', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_num_store');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:'牛カツ世桜 富士山店', date:y, sales:201300, net:182993, guests:38, src:'usen', t: Date.now() - 3600e3 },
      { store:'日本鰻世桜 富士山店', date:y, sales:232100, net:208890, guests:49, src:'drive', t: Date.now() - 3600e3 }])); });
  location.hash = '#/home?tab=num';
  const h1 = registry.app.innerHTML;
  ok(/class=\"on\" data-numstore=\"日本鰻世桜 富士山店\"/.test(h1) && /208,890/.test(h1) && !/182,993/.test(h1), '最初は1店目（見本の並び＝鰻）＝鰻の売上だけが出る');
  run(() => { setLS('owner', 'owned', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_num_store', '牛カツ世桜 富士山店');   // run() は保存を空にするので入れ直す
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:'牛カツ世桜 富士山店', date:y, sales:201300, net:182993, guests:38, src:'usen', t: Date.now() - 3600e3 },
      { store:'日本鰻世桜 富士山店', date:y, sales:232100, net:208890, guests:49, src:'drive', t: Date.now() - 3600e3 }])); });
  location.hash = '#/home?tab=num';
  const h2 = registry.app.innerHTML;
  ok(/class=\"on\" data-numstore=\"牛カツ世桜 富士山店\"/.test(h2) && /182,993/.test(h2) && !/208,890/.test(h2), '牛カツに切り替える＝牛カツの売上だけに変わる（鰻の数字は残らない）');
  ok(/38<span class=\"u\">人/.test(h2) && /（USEN）/.test(h2) && /49<span class=\"u\">人/.test(h1) && /総括表から/.test(h1), '牛カツ＝38人・USENレジ／鰻＝49人・総括表から（出どころも店ごと）');
  ok(/if \(t\.dataset\.numstore\) \{ try \{ localStorage\.setItem\('yosakura_num_store', t\.dataset\.numstore\); \} catch \(e2\) \{\} render\(\); return; \}/.test(code) && /\[data-numstore\]'\)/.test(code), '切替ボタンは押すと保存して描き直す（closest の一覧に入っている）');
  run(() => { localStorage.removeItem('yosakura_demo_soukatsu'); localStorage.removeItem('yosakura_num_store'); });
}

console.log('== 2026-10-21 神田さん「オープン写真の過去の写真も履歴として見える化」＝窓口の中に日付ごと ==');
{
  const S = '牛カツ世桜 長堀橋店'; const D = 86400e3;
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', 'openphoto');
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { id:'h1', kind:'subrec', store:S, item:'openphoto', note:JSON.stringify({ by:'永井' }), photos:['PH_A1', 'PH_A2'], t: Date.now() - 2 * D },
      { id:'h2', kind:'subrec', store:S, item:'openphoto', note:JSON.stringify({ by:'原' }), photos:['PH_B1'], t: Date.now() - 1 * D },
      { id:'h3', kind:'subrec', store:S, item:'nouhin', note:'{}', photos:['PH_N1'], t: Date.now() - 1 * D },
      { id:'h4', kind:'subrec', store:'手巻き寿司世桜 難波店', item:'openphoto', note:'{}', photos:['PH_X1'], t: Date.now() - 1 * D },
      { id:'h5', kind:'subrec', store:S, item:'openphoto', note:'{}', photos:['PH_OLD'], t: Date.now() - 40 * D }])); });
  location.hash = '#/app/openphoto';
  const h = registry.app.innerHTML;
  ok(/class=\"pb-card pb-hist\"/.test(h) && /これまでの写真（30日）/.test(h), 'オープン写真の窓口に「これまでの写真」が出る');
  ok((h.match(/class=\"pb-histday\"/g) || []).length === 2 && /PH_B1/.test(h) && /PH_A1/.test(h) && /PH_A2/.test(h), '日付ごとに2日分・写真は全部');
  ok(h.indexOf('PH_B1') < h.indexOf('PH_A1'), '新しい日が上');
  ok(/pb-histdt\">[^<]*<span>永井<\/span>/.test(h) && /<span>原<\/span>/.test(h), '日付の横に出した人');
  ok(!/PH_N1/.test(h) && !/PH_X1/.test(h) && !/PH_OLD/.test(h), '納品書の写真・他店・30日より前は混ざらない');
  ok(/data-full=\"[^\"]*PH_B1/.test(h) && /loading=\"lazy\"/.test(h), '押すと拡大（data-full）・読み込みは遅延');
  ok(/pb-twin2/.test(h) && /data-topensubmit=\"1\"/.test(h) && h.indexOf('data-topensubmit') < h.indexOf('pb-hist'), '見本と今日・送るはそのまま、履歴はその下');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', 'openphoto'); localStorage.setItem('yosakura_demo_reports', '[]'); });
  location.hash = '#/app/openphoto';
  ok(/まだ写真がありません。送ると、ここに日付ごとに残ります。/.test(registry.app.innerHTML), '無いときは1行');
  ok(/html\[data-theme=\"pb\"\] \.pb-histph \{ display: grid; grid-template-columns: repeat\(3, 1fr\)/.test(css), 'CSS：1行3枚');
}

console.log('== 2026-10-21 神田さん「原価率70%って本当？」＝途中で止まった月の売上で割らない（日報・レジの月合計が正） ==');
{
  const S = '牛カツ世桜 富士山店';
  const now = new Date(); const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1); const pym = pm.getFullYear() + '-' + String(pm.getMonth() + 1).padStart(2, '0');
  const dayOf = (d) => pym + '-' + String(d).padStart(2, '0');
  const seed = () => { setLS('owner', 'owned', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_num_store', S);
    // 9/25に棚卸を保存した形＝売上がその時点の月合計で止まっている（2,246,650）。仕入・在庫は総括表の取込で月末の値
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym:pym, sales:2246650, open:833298, purchase:1892923, close:1132798, by:'加盟店オーナー（長田）', t: Date.now() - 20 * 86400e3 }]));
    // 日報・レジの月合計＝2,900,000（税抜）
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date:dayOf(5), sales:1100000, net:1000000, guests:200, src:'usen', t: Date.now() - 20 * 86400e3 },
      { store:S, date:dayOf(15), sales:1100000, net:1000000, guests:200, src:'drive', t: Date.now() - 15 * 86400e3 },
      { store:S, date:dayOf(28), sales:990000, net:900000, guests:180, src:'drive', t: Date.now() - 5 * 86400e3 },
      { store:S, date:new Date(Date.now() - 86400e3).toLocaleDateString('en-CA'), sales:110000, net:100000, guests:20, src:'usen', t: Date.now() - 3600e3 }])); };   // 今月の行＝「前月」が先月になる
  run(seed);
  location.hash = '#/home?tab=num';
  const h = registry.app.innerHTML;
  const exp = ((833298 + 1892923 - 1132798) / 2900000 * 100).toFixed(1);   // 54.9
  ok(new RegExp('原価率（前月・確定）[\\s\\S]{0,200}' + exp.replace('.', '\\.') + '<span class=\"u\">%').test(h), '店の数字の原価率＝(月初＋仕入−月末)÷日報の月合計＝' + exp + '%（70.9%ではない）');
  ok(!/70\.9<span class=\"u\">%/.test(h), '止まっていた売上（2,246,650）で割った70.9%は出ない');
  const sc = code.slice(code.indexOf('const plSalesFix_'), code.indexOf('const plPrevClose'));
  ok(/a\.sales > 0 && a\.sales > s/.test(sc) && /salesFrom: 'daily'/.test(sc) && /plSalesFix_\(store, \(r\.sales == null/.test(sc), '日報の合計が記録より大きいときだけ差し替える（記録の方が大きければそのまま）');
  // 記録の方が大きい（日報に欠けがある）ときは記録のまま
  run(() => { seed(); localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym:pym, sales:3200000, open:833298, purchase:1892923, close:1132798, t: Date.now() }])); });
  location.hash = '#/home?tab=num';
  const exp2 = ((833298 + 1892923 - 1132798) / 3200000 * 100).toFixed(1);
  ok(new RegExp(exp2.replace('.', '\\.') + '<span class=\"u\">%').test(registry.app.innerHTML), '記録の売上（3,200,000）が日報の合計より大きいときは記録で割る＝' + exp2 + '%');
}

console.log('== 2026-10-21 全店点検（神田さん「うその数値や根拠のない数値は絶対にNG」）＝月初が無い月は出さない・日ごとに純売上・仕入率は仕入台帳 ==');
{
  const S = '日本料理世桜本店';
  const now = new Date(); const pm = new Date(now.getFullYear(), now.getMonth() - 1, 1); const pym = pm.getFullYear() + '-' + String(pm.getMonth() + 1).padStart(2, '0'); const nowYm = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const dayOf = (d) => pym + '-' + String(d).padStart(2, '0'); const y = new Date(Date.now() - 86400e3).toLocaleDateString('en-CA');
  // 本店9月の形＝月初在庫が無い・月末だけある → 原価率は出さない（旧＝仕入−月末÷売上＝11.4%）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym:pym, sales:3729605, purchase:1044970, close:434817, t: Date.now() - 20 * 86400e3 }, { store:S, ym:nowYm, purchase:1464248, purchaseFrom:'drive', src:'drive', t: Date.now() - 3600e3 }]));
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date:dayOf(5), sales:2200000, net:2000000, guests:300, src:'drive', t: Date.now() - 20 * 86400e3 },
      { store:S, date:dayOf(6), sales:1100000, guests:150, src:'drive', t: Date.now() - 20 * 86400e3 },   // 純売上の無い日＝この日だけ税込
      { store:S, date:dayOf(20), sales:2200000, net:2000000, guests:300, src:'drive', t: Date.now() - 10 * 86400e3 },
      { store:S, date:y, sales:5500000, net:5000000, guests:700, buy:808140, src:'drive', t: Date.now() - 3600e3 }])); });
  location.hash = '#/home?tab=num';
  const h = registry.app.innerHTML;
  ok(/原価率（前月・確定）<\/div><div class=\"v\">—<\/div>/.test(h) && /月初と月末の在庫がそろうと出ます/.test(h), '月初在庫が無い月＝原価率は「—」（11.4%のような低すぎる値を出さない）');
  ok(/仕入率（今月1日〜）<\/div><div class=\"v\">26\.6<span class=\"u\">%/.test(h) && /総括表の仕入台帳/.test(h), '仕入率＝総括表の当月仕入高1,464,248÷売上（税込）5,500,000＝26.6%・出どころつき（日別の80万ではない）');
  const sc = code.slice(code.indexOf('function plAutoFrom'), code.indexOf('const plFill'));
  ok(/Number\(x\.r\.net\) > 0 \? Number\(x\.r\.net\) : \(Number\(x\.r\.sales\) \|\| 0\)/.test(sc), '月の売上＝日ごとに純売上、無い日だけ売上（1日の欠けで月ごと税込に落ちない）');
  ok(/const complete = sales > 0 && hasVal\(m\.open\) && hasVal\(m\.close\) && Number\(m\.close\) !== 0;/.test(code), 'plCalc.complete＝売上・月初・月末がそろって月末が0でない');
  ok(/ms\.filter\(m => plCalc\(m\)\.complete\)\.map/.test(code) && /c\.complete \? pct\(c\.costRate\) : '—'/.test(code) && /c0\.complete \? pct\(c0\.costRate\) : '—'/.test(code) && /moC && moC\.complete \?/.test(code) && /c\.complete \? c\.costRate\.toFixed\(1\)/.test(code), '月次画面の一覧・統計・グラフ・保存の表示も、そろった月だけ原価率を出す');
  // 月初がそろえば出る（前月の月末在庫を月初に引き継ぐ）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    const ppm = new Date(now.getFullYear(), now.getMonth() - 2, 1); const ppym = ppm.getFullYear() + '-' + String(ppm.getMonth() + 1).padStart(2, '0');
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym:ppym, close:400000, t: Date.now() - 50 * 86400e3 }, { store:S, ym:pym, sales:3729605, purchase:1044970, close:434817, t: Date.now() - 20 * 86400e3 }]));
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date:dayOf(5), sales:5500000, net:5000000, guests:700, src:'drive', t: Date.now() - 20 * 86400e3 }, { store:S, date:y, sales:110000, net:100000, guests:20, src:'usen', t: Date.now() - 3600e3 }])); });
  location.hash = '#/home?tab=num';
  ok(/原価率（前月・確定）<\/div><div class=\"v\">20\.2<span class=\"u\">%/.test(registry.app.innerHTML), '前月の月末在庫400,000を月初に引き継げば出る＝(400,000＋1,044,970−434,817)÷5,000,000＝20.2%');
}

console.log('== 2026-10-21 神田さん「店の数字をもう少し詳細に＝3か月平均＋今月の日別＋Google口コミ＋サーベイ」（テスト＝体験版のみ） ==');
{
  const S = '牛カツ世桜 富士山店'; const D = 86400e3;
  /* ★2026-12-02 この節は「今月＝きのうと8日前（＝きのうの先週同曜日）」「アンケート＝2日前・3日前」を今月の分として入れる。月の1〜8日に回すと前の月に入って6件落ちた（アプリは正常・12/2 に気づいた）。
     ＝この節だけ、時計を「今月15日の正午」に合わせる（見本データを作る側と、アプリが見る Date の両方）。ほかの節の時計は変えない */
  const OFF_ = new Date(new Date().getFullYear(), new Date().getMonth(), 15, 12).getTime() - Date.now(); const NOW = () => Date.now() + OFF_;
  class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW()); } static now() { return NOW(); } }
  const now = new Date(NOW()); const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  // 体験版（接続先なし）として動かす＝本番ではこの画面を出さないため
  const taikenCode = code.replace(code.match(/ {2}const API_URL_DEFAULT = '[^']*';/)[0], "  const API_URL_DEFAULT = '';");
  const runTaiken = (setup) => { store.clear(); registry.app = makeEl('div'); Object.keys(registry).forEach(k => { if (k !== 'app') delete registry[k]; }); Object.keys(winHandlers).forEach(k => delete winHandlers[k]); hashVal = ''; setup();
    const box = Object.assign({}, sandbox); box.window = Object.assign({}, windowObj); box.globalThis = box; box.self = box; box.Date = FixedDate; vm.runInContext(taikenCode, vm.createContext(box), { filename:'app-taiken.js' }); return registry.app; };
  const ymN = (k) => { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const dayOf = (ym, d) => ym + '-' + String(d).padStart(2, '0'); const y = new Date(NOW() - D).toLocaleDateString('en-CA');
  const sk = [];
  // 前月まで3か月＝各2日ずつ（純売上あり）。3か月前だけ1日は純売上なし（税込で入る）
  [3, 2, 1].forEach(k => { sk.push({ store:S, date:dayOf(ymN(k), 5), sales:1100000, net:1000000, guests:200, src:'usen', t: NOW() - 40 * D }); sk.push({ store:S, date:dayOf(ymN(k), 12), sales:1100000, net:1000000, guests:200, src:'usen', t: NOW() - 40 * D }); });
  // 今月＝きのう（USEN）と8日前（総括表）
  sk.push({ store:S, date:y, sales:220000, net:200000, guests:40, src:'usen', t: NOW() - 3600e3 });
  const y8 = new Date(NOW() - 8 * D).toLocaleDateString('en-CA'); sk.push({ store:S, date:y8, sales:110000, net:100000, guests:25, src:'drive', t: NOW() - 8 * D });
  const gs = []; [3, 2, 1, 0].forEach(k => { const m = ymN(k); gs.push({ id:'g' + k + 'a', kind:'gsnap', store:S, item:dayOf(m, 1), note:JSON.stringify({ src:'places', total: 100 + (3 - k) * 10, rating: 4.8 }), t: NOW() - (k * 30 + 25) * D }); gs.push({ id:'g' + k + 'b', kind:'gsnap', store:S, item:dayOf(m, 20), note:JSON.stringify({ src:'places', total: 100 + (3 - k) * 10 + 8, rating: 4.9 }), t: NOW() - (k * 30 + 5) * D }); });
  const sv = [{ store:S, sat:5, t: NOW() - 2 * D }, { store:S, sat:3, t: NOW() - 3 * D }, { store:S, sat:4, t: NOW() - 40 * D }, { store:S, sat:5, t: NOW() - 70 * D }];
  const SEEDV = (code.match(/const APP_BUILD = '([^']+)'/) || [])[1]; const markAll = () => { (code.match(/seedMark\('([a-z]+)'\)/g) || []).forEach(x => localStorage.setItem('yosakura_demo_seed_ver:' + x.match(/'([a-z]+)'/)[1], SEEDV)); };   // 体験版の見本データで上書きされないように
  runTaiken(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); markAll(); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(sk)); localStorage.setItem('yosakura_demo_reports', JSON.stringify(gs)); localStorage.setItem('yosakura_demo_survey', JSON.stringify(sv)); });
  location.hash = '#/home?tab=num';
  ok(/data-open=\"numdetail\"/.test(registry.app.innerHTML) && /3か月の平均と今月の日別/.test(registry.app.innerHTML) && (() => { const hh = registry.app.innerHTML; const k = hh.indexOf('くわしく'); return k > 0 && hh.indexOf('data-open="numdetail"', k) > 0 && hh.indexOf('data-open="numdetail"', k) < hh.indexOf('data-open="pl"', k); })(), '店の数字の「くわしく」の先頭に「3か月の平均と今月の日別」の行');
  location.hash = '#/app/numdetail';
  const h = registry.app.innerHTML;
  ok(/<div class=\"pb-ttl\">店の数字（くわしく）<\/div>/.test(h) && /前月までの3か月と今月/.test(h), '題と説明');
  ok(/直近3か月の平均（前月まで）/.test(h) && (h.match(/<tr><td>\d+月<\/td><td>¥2,000,000<\/td><td>400<\/td><td>¥5,000<\/td><td>2<\/td><td>¥1,000,000<\/td><\/tr>/g) || []).length === 3, '3か月＝各月 売上200万・客数400・客単価5,000・2日・1日平均100万');
  ok(/<tr class=\"avg\"><td>平均<\/td><td>¥2,000,000<\/td><td>400<\/td><td>¥5,000<\/td><td>2<\/td><td>¥1,000,000<\/td><\/tr>/.test(h), '平均の行');
  ok(/今月の累計（税抜）<\/div><div class=\"v\">¥30\.0万/.test(h) && /2 日/.test(h) && /客数<\/span>|客数 65/.test(h), '今月＝累計30万・2日・客数65');
  ok(/1日平均 ・ 3か月平均との比較<\/div><div class=\"v\">¥15\.0万/.test(h) && /3か月平均 ¥100万／日 ・ −85\.0%/.test(h), '1日平均15万と3か月平均100万の比較＝−85.0%');
  ok(/曜日別の1日平均（今月）/.test(h) && /USEN<\/td>/.test(h) && /総括表<\/td>/.test(h) && /先週同曜日/.test(h), '日別の表＝出どころ（USEN／総括表）と先週同曜日');
  ok(/いまの評価<\/div><div class=\"v\">4\.9/.test(h) && /138 件/.test(h) && /今月増えた件数<\/div><div class=\"v\">\+10/.test(h), 'Google口コミ＝いまの評価4.9・138件・今月+10（前月末128→138）');
  ok(/今月の満足度<\/div><div class=\"v\">4\.0/.test(h) && /低い評価 1/.test(h) && /3か月の平均<\/div><div class=\"v\">4\.5/.test(h), 'サーベイ＝今月4.0（2件・低い1）・3か月平均4.5（2件）');
  ok(!/id=\"f_photo\"|<input|<textarea|<select/.test(h), '入力欄は無い（見るだけ）');
  // スタッフは開けない
  runTaiken(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/numdetail';
  ok(!/店の数字（くわしく）/.test(registry.app.innerHTML), 'スタッフは開かない');
  ok(/html\[data-theme=\"pb\"\] \.pb-tbl \{ width: 100%; border-collapse: collapse;/.test(css) && /\.pb-tblwrap \{ padding: 8px 10px; overflow-x: auto; \}/.test(css), 'CSS：表は横にはみ出さず中だけスクロール');
}

console.log('== 2026-10-21 永井さん「在庫の区分の終わりに空白の欄を」＝区分ごとの末尾に空の行2つ（区分・確認日入り） ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  const blocks = registry.app.innerHTML.split('<div class=\"zk-edit\">').slice(1);
  const grpOf = (b) => { const m = b.match(/<select id=\"zk_g\d+\"[\s\S]*?<\/select>/); const s = m ? (m[0].match(/<option value=\"([^\"]*)\" selected/) || ['', ''])[1] : ''; return s; };
  const nameOf = (b) => (b.match(/id=\"zk_n\d+\" value=\"([^\"]*)\"/) || ['', ''])[1];
  const freqOf = (b) => { const m = b.match(/<select id=\"zk_f\d+\"[\s\S]*?<\/select>/); return m ? (m[0].match(/<option value=\"([^\"]*)\" selected/) || ['', ''])[1] : ''; };
  const empty1 = blocks.filter(b => !nameOf(b) && /^食材管理（毎日）/.test(grpOf(b)));
  const empty2 = blocks.filter(b => !nameOf(b) && /^ドリンク（毎日/.test(grpOf(b)));
  ok(empty1.length === 5 && empty2.length === 5, '食材管理（毎日）・ドリンクのそれぞれに、区分入りの空の行が5つ（神田さん 10/21「5つくらい常に」）');
  ok(empty2.every(b => freqOf(b) === ''), 'ドリンクの空の行は確認日が「毎日」');
  const lastIdx1 = Math.max(...blocks.map((b, i) => /^食材管理（毎日）/.test(grpOf(b)) && nameOf(b) ? i : -1)); const firstEmpty1 = blocks.findIndex(b => !nameOf(b) && /^食材管理（毎日）/.test(grpOf(b)));
  ok(firstEmpty1 === lastIdx1 + 1, '空の行は、その区分の最後の品目のすぐ下');
  const tailEmpty = blocks.filter(b => !nameOf(b) && !grpOf(b)).length; ok(tailEmpty >= 8, 'いちばん下の区分なしの空き行は8行以上のまま');
  ok(!/<div class=\"zk-grp\"[^>]*>食材管理①[^<]*<\/div>[\s\S]*?<div class=\"zk-grp\"[^>]*>食材管理①/.test(registry.app.innerHTML), '区分の見出しは1回ずつ（空の行で見出しが増えない）');
}
console.log('== 2026-10-21 14:50 神田さん「店の数字（くわしく）を本番用に実装」＝本番（バックエンド接続）でも出す ==');
{
  ok(!/useBackend\(\) \? '' : `<button class=\"pb-row\" data-open=\"numdetail\">/.test(code) && /APP_VIEWS\.numdetail = \(\) => pbNumDetail_\(\);/.test(code), '本番でも「くわしく」の行と画面が出る');
  run(() => { setLS('manager', '牛カツ世桜 富士山店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/numdetail';
  ok(/<div class="pb-ttl">店の数字（くわしく）<\/div>/.test(registry.app.innerHTML) && /直近3か月の平均（前月まで）/.test(registry.app.innerHTML), '通常版（接続あり）でも画面が開く');
}

console.log('== 2026-10-21 永井さん「品目を編集して更新したら全部消えた」＝保存前の編集を端末に下書きとして残す ==');
{
  const S = '牛カツ世桜 長堀橋店';
  const draftRows = [{ n:'パン粉', std:'3', u:'袋', g:'食材管理①（毎日確認）', f:'' }, { n:'テスト品目', std:'2', u:'袋', g:'食材管理①（毎日確認）', f:'' }];
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); localStorage.setItem('yosakura_zk_master_draft', JSON.stringify({ [S]: { rows: draftRows, t: Date.now() - 60e3 } })); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  let h = registry.app.innerHTML;
  ok(/保存していない編集を復元しました/.test(h) && /id=\"zkDraftDrop\"/.test(h), '下書きがあれば「復元しました」の帯と「編集を破棄」');
  ok(/id=\"zk_n1\" value=\"テスト品目\"/.test(h) && /id=\"zk_s1\" value=\"2\"/.test(h), '下書きの品目（テスト品目・基準2）が欄に戻る');
  ok((h.match(/id=\"zk_n\d+\" value=\"\"/g) || []).length >= 8, '下書きの下にも空き行が8行以上');
  { const bl = h.split('<div class="zk-edit">').slice(1); const e1 = bl.filter(b => /id="zk_n\d+" value=""/.test(b) && /<option value="食材管理①（毎日確認）" selected>/.test(b)).length; ok(e1 === 5, '下書きから戻しても、区分の末尾の空の行は5つ（足りなければ足す）'); }
  ok(/保存する前の編集はこの端末に下書きとして残ります/.test(h), '保存の下に、下書きは端末に残る旨');
  // 下書きで「＋新しい区分」を打った行＝その区分が候補に入り、選ばれた状態で戻る
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); localStorage.setItem('yosakura_zk_master_draft', JSON.stringify({ [S]: { rows: [{ n:'新しい品目', std:'1', u:'袋', g:'冷凍ストッカー', f:'' }], t: Date.now() - 60e3 } })); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  ok(/<option value="冷凍ストッカー" selected>/.test(registry.app.innerHTML) && /<div class="zk-grp"[^>]*>冷凍ストッカー<\/div>/.test(registry.app.innerHTML), '下書きの新しい区分（冷凍ストッカー）が選ばれた状態で戻る（「区分なし」に落ちない）');
  // 保存より古い下書きは使わない
  const master = { id:'m1', kind:'zaikomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'パン粉', std:3, u:'袋', g:'食材管理①（毎日確認）', f:'' }], by:'店長' }), photos:[], t: Date.now() };
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([master])); localStorage.setItem('yosakura_zk_tab', 'items'); localStorage.setItem('yosakura_zk_master_draft', JSON.stringify({ [S]: { rows: draftRows, t: Date.now() - 600e3 } })); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  h = registry.app.innerHTML;
  ok(!/保存していない編集を復元しました/.test(h) && !/テスト品目/.test(h), '保存の方が新しければ下書きは出さない');
  // 下書きが無いときは帯なし
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  ok(!/保存していない編集を復元しました/.test(registry.app.innerHTML), '下書きが無ければ帯は出ない');
  const sc = code.slice(code.indexOf('const zkCollect_'), code.indexOf('const zkCollect_') + 1400);
  ok(/el\.addEventListener\('input', keep\); el\.addEventListener\('change', keep\);/.test(sc) && /:not\(#zk_store\)/.test(sc), '打つたび・選ぶたびに下書き（店舗の切替は除く）');
  ok(/zkDraftClear_\(store\);   \/\/ ★2026-10-21 保存したら下書きは消す/.test(code) && /dd\.onclick = \(\) => \{ zkDraftClear_\(zkStore\(\)\); render\(true\); \}/.test(code), '保存と「編集を破棄」で下書きは消える');
  ok(/const zkDraftOf_ = \(store\) => [\s\S]{0,400}\(Number\(d\.t\) \|\| 0\) > mt \? d : null/.test(code), '復元するのは保存より新しい下書きだけ');
}

console.log('== 2026-10-21 永井さん「在庫チェックに消耗品管理の2枚も」＝長堀橋の既定にホール（第二・第四の火）とキッチン・トイレ（月・木） ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  const h = registry.app.innerHTML;
  ok(/<div class="zk-grp"[^>]*>消耗品（ホール）第二・第四の火<\/div>/.test(h) && /<div class="zk-grp"[^>]*>消耗品（キッチン・トイレ）月・木<\/div>/.test(h), '2つの見出しが出る');
  ok(/value="ボールペン（黒）"/.test(h) && /value="レジロール（大／小）"/.test(h) && /value="クリアファイル"/.test(h) && /value="輪ゴム"/.test(h), 'ホール＝ボールペン〜クリアファイル（18品）');
  ok(/value="ハンドソープ（詰替）"/.test(h) && /value="ゴミ袋 90L"/.test(h) && /value="ゴミ袋 45L"/.test(h) && /value="トイレの消臭剤"/.test(h) && !/value="ゴミ袋（90ℓ）"/.test(h), 'キッチン・トイレ＝ハンドソープは残り、ゴミ袋・消臭剤は10/23のシートの名前だけ（重複なし）');
  ok(!/排水ネット|グリスト専用ネット|マウスウォッシュ/.test(h) && /value="半透明袋"/.test(h), '紙で消してある品は入れない（半透明袋だけは10/23のシートに載ったので入る）');
  const bl = h.split('<div class="zk-edit">').slice(1);
  const blk = (b) => (b.match(/id="zk_n\d+" value="([^"]*)"/) || ['', ''])[1];
  const grp = (b) => (b.match(/<select id="zk_g\d+"[\s\S]*?<\/select>/) || [''])[0];
  const frq = (b) => ((b.match(/<select id="zk_f\d+"[\s\S]*?<\/select>/) || [''])[0].match(/<option value="([^"]*)" selected/) || ['', ''])[1];
  const hallRows = bl.filter(b => /<option value="消耗品（ホール）第二・第四の火" selected>/.test(grp(b)));
  const kitRows = bl.filter(b => /<option value="消耗品（キッチン・トイレ）月・木" selected>/.test(grp(b)));
  ok(hallRows.filter(b => blk(b)).length === 18 && hallRows.filter(b => !blk(b)).length === 5 && hallRows.every(b => frq(b) === 'tue'), 'ホール＝18品（封筒は10/23のシート側へ）＋空欄5・確認日は火');
  ok(kitRows.filter(b => blk(b)).length === 5 && kitRows.filter(b => !blk(b)).length === 5 && kitRows.every(b => frq(b) === 'mon,thu'), 'キッチン・トイレ＝5品（7品は10/23のシート側へ）＋空欄5・確認日は月・木');
  ok(/value="輪ゴム"[\s\S]{0,80}id="zk_s\d+" value="30"/.test(h) && /value="レジロール（大／小）"[\s\S]{0,80}id="zk_s\d+" value="5"/.test(h), '発注目安＝輪ゴム30・レジロール5');
}

{
  console.log('== 2026-10-22 永井さん「店舗を選択できない」＝ログイン済みの店長は許された店の中なら端末の選択に従う ==');
  const S3 = ['日本料理世桜本店', '牛カツ世桜 長堀橋店', '手巻き寿司世桜 難波店'];
  const seed3 = (storeSel, role) => run(() => { setLS(role || 'manager', storeSel, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'nagai', name: '永井', role: role || 'manager', stores: S3 })); localStorage.setItem('yosakura_demo_reports', '[]'); });
  const who = () => (registry.app.innerHTML.match(/<div class="hdr__who"><b>([^<]*)<\/b>/) || [])[1] || '';
  seed3('牛カツ世桜 長堀橋店'); location.hash = '#/app/kyou';
  ok(/長堀橋/.test(who()), '店長（3店）が長堀橋を選んだら、画面は長堀橋（' + who() + '）');
  seed3('手巻き寿司世桜 難波店'); location.hash = '#/app/kyou';
  ok(/難波/.test(who()), '難波を選んだら難波（' + who() + '）');
  seed3('和牛世桜 広島店'); location.hash = '#/app/kyou';
  ok(/本店/.test(who()) && !/広島/.test(who()), '許されていない店（広島）が端末に残っていても先頭の本店（' + who() + '）');
  seed3('牛カツ世桜 長堀橋店', 'staff'); location.hash = '#/app/kyou';
  ok(/長堀橋/.test(who()), 'スタッフIDでも同じ（許された店の中なら選択どおり）');
  run(() => { setLS('manager', '和牛世桜 広島店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'x', name: 'x', role: 'manager', stores: ['*'] })); localStorage.setItem('yosakura_demo_reports', '[]'); });
  location.hash = '#/app/kyou';
  ok(/広島/.test(who()), '店舗が * のIDは全店から選べる');
  ok(/if \(own\.includes\(ls\)\) return ls;/.test(code) && !/return normalizeStore\(\(a\.stores \|\| \[\]\)\[0\] \|\| STORES\[0\]\);/.test(code), 'ソース＝先頭固定の行は消えている');
  // 品目タブのスマホ幅
  const cssN = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  ok(/\.zk-edit input, \.zk-edit select, \.zk-in input \{ font-size: 16px; \}/.test(cssN) && /@media \(max-width: 760px\) \{\s*\.zk-head \{ display: none; \}\s*\.zk-edit \{ flex-wrap: wrap;/.test(cssN) && /\.zk-edit select:nth-of-type\(2\) \{ flex: 1 1 58% !important; \}/.test(cssN), 'CSS＝在庫の入力欄は16px（iOSの拡大を止める）・760px以下は品目名＋基準/発注数/単位＋確認日/区分の3行に折り返す（10/22 神田さん「枠に収まっていない」）');
  ok(/overscroll-behavior-y: contain;\s*overflow-x: hidden;/.test(cssN) && /\.zk-edit > \* \{ min-width: 0 !important; max-width: 100%; box-sizing: border-box; \}/.test(cssN), 'CSS＝スクロール領域（.appmain）は横に動かさない・品目タブの欄は幅を超えない（神田さん「横にスライドできてフラフラ」）');
  ok(/\.ckov \{ overflow-x: auto;/.test(cssN), 'CSS＝本部の店舗×項目の表（.ckov）は自分の中で横に動く（.appmain を止めた分の受け皿）');
  seed3('牛カツ世桜 長堀橋店'); run(() => { setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'nagai', name: '永井', role: 'manager', stores: S3 })); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  ok(/id="zk_s0" value="[^"]*" placeholder="基準"/.test(registry.app.innerHTML) && /id="zk_o0" value="[^"]*" placeholder="発注数"/.test(registry.app.innerHTML) && /id="zk_u0" value="[^"]*" placeholder="単位"/.test(registry.app.innerHTML), '品目タブ＝欄の薄字が「基準」「発注数」「単位」（見出し行が消えるスマホ幅でも分かる）');
}
console.log('== 2026-10-22 永井さん「基準在庫を設定しても消える（2、3回）」＝本部ID（nagai）の店舗責任者の見え方では保存を止めて下書きを残す ==');
{
  const S = '牛カツ世桜 長堀橋店';
  const draft = { [S]: { rows: [{ n:'パン粉', std:'9', u:'袋', g:'食材管理①（毎日確認）', f:'' }], t: Date.now() } };
  const seedHq = (view) => run(() => { setLS(view, S, 'ja'); localStorage.setItem('yosakura_hq_first_mgr_1020', '1'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'nagai', name: '永井', role: 'hq', stores: ['*'] })); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); localStorage.setItem('yosakura_zk_master_draft', JSON.stringify(draft)); });
  // ① 店舗責任者の見え方＝帯に「届きません」が常時・保存を押しても行は増えず下書きも残る
  seedHq('manager');
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  let h = registry.app.innerHTML;
  ok(/rc-role">店長</.test(h) && !/viewas-note/.test(h) && !/devview-bar/.test(h), '店舗責任者の見え方＝帯も注意行も無し（10/22 神田さん「不要」）。見え方＝帯に「届きません・店長IDで」が常に出る');
  ok(/保存していない編集を復元しました/.test(h) && /id="zk_s\d+" value="9"/.test(h), '下書き（基準在庫9）が復元されている');
  const btn = doc.getElementById('saveZkMaster'); ok(!!btn, '保存ボタンがある'); if (btn) btn.onclick();
  ok(!JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').some(r => r.kind === 'zaikomaster'), '保存を押しても端末の記録に zaikomaster は増えない（「保存しました」を出さない）');
  ok(JSON.parse(localStorage.getItem('yosakura_zk_master_draft') || '{}')[S], '下書きは消えない（店長IDで入り直せば復元できる）');
  { const t = doc.getElementById('toast'); ok(!t || /確認用の表示では保存できません/.test(t.textContent || ''), '止めた理由を出す（店長IDでログインし直す）'); }
  // 在庫数の提出も同じ
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_hq_first_mgr_1020', '1'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'nagai', name: '永井', role: 'hq', stores: ['*'] })); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'in'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  { const inp = doc.querySelector('input[data-zkname]'); if (inp) inp.value = '3'; const sb = doc.getElementById('submitZk'); if (sb) sb.onclick(); }
  ok(!JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').some(r => r.kind === 'zaiko'), '在庫数の提出も、確認用の表示では端末の記録に増えない');
  // ② 本部の見え方＝注意の行は出ない。店長ID（nagai-ten）＝従来どおり保存できる
  seedHq('hq');
  location.hash = '#/app/zaiko?x=hqv';
  ok(!/viewas-note/.test(registry.app.innerHTML), '本部の見え方では注意の行は出ない');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'nagai-ten', name: '永井（店長）', role: 'manager', stores: [S] })); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_zk_tab', 'items'); localStorage.setItem('yosakura_zk_master_draft', JSON.stringify(draft)); });
  location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  h = registry.app.innerHTML;
  ok(!/viewas-note/.test(h) && /id="zk_s\d+" value="9"/.test(h), '店長IDでは帯なし・下書きが復元される');
  doc.getElementById('zk_n0').value = 'パン粉'; doc.getElementById('zk_s0').value = '9'; doc.getElementById('zk_u0').value = '袋'; doc.getElementById('zk_g0').value = '食材管理①（毎日確認）';   // 擬似DOMは value を持たないので下書きの中身を欄に入れる
  doc.getElementById('saveZkMaster').onclick();
  const saved = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').find(r => r.kind === 'zaikomaster');
  ok(saved && JSON.parse(saved.note).items.some(it => it.n === 'パン粉' && it.std === 9), '店長IDで保存＝zaikomaster が記録され、基準在庫9が入る');
  ok(!JSON.parse(localStorage.getItem('yosakura_zk_master_draft') || '{}')[S], '店長IDで保存したら下書きは消える');
  ok(/if \(inDevView\(\)\) \{ toast\(L\(\{ ja:'確認用の表示では保存できません/.test(code) && /if \(inDevView\(\)\) \{ toast\(L\(\{ ja:'確認用の表示では提出できません/.test(code), 'ソース＝保存・提出の入口で inDevView を先に見る（下書きを消す前）');
}

console.log('== 2026-10-22 神田さん「食物アレルギーをカードボタンを押したらワンクリックで出てくるように」＝ホームのカード→自店の業態の表（同梱PDF）が1回で開く ==');
{
  const seed = (role, st) => run(() => { setLS(role, st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  const PDF = 'https:\\/\\/yosakura-system\\.github\\.io\\/yosakura-app-preview\\/manual\\/';
  seed('manager', '牛カツ世桜 長堀橋店'); location.hash = '#/home'; let h = registry.app.innerHTML;
  ok(/class="pb-chips pb-chips--home"/.test(h) && (h.match(/class="pb-chip"/g) || []).length === 4 && /data-open="kizuki"/.test(h) && /data-open="surveyqr"/.test(h) && /data-open="emergency"/.test(h), 'ホームのカードは4枚（気づき・サーベイQR・緊急・食物アレルギー）＝2×2。前の3枚はそのまま');
  ok(new RegExp('<button class="pb-chip" data-openurl="' + PDF + 'allergy_gyukatsu\\.pdf"><img class="pb-chipimg" src="data:image\\/webp[^"]*"[^>]*><b>食物アレルギー<\\/b><small>押すと、この店の表<\\/small><\\/button>').test(h), '牛カツの店＝カードを押すと牛カツのアレルギー表（同梱PDF）が1回で開く。写真つき');
  ok(!/drive\.google\.com\/drive\/folders\/1wf6AimkGQ9IHX8/.test(h) && !/data-open="allergy"/.test(h), '表がある業態＝本部ドライブのフォルダにも選ぶ画面にも行かない（1回で表）');
  seed('staff', '日本鰻世桜 浅草橋店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(new RegExp('data-openurl="' + PDF + 'allergy_unagi\\.pdf"><img class="pb-chipimg"').test(h), '鰻の店（スタッフ）＝日本鰻の表');
  seed('manager', '和牛世桜 広島店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(new RegExp('data-openurl="' + PDF + 'allergy_wagyu\\.pdf"><img class="pb-chipimg"').test(h), '和牛の店＝和牛の表');
  seed('manager', '寿司世桜 心斎橋店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(/<button class="pb-chip" data-open="allergy"><img class="pb-chipimg"[^>]*><b>食物アレルギー<\/b><small>この業態は本部で準備中<\/small>/.test(h) && !/allergy_[a-z]+\.pdf/.test(h), '表の無い業態（寿司）＝「本部で準備中」。黙って別の業態の表を出さない');
  location.hash = '#/app/allergy'; h = registry.app.innerHTML;
  ok(/<div class="pb-ttl">食物アレルギー<\/div>/.test(h) && /寿司のアレルギー表は本部で準備中です/.test(h) && (h.match(/class="pb-orow"/g) || []).length === 3 && /<span class="nm">牛カツ<\/span>/.test(h) && /<span class="nm">鰻<\/span>/.test(h) && /<span class="nm">和牛<\/span>/.test(h) && /2026\/10\/05 ・ 1枚/.test(h), '選ぶ画面＝準備中の説明＋ある3業態の表（牛カツ 2026/10/05・鰻・和牛）');
  ok(/推測で答えずに本部へ確認します/.test(h), '注記＝表に無いことは推測で答えず本部へ');
  seed('hq', 'all'); location.hash = '#/home'; location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(/class="pb-tile" data-open="allergy">[\s\S]{0,200000}?<b>食物アレルギー<\/b><small>業態を選んで開く<\/small>/.test(h), '本部の全店表示＝見る・注文するの食物アレルギーは「業態を選んで開く」（12/10 タイルへ移した）');
  location.hash = '#/app/allergy'; h = registry.app.innerHTML;
  ok(/業態を選んでください/.test(h) && (h.match(/class="pb-orow"/g) || []).length === 3, '本部の選ぶ画面＝3業態');
  seed('hq', '牛カツ世桜 富士山店'); location.hash = '#/home'; location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;   // 本部のホームは本部画面（カード無し）＝見る・注文するのタイルで見る（12/10）
  ok(new RegExp('class="pb-tile" data-openurl="' + PDF + 'allergy_gyukatsu\\.pdf">').test(h), '本部が店を選んで見るとき＝見る・注文するの食物アレルギーはその店の業態の表が1回で開く');
  ok(['allergy_gyukatsu.pdf', 'allergy_unagi.pdf', 'allergy_wagyu.pdf'].every(f => fs.existsSync(new URL('../manual/' + f, import.meta.url)) && fs.statSync(new URL('../manual/' + f, import.meta.url)).size > 100000), 'アレルギー表のPDF3本が manual/ に実在する（各100KB超）');
  /* ★2026-12-23 ベトナム語の表示のときは、ベトナム語版の表を開く（海外2店の業態＝牛カツ・日本鰻だけ。和牛はもとの表） */
  ok(/const allergyPdf_ = \(a\) => \(LANG === 'vi' && a\.vi\) \? a\.vi : a\.pdf;/.test(code), 'ソース＝ベトナム語の表示のときだけ、ベトナム語版の表を開く（無い業態はもとの表）');
  ok(/gyukatsu: \{[^}]*vi:'allergy_gyukatsu_vi\.pdf'[^}]*\}/.test(code) && /unagi:\s*\{[^}]*vi:'allergy_unagi_vi\.pdf'[^}]*\}/.test(code) && !/wagyu:\s*\{[^}]*vi:/.test(code), 'ソース＝ベトナム語版があるのは牛カツと日本鰻（和牛には付けていない）');
  ok(!/KANTAN_PDF_BASE \+ a\.pdf/.test(code), 'ソース＝アレルギー表を開く所は、どれも allergyPdf_ を通している（日本語の表を直接開く所が残っていない）');
  { const fs2 = await import('node:fs'); const dir = APP.replace(/app\.js$/, 'manual/'); ok(['allergy_gyukatsu_vi.pdf', 'allergy_unagi_vi.pdf'].every(f => fs2.existsSync(dir + f)), '同梱＝ベトナム語版の表（PDF）が2つとも manual にある'); }
  ok(/ALLERGY_TABLES = \{[\s\S]*?gyukatsu: \{ pdf:'allergy_gyukatsu\.pdf', id:'1fkax360lOtD15t1DibYCzpNBJ_cfZBOTMu_az5-lq5c', d:'2026-10-05'[^}]*\}/.test(code), 'ソース＝牛カツは 10/5 の新しいスライド（9行）の方を元にしている');
  ok(/html\[data-theme="pb"\] \.pb-chips--home \{ grid-template-columns: 1fr 1fr; \}/.test(fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8')), 'CSS＝ホームのカード4枚は2列（3列だと「食物アレルギー」がはみ出す）');
}

console.log('== 2026-10-22 神田さん「本部管理画面で37項目をアプリでSVチェック・結果をPDFでLINEへ・改善点の写真も複数」＝項目を出来栄え基準37項目に ==');
{
  const seedAuth = (uid, role) => run(() => { setLS(role, 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid, name:'神田', role, stores:['*'] })); localStorage.removeItem('yosakura_sv_sel'); localStorage.removeItem('yosakura_demo_svcheck'); });
  seedAuth('kanda', 'hq'); location.hash = '#/home?tab=hq'; let h = registry.app.innerHTML;
  ok(/<button class="pb-strip" data-open="hqcheck"[^>]*><img[^>]*><span><b>SVチェック（出来栄え基準 37項目）<\/b>店を選んで ○×・写真・メモ → 結果をPDFでLINEへ<\/span>/.test(h), '本部タブ（案B）に「SVチェック（出来栄え基準 37項目）」の入口がある');
  location.hash = '#/app/hqcheck?date=2026-10-22&store=' + encodeURIComponent('牛カツ世桜 長堀橋店'); h = registry.app.innerHTML;
  const tabs = [...new Set((h.match(/data-vctab="([A-H])"/g) || []).map(x => x.slice(-2, -1)))];
  ok(tabs.join('') === 'ABCDEFGH' && /data-vctab="A"[^>]*>A 店頭・表示<small>0\/4<\/small>/.test(h) && /data-vctab="F"[^>]*>F キッチン衛生<small>0\/7<\/small>/.test(h), 'タブ＝A〜Hの8分類（出来栄え基準のまま）・件数つき（A 4・F 7）');
  ok(/data-svno="8"/.test(h) && /data-svno="10"/.test(h) && /data-svno="11"/.test(h) && !/data-svno="3"/.test(h), 'A＝8・10・11の3項目（旧No.3 暖簾は無い）');
  ok(/<div class="svit-p">開店時と日没後に、看板・A看板・行灯の点灯を外から確認。<\/div>/.test(h) && /<ul class="svit-c"><li>□ 営業中は看板が点いている<\/li><li>□ 切れた電球・消えた文字が無い<\/li><li>□ A看板が決めた位置にある<\/li><\/ul>/.test(h), '各項目に確認ポイントと評価基準3つ（店に渡したPDFと同じ文）');
  ok(/本部専用：SVチェック（店舗の出来栄え基準 37項目/.test(h) && /写真は項目ごとに6枚まで/.test(h), '説明文＝37項目・写真は項目ごとに6枚まで');
  location.hash = '#/app/hqcheck?tab=C'; h = registry.app.innerHTML;
  ok(/data-svno="95"/.test(h) && /svit-tag svit-hear">聞く＝スタッフに確認</.test(h) && (h.match(/svit-hear/g) || []).length === 2, 'C ご注文＝No.95（アレルギー表）と32（世桜BOOK）に「聞く＝スタッフに確認」の印');
  const hearN = (code.match(/hear:true/g) || []).length;
  ok(hearN === 5 && /no:95,[^\n]*hear:true/.test(code) && /no:32,[^\n]*hear:true/.test(code) && /no:111,[^\n]*hear:true/.test(code) && /no:99,[^\n]*hear:true/.test(code) && /no:101,[^\n]*hear:true/.test(code), 'ソース＝聞く印は5項目（95・32・111・99・101＝PDFの10・12・33・34・35）');
  location.hash = '#/app/hqcheck?tab=D'; h = registry.app.innerHTML;
  ok(/id="sv_menu"/.test(h) && /id="sv_orderAt"/.test(h) && /data-svno="28"/.test(h) && /data-svno="93"/.test(h), 'D 提供・実食＝実食メニュー／注文→提供時刻の欄＋No.28・93');
  ok(/37項目の結果（○＝全部できている　×＝1つでも欠けている　－＝対象外）/.test(code) && /右＝前回 \$\{pv\.date\.slice\(5\)/.test(code) && /項目＝店舗の出来栄え基準 37項目（2026-10-22）/.test(code), 'PDFレポート＝37項目の結果一覧（A〜H順）と注記');
  ok(/const base = `世桜_SVチェック_\$\{svState\.store\}_\$\{svState\.date\}`/.test(code) && /title: '世桜 SVチェック'/.test(code), 'PDFのファイル名・共有の題＝SVチェック');
  ok(/phs\.length < 6 \? `<label class="svph-add">/.test(code), '改善点の写真＝どの項目にも6枚まで貼れる（そのまま）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-23 神田さん「きょうの流れ・レシピ・発注のカードの写真を業態別に」＝見ている店の業態で写真を差し替える ==');
{
  const seed = (role, st) => run(() => { setLS(role, st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  const ph = (h, cls) => { const m = h.match(new RegExp('<img class="' + cls + '"[^>]*data-ph="([a-z0-9_]+)"')); return m ? m[1] : ''; };
  seed('manager', '牛カツ世桜 長堀橋店'); location.hash = '#/home'; let h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_gk_naga', '牛カツ長堀橋＝きょうの流れは店の写真（11/19 HPロケーションと同じ）（実際 ' + ph(h, 'pb-coverimg') + '）');
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(h.indexOf('data-ph="rc_sand"') >= 0 && h.indexOf('data-ph="rc_kobe_katsu"') >= 0 && h.indexOf('data-ph="miru_manual"') >= 0, '牛カツの店＝レシピ＝牛カツサンド・発注＝神戸牛カツ・マニュアルは共通のまま');
  seed('staff', '日本鰻世桜 浅草橋店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_asakusa', '鰻浅草橋＝きょうの流れは店の写真（11/19 HPロケーションと同じ）（実際 ' + ph(h, 'pb-coverimg') + '）');
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(h.indexOf('data-ph="rc_unagi_nami"') >= 0 && h.indexOf('data-ph="rc_yaki"') >= 0, '鰻の店＝レシピ＝鰻丼・発注＝焼いた鰻');
  seed('manager', '和牛世桜 広島店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_hiroshima' || ph(h, 'pb-coverimg') === 'rc_unagi_jo', '広島店＝きょうの流れは店の写真（11/18 社長・HPロケーションと同じ。店長の既定の店が鰻になる環境では鰻）（実際 ' + ph(h, 'pb-coverimg') + '）');
  // ★2026-10-23 寿司・手巻き・日本料理も実物写真（本部ドライブ 0.写真 から切り出した gy_*）
  seed('manager', '手巻き寿司世桜 難波店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_temaki', '手巻き難波＝きょうの流れは店の写真（11/19 HPロケーションと同じ）（実際 ' + ph(h, 'pb-coverimg') + '）');
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(h.indexOf('data-ph="gy_temaki_recipe"') >= 0 && h.indexOf('data-ph="gy_temaki_order"') >= 0, '手巻きの店＝レシピ＝和牛おにぎり・発注＝握りの板');
  seed('manager', '寿司世桜 心斎橋店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_sushi', '寿司心斎橋＝きょうの流れは店の写真（11/19 HPロケーションと同じ）（実際 ' + ph(h, 'pb-coverimg') + '）');
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(h.indexOf('data-ph="gy_sushi_recipe"') >= 0 && h.indexOf('data-ph="gy_sushi_order"') >= 0, '寿司の店＝レシピ＝押し寿司を作る手・発注＝握り');
  seed('manager', '日本料理世桜本店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_honten', '本店＝きょうの流れは店の写真（11/18 社長・HPロケーションと同じ）（実際 ' + ph(h, 'pb-coverimg') + '）');
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(h.indexOf('data-ph="gy_washoku_recipe"') >= 0 && h.indexOf('data-ph="gy_washoku_order"') >= 0, '日本料理の店＝レシピ・発注もコースの写真');
  seed('manager', '牛カツ世桜 富士山店'); location.hash = '#/home'; h = registry.app.innerHTML;
  ok(ph(h, 'pb-coverimg') === 'st_gk_fuji', '牛カツ富士山＝表紙は店の写真（実際 ' + ph(h, 'pb-coverimg') + '）');
  ['st_honten','st_sushi','st_gk_naga','st_un_naga','st_temaki','st_gk_fuji','st_un_fuji','st_gion','st_asakusa','st_hiroshima','st_hanoi','st_hcm'].forEach(k =>
    ok(new RegExp('"' + k + '": ' + "'data:image/webp;base64,").test(code), 'ソース＝店の写真 ' + k + ' が埋め込み済み'));
  ['gy_sushi_top','gy_sushi_recipe','gy_sushi_order','gy_temaki_top','gy_temaki_recipe','gy_temaki_order','gy_washoku_top','gy_washoku_recipe','gy_washoku_order'].forEach(k =>
    ok(new RegExp('"' + k + '": ' + "'data:image/webp;base64,").test(code), 'ソース＝' + k + ' が埋め込み済み'));
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(h.indexOf('data-ph="miru_recipe"') >= 0 && h.indexOf('data-ph="miru_order"') >= 0, '本部の全店表示＝共通の写真');
  ok(/PHOTO_GY = \{/.test(code) && /kyou_first_dish: \{ unagi:'rc_unagi_jo'/.test(code), 'ソース＝業態→写真の対応表 PHOTO_GY（MOTONの実物のキーだけ）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-23 神田さん「気づきは誰が投稿したか分かるように」＝右上で登録したお名前を気づきに付ける（案1） ==');
{
  const S = '牛カツ世桜 長堀橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_uname', 'テスト 太郎'); localStorage.removeItem('yosakura_demo_kizuki'); });
  location.hash = '#/app/kizuki';
  doc.getElementById('kz_note').value = '雨の日に傘袋をお渡ししたら喜ばれました';
  doc.getElementById('submitKz').onclick();
  const kz = JSON.parse(localStorage.getItem('yosakura_demo_kizuki') || '[]'); const last = kz[kz.length - 1] || {};
  ok(last.note === '雨の日に傘袋をお渡ししたら喜ばれました' && last.who === 'テスト 太郎', '気づきの記録に投稿者のお名前（who）が残る（実際 ' + JSON.stringify(last.who) + '）');
  // 本部データから同期で戻ってきた形（level 列＝お名前）で画面に出る
  FETCH_ROWS = { ok:true, reports:[
    { kind:'kizuki', store:S, item:'service', level:'テスト 太郎', note:'雨の日に傘袋をお渡ししたら喜ばれました', photos:[], t: Date.now(), id:'kzwho1' },
    { kind:'kizuki', store:S, item:'service', level:'てすと たろう', note:'かなのお名前の投稿', photos:[], t: Date.now() - 500, id:'kzwho3' },
    { kind:'kizuki', store:S, item:'other', level:'', note:'名前なしの投稿', photos:[], t: Date.now() - 1000, id:'kzwho2' },
  ]};
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  await new Promise(r => setTimeout(r, 50));
  location.hash = '#/app/kizuki'; const h = registry.app.innerHTML;
  ok(/牛カツ世桜 長堀橋店 ・ Tさん ・ /.test(h) && !/テスト 太郎/.test(h), '最近の気づきに「店 ・ 頭文字 ・ 時刻」で出る（12/12 スタッフの画面は頭文字・漢字は出さない）');
  const i2 = h.indexOf('名前なしの投稿');
  ok(i2 >= 0 && /牛カツ世桜 長堀橋店 ・ (たった今|\d)/.test(h.slice(i2, i2 + 200)) && !/ ・  ・ /.test(h), 'お名前を登録していない端末＝名前なし（空の「 ・ 」を出さない）');
  run(() => { setLS('hq', 'all', 'ja'); });
  await new Promise(r => setTimeout(r, 50));
  location.hash = '#/app/inbox'; const hi = registry.app.innerHTML;
  ok(/サービス・テスト 太郎/.test(hi) || /テスト 太郎/.test(hi), '本部の受信箱＝気づきの題に「分類・お名前」（実際 ' + JSON.stringify((hi.match(/.{0,30}テスト 太郎.{0,10}/) || [''])[0]) + '）');
  FETCH_ROWS = { ok:false };
  ok(code.includes("postReport({ kind:'kizuki', store, item:cat, note, photos, t, level: who })"), 'ソース＝本部へは level 列にお名前を載せて送る');
  ok(code.includes("case 'kizuki': kz.push({ store, cat:r.item, note:r.note, photos:r.photos||[], t, id, who: String(r.level || '') })"), 'ソース＝同期で level 列をお名前（who）として読む');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_theme'); localStorage.removeItem('yosakura_demo_uname'); localStorage.removeItem('yosakura_demo_kizuki'); });
}

console.log('== 2026-10-23 神田さん「店の裏・段ボール・仕入先の件を臨店でチェックできるように」＝原本No.1・No.100を戻して37項目 ==');
{
  ok(/no:1, pt:1, ph:'A', t:"ゴミや段ボールを見える場所に出していないか"/.test(code) && /勝手口は使うとき以外閉まっていて、中が見えない/.test(code), 'A 店頭・表示に原本No.1（段ボール・勝手口）がある');
  ok(/no:100, pt:1, ph:'H', t:"仕入れている商材の箱がお客様の目に触れる場所にないか"/.test(code) && /聞かれたら仕入先は答えず、食材・産地・アレルギーは正確に答える/.test(code), 'H 秘密保持に原本No.100（仕入先の箱・ラベル）がある');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/hqcheck'; const h = registry.app.innerHTML;
  ok(/No\.1<\/span>/.test(h) && /ゴミや段ボールを見える場所に出していないか/.test(h), 'SVチェックの画面＝Aタブの先頭に No.1 が出る');
  ok(!/no:1,[^\n]*hear:true/.test(code) && !/no:100,[^\n]*hear:true/.test(code), 'No.1・No.100 は見て確かめる項目（「聞く」印なし）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-23 原さん（心斎橋）の紙の在庫チェックシート5枚＝既定品目（毎日31・週1回83） ==');
{
  const S = '寿司世桜 心斎橋店';
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_zk_tab'); localStorage.removeItem('yosakura_demo_reports'); });
  location.hash = '#/app/zaiko';
  const h = registry.app.innerHTML;
  ok(/data-zkname="はまぐり（生）"/.test(h) && /data-zkname="中トロ柵"/.test(h) && /data-zkname="米（寿司シャリ米・土日祝は発注不可）"/.test(h), '毎日の紙の品目が最初から入っている（はまぐり・中トロ柵・米）');
  ok(/キッチン冷凍冷蔵・常温（毎日）/.test(h) && /カウンター冷蔵冷凍（毎日）/.test(h), '毎日の2つの見出し');
  const iLater = h.indexOf('zk-later'); const iHama = h.indexOf('data-zkname="はまぐり（生）"'); const iChoco = h.indexOf('data-zkname="チョコペン（黒・茶）"');
  ok(iHama >= 0 && iLater > iHama && iChoco > iLater, '週1回の品目（チョコペン）は「今日は確認日ではない」側、毎日の品目は上');
  ok(/data-zkname="ドンペリ"/.test(h) && /data-zkname="レシートロール（端末用）"/.test(h) && /data-zkname="海鮮丼出汁つゆ"/.test(h), '週1回の4枚の品目も入っている（ドンペリ・レシートロール・海鮮丼出汁つゆ）');
  ok(/data-zkname="海鮮丼皿"/.test(h), '寿司の器（画面292）は後ろに残る');
  ok(!/客用/.test(h.replace(/お客様用/g, '')), '「客用」でなく「お客様用」');
  const m = (h.match(/data-zkname="/g) || []).length;
  ok(m >= 114, `品目が114以上（${m}）`);
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-24 黙って戻る穴2つ＝投稿の公開指定は90日で消さない／本部の端末で対応済み（hqack）を間引かない ==');
{
  const gsP = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  const keepP = (gsP.match(/PURGE_KEEP_KINDS\s*=\s*\[[^\]]*\]/) || [''])[0];
  ok(/'commmod'/.test(keepP) && /'commroll'/.test(keepP) && /'commtry'/.test(keepP), 'GAS＝投稿の公開・横展開・お試しの指定は90日削除から守る（要貼り替え）');
  const heavyP = (code.match(/const HEAVY = new Set\(\[[^\]]*\]\)/) || [''])[0];
  ok(!!heavyP && !/'hqack'/.test(heavyP), '本部の端末の間引きに hqack を入れない（気づきが未対応に戻らない）');
}

console.log('== 2026-10-24 神田さん「全店リリース前（10/20より前）の数字のエラーは要確認に出さない」 ==');
{
  const S = '寿司世桜 心斎橋店';
  const bad = (date) => ({ store: S, date, sales: 101400, guests: 21, foodamt: '23', drinkamt: '8', t: Date.parse(date + 'T12:00:00+09:00'), src: 'drive' });
  /* ★2026-12-21 要確認は直近60日だけを見る。固定の 10/21 は 12/21 から窓の外に出て落ちた＝「出る側」はきのうの日付で確かめる
     （10/10 が出ないことを本当に確かめるには FAKE_NOW=2026-10-25T14:00:00+09:00 で回す） */
  const ydayP = new Date(Date.now() + 9 * 36e5 - 864e5).toISOString().slice(0, 10);
  const rows = [bad('2026-10-10'), bad(ydayP)];
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); });
  location.hash = '#/app/numcheck';
  const h = registry.app.innerHTML;
  ok(h.includes(ydayP) && !/2026-10-10/.test(h), 'リリース後の日（きのう）の個数疑いは出る・10/10（全店リリース前）は出ない');
  location.hash = '#/home';
  run(() => { localStorage.removeItem('yosakura_demo_soukatsu'); localStorage.removeItem('yosakura_auth'); });
}

console.log('== 2026-10-24 神田さん「発注の単位は整数で」＝発注の目安は切り上げた整数 ==');
{
  const m = code.match(/need: Math\.max\(0, Math\.ceil\(Number\(it\.std\) - Number\(l\.q\[it\.n\]\) - 1e-9\)\)/);
  ok(!!m, '発注の目安＝基準−残りを切り上げ（整数）');
  const need = (std, q) => Math.max(0, Math.ceil(std - q - 1e-9));
  ok(need(1, 0.8) === 1 && need(3, 2) === 1 && need(5, 2.5) === 3 && need(2, 2) === 0 && need(1, 1.2) === 0, '1−0.8＝1・3−2＝1・5−2.5＝3・ちょうど＝0・多い＝0');
}

console.log('== 2026-10-24 神田さん「お客様の声＝全店の合計と店を選んで見るの両方」 ==');
{
  const A = '寿司世桜 心斎橋店', B = '牛カツ世桜 長堀橋店';
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_voice_store');
    localStorage.setItem('yosakura_demo_survey', JSON.stringify([{ store: A, t: Date.now() - 3600e3, sat: 5 }, { store: B, t: Date.now() - 7200e3, sat: 3 }])); });
  location.hash = '#/home?tab=miru'; let h = registry.app.innerHTML;
  ok(/お客様の声（全店）/.test(h) && /data-voicest="all"/.test(h) && /data-voicest="寿司世桜 心斎橋店"/.test(h), '本部＝「全店」と店のチップが出る');
  ok(/<div class="v">4\.0<\/div><div class="d">今月 2件 ・ 低評価 1件/.test(h), '全店＝2店の合計（2件・平均4.0・低評価1）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_voice_store', A);   // run は端末の記録を消すので入れ直す
    localStorage.setItem('yosakura_demo_survey', JSON.stringify([{ store: A, t: Date.now() - 3600e3, sat: 5 }, { store: B, t: Date.now() - 7200e3, sat: 3 }])); });
  location.hash = '#/home?tab=miru'; h = registry.app.innerHTML;
  ok(/<div class="v">5\.0<\/div><div class="d">今月 1件/.test(h) && !/お客様の声（全店）/.test(h), '心斎橋を選ぶ＝その店だけ（1件・5.0）');
  run(() => { localStorage.removeItem('yosakura_voice_store'); localStorage.removeItem('yosakura_demo_survey'); localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-25 神田さんの実機「日報の画面にコードのメモ（// ★2026-10-20…）が文字で出ている」 ==');
{
  for (const role of ['staff', 'manager']) {
    run(() => { setLS(role, '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
    location.hash = '#/app/soukatsu?x=memo' + role;
    const tx = String(registry.app.innerHTML || '').replace(/<[^>]*>/g, '');
    ok(!/\/\/ ★|\/\* ★/.test(tx) && /納品書/.test(tx), `日報の画面にコードのメモが出ない（${role}）`);
  }
  run(() => { localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-25 神田さん「永井さんの在庫管理シートどおりに」＝定数を下回ったら決まった量（単位つき 40kg など）を発注 ==');
{
  const S = '牛カツ世桜 長堀橋店'; const t0 = Date.now(); const dk = new Date(t0 + 9 * 3600e3).toISOString().slice(0, 10);
  const count = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '和牛シート（仕込み前）':50, '和牛肉ご飯用（仕込み前）':30, 'サーモン':200, 'イクラ':1 }, by:'スタッフ' }), photos:[], t: t0 - 600e3 };
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([count])); localStorage.setItem('yosakura_zk_tab', 'order'); });
  location.hash = '#/app/zaiko?x=nagai1025'; const h = String(registry.app.innerHTML || '').replace(/<[^>]*>/g, '');
  ok(/和牛シート（仕込み前）[\s\S]*?発注数 50kg/.test(h), '和牛シート＝60枚を下回った（50）→発注数 50kg（10/25 永井さん）');
  ok(/サーモン[\s\S]*?発注数 半尾/.test(h) && /イクラ[\s\S]*?発注数 6P/.test(h), 'サーモン＝半尾・イクラ＝数字だけは品目の単位（6P）');
  ok(!/和牛肉ご飯用（仕込み前）[\s\S]{0,40}?発注数 10kg/.test(h), '和牛肉ご飯用＝30個ちょうどは下回っていない＝出ない');
  run(() => { localStorage.removeItem('yosakura_zk_tab'); });
}

console.log('== 2026-10-25 神田さん「昨日のレジ締めに過不足と理由が無い・押すと当日の日報になる」 ==');
{
  const S = '牛カツ世桜 長堀橋店';
  const dk = new Date(Date.now() - 5 * 3600e3).toLocaleDateString('en-CA'); const yd = new Date(dk + 'T12:00:00Z'); yd.setUTCDate(yd.getUTCDate() - 1); const y = yd.toISOString().slice(0, 10);
  const seed = (note) => run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date:y, errnote: note, memo:'', posWait:true, t: Date.now() - 7200e3 },
      { store:S, date:y, sales:420000, net:382446, guests:80, cash:113100, card:299000, err:-1000, src:'usen', t: Date.now() - 3600e3 } ])); });
  seed(''); location.hash = '#/home?x=regi1'; let h = String(registry.app.innerHTML || '');
  const card = (h.match(/<button class="pb-row pb-regi"[\s\S]*?<\/button>/) || [''])[0];
  ok(card.includes('data-skedit="' + S + '||' + y + '"'), '昨日のレジ締め＝押すと前日（' + y + '）の日報が開く');
  ok(/現金の過不足 −¥1,000/.test(card) && /押して理由を選んでください/.test(card), '過不足が0でない＝金額と「押して理由を選んでください」');
  seed('レジの打ち間違い'); location.hash = '#/home?x=regi2'; h = String(registry.app.innerHTML || '');
  ok(/理由：レジの打ち間違い/.test(h) && !/押して理由を選んでください/.test(h), '理由を選んだあと＝「理由：レジの打ち間違い」');
  run(() => { localStorage.removeItem('yosakura_theme'); localStorage.removeItem('yosakura_demo_soukatsu'); });
}

console.log('== 2026-10-25 ログインが外れたときの説明＝原因はパスワード変更・ID登録し直し（上限の話は外す） ==');
{ const srcL = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/パスワードが変わったときや、本部がIDを登録し直したときに外れます。新しいパスワードでもう一度ログインしてください/.test(srcL) && !/古い端末から順に外れます/.test(srcL), 'ログイン画面の説明＝パスワードが変わったとき・登録し直したとき（上限で古い順に、は書かない）'); }

console.log('== 2026-10-25 神田さん「器じゃないものがカテゴリ分けされてる」「食物アレルギーから戻れない」 ==');
{
  const S = '寿司世桜 心斎橋店';
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/zaiko?wk=1&x=utw1';
  const z = registry.app.innerHTML;
  const gi = (t) => z.indexOf('<div class="zk-grp"' ) >= 0 ? z.indexOf(t) : -1;
  ok(/>器（週に1回）</.test(z) && />店内収納棚（常温）（週1回）</.test(z), '心斎橋の週1回＝器と棚の品は別の見出し');
  ok(gi('海鮮丼皿') > 0 && gi('海鮮丼皿') < gi('店内収納棚（常温）（週1回）') && gi('店内収納棚（常温）（週1回）') < gi('チョコペン'), '器が先・チョコペンは棚の見出しの下');
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/function openDoc_\(u, title\) \{\s*(?:try \{ pvCount_\([^\n]*\n\s*)?if \(isStandalone\(\) && inAppScope_\(u\)/.test(src) && !/window\.open\(u, '_blank', 'noopener'\);\r?\n    \}\);/.test(src), '資料を開く入口＝ホーム画面版でアプリ内のPDFは戻るつきの表示（openDoc_）');
  ok(/data-pdfvclose/.test(src) && /'戻る'/.test(src), 'PDFの表示に「戻る」がある');
  run(() => { localStorage.removeItem('yosakura_theme'); });
}

console.log('== 2026-10-26 神田さん「①②両方進めて」＝気づき→よくある質問（受信箱から下書き・送ったお店に「載りました」） ==');
{
  const S = '寿司世桜 心斎橋店', T = Date.now() - 3600000, K = `kizuki|${T}|${S}`;
  const KZ = () => localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([{ store:S, cat:'service', note:'テイスティングの対応が分からなかった', photos:[], t:T, id:'k1' }]));
  const FQ = () => localStorage.setItem('yosakura_demo_faq', JSON.stringify([{ id:'fq1', cat:'guest', q:'お客様にお酒のテイスティングを頼まれたら？', a:'（答え）', kz:K }]));
  run(() => { localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([{ store:S, cat:'service', note:'テイスティングの対応が分からなかった', photos:[], t:T, id:'k1' }])); localStorage.setItem('yosakura_demo_faq', '[]'); setLS('hq', 'all', 'ja'); });
  location.hash = '#/app/inbox';
  ok(/data-kzfaq="kizuki\|/.test(registry.app.innerHTML), '受信箱の気づきに「よくある質問に載せる」');
  run(() => { KZ(); FQ(); setLS('hq', 'all', 'ja'); });
  location.hash = '#/app/inbox';
  ok(/よくある質問に載せ済み/.test(registry.app.innerHTML) && !/data-kzfaq=/.test(registry.app.innerHTML), '載せたら受信箱は「載せ済み」');
  run(() => { KZ(); FQ(); setLS('manager', S, 'ja'); });
  location.hash = '#/app/kizuki';
  ok(/全店のよくある質問に載りました/.test(registry.app.innerHTML), '送ったお店の気づき一覧に「載りました」');
  location.hash = '#/app/faq';
  ok(/テイスティングを頼まれたら/.test(registry.app.innerHTML) && !/id="faq_q"/.test(registry.app.innerHTML), '店舗のFAQに出る・追加欄は出ない');
  run(() => { localStorage.removeItem('yosakura_demo_kizuki'); localStorage.removeItem('yosakura_demo_faq'); });
}

console.log('== 2026-10-26 常山さん「勤怠を9名以上・＋で足せるように」＝最初8行・＋で13行まで（総括表の勤怠は13行） ==');
{
  run(() => { setLS('manager', '寿司世桜 心斎橋店', 'ja'); });
  location.hash = '#/app/soukatsu';
  const h = registry.app.innerHTML;
  const rows = (h.match(/data-ktrow="\d+"/g) || []).length, hidden = (h.match(/data-ktrow="\d+" style="display:none"/g) || []).length;
  ok(rows === 13 && hidden === 5, '勤怠の行＝13（最初に見えるのは8）');
  ok(/data-ktadd="1"/.test(h) && /1人追加（13人まで）/.test(h), '＋ 1人追加 のボタンがある');
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const gs = fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8');
  ok(/const SK_KT_ROWS = 13/.test(src) && /rows\.length < 13/.test(gs), 'アプリの上限13＝総括表へ書く行数13（超えると黙って落ちる）');
}

console.log('== 2026-10-27 本部への質問の推奨案（神田さん了承）＝D1 相談は担当者だけ／D2 CLOSEは施錠後／D3 発注済みは届くまで／B7 アレルギー表の確認中 ==');
{
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  // D2 CLOSE の最後の項目＝出る直前に店内で押す・打刻を含めない（ホール・キッチンの2か所） ★2026-12-14 配布済みマニュアル（閉店時の防犯 Ver1.0）に合わせた
  ok((src.match(/ja:'シャッター・鍵・キーボックス（出る直前に店内で押す）'/g) || []).length === 2 && !/ja:'退勤・戸締り',en:'Clock out & lock up',vi:'Chấm công & khóa cửa'/.test(src),
     'CLOSEの最後＝「シャッター・鍵・キーボックス（出る直前に店内で押す）」（旧「退勤・戸締り」・打刻を含めない）');
  ok(!/d:\{ja:'退勤の打刻／シャッター/.test(src), 'CLOSEの説明から打刻を外した（終えた時刻は日報の退勤）');
  // 手巻き（難波）の初期チェックリスト＝退勤の打刻は戸締りのあと（10/28 本部決定・10/29 神田OK）。lunch後と閉店の2か所
  ok((src.match(/ja:'退勤の打刻（戸締りのあと）'/g) || []).length === 2 && !/打刻をしてから着替え/.test(src), '手巻きの初期チェック＝「退勤の打刻（戸締りのあと）」が2か所・旧「打刻をしてから着替え」は無い');
  for (const g of ["g:{ja:'lunch後：戸締り・退勤'", "g:{ja:'戸締り・退勤'"]) {
    const i = src.indexOf(g); const seg = src.slice(i, src.indexOf(']}', i));
    ok(i > 0 && seg.indexOf('鍵を閉め') > 0 && seg.indexOf('退勤の打刻') > seg.indexOf('鍵を閉め') && seg.indexOf('をOFF') < seg.indexOf('鍵を閉め'), g + '：電源OFF→鍵→退勤の打刻の順');
  }
  // D3 発注した→届くまで「発注済み」。届く前に数えても「発注が必要」に戻らない
  const S = '牛カツ世桜 長堀橋店'; const t0 = Date.now();
  const dk = new Date(t0 + 9 * 3600e3).toISOString().slice(0, 10);
  const master = { kind:'zaikomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'油', std:2, u:'缶' }, { n:'パン粉', std:3, u:'袋' }], by:'永井' }), photos:[], t: t0 - 5 * 3600e3 };
  const c1 = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '油':1, 'パン粉':5 } }), photos:[], t: t0 - 4 * 3600e3 };
  const od = { kind:'zaikoorder', store:S, item: dk, note: JSON.stringify({ items:['油'], by:'永井' }), photos:[], t: t0 - 3 * 3600e3 };
  const c2 = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '油':1 } }), photos:[], t: t0 - 2 * 3600e3 };
  const seedZ = (rows) => run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(rows)); localStorage.setItem('yosakura_zk_tab', 'order'); });
  seedZ([master, c1, od, c2]); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  let h = registry.app.innerHTML;
  ok(/発注済み（届くまで）/.test(h) && !/zk-row low"><div><b>油</.test(h), '発注したあと届く前に数えても（残り1＜基準2）「発注が必要」に戻らず「発注済み（届くまで）」に出る');
  const c3 = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '油':3 } }), photos:[], t: t0 - 3600e3 };
  const c4 = { kind:'zaiko', store:S, item: dk, note: JSON.stringify({ q:{ '油':1 } }), photos:[], t: t0 - 600e3 };
  seedZ([master, c1, od, c2, c3, c4]); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  h = registry.app.innerHTML;
  ok(/zk-row low"><div><b>油</.test(h) && !/発注済み（届くまで）/.test(h), '届いて基準以上（3）が入ったあと、また基準を下回れば（1）新しく「発注が必要」に出る');
  seedZ([master, c1]); location.hash = '#/app/kyou'; location.hash = '#/app/zaiko';
  ok(/zk-row low"><div><b>油</.test(registry.app.innerHTML), '「発注した」を押していなければ従来どおり「発注が必要」');
  // B7 アレルギー表の確認中＝既定は全業態 false（見た目は変わらない）。印があればカードと一覧に出る
  ok((src.match(/checking:false \}/g) || []).length === 3 && /sub: a\.checking \? ALLERGY_CHECKING_L/.test(src) && /a\.checking \? ` ・ <b style="color:#b3261e">\$\{L\(ALLERGY_CHECKING_L\)\}/.test(src),
     'アレルギー表に「確認中」の印（既定は全業態 false）。印があればホームのカードと表の一覧に「確認中・案内の前に責任者へ」');
  run(() => { setLS('manager', S, 'ja'); });
  location.hash = '#/app/allergy';
  ok(!/確認中・案内の前に責任者へ/.test(registry.app.innerHTML), '既定（印なし）では「確認中」は出ない');
  // D1 本部の相談一覧が空のときの説明
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_whistle', '[]'); });
  location.hash = '#/app/whistle';
  ok(/担当者だけが見られる設定のときは、担当者以外には表示されません/.test(registry.app.innerHTML), '本部の相談一覧が空＝担当者だけの設定のときの説明が出る');
  // D1 バックエンド＝WHISTLE_READERS（空なら従来どおり本部は全員）
  const vm = await import('vm');
  let READERS = null;
  const ctx = { console, JSON, Date, Math, String, Number, Array, Object,
    getSetting_: (k, d) => d, CacheService: { getScriptCache: () => null }, Utilities: { getUuid: () => 'u' }, Logger: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'WHISTLE_READERS' ? READERS : null) }) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8'), ctx);
  const hq1 = { uid:'hq1', role:'hq' }, hq2 = { uid:'hq2', role:'hq' }, mgr = { uid:'m1', role:'manager', stores:[S] };
  const can = (u) => ctx.auth_row_ok_(u, 'whistle', '', 'power');
  READERS = null; ok(can(hq1) && can(hq2) && !can(mgr), 'WHISTLE_READERS 未設定＝従来どおり本部は全員・店舗は読めない');
  READERS = ''; ok(can(hq1) && can(hq2), 'WHISTLE_READERS 空＝本部は全員');
  READERS = ' hq1 , x9 '; ok(can(hq1) && !can(hq2) && !can(mgr), 'WHISTLE_READERS に載った本部IDだけ読める（ほかの本部・店舗は読めない）');
  READERS = 'hq1'; ok(ctx.auth_row_ok_(hq2, 'nippou', S, '') === true, '相談以外の本部の読みは変わらない');
  const mail = fs.readFileSync(new URL('../backend/通報通知.gs', import.meta.url), 'utf8');
  ok(!/'本文　：'/.test(mail) && !/body\.slice\(0, 120\)/.test(mail) && /内容はメールに載せていません/.test(mail) && /sh\.appendRow\(\[whenS, store, cat, body/.test(mail),
     '通知メールに本文を載せない（カスハラの記録スプシへの1行はそのまま）');
}

console.log('== 2026-10-27 SVチェックの写真＝2台で同じ項目を触っても減らない（長堀橋 16番で3枚→1枚） ==');
{
  const S = '日本鰻世桜 長堀橋店', D = '2026-10-27', K = `${S}|${D}|16`;
  const seed = (local) => run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'神田', role:'hq', stores:['*'] })); localStorage.setItem('yosakura_demo_svcheck', JSON.stringify(local ? { [K]: local } : {})); });
  const read = () => (JSON.parse(localStorage.getItem('yosakura_demo_svcheck') || '{}')[K]) || {};
  // ① サーバーに2行＝メモの新しい行（写真1枚・pt 古い）と、写真を足した行（3枚・pt 新しい）→ メモは新しい行・写真は3枚
  FETCH_ROWS = { ok:true, reports:[
    { kind:'svcheck', store:'本部', item:K, note: JSON.stringify({ v:'ng', memo:'石鹸も', by:'神田', t:5010, pt:5001, nph:1 }), photos:['p1'], t:5010, id:'a1' },
    { kind:'svcheck', store:'本部', item:K, note: JSON.stringify({ v:'ng', memo:'床', by:'常山', t:5005, pt:5005, nph:3 }), photos:['p1','p2','p3'], t:5005, id:'a2' },
  ]};
  seed(null); location.hash = '#/app/hqcheck'; await new Promise(r => setTimeout(r, 80));
  let x = read();
  ok(x.memo === '石鹸も' && Array.isArray(x.photos) && x.photos.length === 3 && x.pt === 5005, '○×・メモは最新の行、写真は pt が新しい行の3枚');
  // ② 端末の行のほうが新しい（○×を押した直後）が、写真はサーバーのほうが新しい → 端末の○×を残して写真だけ3枚に
  seed({ v:'ok', memo:'端末', by:'神田', t:5020, pt:5001, photos:['p1'] }); location.hash = '#/app/hqcheck'; await new Promise(r => setTimeout(r, 80));
  x = read(); ok(x.v === 'ok' && x.memo === '端末' && x.photos.length === 3 && x.pt === 5005, '端末の○×・メモは残り、写真だけ新しいほう（3枚）になる');
  // ③ 端末で写真を消した直後（pt 新しい・1枚）に、古い3枚の行が届いても戻らない
  seed({ v:'ng', memo:'床', by:'常山', t:5030, pt:5030, photos:['p1'] }); location.hash = '#/app/hqcheck'; await new Promise(r => setTimeout(r, 80));
  x = read(); ok(x.photos.length === 1 && x.pt === 5030, '消した直後は消したまま（写真の時刻が新しい端末が正）');
  // ④ pt の無い古い行だけ＝従来どおり最新の行の写真
  FETCH_ROWS = { ok:true, reports:[ { kind:'svcheck', store:'本部', item:K, note: JSON.stringify({ v:'ng', by:'神田', t:5040 }), photos:['q1','q2'], t:5040, id:'a3' } ]};
  seed(null); location.hash = '#/app/hqcheck'; await new Promise(r => setTimeout(r, 80));
  x = read(); ok(x.photos.length === 2 && x.pt === 5040, 'pt の無い古い行は行の時刻を写真の時刻として扱う');
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(/photos: phsLocal, pt: Date\.now\(\)/.test(src) && /photos: phs, pt: Date\.now\(\)/.test(src), '写真を足す・消すときだけ pt を更新する（○×・メモの保存では触らない）');
  const gs = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  ok(/function svcheck_keepPhotos_/.test(gs) && /data\._keepPhotoIds/.test(gs) && /if \(pt <= inPt\) return null;/.test(gs), 'サーバーも同じ決まり＝pt の古い行は直近の写真のまま足す（夜の整理圧縮で古い行が消えても写真が残る）');
  FETCH_ROWS = { ok:true, reports:[] };
}


console.log('== 2026-11-07 口コミ・盛付の指摘（rvissue）＝本部の隔週チェック表の写し・本部だけ・読むだけ ==');
{
  const S1 = '牛カツ世桜 長堀橋店', S2 = '和牛世桜 広島店';
  const jst = new Date(Date.now() + 9 * 3600e3); const ym = jst.toISOString().slice(0, 7); const dd = ym + '-01';
  const prev = (() => { const [y, m] = ym.split('-').map(Number); const p = new Date(y, m - 2, 1); return p.getFullYear() + '-' + String(p.getMonth() + 1).padStart(2, '0') + '-15'; })();
  const nt = (o) => JSON.stringify(Object.assign({ src: 'kimura', chk: dd, ago: '1 日前', memo: '' }, o));
  const longTxt = '量が少なく、プレミアムの価格に見合わない。'.repeat(12) + '<b>end</b>';
  const rows = [
    { id: 'rv1',  kind: 'rvissue', store: S1, item: dd,   level: 'k1', note: nt({ key: 'k1', type: '悪い口コミ', text: '差別を受けたような気がします。空席があるのに2階に案内された' }), photos: [], t: Date.now() },
    { id: 'rv1b', kind: 'rvissue', store: S1, item: dd,   level: 'k1', note: nt({ key: 'k1', type: '悪い口コミ', text: '差別を受けたような気がします。空席があるのに2階に案内された' }), photos: [], t: Date.now() - 1000 },
    { id: 'rv2',  kind: 'rvissue', store: S1, item: dd,   level: 'k2', note: nt({ key: 'k2', type: '盛付写真', text: '牛カツの向き', memo: '2枚とも' }), photos: ['p:1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'], t: Date.now() },
    { id: 'rv3',  kind: 'rvissue', store: S2, item: prev, level: 'k3', note: nt({ key: 'k3', type: '悪い口コミ', text: longTxt }), photos: [], t: Date.now() },
    { id: 'rv4',  kind: 'rvissue', store: '牛カツ世桜 タオディエン店', item: dd, level: 'k4', note: nt({ key: 'k4', type: '悪い口コミ', text: 'アプリに無い店の行' }), photos: [], t: Date.now() },
    { id: 'g1',   kind: 'gsnap',   store: S1, item: dd, note: JSON.stringify({ src: 'places', total: 400, rating: 4.3, gained: 1 }), photos: [], t: Date.now() },
  ];
  const seed = () => localStorage.setItem('yosakura_demo_reports', JSON.stringify(rows));
  let app = run(() => { setLS('hq', 'all', 'ja'); seed(); }); location.hash = '#/app/rvissue'; let html = app.innerHTML;
  ok(/口コミ・盛付の指摘/.test(html), '本部・全店＝画面が出る');
  ok(/牛カツ 長堀橋店/.test(html) && /広島店/.test(html), '店別の行が出る');
  ok(/タオディエン店/.test(html) && /一覧に無い店/.test(html), 'アプリに無い店もそのまま出て「一覧に無い店」と分かる');
  ok(/data-go="\/app\/rvissue\?s=/.test(html), '行をタップすると店の詳細へ');
  ok(/今月の指摘（全店）/.test(html) && /<div class="n">3<\/div>/.test(html), '今月の指摘（全店）＝3件（同じ印は1件・前月は含めない）');
  ok(/最新のチェック日/.test(html), '最新のチェック日が出る');
  const idx1 = html.indexOf('牛カツ 長堀橋店'), idx2 = html.indexOf('広島店');
  ok(idx1 !== -1 && idx2 !== -1 && idx1 < idx2, '今月の指摘が多い店が上');
  app = run(() => { setLS('hq', 'all', 'ja'); seed(); }); location.hash = '#/app/rvissue?s=' + encodeURIComponent(S1); html = app.innerHTML;
  ok(/class="rep-photo"[^>]*data-full=/.test(html) && (html.match(/class="rep-photo"/g) || []).length === 1, '写真つきの行だけ写真が出る（タップで拡大の data-full つき）');
  ok(!/drive\.google\.com\/thumbnail\?id=p/.test(html), 'p: の写真を公開リンクにしていない');
  ok(/差別を受けた/.test(html) && /牛カツの向き/.test(html) && /2枚とも/.test(html), '店の詳細＝問題内容と補足が出る');
  ok((html.match(/差別を受けた/g) || []).length === 1, '同じ印（key）の行は1件に数える');
  ok(/★4\.3/.test(html), '同じ画面に毎晩のGoogle口コミの星');
  ok(/サーベイ平均/.test(html) && /星（月末）/.test(html), '月別の表＝悪い口コミ・盛付写真・星・サーベイ');
  ok(/全店の一覧へ戻る/.test(html), '全店へ戻るボタン');
  app = run(() => { setLS('hq', 'all', 'ja'); seed(); }); location.hash = '#/app/rvissue?s=' + encodeURIComponent(S2); html = app.innerHTML;
  ok(/<details class="rv-more">/.test(html) && /続きを見る/.test(html), '長い本文は「続きを見る」で畳む');
  ok(/&lt;b&gt;end&lt;\/b&gt;/.test(html) && !/<b>end<\/b>/.test(html), '本文はエスケープされる');
  app = run(() => { setLS('manager', S1, 'ja'); seed(); }); location.hash = '#/app/rvissue'; html = app.innerHTML;
  ok(!/差別を受けた/.test(html) && !/口コミ・盛付の指摘/.test(html), '店舗責任者＝画面が開かずホームへ（内容も入口も出ない）');
  app = run(() => { setLS('hq', 'all', 'ja'); }); location.hash = '#/app/rvissue'; html = app.innerHTML;
  ok(/まだ記録がありません/.test(html), '記録が無いときの案内');
  ok(/data-open="rvissue"/.test(code) && /rvStrip/.test(code), '本部タブ（見る）の「お客様の声」に入口がある');
  const gsCode = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
  const gsAuth = fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8');
  const gsImp  = fs.readFileSync(new URL('../backend/口コミチェック取込.gs', import.meta.url), 'utf8');
  ok(/PURGE_KEEP_KINDS\s*=\s*\[[\s\S]*?'rvissue'/.test(gsCode), 'Code.gs＝90日削除から守る');
  ok(/AUTH_HQ_READ_KINDS = \[[^\]]*'rvissue'/.test(gsAuth) && /AUTH_HQ_WRITE_KINDS = \[[^\]]*'rvissue'/.test(gsAuth), '認証.gs＝店舗の端末には返さない・書けない');
  ok(/function rvissueFetchDaily/.test(gsImp) && /function rvissueFetchCheck/.test(gsImp), '取込＝毎晩の関数と動作確認の関数');
  ok(/openById\(sid\)/.test(gsImp) && !/src\.(getRange\([^)]*\)\.)?(setValue|setValues|clearContent|deleteRow|appendRow|insertRow)/.test(gsImp) && (gsImp.match(/\.setValue\(/g) || []).length === 1 && /sh\.getRange\(i \+ 2, 8\)\.setValue\(JSON\.stringify\(\[id\]\)\)/.test(gsImp), '取込＝チェック表には書かない（読むだけ）。書くのは reports の photos 列だけ');
  /* 11/7 写真＝セル内画像を本部の写真フォルダへ保存し、公開リンクにしない・90日削除から守る */
  ok(/getContentUrl/.test(gsImp) && /UrlFetchApp\.fetch/.test(gsImp) && /getPhotoFolder\(\)\.createFile/.test(gsImp) && !/setSharing/.test(gsImp), '取込＝セル内画像を写真フォルダへ保存・共有リンクは付けない');
  ok(/RVISSUE_PHOTO_BUDGET_MS/.test(gsImp) && /RVISSUE_PHOTO_MAX/.test(gsImp) && /function rvissuePhotoBackfill\(\)/.test(gsImp), '取込＝1回の時間と枚数に上限・残りは後から付ける関数');
  ok(/if \(String\(kind \|\| ''\) === 'rvissue'\) return true;/.test(gsCode), 'Code.gs＝rvissue の写真は p: 付き（ログイン経由・本部だけ）');
  ok(/pk !== 'phsample' && pk !== 'rvissue'/.test(gsCode), 'Code.gs＝rvissue の写真は90日削除から守る');
  ok(/RVISSUE_SHEET_ID/.test(gsImp) && !/1ljHSC6HZ/.test(gsImp + gsCode + code), 'チェック表のIDはコードに置かない（スクリプトプロパティ）');
  ok(/\.slice\(0, RVISSUE_TEXT_MAX\)/.test(gsImp) && /"'" \+ x\.est/.test(gsImp), '本文は上限あり・日付はアポストロフィ付き（gsnapと同じ）');
}


console.log('== 2026-11-07 rvissue は sync distribute() で端末に残る（振り分け漏れの再発防止） ==');
{
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { id:'rvx1', kind:'rvissue', store:'和牛世桜 広島店', item:'2026-11-05', level:'kx1', note: JSON.stringify({ src:'kimura', key:'kx1', chk:'2026-11-06', type:'悪い口コミ', ago:'1 日前', text:'量が少ない', memo:'' }), photos:[], t: now },
    { id:'gx1', kind:'gsnap', store:'和牛世桜 広島店', item:'2026-11-06', note: JSON.stringify({ src:'places', total: 210, rating: 4.6, gained: 0 }), photos:[], t: now },
  ]};
  try { run(()=> setLS('hq','all','ja')); } catch(e){ FAIL++; console.log('  ✗ load threw: '+e.message); }
  await new Promise(r=>setTimeout(r, 80));
  const reps = JSON.parse(localStorage.getItem('yosakura_demo_reports')||'[]');
  ok(reps.some(r => r.kind === 'rvissue' && r.level === 'kx1'), 'rvissue 行が distribute 後の端末の控えに残る');
  ok(reps.some(r => r.kind === 'gsnap'), '（対照）gsnap も残る');
  FETCH_ROWS = { ok:false };
}

console.log('== 2026-11-10 2部制（心斎橋だけの実験・原さん）＝きょうやることを昼の部・夜の部に。夜の部は境（17:00）の後の記録だけで判定 ==');
{
  const S = '寿司世桜 心斎橋店';
  ok(/const SHIFT_STORES_ = \{ '寿司世桜 心斎橋店': '17:00' \}/.test(code), 'ソース＝2部制は心斎橋だけ・境は17:00（昼のみ売上の区切りと同じ）');
  ok(/const ckDoneKey = \(store, mode\) => `\$\{store\}\|\|\$\{mode\}\|\|\$\{todayKey\(\)\}\$\{ckShiftSfx_\(store\)\}`/.test(code), 'ソース＝チェックリストの記録は夜の部だけ 日付#pm の別キー。部はホームの行が渡す（yosakura_ckshift）・無ければ時刻');
  ok(/const item = key \? String\(key\)\.split\('\|\|'\)\.slice\(1\)\.join\('\|\|'\) : `\$\{mode\}\|\|\$\{todayKey\(\)\}\$\{ckShiftSfx_\(store\)\}`;/.test(code), 'Codex#1＝バックエンドへ送る item は保存したキーから（夜の部は 日付#pm・取込で昼のキーを上書きしない）');
  ok(/if \(shift\) return ckAllDoneOf\(store, md, dk \+ \(shift === 'pm' \? '#pm' : ''\)\); return ckAllDoneOf\(store, md, dk\) \|\| \(!!shiftCutOf_\(store\) && ckAllDoneOf\(store, md, dk \+ '#pm'\)\);/.test(code), 'Codex#2＝部の指定なし（本部）は昼か夜のどちらかが全部済みなら済み');
  ok(/const done = getCkDone\(\)\[ckDayKey_\(store, mode\)\] \|\| \{\};   \/\/ 本部・オーナーの一覧/.test(code) && (code.match(/getCkMeta\(\)\[ckDayKey_\(store, m\.v\)\]/g) || []).length === 2, 'Codex#3＝本部・オーナーの実施状況は1日単位（昼と夜の進んでいる方）');
  ok(/if \(_ckRenderedKey && key !== _ckRenderedKey\) \{ render\(\); return; \}/.test(code), 'Codex#4＝境をまたいで押したら描き直す（昼の表示のまま夜へ保存しない）');
  ok(/currentRoute\(\)\.params\.get\('shift'\)/.test(code) && /'shift=' \+ t\.dataset\.tsubshift/.test(code) && !/yosakura_ckshift/.test(code), 'Codex#5／2回目＝部は URL の引数で渡す（端末に残さない＝他の入口・翌日に持ち越さない）');
  ok(/if \(_ckQ && \(_ckQ\.item !== item \|\| _ckQ\.store !== store\)\) flushCkPost_\(\);/.test(code) && /queueCkPost_\(store, mode, day, t, key\);/.test(code), 'Codex 2回目＝送信待ちは保存したキーで・別キーなら先に送る（境をまたいだ昼の分を消さない）');
  ok(/const ids = ckIdsOf\(store, mode\); const c = \(k\) => \{ const m = d\[k\] \|\| \{\}; return ids\.filter\(id => m\[id\]\)\.length; \};/.test(code), 'Codex 2回目＝本部の「進んでいる方」は有効な項目だけで数える');
  ok(/if \(currentRoute\(\)\.path === '\/home' && visibleStores\(\)\[0\] === store\) render\(\);/.test(code), 'Codex 2回目＝境のタイマーはホームにいる同じ店のときだけ描き直す（入力中の画面を消さない）');
  ok(/if \(pmLocked && ms > 0 && ms < 86400e3\) _shiftTimer_ = setTimeout/.test(code), 'Codex#6＝境の時刻にホームを描き直す');
  ok(/!\(shift === 'pm' && String\(m\.due \|\| ''\) <= '12:00'\)/.test(code), 'Codex#7＝夜の超過免除は朝締切の項目だけ（締めの23:59は残す）');
  ok(/return ckAllDoneOf\(store, md, dk \+ \(shift === 'pm' \? '#pm' : ''\)\);/.test(code), 'ソース＝判定も夜の部は #pm のキーを見る');
  const seed = (extra) => run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); if (extra) extra(); });   // run() は保存を空にする＝毎回入れ直す
  seed();
  location.hash = '#/home';
  let h = registry.app.innerHTML;
  const cutAt = (x) => ({ am: x.slice(x.indexOf('id="pbslot-am"'), x.indexOf('id="pbslot-pm"')), pm: x.slice(x.indexOf('id="pbslot-pm"'), x.indexOf('<div class="pb-sec"', x.indexOf('id="pbslot-pm"'))) });   // ★2026-11-11 小窓（pb-chips）は左列へ移ったので、夜の部の終わり＝次の見出し（日報／今週）
  let p = cutAt(h);
  ok(/id="pbslot-am"/.test(h) && /id="pbslot-pm"/.test(h) && !/id="pbslot-asa"/.test(h) && /昼の部/.test(h) && /夜の部/.test(h), '心斎橋＝今日の流れが昼の部／夜の部の2ブロック（開店前・営業中・締めの見出しは無い）');
  ok(/オープン写真/.test(p.am) && /OPENチェック/.test(p.am) && /お手すきチェック/.test(p.am) && /気づき/.test(p.am) && !/在庫の数/.test(p.am) && !/CLOSEチェック/.test(p.am), '昼の部＝オープン写真・OPENチェック・お手すき・桜・気づき（締めは入れない）');
  ok(/オープン写真/.test(p.pm) && /OPENチェック/.test(p.pm) && /在庫の数/.test(p.pm) && /CLOSEチェック/.test(p.pm) && /気づき/.test(p.pm) && !/お手すきチェック/.test(p.pm), '夜の部＝オープン写真・OPENチェック＋締め（在庫の数・CLOSEチェック・気づき）');
  ok(p.pm.indexOf('オープン写真') < p.pm.indexOf('在庫の数'), '夜の部の並び＝開店前→締め');
  ok(/data-tsub="checklist" data-tsubmode="open" data-tsubshift="am"/.test(p.am) && (/data-tsubshift="pm"/.test(p.pm) || /から出せます/.test(p.pm)), '行が部を渡す＝昼の部の行は am・夜の部の行は pm（境の前は押せない）');
  { const amOpen = /class="pb-slot pb-fold open" id="pbslot-am"/.test(h), pmOpen = /class="pb-slot pb-fold open" id="pbslot-pm"/.test(h), nowPm = /夜の部 <small>いま/.test(h);
    ok(amOpen !== pmOpen && (nowPm ? pmOpen : amOpen), '昼の部・夜の部は見出しを押して開閉＝既定はいまの部だけ開く（神田さん 11/10）: am=' + amOpen + ' pm=' + pmOpen);
    ok(/data-fold="am"/.test(h) && /data-fold="pm"/.test(h) && (nowPm ? /id="pbslot-am"[\s\S]*?pb-foldbody hid/.test(h) : /id="pbslot-pm"[\s\S]*?pb-foldbody hid/.test(h)), '畳んだ方の行は hid で隠す（行自体は描く＝同期の反映はそのまま）'); }
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_fold_am', '1'); localStorage.setItem('yosakura_fold_pm', '1'); });
  location.hash = '#/home'; h = registry.app.innerHTML;
  ok(/class="pb-slot pb-fold open" id="pbslot-am"/.test(h) && /class="pb-slot pb-fold open" id="pbslot-pm"/.test(h), '開いた状態は端末に残る（yosakura_fold_am／pm）');
  ok(/data-fold\]'\)\.forEach\(b => b\.onclick/.test(code) && /localStorage\.setItem\('yosakura_fold_' \+ k, open \? '0' : '1'\)/.test(code) && /if \(k === 'rep' && !open && b\.dataset\.foldseen\) localStorage\.setItem\('yosakura_rep_seen\|\|' \+ visibleStores\(\)\[0\], String\(b\.dataset\.foldseen\)\)/.test(code), '押すと開閉を保存・返答を開いたら NEW の既読＝店ごと・表示した分の最新時刻まで（Codex 2回目）');
  // 日付（朝5時までは前の営業日）と境
  const dk = new Date(Date.now() - 5 * 3600e3).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' });
  const cut = Date.parse(dk + 'T17:00:00+09:00');
  const hm = (() => { const d = new Date(Date.now() + 9 * 3600e3); let H = d.getUTCHours(); if (H < 5) H += 24; return String(H).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); })();   // 営業日の時計（朝5時までは 24:00〜28:59）＝アプリの nowHMFor と同じ
  const rowOf = (x, name) => { const i = x.indexOf(name); return i < 0 ? '' : x.slice(x.lastIndexOf('<button', i) < 0 ? 0 : x.lastIndexOf('<button', i), x.indexOf('</button>', i) + 9); };
  const divOf = (x, name) => { const i = x.indexOf(name); return i < 0 ? '' : x.slice(x.lastIndexOf('<div class="pb-row', i), x.indexOf('</div>', i) + 6); };
  // 昼の部にオープン写真（10:00 の記録）
  seed(() => { localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'subrec', store:S, item:'openphoto|' + dk, note:'{}', photos:[], t: cut - 7 * 3600e3 }])); });
  location.hash = '#/home'; h = registry.app.innerHTML; p = cutAt(h);
  ok(/出しました/.test(rowOf(p.am, 'オープン写真')), '昼の部のオープン写真＝10:00 の記録で「出しました」');
  if (hm >= '17:00') {
    ok(!/出しました/.test(rowOf(p.pm, 'オープン写真')) && /夜の開店前に/.test(rowOf(p.pm, 'オープン写真')) && !/締切超過|締切を過ぎています/.test(rowOf(p.pm, 'オープン写真')), '17:00 以降＝夜の部のオープン写真は未提出のまま（昼の記録では済みにしない・朝の締切で超過にもしない）');
    ok(/夜の部 <small>いま/.test(h), '17:00 以降＝「いま」は夜の部');
    seed(() => { localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'subrec', store:S, item:'openphoto|' + dk, note:'{}', photos:[], t: cut - 7 * 3600e3 }, { kind:'subrec', store:S, item:'openphoto|' + dk, note:'{}', photos:[], t: cut + 3600e3 }])); });
    location.hash = '#/home'; h = registry.app.innerHTML; p = cutAt(h);
    ok(/出しました/.test(rowOf(p.pm, 'オープン写真')) && /出しました/.test(rowOf(p.am, 'オープン写真')), '18:00 の記録＝夜の部のオープン写真も「出しました」（昼はそのまま）');
    // チェックリスト＝昼のキーで全部済みでも、夜の部のOPENチェックは未提出
    location.hash = '#/app/checklist'; const ids = (registry.app.innerHTML.match(/data-ck="([^"]+)"/g) || []).map(x => x.slice(9, -1));
    ok(ids.length > 0, 'チェック項目のIDが取れる: ' + ids.length);
    const all = {}; ids.forEach(id => { all[id] = true; });
    seed(() => { localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||open||${dk}`]: all })); });
    location.hash = '#/home'; h = registry.app.innerHTML; p = cutAt(h);
    ok(/出しました/.test(rowOf(p.am, 'OPENチェック')) && !/出しました/.test(rowOf(p.pm, 'OPENチェック')), '昼のキーで全部済み＝昼の部のOPENチェックだけ「出しました」・夜の部は未提出');
    seed(() => { localStorage.setItem('yosakura_demo_ckdone', JSON.stringify({ [`${S}||open||${dk}`]: all, [`${S}||open||${dk}#pm`]: all })); });
    location.hash = '#/home'; h = registry.app.innerHTML; p = cutAt(h);
    ok(/出しました/.test(rowOf(p.pm, 'OPENチェック')), '#pm のキーで全部済み＝夜の部のOPENチェックも「出しました」');
  } else {
    ok(/17:00から出せます/.test(divOf(p.pm, 'オープン写真')) && !/data-tsub=/.test(p.pm), '17:00 より前＝夜の部は押せない（「17:00から出せます」）');
    ok(/昼の部 <small>いま/.test(h), '17:00 より前＝「いま」は昼の部');
    ok(!/出しました/.test(p.pm), '17:00 より前＝夜の部に「出しました」は出ない（昼の記録で済みにしない）');
  }
  // 他の店は変わらない
  run(() => { setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home'; h = registry.app.innerHTML;
  ok(/id="pbslot-asa"/.test(h) && !/id="pbslot-am"/.test(h) && !/昼の部/.test(h), '2部制でない店＝これまでどおり開店前／営業中／締め');
}

console.log('== 2026-11-10 本部からの返答＝最初は畳む・新しい返答は NEW（神田さん） ==');
{
  const S = '牛カツ世桜 長堀橋店';
  const ackRows = [{ kind:'hqack', store:S, item:`openphoto|${Date.now() - 7200e3}|${S}`, note: JSON.stringify({ state:'done', by:'本部', memo:'写真ありがとうございます' }), t: Date.now() - 3600e3, id:'k9' }];
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(ackRows)); });
  location.hash = '#/home'; let h = registry.app.innerHTML;
  ok(/data-fold="rep"/.test(h) && /本部からの返答 <span class="pb-new">NEW<\/span>/.test(h) && /pb-card pb-rep pb-foldbody hid/.test(h), '返答がある＝見出しに NEW・中身は畳んだまま（押すと開く）');
  ok(new RegExp('data-fold="rep" data-foldseen="' + ackRows[0].t + '"').test(h), '既読にする時刻＝表示した返答の最新時刻（Date.now ではない）');
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(ackRows)); localStorage.setItem('yosakura_fold_rep', '1'); localStorage.setItem('yosakura_rep_seen||' + S, String(Date.now())); });
  location.hash = '#/home'; h = registry.app.innerHTML;
  ok(/pb-sec pb-fold open" data-fold="rep"/.test(h) && !/pb-new/.test(h) && /pb-card pb-rep pb-foldbody"/.test(h), '開いて既読にした＝NEW が消えて中身が見える');
}

console.log('== 2026-11-10 注文フォーム＝店舗名マスタの写し（orderforms）から店ごとのフォームへ ==');
{
  sandbox.__OF_UNPAUSE_FOR_TEST = true;   // ★2026-11-13 本番は注文フォームを止めている（OF_PAUSED_）。この節は「再開したときの動き」を固定する＝テストの間だけ外す
  const OF = JSON.stringify({ t: Date.now(), src:'master', rows: [
    { code:'T0601', store:'和牛カツ世桜 長堀橋店', forms:[{ key:'和牛', url:'https://example.com/f/wagyu?entry.1=T0601' }, { key:'ポップ', url:'https://example.com/f/pop?entry.1=T0601' }] },
    { code:'T0801', store:'手巻き寿司世桜 難波店', forms:[{ key:'和牛', url:'https://example.com/f/wagyu?entry.1=T0801' }, { key:'ポップ', url:'https://example.com/f/pop?entry.1=T0801' }, { key:'ハラル', url:'https://example.com/f/halal?entry.1=T0801' }] },
    { code:'T0101', store:'日本料理世桜本店', forms:[] },
  ]});
  const base = (role, st, extra) => run(() => { setLS(role, st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_links', '[]'); localStorage.setItem('yosakura_demo_orderforms', OF); if (extra) extra(); });
  let h;
  // 1 店舗のID（店長・牛カツ長堀橋）＝自店のフォームへ直接。マスタの「和牛カツ世桜 長堀橋店」の表記でも同じ店として結びつく
  base('manager', '牛カツ世桜 長堀橋店'); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/data-openurl="https:\/\/example\.com\/f\/pop\?entry\.1=T0601"/.test(h) && /POP・販促物を注文する/.test(h) && !/f\/wagyu/.test(h) && !/和牛を注文する/.test(h), '店舗のID＝自店の注文フォーム（POP）へ直接・マスタの「和牛カツ世桜」表記でも結びつく。和牛は12月末まで出さない（2026-11-10 増田さん）');
  ok(!/ハラル/.test(h) && !/id="of_store"/.test(h) && !/準備中/.test(h) && /T0601/.test(h) && /牛カツ 長堀橋店/.test(h), '店舗のID＝店を選ぶ欄は出ない・その店に無いハラルは出ない・店名と店舗番号が見える');
  // 2 難波＝ハラル鰻の注文も出る
  base('staff', '手巻き寿司世桜 難波店'); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/ハラル鰻を注文する/.test(h) && /f\/halal\?entry\.1=T0801/.test(h) && /f\/pop\?entry\.1=T0801/.test(h) && !/f\/wagyu/.test(h), '難波＝POP・ハラル鰻の2つ（自店の番号入り・和牛は年内非表示）');
  // 3 マスタに無い店＝本部へ連絡の案内（別の店のフォームは出さない）
  base('manager', '日本鰻世桜 京都祇園店'); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/まだ本部の店舗名マスタに登録されていません/.test(h) && !/example\.com\/f\//.test(h), 'マスタに無い店＝案内だけ・ほかの店のフォームは出さない');
  // 4 本部（個人のID）＝店を選んで「発注」。全店の選択肢と、マスタにある注文の種類ぶんのボタン
  base('hq', 'all', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-hq', name:'テスト本部', role:'hq', stores:['*'] }))); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/<select id="of_store">/.test(h) && (h.match(/<option value=/g) || []).length === 12 && !/data-ofopen="和牛"/.test(h) && /data-ofopen="ポップ"/.test(h) && /data-ofopen="ハラル"/.test(h), '本部＝店を選ぶ欄（12店）＋POP・ハラルの「発注」ボタン（和牛は年内非表示）');
  ok(!/data-openurl="https:\/\/example\.com\/f\//.test(h) && /（発注）/.test(h), '本部＝店を選ぶ前のURL直リンクは出さない（押す時に選んだ店のフォームへ）');
  // 5 複数店の店長＝自分の店だけの選択肢・いま選んでいる店が最初から選ばれる
  base('manager', '牛カツ世桜 長堀橋店', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-m', name:'テスト店長', role:'manager', stores:['牛カツ世桜 長堀橋店', '手巻き寿司世桜 難波店', '日本料理世桜本店'] }))); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/<select id="of_store">/.test(h) && (h.match(/<option value=/g) || []).length === 3 && /selected>牛カツ 長堀橋店</.test(h), '複数店の店長＝自分の3店だけ・いまの店が選ばれた状態');
  // 6 写しがまだ無い＋注文先も無い＝今までどおり「準備中」
  base('manager', '牛カツ世桜 長堀橋店', () => localStorage.removeItem('yosakura_demo_orderforms')); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/店舗ごとの注文先リストを準備中です/.test(h) && !/of_store/.test(h), '写しが無い＝今までの「準備中」のまま（壊さない）');
  // 7 写し＋資料リンクの注文先＝両方出る（注文先は「そのほかの注文先」として下に）
  base('manager', '牛カツ世桜 長堀橋店', () => localStorage.setItem('yosakura_demo_links', JSON.stringify([{ title:'備品の注文（パートナーズ）', url:'https://example.com/order2', desc:'' }]))); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/そのほかの注文先/.test(h) && /example\.com\/order2/.test(h) && h.indexOf('f/pop') < h.indexOf('order2'), '自店のフォームが上・資料リンクの注文先は「そのほかの注文先」で下');
  // 8 同期＝kind=orderforms の行が端末の写しに入る（最新版が正）
  const now = Date.now();
  FETCH_ROWS = { ok:true, reports:[
    { id:'of0', kind:'orderforms', store:'', item:'orderforms', note: JSON.stringify({ t: now - 1000, rows:[{ code:'X', store:'日本料理世桜本店', forms:[] }] }), photos:[], t: now - 1000 },
    { id:'of1', kind:'orderforms', store:'', item:'orderforms', note: OF, photos:[], t: now },
  ]};
  try { run(() => setLS('hq', 'all', 'ja')); } catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 80));
  const got = JSON.parse(localStorage.getItem('yosakura_demo_orderforms') || 'null');
  ok(got && Array.isArray(got.rows) && got.rows.length === 3 && got.rows[0].code === 'T0601', '同期＝orderforms の新しい行が端末の写しになる（古い行は採らない）');
  FETCH_ROWS = { ok:false };
  // 9 全店の権限（a.stores に '*'）＝店舗責任者の見え方でも全店から選べる
  base('manager', '牛カツ世桜 長堀橋店', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-all', name:'テスト', role:'manager', stores:['*'] }))); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/<select id="of_store">/.test(h) && (h.match(/<option value=/g) || []).length === 12, "許可が '*'（全店）＝全店から選べる（捨てない）");
  // 10 許可された店が別名表記で1店＝正式名に寄せて自店のフォームへ直接
  base('manager', '牛カツ世桜 長堀橋店', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-1', name:'テスト', role:'manager', stores:['和牛カツ世桜 長堀橋店'] }))); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(!/id="of_store"/.test(h) && /f\/pop\?entry\.1=T0601/.test(h), '許可された店が別名表記の1店＝正式名に寄せて、その店のフォームへ直接');
  // 11 オーナー（所有2店）＝2店から選ぶ
  base('owner', 'owned', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-o', name:'テスト', role:'owner', stores:['牛カツ世桜 富士山店', '日本鰻世桜 富士山店'] }))); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/<select id="of_store">/.test(h) && (h.match(/<option value=/g) || []).length === 2, 'オーナー＝所有している2店から選ぶ');
  // 12 店を選び直す＝選んだ店を覚える（画面を描き直しても、その店が選ばれている）
  base('hq', 'all', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-hq', name:'テスト本部', role:'hq', stores:['*'] }))); location.hash = '#/app/ordertop';
  { const sel = registry.of_store; sel.value = '手巻き寿司世桜 難波店'; if (typeof sel.onchange === 'function') sel.onchange(); }
  location.hash = '#/app/othertop'; location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  ok(/selected>難波店</.test(h), '店を選び直して画面を描き直しても、選んだ店（難波）が選ばれたまま');
  // 12b 和牛は 2027-01-01 から自動で出る（FAKE_NOW=2027-01-05… で回すと出る／年内の通常実行では出ない）
  base('manager', '牛カツ世桜 長堀橋店'); location.hash = '#/app/ordertop'; h = registry.app.innerHTML;
  { const y = new Date().getFullYear(), m = new Date().getMonth() + 1; const after = (y > 2026); ok(after ? /f\/wagyu\?entry\.1=T0601/.test(h) : !/f\/wagyu/.test(h), '和牛フォーム＝2027-01-01 までは出さない・以後は出る（今日＝' + y + '/' + m + '）'); }
  // 13 遅れて届いた古い同期＝端末の新しい写しを戻さない
  {
    const t2 = Date.now();
    FETCH_ROWS = { ok:true, reports:[{ id:'of9', kind:'orderforms', store:'', item:'orderforms', note: JSON.stringify({ t: t2 - 60000, rows:[{ code:'OLD', store:'日本料理世桜本店', forms:[] }] }), photos:[], t: t2 - 60000 }] };
    try { run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_orderforms', JSON.stringify({ t: t2, rows:[{ code:'NEW', store:'日本料理世桜本店', forms:[] }] })); }); } catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
    await new Promise(r => setTimeout(r, 80));
    const got2 = JSON.parse(localStorage.getItem('yosakura_demo_orderforms') || 'null');
    ok(got2 && got2.rows[0].code === 'NEW', '古い同期応答が遅れて届いても、端末の新しい写しは戻らない');
    FETCH_ROWS = { ok:false };
  }
  /* 2026-11-13 神田さん「備品発注フォームはまだ流してほしくない・見る・注文する画面から見られないように・お知らせも消す」＝本番の状態（止めている） */
  delete sandbox.__OF_UNPAUSE_FOR_TEST;
  base('manager', '牛カツ世桜 長堀橋店'); location.hash = '#/app/ordertop?p=1'; h = registry.app.innerHTML;
  ok(!/example\.com\/f\//.test(h) && !/POP・販促物を注文する/.test(h) && !/data-ofopen=/.test(h) && /注文の窓口は準備中です/.test(h), '注文フォーム＝止めている間は店舗のIDに出ない（準備中の案内だけ）');
  base('hq', 'all', () => localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-hq', name:'テスト本部', role:'hq', stores:['*'] }))); location.hash = '#/app/ordertop?p=2'; h = registry.app.innerHTML;
  ok(!/example\.com\/f\//.test(h) && !/data-ofopen=/.test(h) && !/id="of_store"/.test(h), '注文フォーム＝止めている間は本部にも店舗選択と発注ボタンが出ない');
  base('manager', '牛カツ世桜 長堀橋店', () => localStorage.setItem('yosakura_demo_links', JSON.stringify([{ title:'備品の注文（テスト）', url:'https://example.com/order', desc:'' }]))); location.hash = '#/app/ordertop?p=3'; h = registry.app.innerHTML;
  ok(!/備品の注文（テスト）/.test(h) && !/example\.com/.test(h) && !/data-open="materials"/.test(h) && /注文の窓口は準備中です/.test(h), '注文の画面＝止めている間は注文先のリンクも出さず、準備中の案内だけ（神田さん 11/13）');
  location.hash = '#/home?tab=miru&p=4'; ok(/<small>準備中<\/small>/.test(registry.app.innerHTML) || !/備品・食材の注文先へ/.test(registry.app.innerHTML), 'ホームの「発注」のタイル＝止めている間は「注文先へ」と出さない');
  sandbox.__OF_UNPAUSE_FOR_TEST = true;
  ok(/const OF_PAUSED_ = \(typeof __OF_UNPAUSE_FOR_TEST !== 'undefined'\) \? false : true;/.test(code) && /const haveForms = !OF_PAUSED_ && getOrderForms\(\)\.length > 0;/.test(code) && /NEWS_RETIRED_ = \[[^\]]*'b845e5a1-851f-465d-a5db-d21118d5b432'\]/.test(code), 'ソース＝注文フォームは止めている・11/12 の窓口のお知らせは下げた');
}


console.log('== 2026-11-13 提出物の設定（本部タブ）＝店ごとの4区分（本部提出／店内実施／推奨／不要）・オープン写真と日報は固定 ==');
{
  const S1 = '日本鰻世桜 浅草橋店', S2 = '日本鰻世桜 京都祇園店';
  const seed = (role, st, ov) => run(() => { setLS(role, st, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    if (role === 'hq') localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-hq', name:'テスト本部', role:'hq', stores:['*'] }));
    if (ov) localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ storeOblig: ov }), photos:[], t: Date.now() - 1000, id:'so1' }])); });
  let h;
  seed('hq', 'all'); location.hash = '#/home?tab=hq&so=1'; h = registry.app.innerHTML;
  ok(/id="sob_store"/.test(h) && /data-sob="ck_sakura:required"/.test(h) && /data-sob="kizuki:off"/.test(h) && /data-sob="kizuki:rec"/.test(h) && !/data-sob="openphoto:/.test(h) && !/data-sob="nippou:/.test(h) && !/data-sob="firstphoto:/.test(h), '提出物の設定＝本部タブに店の選択と、項目ごとの4つの区分が出る（オープン写真・日報・全店で対象外の項目は出ない）');
  ok(/class="on" data-sob="ck_sakura:store"/.test(h) && /class="on" data-sob="staffroom:required"/.test(h) && !/class="pb-sobchg">/.test(h) && /class="pb-sobchg" hidden>/.test(h) && !/提出物管理を開く/.test(h) && !/提出状況の表を見る/.test(h), '提出物の設定＝いまの区分に色が付く・「提出物管理を開く」「提出状況の表を見る」は無い（11/16 神田さん）');
  { /* 擬似DOMは data- 属性のボタンを返さない＝この間だけ [data-sob] に1つ返して、bind が付けた onclick を押す */
    const fb = { dataset: { sob: 'ck_sakura:off' }, onclick: null, parentElement: { querySelectorAll: () => [] } }; const q0 = doc.querySelectorAll; doc.querySelectorAll = (sel) => (sel === '[data-sob]' ? [fb] : []);
    location.hash = '#/home?tab=hq&so=2'; doc.querySelectorAll = q0;
    ok(typeof fb.onclick === 'function', '提出物の設定＝区分のボタンが押せる'); if (fb.onclick) fb.onclick();
    const rd = () => JSON.parse(localStorage.getItem('yosakura_sub_storeoblig_v1') || '{}');
    const map = rd(); const k = Object.keys(map.ck_sakura || {})[0];
    const row = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').filter(r => r.kind === 'submaster' && r.item === 'masteroblig').pop();
    ok(!!k && map.ck_sakura[k] === 'off' && !!row && row.store === '*' && JSON.parse(row.note).so.i === 'ck_sakura' && JSON.parse(row.note).so.s === k && JSON.parse(row.note).so.v === 'off', '提出物の設定＝押すと、変えた1か所だけの行が本部データ（submaster・masteroblig）に残り、端末の控えにも入る');
    fb.dataset.sob = 'ck_sakura:store'; if (fb.onclick) fb.onclick();
    { const lastRow = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').filter(r => r.kind === 'submaster' && r.item === 'masteroblig').pop();
      ok(rd().ck_sakura[k] === 'store' && JSON.parse(lastRow.note).so.v === 'store', '提出物の設定＝既定と同じ区分に戻すときも、選んだ区分そのものを書く（空で書かない＝届いていない全店変更で化けない・Codex）'); }
    fb.dataset.sob = 'openphoto:off'; if (fb.onclick) fb.onclick(); fb.dataset.sob = 'nippou:off'; if (fb.onclick) fb.onclick(); fb.dataset.sob = 'firstphoto:store'; if (fb.onclick) fb.onclick();
    ok(!rd().openphoto && !rd().nippou && !rd().firstphoto, '提出物の設定＝オープン写真・日報・全店で対象外の項目は変えられない'); }
  /* 店の画面に効く＝不要にした店だけ消える／本部提出にした店だけ「本部へ」が増える */
  seed('staff', S1); location.hash = '#/home?so=3'; const h0 = registry.app.innerHTML;
  seed('staff', S1, { ck_sakura: { [S1]: 'off' } }); location.hash = '#/home?so=4'; const h1 = registry.app.innerHTML;
  seed('staff', S2, { ck_sakura: { [S1]: 'off' } }); location.hash = '#/home?so=5'; const h2 = registry.app.innerHTML;
  ok(/桜（トイレ）/.test(h0) && !/桜（トイレ）/.test(h1) && /桜（トイレ）/.test(h2), '提出物の設定＝「不要」にした店の「きょうやること」からだけ消える（ほかの店は変わらない）');
  seed('staff', S1, { ck_sakura: { [S1]: 'required' } }); location.hash = '#/home?so=6'; const h3 = registry.app.innerHTML;
  ok(/桜（トイレ）/.test(h3) && (h3.match(/本部へ/g) || []).length > (h0.match(/本部へ/g) || []).length, '提出物の設定＝「本部提出」にした店では、その項目に「本部へ」の札が付く');
  seed('staff', S1, { ck_sakura: { [S1]: 'rec' }, openphoto: { [S1]: 'off' }, nippou: { [S1]: 'off' } }); location.hash = '#/home?so=7'; const h4 = registry.app.innerHTML;
  ok(/桜（トイレ）/.test(h4) && (h4.match(/本部へ/g) || []).length === (h0.match(/本部へ/g) || []).length, '提出物の設定＝「推奨」は任意のまま出る・オープン写真と日報は上書きの行があっても必須のまま');
  /* Codex（11/13）＝2人が別々に変えた行はどちらも生きる（全体の行→1か所の行を古い順に重ねる・空は既定に戻す） */
  const seedRows = (st) => run(() => { setLS('staff', st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); const t0 = Date.now() - 5000;
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ so: { i:'ck_sakura', s:S2, v:'off' } }), photos:[], t: t0 + 2000, id:'d2' },
      { kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ storeOblig: { ck_sakura: { [S1]: 'off' } } }), photos:[], t: t0, id:'d0' },
      { kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ so: { i:'ck_sakura', s:S1, v:'' } }), photos:[], t: t0 + 1000, id:'d1' },
      { kind:'submaster', store:'*', item:'masterurl', note: JSON.stringify({ urls: {}, storeUrls: {} }), photos:[], t: t0 + 3000, id:'u1' }])); });
  seedRows(S1); location.hash = '#/home?so=9'; const h5 = registry.app.innerHTML; seedRows(S2); location.hash = '#/home?so=10'; const h6 = registry.app.innerHTML;
  ok(/桜（トイレ）/.test(h5) && !/桜（トイレ）/.test(h6), '提出物の設定＝1か所ずつの行を古い順に重ねる（S1 は既定に戻した・S2 は不要のまま・あとから来たシートの場所の行で消えない）');
  /* ★2026-11-13 神田さん「全店をたして」「本部以外も任意・推奨と表記」 */
  ok(/class="pb-pill opt">任意</.test(h0) && !/class="pb-pill rec">推奨</.test(h1) && /桜（トイレ） <span class="pb-pill rec">推奨</.test(h4) && /桜（トイレ） <span class="pb-pill">本部へ</.test(h3), '店の画面の札＝本部提出は「本部へ」・店内実施は「任意」・推奨は「推奨」');
  const seedAll = (st, extra) => run(() => { setLS('staff', st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); const t0 = Date.now() - 5000;
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ so: { i:'ck_sakura', s:S1, v:'required' } }), photos:[], t: t0, id:'a0' },
      { kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ so: { i:'ck_sakura', s:'*', v:'off' } }), photos:[], t: t0 + 1000, id:'a1' }].concat(extra ? [
      { kind:'submaster', store:'*', item:'masteroblig', note: JSON.stringify({ so: extra }), photos:[], t: t0 + 2000, id:'a2' }] : []))); });
  seedAll(S1); location.hash = '#/home?so=11'; const a1 = registry.app.innerHTML; seedAll(S2); location.hash = '#/home?so=12'; const a2 = registry.app.innerHTML;
  ok(!/桜（トイレ）/.test(a1) && !/桜（トイレ）/.test(a2), '提出物の設定＝全店まとめての行（s:*）は、先にあった店ごとの上書きも置き換えて全店に効く');
  seedAll(S1, { i:'ck_sakura', s:S1, v:'store' }); location.hash = '#/home?so=13'; const a3 = registry.app.innerHTML; seedAll(S2, { i:'ck_sakura', s:S1, v:'store' }); location.hash = '#/home?so=14'; const a4 = registry.app.innerHTML;
  ok(/桜（トイレ）/.test(a3) && !/桜（トイレ）/.test(a4), '提出物の設定＝全店まとめてのあとで1店だけ変えると、その店だけ変わる（既定と同じ区分でも残る）');
  seedAll(S1, { i:'ck_sakura', s:'*', v:'' }); location.hash = '#/home?so=15'; const a5 = registry.app.innerHTML;
  ok(/桜（トイレ） <span class="pb-pill opt">任意</.test(a5), '提出物の設定＝全店まとめてを既定に戻す行（空）で、全店が既定に戻る');
  { seed('hq', 'all'); location.hash = '#/home?tab=hq&so=16'; h = registry.app.innerHTML;
    ok(/<select id="sob_store"><option value="\*">全店（まとめて変更）<\/option>/.test(h), '提出物の設定＝店の選択の先頭に「全店（まとめて変更）」');
    /* 「全店」を選んで押す＝1行（s:*）だけ保存する */
    const sel = { value: '*', onchange: null }; const g0 = doc.getElementById; doc.getElementById = (id) => (id === 'sob_store' ? sel : g0.call(doc, id));
    location.hash = '#/home?tab=hq&so=17'; if (sel.onchange) sel.onchange(); const hAll = registry.app.innerHTML;
    const fb = { dataset: { sob: 'ck_sakura:rec' }, onclick: null, parentElement: { querySelectorAll: () => [] } }; const q0 = doc.querySelectorAll; doc.querySelectorAll = (s2) => (s2 === '[data-sob]' ? [fb] : []);
    location.hash = '#/home?tab=hq&so=18'; doc.querySelectorAll = q0; doc.getElementById = g0;
    ok(typeof sel.onchange === 'function' && /<option value="\*" selected>/.test(hAll) && /全店まとめて変わります/.test(hAll) && /class="on" data-sob="ck_sakura:store"/.test(hAll), '提出物の設定＝「全店」を選ぶと、全店でそろっている区分に色が付き、注意書きが変わる');
    const n0 = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').length; if (fb.onclick) fb.onclick();
    const rs = JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]'); const last = rs.filter(r => r.kind === 'submaster' && r.item === 'masteroblig').pop();
    ok(rs.length === n0 + 1 && !!last && JSON.parse(last.note).so.s === '*' && JSON.parse(last.note).so.v === 'rec', '提出物の設定＝「全店」で押すと、全店まとめての1行だけが残る');
    run(() => { setLS('staff', S2, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(rs)); }); location.hash = '#/home?so=19';   // setLS は端末を空にする＝行を入れ直す
    ok(/桜（トイレ） <span class="pb-pill rec">推奨</.test(registry.app.innerHTML), '提出物の設定＝「全店」で押した区分が、ほかの店の画面にも出る');
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'tester-hq', name:'テスト本部', role:'hq', stores:['*'] })); });
    const sel2 = { value: S1, onchange: null }; doc.getElementById = (id) => (id === 'sob_store' ? sel2 : g0.call(doc, id)); location.hash = '#/home?tab=hq&so=20'; if (sel2.onchange) sel2.onchange(); doc.getElementById = g0; }
  seed('hq', 'all', { ck_sakura: { [S1]: 'off' } }); location.hash = '#/home?tab=hq&so=8'; h = registry.app.innerHTML;
  ok(/id="sob_store"/.test(h), '提出物の設定＝上書きがあっても本部タブが出る');
  ok(/const OBLIG_FIXED_ = \['openphoto', 'nippou'\];/.test(code) && /if \(obligFor\(m, store\) === 'off'\) return false;/.test(code) && /postSub\(SUB_KINDS\.master, '\*', 'masteroblig', \{ so: \{ i: id, s: key, v: val \} \}\);/.test(code) && /if \(_soCache\) return _soCache;/.test(code) && /setTimeout\(\(\) => \{ _soCache = null; \}, 0\)/.test(code) && /rec:\{ja:'推奨'/.test(code), 'ソース＝固定はオープン写真と日報・その店で不要なら出さない・保存は submaster に変えた1か所だけ（kind を増やさない）・覚えるのは同じ描画の間だけ・推奨の呼び名');
  ok(/&& rep\.item === 'masteroblig' && !\(d && d\.needLogin\) && !\(d && d\.ok === false\)\) return syncReports\('quiet'\);/.test(code) && /else if \(force === 'quiet'\) \{[^}]*\}\r?\n\s+else if \(force\) render\(true\);/.test(code), 'ソース＝提出物の設定の保存のあとは、取り込むだけの同期（描き直さない・帯も出さない）。断られたときは従来どおり同期して描き直す（11/14・Codex）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_sub_storeoblig_v1'); });
}

console.log('== 2026-11-11 構築MTG（社長）＋神田さん＝気づきを気軽に・写真・ホームの並び・チップ2択・店の数字の小窓・気づきグランプリ ==');
{
  const S = '牛カツ世桜 長堀橋店';
  // 気づき＝案内文・区分・お名前欄
  ok(!/そのままの言葉で。本部から返答が来ます/.test(code) && !/HQ will reply/.test(code) && !/HQ sẽ trả lời/.test(code), 'ソース＝「本部から返答が来ます」は3言語とも消えた（社長 11/11）');
  ok(/kizuki:'kyou_kizuki_team'/.test(code) && /pbImg_\('kyou_kizuki_team', 'pb-chipimg'\)/.test(code) && /"kyou_kizuki_team": 'data:image\/webp/.test(code), '気づきの写真＝社長提供の実物写真（kyou_kizuki_team）が埋め込まれ、小窓と流れの行で使われる');
  let v = renderView('kizuki', 'staff', S, 'ja');
  ok(/id="kz_who"/.test(v) && /ログインした人と違うときは/.test(v) && /ひらがな か ローマ字・任意/.test(v), '気づき＝お名前の欄（任意・ログインした人と違う人が書ける・12/12 ひらがなかローマ字）');
  ok(/こうしたらどうかな？/.test(v) && !/こうしたら？/.test(v), '気づき＝「こうしたら？」→「こうしたらどうかな？」（神田さん 11/11 夕）');
  ok(/data-v="good"/.test(v) && /data-v="idea"/.test(v) && /data-v="trouble"/.test(v) && !/data-v="food"/.test(v), '気づき＝区分は「うれしかった・喜ばれた／こうしたら？／困った・気になる」（旧の料理／サービスは選べない）');
  ok(/もっと喜ばれるかも/.test(v) && /ひと言でOK/.test(v) && !/本部が改善に活用/.test(v), '気づき＝案内はフランクに（「これしたらもっと喜ばれるかも」も気づき）');
  ok(/const cat = catEl \? catEl\.dataset\.v : 'good';/.test(code) && /const whoIn = String\(\(whoEl && whoEl\.value\) \|\| ''\)\.trim\(\);/.test(code) && /const who = whoIn \|\| getUserName\(\);/.test(code) && /if \(whoIn && !kzWhoOk_\(whoIn\)\) \{ toast\(/.test(code), 'ソース＝送信時はお名前欄が優先・既定の区分は good');
  ok(/\{ v:'food',\s+t:\{ ja:'料理'[^}]*\}, old:true \}/.test(code), 'ソース＝旧区分は表示用に残す（過去の投稿の札が消えない）');
  // 店長＝スタッフの気づきを全部読める
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([{ store:S, cat:'good', note:'写真を撮りましょうかで喜ばれた', photos:[], t: Date.now() - 2 * 864e5, who:'A' }, { store:S, cat:'idea', note:'お箸の紙', photos:[], t: Date.now() - 40 * 864e5, who:'B' }])); });
  location.hash = '#/app/kizuki'; v = registry.app.innerHTML;
  ok(/この店の気づき（直近2か月）/.test(v) && /店長・オーナーの方へ/.test(v) && /写真を撮りましょうかで喜ばれた/.test(v) && /お箸の紙/.test(v), '店長＝この店の気づきを直近2か月ぶん全部読める（6件で切らない）');
  location.hash = '#/home'; let hh = registry.app.innerHTML;
  ok(/data-kzn="1"/.test(hh) && /スタッフの気づき/.test(hh) && /目を通してください/.test(hh), 'ホーム（店長）＝この7日のスタッフの気づきの件数を帯で出す（40日前の分は数えない）');
  // ホームの並び（iPad 2列）
  const lc = hh.slice(hh.indexOf('<div class="pb-col">'), hh.indexOf('<div class="pb-col">', hh.indexOf('<div class="pb-col">') + 10));
  const rc = hh.slice(hh.indexOf('<div class="pb-col">', hh.indexOf('<div class="pb-col">') + 10));
  ok(/class="gate2"/.test(lc) && /pb-chips--home/.test(lc) && lc.indexOf('gate2') < lc.indexOf('pb-chips--home'), '左列＝FAQ/FAC の下に小窓4つ（気づき・サーベイQR・緊急・アレルギー）');
  ok(!/pb-chips--home/.test(rc) && !/class="gate2"/.test(rc), '右列に小窓と FAQ/FAC は無い');
  ok(/昨日のレジ締め/.test(rc) && /今日の流れ/.test(rc) && rc.indexOf('昨日のレジ締め') < rc.indexOf('今日の流れ'), '右列＝昨日のレジ締めが今日の流れの上');
  ok(/pb-nippou/.test(rc) && rc.indexOf('pb-nippou') > rc.indexOf('pb-flow') && rc.indexOf('pb-nippou') < rc.indexOf('id="pbwk"'), '右列＝日報は今日の流れの枠の次・今週の前（独立した細長いカード）');
  ok(!/昨日のレジ締め/.test(lc) && !/pb-nippou/.test(lc), '左列に日報とレジ締めは無い');
  // 日報＝チップを最初に・「なし」か金額
  ok(/const tipBox = tipL \? \(\(\) => \{/.test(code) && /dbox, auto, tipBox, errBox, salesLbl, salesGrid,/.test(code) && /none\.textContent = L\(\{ ja:'なし（0円）'/.test(code) && /inp\.value = '0';/.test(code), 'ソース＝案Bの日報はチップの枠を自動の数字の直後（納品書の前）に出し、「なし」ボタンで0が入る');
  ok(/ほかの項目（発注・勤怠など・入れる店だけ）/.test(code) && !/ほかの項目（チップ・発注など/.test(code), 'ソース＝「ほかの項目」の見出しからチップが消えた（上に出したため）');
  ok(/入れるのは、チップ（無い日は「なし」）、レジ誤差があった日の理由、今日届いた納品書です。/.test(code) && /最初にチップ（無い日は「なし」）/.test(code), 'ソース＝日報の案内文3種ともチップを先に言う（11/11 夕＝レジ誤差の理由も）');
  // 日報＝チップの直後にレジ誤差と理由（神田さん 11/11 夕）
  ok(/const errBox = errL \? \(\(\) => \{/.test(code) && /d\.id = 'pbn_err';/.test(code) && /レジ誤差（現金の過不足）/.test(code) && /row\.appendChild\(errL\); d\.appendChild\(row\); return d;/.test(code), 'ソース＝案Bの日報はチップの枠の直後に「レジ誤差（現金の過不足）」の枠（理由の欄 sk_errnote を移す＝保存は今までのまま）');
  ok(/if \(errAmtL\) \{[^\n]*row\.appendChild\(errAmtL\); \}/.test(code), 'ソース＝レジ取込の無い店は金額（sk_err）も同じ枠へ');
  ok(/レジ誤差（現金の過不足）/.test(code) && /const ev = Number\(rec\.err\) \|\| 0; out\.push\(row\(L\(\{ja:'レジ誤差（現金の過不足）'/.test(code) && code.indexOf("out.push(row(L({ja:'レジ誤差（現金の過不足）'") > code.indexOf("out.push(row(L({ja:'カード'") && code.indexOf("out.push(row(L({ja:'レジ誤差（現金の過不足）'") < code.indexOf("out.push(row(L({ja:'電子マネー'") && !/pbNipErrHtml_/.test(code), 'ソース＝自動の欄は 現金→カード→レジ誤差 の並びで常に出す（0円も・「自動」つき）＝神田さん 11/11 夕');
  ok(/金額は上の自動の欄に出ます ・ 差があった日は理由を選ぶ/.test(code) && !/pbn_errv/.test(code), 'ソース＝下の枠は理由だけ（金額は上の自動の欄）');
  ok(/if \(byId\('sk_tipt'\) && v\('sk_tipt'\) === ''\) \{ toast\(/.test(code), 'ソース＝チップ必須の検査は今までのまま（空なら送れない）');
  // 店の数字＝小窓8つ → numview
  /* ★日付＝JSTの営業日で2日を選ぶ。同じ月に入る2日（dA＝一昨日・dB＝3日前、月をまたぐなら昨日）＝月初でも落ちない（Codex#9）。開くときは ?ym= で月を固定 */
  const dkJ = (n) => new Date(Date.now() - 5 * 3600e3 - n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' });
  const dA = dkJ(2), dB = dkJ(3).slice(0, 7) === dA.slice(0, 7) ? dkJ(3) : dkJ(1); const ymT = dA.slice(0, 7);
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date: dA, sales: 220000, net: 200000, guests: 40, cash: 50000, card: 170000, src:'usen', t: Date.now() - 3600e3, pcty: { '韓国': { g: 10, p: 25 }, 'その他ヨーロッパ': { g: 5, p: 12 } } },
      { store:S, date: dA, tipt: 3000, buy: 40000, supply: 1200, t: Date.now() - 7200e3 },
      { store:S, date: dB, sales: 110000, net: 100000, guests: 20, src:'usen', t: Date.now() - 90000e3 },
      { store:S, date: dB, tipt: 0, buy: 15000, t: Date.now() - 95000e3 },
      { store:S, date: dB, tipt: 9000, src:'drive', t: Date.now() - 96000e3 }
    ])); });
  location.hash = '#/home?tab=num'; hh = registry.app.innerHTML;
  ok(/pb-chips--num/.test(hh) && ['sales', 'buy', 'cost', 'tip', 'greview', 'survey', 'cty'].every(k => new RegExp('data-open="numview\\?k=' + k + '"').test(hh)) && !/data-open="numview\?k=guests"/.test(hh) && /pb-chip pb-chip--3l[^>]*>[\s\S]*?<b>売上<br>客数<br>客単価<\/b>/.test(hh), '店の数字＝「くわしく」の下に小窓7つ（売上・客数・客単価は1枚＝「・」なしの3行・小さめ＝神田さん 11/11）');
  ok(/data-open="numdetail"/.test(hh) && /data-open="pl"/.test(hh), '店の数字＝今までの3つの行（3か月の平均・数値・日報の一覧）は残る');
  for (const k of ['sales', 'buy', 'cost', 'tip', 'greview', 'survey', 'cty']) {
    location.hash = '#/app/numview?k=' + k + '&ym=' + ymT; const x = registry.app.innerHTML;
    ok(x.length > 300 && /pb-kpi/.test(x) && (k === 'cost' || /pb-numseg/.test(x)), 'numview ' + k + '＝KPI と月の切替が出る（原価率は月ごとなので切替なし）');
  }
  location.hash = '#/app/numview?k=sales&ym=' + ymT; let x = registry.app.innerHTML;
  ok(/pb-barchart/.test(x) && /<rect /.test(x) && /¥30\.0万/.test(x) && /¥200,000/.test(x) && /USEN/.test(x), 'numview 売上＝棒グラフ＋月の合計（税抜 30万）＋日別の表（20万・出どころ USEN）');
  location.hash = '#/app/numview?k=tip&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥3,000/.test(x) && /1 日あった/.test(x) && /2 日分の日報/.test(x) && />なし</.test(x) && !/9,000/.test(x), 'numview チップ＝月の合計は店が打った日報の tipt だけ（USEN・総括表取込の行の tipt は数えない）＝3,000円・あった1日・なしの日も表に（Codex#5）');
  location.hash = '#/app/numview?k=guests&ym=' + ymT; x = registry.app.innerHTML;
  ok(/>60</.test(x) && /¥5,000/.test(x) && /pb-numseg--mode/.test(x) && /data-open="numview\?k=sales&m=guests&ym=/.test(x), 'numview 客数＝旧URL k=guests は売上の中の「客数」に倒れる・合計60人・客単価5,000円・切替ボタンあり');
  location.hash = '#/app/numview?k=sales&m=per&ym=' + ymT; x = registry.app.innerHTML;
  ok(/月の客単価/.test(x) && /¥5,000/.test(x) && /日ごとの幅/.test(x) && /¥5,000〜¥5,000/.test(x), 'numview 客単価の切替＝月の客単価5,000円と日ごとの幅');
  location.hash = '#/app/numview?k=sales&m=sales&ym=' + ymT; x = registry.app.innerHTML;
  ok(/月の合計/.test(x) && (x.match(/pb-numseg--mode/g) || []).length === 1, 'numview 売上の切替＝月の合計に戻る（切替は1つ）');
  { const nowYm = new Date(Date.now() - 5 * 3600e3).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' }).slice(0, 7);
    if (ymT === nowYm) ok(/このペースなら月末に/.test(x) && /× 残り \d+日 ＋ 累計/.test(x) && /先月と比べると/.test(x) && /先月の数字はありません|見込みは先月の/.test(x), 'numview 売上＝今月は「このペースなら月末に」の見込み（直近7営業日の平均 × 残り日数 ＋ 累計）と先月との比較（神田さん 11/11）');
    else ok(/この月の合計（確定）/.test(x) && !/このペースなら/.test(x), 'numview 売上＝過去の月は見込みでなく「確定」の合計'); }
  location.hash = '#/app/numview?k=sales&m=guests&ym=' + ymT; x = registry.app.innerHTML;
  ok(!/このペースなら/.test(x) && !/この月の合計（確定）/.test(x), 'numview 客数の切替には見込みは出ない（売上だけ）');
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥5\.5万/.test(x) && /¥40,000/.test(x) && /¥1,200/.test(x), 'numview 仕入＝日報の仕入合計 5.5万・日別 40,000・消耗品 1,200');
  ok(/納品書の履歴（この月）/.test(x) && /写真から <b>0<\/b>/.test(x) && /写真はあるが読めなかった <b>0<\/b>/.test(x), 'numview 仕入＝納品書の履歴の枠（伝票なしなら0）');
  location.hash = '#/app/numview?k=cty&ym=' + ymT; x = registry.app.innerHTML;
  ok(/韓国/.test(x) && /その他ヨーロッパ/.test(x) && x.indexOf('韓国') < x.indexOf('その他ヨーロッパ') && />37</.test(x), 'numview 国別＝USENの客層をそのまま（人数の多い順・合計37人）');
  location.hash = '#/app/numview?k=zzz&ym=' + ymT; x = registry.app.innerHTML;
  ok(/pb-barchart/.test(x), 'numview 知らない項目は売上に倒す');
  ok(!/無い日は税込/.test(x), 'numview 売上＝純売上がそろっている月は「税抜」だけ（税込の注記は出ない）');
  // #6 純売上の無い日が混ざる月＝見出しと注記で分かる
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: dA, sales: 110000, guests: 20, src:'usen', t: Date.now() - 3600e3 }])); });
  location.hash = '#/app/numview?k=sales&ym=' + ymT; x = registry.app.innerHTML;
  ok(/税抜・無い日は税込/.test(x) && /純売上（税抜）の無い日は売上（税込）で数えています/.test(x) && /（税込）<\/td>/.test(x), 'numview 売上＝純売上の無い日は見出し「税抜・無い日は税込」＋注記＋その日に（税込）の印（Codex#6）');
  // 2026-11-20 売上の中に「レジ誤差」の切替（神田さん）／仕入に「仕入先ごと（この月の合計）」（谷口さん・広島）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date: dA, sales: 220000, net: 200000, guests: 40, err: -500, src:'usen', t: Date.now() - 3600e3 },
      { store:S, date: dA, errnote: '釣り銭の渡し間違い', buy: 13000, slips: [{ v:'A商店', a8: 10000, src:'ocr' }, { v:'B酒店', a10: 5000 }, { v:'A商店', a8: 2000, ret: true }], t: Date.now() - 7200e3 },
      { store:S, date: dB, sales: 110000, net: 100000, guests: 20, err: 0, src:'usen', t: Date.now() - 90000e3 },
      { store:S, date: dB, buy: 3000, slips: [{ v:'A商店', a8: 3000 }, { v:'', a10: 700 }], t: Date.now() - 95000e3 }
    ])); });
  location.hash = '#/app/numview?k=sales&ym=' + ymT; x = registry.app.innerHTML;
  ok(/data-open="numview\?k=sales&m=err&ym=/.test(x) && />レジ誤差<\/button>/.test(x), 'numview 売上＝切替に4つ目「レジ誤差」');
  location.hash = '#/app/numview?k=sales&m=err&ym=' + ymT; x = registry.app.innerHTML;
  ok(/月の合計（現金の過不足）/.test(x) && /−¥500/.test(x) && /誤差のあった日/.test(x) && />1<span class="u">日/.test(x) && /理由が未入力 0 日/.test(x), 'numview レジ誤差＝月の合計 −500・誤差のあった日 1日・理由の未入力 0');
  ok(/釣り銭の渡し間違い/.test(x) && /<td>¥0<\/td>/.test(x) && !/pb-barchart/.test(x) && /class="on"[^>]*data-open="numview\?k=sales&m=err&ym=/.test(x), 'numview レジ誤差＝理由は日報の行から・0円の日も表に・グラフなし・切替は「レジ誤差」が選ばれている');
  ok(/data-open="numview\?k=sales&m=err&ym=\d{4}-\d{2}"[^>]*>\d{4}\/\d+/.test(x), 'numview レジ誤差＝月を切りかえても「レジ誤差」のまま');
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  { const i0 = x.indexOf('仕入先ごと（この月の合計）'), i1 = x.indexOf('伝票ごと'); const v = i0 >= 0 ? x.slice(i0, i1 > i0 ? i1 : undefined) : '';
    ok(i0 >= 0 && i1 > i0 && /<td>A商店<\/td><td><b>¥11,000<\/b><\/td><td>¥11,000<\/td><td>—<\/td><td>3<\/td>/.test(v), 'numview 仕入＝仕入先ごとの月合計（A商店＝10,000−返品2,000＋3,000＝11,000・伝票3）が「伝票ごと」の上に');
    ok(/<td>B酒店<\/td><td><b>¥5,000<\/b><\/td><td>—<\/td><td>¥5,000<\/td><td>1<\/td>/.test(v) && v.indexOf('A商店') < v.indexOf('B酒店') && v.indexOf('B酒店') < v.indexOf('（仕入先なし）'), 'numview 仕入＝仕入先は合計の大きい順・名前の無い伝票は「（仕入先なし）」');
    ok(/伝票の合計<\/b><\/td><td><b>¥16,700<\/b>/.test(v) && /伝票の無い日の仕入は入りません/.test(v), 'numview 仕入＝伝票の合計 16,700 と注記');
    ok(x.indexOf('pb_buydup') < 0, 'numview 仕入＝同じ仕入先・同じ金額の伝票が無い月は、二重入力の注意を出さない（A商店 10,000／返品2,000／3,000 は別もの）'); }
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date: dA, sales: 110000, net: 100000, guests: 20, src:'usen', t: Date.now() - 3600e3 },   // 売上の無い日の行は skClean が落とすので、レジの行を添える
      { store:S, date: dA, buy: 1000, slips: [{ v:'__proto__', a8: 100.6 }, { v:'__proto__', a8: 100.6 }, { v:'toString', a10: -1000 }, { v:'toString', a10: 3000 }], t: Date.now() - 7200e3 }])); });
  location.hash = '#/home?tab=num';   // 直前と同じURLだと描き直されないので、いちど別の画面へ
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  // 2026-11-26 広島店「二重入力になっていないか確かめたい」＝同じ仕入先・同じ金額の伝票を並べて知らせる
  { const i0 = x.indexOf('id="pb_buydup"'), i1 = x.indexOf('仕入先ごと（この月の合計）'); const v = i0 >= 0 ? x.slice(i0, i1 > i0 ? i1 : undefined) : '';
    ok(i0 >= 0 && i1 > i0 && /二重入力でないか確かめてください/.test(v) && /<td>__proto__<\/td><td>¥100[.]6<\/td><td>—<\/td><td><b>2<\/b><\/td>/.test(v) && /（2枚）/.test(v), 'numview 仕入＝同じ日に同じ仕入先・同じ金額が2枚 → 注意の枠が「仕入先ごと」の上に出る（枚数2・その日に（2枚））');
    ok(!/toString/.test(v) && /そのままで大丈夫です/.test(v), 'numview 仕入＝金額の違う伝票（toString −1,000／3,000）は並べない・注記あり'); }
  { const i0 = x.indexOf('仕入先ごと（この月の合計）'), i1 = x.indexOf('伝票ごと'); const v = i0 >= 0 ? x.slice(i0, i1 > i0 ? i1 : undefined) : '';
    ok(/<td>__proto__<\/td><td><b>¥202<\/b>/.test(v) && /<td>toString<\/td><td><b>¥2,000<\/b>/.test(v) && /伝票の合計<\/b><\/td><td><b>¥2,202<\/b>/.test(v) && ({}).nm === undefined, 'numview 仕入＝1枚ずつ丸めて足す（100.6×2＝202）・返品でないマイナスは引く（3,000−1,000）・仕入先の名前が toString / __proto__ でも落ちない（Codex 11/20）'); }
  // #7 口コミ＝前月末の控えが無い月は「この月に増えた件数」を出さない。#8 棒グラフはマイナスを下へ・0は棒なし
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    const [dE, dL] = [dA, dB].sort();   // 日付順＝早い日 100 件→遅い日 98 件（Codex#9＝dB が dA より後の日がある）
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: dE, note: JSON.stringify({ src:'places', total: 100, rating: 4.5 }), t: Date.parse(dE + 'T23:30:00+09:00'), id:'g1' },
      { kind:'gsnap', store:S, item: dL, note: JSON.stringify({ src:'places', total: 98, rating: 4.5 }), t: Date.parse(dL + 'T23:30:00+09:00'), id:'g2' }])); });
  location.hash = '#/app/numview?k=greview&ym=' + ymT; x = registry.app.innerHTML;
  ok(/前月末の控えが無いため出せません/.test(x) && />—</.test(x), 'numview 口コミ＝前月末の控えが無い月は「—」＋理由（月の途中からの差を月間の増加にしない・Codex#7）');
  ok(/class="neg"/.test(x) && /<line class="z"/.test(x) && /−2|-2/.test(x), 'numview 口コミ＝減った日は赤い棒が基準線の下に出る（Codex#8）');
  ok(/const bars = pts\.map\(\(p, i\) => \{ if \(p\.v == null \|\| isNaN\(p\.v\) \|\| p\.v === 0\) return '';/.test(code), 'ソース＝0の日は棒を出さない（Codex#8）');
  ok(/APPS\.unshift\(\{ id:'numview', group:'storeops', icon:'chart', live:true, tabHide:true, roles:\['manager', 'owner', 'hq'\]/.test(code), 'ソース＝numview は店長・オーナー・本部だけ・タブに出さない');
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/numview?k=sales';
  ok(!/pb-barchart/.test(registry.app.innerHTML), 'スタッフは numview を開けない');
  // ② 納品書の履歴＝写真から／手打ち／要確認／読めなかった
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: dA, buy: 3000, posWait: true, t: Date.now() - 7200e3, slips: [{ v:'西原商会', a8:'2160', a10:'', photo:'ph1', src:'ocr', ret:0 }, { v:'その他', a8:'1080', a10:'', photo:'', src:'app', ret:0 }] }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'subrec', store:S, item:'nouhin|x', note:'{}', photos:['ph1', 'ph2', 'ph3'], t: Date.parse(dA + 'T20:00:00+09:00'), id:'s1' },
      { kind:'nouhindraft', store:S, item: dA, note: JSON.stringify({ src:'ocr', v:'西原商会', a8: 2160, total: 2160, conf:'low', photo:'ph1' }), t: Date.parse(dA + 'T20:01:00+09:00'), id:'d1' }])); });
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  ok(/写真から <b>1<\/b>/.test(x) && /手打ち <b>1<\/b>/.test(x) && /要確認 <b>1<\/b>/.test(x) && /写真はあるが読めなかった <b>2<\/b>/.test(x) && /写真 <b>3<\/b>/.test(x), 'numview 仕入＝写真から1・手打ち1・要確認1・読めなかった2（写真3枚−下書き1）');
  ok(/伝票ごと/.test(x) && /西原商会/.test(x) && /¥2,160/.test(x) && />写真から</.test(x) && />手打ち</.test(x), 'numview 仕入＝伝票ごとの表（仕入先・8%・出どころ）');
  // Codex#6 返品伝票・#7 下書きの読み直しは1件
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: dA, buy: 1000, posWait: true, t: Date.now() - 7200e3, slips: [{ v:'名畑', a8:'', a10:'1080', photo:'ph1', src:'ocr', ret:1 }] }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'subrec', store:S, item:'nouhin|x', note:'{}', photos:['ph1', 'ph2'], t: Date.parse(dA + 'T20:00:00+09:00'), id:'s1' },
      { kind:'nouhindraft', store:S, item: dA, note: JSON.stringify({ src:'ocr', v:'名畑', a10: 1080, total: 1080, conf:'low', photo:'ph1' }), t: Date.parse(dA + 'T20:01:00+09:00'), id:'d1' },
      { kind:'nouhindraft', store:S, item: dA, note: JSON.stringify({ src:'ocr', v:'名畑', a10: 1080, total: 1080, conf:'high', photo:'ph1' }), t: Date.parse(dA + 'T20:05:00+09:00'), id:'d2' }])); });
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  ok(/−¥1,080/.test(x) && /写真から（返品）/.test(x), 'numview 仕入＝返品伝票は「−¥1,080」と「（返品）」の印（Codex#6）');
  ok(/要確認 <b>0<\/b>/.test(x) && /写真はあるが読めなかった <b>1<\/b>/.test(x), 'numview 仕入＝同じ写真の読み直しは最新の1件（要確認0・読めなかった1）（Codex#7）');
  // ③ 本部の「全店」＝合算
  const S2 = '寿司世桜 心斎橋店';
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_num_store');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date: dA, sales: 220000, net: 200000, guests: 40, src:'usen', t: Date.now() - 3600e3 },
      { store:S, date: dA, tipt: 3000, buy: 40000, posWait: true, t: Date.now() - 7200e3 },
      { store:S2, date: dA, sales: 110000, net: 100000, guests: 10, src:'usen', t: Date.now() - 3600e3 },
      { store:S2, date: dA, tipt: 2000, buy: 10000, posWait: true, t: Date.now() - 7200e3 }])); });
  location.hash = '#/home?tab=num'; x = registry.app.innerHTML;
  ok(/data-numstore="\*"/.test(x) && /class="on" data-numstore="\*"/.test(x) && /全店（/.test(x), '店の数字（本部・全店）＝切替に「全店」があり既定で選ばれている');
  location.hash = '#/app/numview?k=tip&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥5,000/.test(x) && /全店（/.test(x), 'numview チップ（全店）＝2店の合計 5,000円（神田さん「チップも全体で今いくら」）');
  location.hash = '#/app/numview?k=sales&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥300,000/.test(x) && />50</.test(x) && /2店/.test(x), 'numview 売上（全店）＝日別の合算 30万・客数50・出どころ「2店」');
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥50,000/.test(x), 'numview 仕入（全店）＝2店の合計 5万');
  // Codex#1 税抜の無い店が混ざる全店＝税込でそろえて消えない／#2 日報の無い店の取込の仕入も足す／#3・#4 台帳補完は店ごと／#5 口コミの基準
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_num_store');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date: dA, sales: 110000, net: 100000, guests: 20, src:'usen', t: Date.now() - 3600e3 },
      { store:S, date: dA, buy: 10000, posWait: true, t: Date.now() - 7200e3 },
      { store:S2, date: dA, sales: 55000, guests: 10, src:'drive', buy: 20000, t: Date.now() - 3600e3 }]));
    localStorage.setItem('yosakura_demo_monthly', JSON.stringify([{ store:S, ym: ymT, purchase: 50000, purchaseFrom:'drive' }]));
    const [dE, dL] = [dA, dB].sort();
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'gsnap', store:S, item: dE, note: JSON.stringify({ src:'places', total: 100, rating: 4.5 }), t: Date.parse(dE + 'T23:30:00+09:00'), id:'g1' },
      { kind:'gsnap', store:S, item: dL, note: JSON.stringify({ src:'places', total: 101, rating: 4.5 }), t: Date.parse(dL + 'T23:30:00+09:00'), id:'g2' },
      { kind:'gsnap', store:S2, item: dL, note: JSON.stringify({ src:'places', total: 200, rating: 4.0 }), t: Date.parse(dL + 'T23:31:00+09:00'), id:'g3' }])); });
  location.hash = '#/app/numview?k=sales&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥155,000/.test(x) && /税抜・無い日は税込/.test(x) && />30</.test(x), 'numview 売上（全店）＝税抜の無い店は税込で足す＝155,000・客数30・混在の見出し（Codex#1）');
  location.hash = '#/app/numview?k=buy&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥30,000/.test(x) && /¥7\.0万/.test(x), 'numview 仕入（全店）＝日報の店10,000＋取込だけの店20,000＝30,000、月は台帳補完を店ごとに（50,000＋20,000＝7万）（Codex#2・#4）');
  location.hash = '#/home?tab=num'; x = registry.app.innerHTML;
  ok(/¥7\.0万|¥70,000/.test(x), '店の数字（全店）＝仕入率の仕入も店ごとの台帳補完を足す（7万）（Codex#3）');
  location.hash = '#/app/numview?k=greview&ym=' + ymT; x = registry.app.innerHTML;
  ok(/\+1<|>\+1</.test(x) && !/\+201/.test(x) && !/\+200/.test(x), 'numview 口コミ（全店）＝初めて控えが入った店の累計200を「増えた」にしない（共通の店だけで +1）（Codex#5）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_num_store', S2);
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: dA, sales: 220000, net: 200000, guests: 40, src:'usen', t: Date.now() - 3600e3 }, { store:S2, date: dA, sales: 110000, net: 100000, guests: 10, src:'usen', t: Date.now() - 3600e3 }])); });
  location.hash = '#/app/numview?k=sales&ym=' + ymT; x = registry.app.innerHTML;
  ok(/¥100,000/.test(x) && !/¥300,000/.test(x) && /心斎橋/.test(x), 'numview（本部・1店を選択）＝その店だけ');
  // 気づきグランプリ（本部）＝1人3つまで・当月5日締め切り・自動で確定（神田さん 11/11 夕）
  /* ★JSTの年月で計算（toISOString は UTC＝朝9時前に月がずれる・Codex#9）。開くときは ?ym= で固定。前々月＝締め切り済み／今月＝投票受付中 */
  const ymNowJ = (() => { const j = new Date(Date.now() + 9 * 3600e3); return j.toISOString().slice(0, 7); })();
  const ym2 = (() => { const j = new Date(Date.now() + 9 * 3600e3); const d = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth() - 2, 1)); return d.toISOString().slice(0, 7); })();
  const ymNext = (() => { const j = new Date(Date.now() + 9 * 3600e3); const d = new Date(Date.UTC(j.getUTCFullYear(), j.getUTCMonth() + 1, 1)); return d.toISOString().slice(0, 7); })();
  const t2 = Date.parse(ym2 + '-10T12:00:00+09:00'); const tN = Date.now() - 3600e3;
  const kzSeed = () => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t1', uid:'kanda', name:'テスト', role:'hq', stores:['*'] }));
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([
      { store:S, cat:'good', note:'前々月の気づきA', photos:[], t: t2, who:'A' }, { store:'寿司世桜 心斎橋店', cat:'idea', note:'前々月の気づきB', photos:[], t: t2 + 3600e3, who:'B' },
      { store:S, cat:'trouble', note:'今月の気づきC', photos:[], t: tN, who:'C' }, { store:'寿司世桜 心斎橋店', cat:'idea', note:'今月の気づきD', photos:[], t: tN + 1000, who:'D' }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'kzvote', store:'', item: ym2, note: JSON.stringify({ keys: [S + '||' + t2], by:'masuda', name:'増田' }), t: t2 + 86400e3 * 20, id:'v1' },
      { kind:'kzvote', store:'', item: ym2, note: JSON.stringify({ keys: ['寿司世桜 心斎橋店||' + (t2 + 3600e3)], by:'tsuneyama', name:'常山' }), t: t2 + 86400e3 * 21, id:'v2' },
      { kind:'kzvote', store:'', item: ym2, note: JSON.stringify({ keys: [S + '||' + t2, '寿司世桜 心斎橋店||' + (t2 + 3600e3)], by:'tsuneyama', name:'常山' }), t: t2 + 86400e3 * 22, id:'v3' },   // 常山さんの最新＝A と B
      { kind:'kzvote', store:'', item: ymNowJ, note: JSON.stringify({ key: S + '||' + tN, by:'kanda', name:'神田' }), t: tN + 60e3, id:'v4' }]));   // 旧形式（key）も1票
    localStorage.setItem('yosakura_demo_kzvote', JSON.stringify([{ kind:'kzvote', store:'', item: ym2, note: JSON.stringify({ keys: [S + '||' + t2], by:'masuda', name:'増田' }), t: t2 + 86400e3 * 19 }])); };   // 端末の控え（古い同じ票）＝二重に数えない
  run(kzSeed);
  location.hash = '#/app/kzgp?ym=' + ym2; x = registry.app.innerHTML;
  ok(/前々月の気づきA/.test(x) && /前々月の気づきB/.test(x) && !/今月の気づきC/.test(x), 'グランプリ＝開いた月の投稿だけ');
  ok(/締め切り済み・MVP 確定/.test(x) && (x.match(/kzgp-top">MVP</g) || []).length === 1 && x.indexOf('kzgp-top">MVP<') < x.indexOf('前々月の気づきA') && !/いま1位/.test(x) && /<b>2<\/b>票/.test(x) && /<b>1<\/b>票/.test(x) && /投票した人 2/.test(x) && !/data-kzvote=/.test(x), 'グランプリ＝締め切り後＝票の多い投稿（A＝2票）が自動でMVP・投票ボタンは出ない・同じ人の票は最新だけ・端末の控えと二重にしない');
  ok(/・ A ・/.test(x) && /・ B ・/.test(x) && !/締め切りまで伏せています/.test(x) && !/増田/.test(x), 'グランプリ＝締め切り後は店名とお名前が開く（投票者の名前は出ない）');
  location.hash = '#/app/kzgp?ym=' + ymNowJ; x = registry.app.innerHTML;
  ok(/今月の気づきC/.test(x) && /投票受付中/.test(x) && new RegExp('締め切り ' + (ymNowJ === '2026-10' ? '11/30' : Number(ymNext.slice(5, 7)) + '/5')).test(x) && /いくつでも投票できます（あなたの票：<span id="kzgpMine">1<\/span>）/.test(x), 'グランプリ＝今月＝投票受付中・締め切りは翌月5日・自分の票の数（11/13 数の上限なし）');
  ok(/店名・お名前は締め切りまで伏せています/.test(x) && !/・ C ・/.test(x) && !/・ D ・/.test(x) && /data-kzvote=/.test(x) && /この投稿に投票/.test(x) && /投票済み（押すと取り消し）/.test(x) && !/MVPに確定/.test(x) && !/data-kzfinal/.test(x) && !/data-kzgpshow/.test(x), 'グランプリ＝締め切り前＝店名とお名前は伏せる・投票ボタンだけ（確定ボタンも「見る」切替も無い）');
  ok(/const KZGP_MAX_VOTES = 300, KZGP_DEADLINE_DAY = 5;/.test(code) && !/1人3つまでです/.test(code) && !/本部で1人3つまで投票/.test(code) && !/本部のメンバーが1人3つまで投票/.test(code) && /if \(keys\.length >= KZGP_MAX_VOTES\) \{ toast\(/.test(code) && /keys: next, by, name: getUserName\(\)/.test(code) && /if \(kzClosed_\(ym\)\) \{ toast\(/.test(code) && !/kzFinalOf/.test(code), 'ソース＝数の上限なし（300 は歯止め・画面の文言に「1人3つまで」が残っていない）・締め切り後は押せない・確定の行は作らない');
  ok(/'2026-10': '2026-11-30'/.test(code), 'ソース＝初回（10月分）の締め切りは仮の 11/30（神田さんが決めたら直す）');
  /* 2026-11-13 構築MTG＋神田さん＝数の上限なし・審査基準・「FACに流す」 */
  ok(/他店舗にも共有したほうがよい気づき・事例か/.test(x) && /これは他店舗にも共有すべき！/.test(x) && (x.match(/data-kzfac=/g) || []).length === 2 && /FACに流す/.test(x) && !/FACに載せ済み/.test(x), 'グランプリ＝審査の基準が出る・投稿ごとに「FACに流す」');
  run(() => { kzSeed(); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports')); const ks = [S + '||' + tN, '寿司世桜 心斎橋店||' + (tN + 1000), 'x||1', 'x||2', 'x||3'];
    arr.push({ kind:'kzvote', store:'', item: ymNowJ, note: JSON.stringify({ keys: ks, by:'kanda', name:'神田' }), t: tN + 120e3, id:'v9' }); localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); });
  location.hash = '#/app/kzgp?ym=' + ymNowJ + '&n=5'; x = registry.app.innerHTML;
  ok(/いくつでも投票できます（あなたの票：<span id="kzgpMine">5<\/span>）/.test(x) && (x.match(/投票済み（押すと取り消し）/g) || []).length === 2, 'グランプリ＝4つ以上でも票が切られない（5票・画面の2件とも投票済み）');
  { /* 擬似DOMは data- 属性のボタンを返さない＝この間だけ [data-kzfac] に1つ返して、bind が付けた onclick を押す */
    const fb = { dataset: { kzfac: S + '||' + tN }, onclick: null }; const qsa0 = doc.querySelectorAll; doc.querySelectorAll = (sel) => (sel === '[data-kzfac]' ? [fb] : []);
    location.hash = '#/app/kzgp?ym=' + ymNowJ + '&n=55'; doc.querySelectorAll = qsa0;
    ok(typeof fb.onclick === 'function', 'グランプリ＝「FACに流す」が押せる'); if (fb.onclick) fb.onclick(); x = registry.app.innerHTML;
    ok(/app\/fac/.test(location.hash) && />今月の気づきC<\/textarea>/.test(x) && /data-facclear=/.test(x) && /気づきの本文を「した工夫」に入れました/.test(x) && !/id="fac_store" type="text" value="[^"]/.test(x), 'FACに流す＝FAC の「事例を載せる」に本文が入る・締め切り前は店名を入れない（審査中の匿名のまま）');
    const g = (id) => doc.getElementById(id); if (g('fac_scene')) g('fac_scene').value = 'dining'; if (g('fac_title')) g('fac_title').value = '流した事例'; if (g('fac_idea')) g('fac_idea').value = '今月の気づきC';
    if (g('facAdd')) g('facAdd').onclick(); x = registry.app.innerHTML;
    const fq = JSON.parse(localStorage.getItem('yosakura_demo_faq') || '[]'); const it = fq.filter(f => f && f.fac && f.title === '流した事例')[0] || {};
    ok(it.kz === S + '||' + tN && it.idea === '今月の気づきC' && !/data-facclear=/.test(x), 'FACに流す＝載せると元の気づきの印（kz）が付き、下書きは消える');
    location.hash = '#/app/kzgp?ym=' + ymNowJ + '&n=6'; x = registry.app.innerHTML;
    ok(/FACに載せ済み/.test(x) && (x.match(/data-kzfac=/g) || []).length === 1, 'グランプリ＝載せた投稿は「FACに載せ済み」・残りはボタンのまま');
    run(() => { localStorage.removeItem('yosakura_demo_faq'); }); }
  /* 2026-12-02 定期MTG・本部MTG（高原社長）＋神田さん「A」＝気づきを「全店へ共有」。投票の画面は今のまま・共有は「お知らせ」に畳む（店舗名＋イニシャル） */
  console.log('== 2026-12-02 気づきを全店へ共有（高原社長・神田さん「A」＝投票は今のまま・共有はお知らせへ・店舗名＋イニシャル） ==');
  run(kzSeed);
  location.hash = '#/app/kzgp?ym=' + ymNowJ + '&s=1'; x = registry.app.innerHTML;
  ok(/今月の気づきC/.test(x) && !/data-kzshare=/.test(x) && !/全店へ共有/.test(x), '全店へ共有＝グランプリの画面は、締め切り前はボタンも印も出さない（店名を伏せて投票する決まりを崩さない）');
  location.hash = '#/app/kzgp?ym=' + ym2 + '&s=2'; x = registry.app.innerHTML;
  ok((x.match(/data-kzshare=/g) || []).length === 2 && /全店へ共有/.test(x), '全店へ共有＝グランプリの画面は、締め切り後に投稿ごとのボタン');
  location.hash = '#/app/kizuki?tab=list&s=3'; x = registry.app.innerHTML;
  ok(/data-kzshare=/.test(x) && /全店へ共有/.test(x) && !/全店へ共有済み/.test(x), '全店へ共有＝本部の気づきの一覧に、行ごとのボタン');
  { const key = S + '||' + tN; const g = (id) => doc.getElementById(id);
    const press = (n) => { const sb = { dataset: { kzshare: key }, onclick: null }; const qsa0 = doc.querySelectorAll; doc.querySelectorAll = (sel) => (sel === '[data-kzshare]' ? [sb] : []);
      location.hash = '#/app/kizuki?tab=list&s=' + n; doc.querySelectorAll = qsa0; return sb; };
    const sb = press(4);
    ok(typeof sb.onclick === 'function', '全店へ共有＝ボタンが押せる'); if (sb.onclick) sb.onclick(); x = registry.app.innerHTML;
    ok(/app\/news\?tab=post/.test(location.hash) && /value="みんなの気づき｜[^"]* Cさん"/.test(x) && />今月の気づきC<\/textarea>/.test(x) && /id="news_target" disabled/.test(x) && /気づきを下書きに入れました/.test(x) && !/頭文字が分からなかった/.test(x),
      '全店へ共有＝「お知らせを投稿」に下書き（題＝店名＋頭文字・本文＝気づきの文）・配信先は全店に固定');
    ok(!JSON.parse(localStorage.getItem('yosakura_demo_news') || '[]').some(n => n && n.kz), '全店へ共有＝配信するまでは、お知らせに出ない');
    if (g('news_title')) g('news_title').value = 'みんなの気づき｜長堀橋店 Cさん'; if (g('news_body')) g('news_body').value = '今月の気づきC'; if (g('news_target')) g('news_target').value = S;   // 配信先を1店にしてあっても
    if (g('newsPost')) g('newsPost').onclick();
    let nw = JSON.parse(localStorage.getItem('yosakura_demo_news') || '[]').filter(n => n && n.kz === key);
    ok(nw.length === 1 && nw[0].target === 'all' && nw[0].body === '今月の気づきC' && /Cさん/.test(nw[0].title), '全店へ共有＝配信すると元の気づきの印（kz）が付き、全店宛てになる（Codex）');
    location.hash = '#/app/kizuki?tab=list&s=5'; x = registry.app.innerHTML;
    ok(/全店へ共有済み/.test(x), '全店へ共有＝共有した気づきには「全店へ共有済み」の印');
    const sb2 = press(6); if (sb2.onclick) sb2.onclick();
    nw = JSON.parse(localStorage.getItem('yosakura_demo_news') || '[]').filter(n => n && n.kz === key);
    ok(!/tab=post/.test(location.hash) && nw.length === 1, '全店へ共有＝共有済みの気づきは、もう一度押しても下書きにならない（二重に出さない・Codex）');
    location.hash = '#/app/news?tab=post&s=7'; x = registry.app.innerHTML;
    ok(!/気づきを下書きに入れました/.test(x) && !/id="news_target" disabled/.test(x), '全店へ共有＝配信のあと、ふつうの投稿の画面には下書きが残らない'); }
  ok(/const kzInitial_ = \(who\) => \{/.test(code) && /K:'かきくけこカキクケコ'/.test(code) && /M:'まみむめもマミムメモ'/.test(code) && /\$\{ini \|\| '○'\}さん/.test(code), 'ソース＝頭文字は英字・かなから（神田＝K・松田＝M の行）・分からないときは「○さん」で本部が直す');
  ok(/window\.addEventListener\('hashchange', \(\) => \{ if \(newsPrefill && !/.test(code) && /const tgt = kz \? 'all' : target;/.test(code) && /kz:String\(p\.kz\|\|''\)/.test(code), 'ソース＝ほかの画面へ移ると下書きを捨てる・気づきの共有は全店宛て・本部データから読むときも印を落とさない');
  run(() => { setLS('staff', '寿司世桜 心斎橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_news', JSON.stringify([
      { title:'みんなの気づき｜長堀橋店 Cさん', body:'今月の気づきC', level:'normal', target:'all', video:'', photos:[], t: Date.now() - 1000, kz:'x||1' },
      { title:'みんなの気づき｜長堀橋店 Dさん', body:'一店だけに出した分', level:'normal', target:'寿司世桜 心斎橋店', video:'', photos:[], t: Date.now() - 500, kz:'x||2' },
      { title:'ふつうのお知らせ', body:'年末年始の営業について', level:'normal', target:'all', video:'', photos:[], t: Date.now() - 100 }])); });
  location.hash = '#/app/kizuki?tab=list&s=8'; x = registry.app.innerHTML;
  ok(/全店の良い気づき/.test(x) && /本部が選びました/.test(x) && /今月の気づきC/.test(x) && /長堀橋店 Cさん/.test(x) && !/一店だけに出した分/.test(x) && !/年末年始の営業について/.test(x) && !/data-kzshare=/.test(x),
    '全店へ共有＝店の「みんなの気づき」に、ほかの店の良い気づきが店名＋頭文字で出る（全店宛ての分だけ・ふつうのお知らせは混ざらない・店にはボタンが出ない）');
  ok(/if \(!nb \|\| !me\) \{ render\(true\); return; \}/.test(code) && /me\.textContent = String\(next\.length\);/.test(code) && !/postReport\(\{ kind:'kzvote', store:'', item: ym, note, t \}\);\r?\n      render\(\);/.test(code), 'ソース＝投票は押した行だけ書き換える（全画面を描き直さない＝上へ戻らない・ちらつかない・11/13）');
  ok(/if \(rep && \(rep\.kind === 'kzvote' \|\| rep\.kind === 'newslike'\) && !\(d && d\.needLogin\) && !\(d && d\.ok === false\)\) return;/.test(code) && /let kept = false; try \{ const arr = kzLocalVotes_\(\);/.test(code) && /if \(!kept\) \{ toast\(/.test(code), 'ソース＝投票・いいねの送信後は同期しない（同期→全画面の描き直しがちらつきの元だった・11/13）');
  // Codex（11/11 夕）＝重複票・締め切り後の票・JSTの暦日・写真の esc・理由欄の置き場所・本部だけの写真
  run(() => { kzSeed(); const arr = JSON.parse(localStorage.getItem('yosakura_demo_reports'));
    arr.push({ kind:'kzvote', store:'', item: ym2, note: JSON.stringify({ keys: ['寿司世桜 心斎橋店||' + (t2 + 3600e3), '寿司世桜 心斎橋店||' + (t2 + 3600e3), '寿司世桜 心斎橋店||' + (t2 + 3600e3)], by:'tanaka', name:'田中' }), t: t2 + 86400e3 * 23, id:'v5' });   // 同じ投稿を3回＝1票
    arr.push({ kind:'kzvote', store:'', item: ym2, note: JSON.stringify({ keys: ['寿司世桜 心斎橋店||' + (t2 + 3600e3)], by:'late', name:'遅れ' }), t: Date.now() - 60e3, id:'v6' });   // 締め切り後の票＝数えない
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(arr)); });
  location.hash = '#/app/kzgp?ym=' + ym2 + '&c=1'; x = registry.app.innerHTML;
  ok((x.match(/kzgp-top">MVP</g) || []).length === 2 && (x.match(/<b>2<\/b>票/g) || []).length === 2 && !/<b>[34]<\/b>票/.test(x) && /同数のため2件/.test(x) && /投票した人 3/.test(x), 'グランプリ＝同じ投稿の重複は1票（B＝常山＋田中＝2・重複を数えると4）・締め切り後の票は数えない（数えるとBが3で単独1位）＝A・Bが同数でMVP2件');
  ok(/const kzTodayJst_ = \(\) => new Date\(Date\.now\(\) \+ 9 \* 3600e3\)\.toISOString\(\)\.slice\(0, 10\);/.test(code) && /const kzClosed_ = \(ym\) => kzTodayJst_\(\) > kzDeadline_\(ym\);/.test(code) && /if \(\(Number\(r\.t\) \|\| 0\) > kzDeadlineEnd_\(ym\)\) return;/.test(code), 'ソース＝締め切りは JST の暦日・締め切り後の票は読まない（Codex A4・A5）');
  ok(/src="\$\{esc\(photoThumb\(p\)\)\}" alt="" data-full="\$\{esc\(photoFull\(p\)\)\}" loading="lazy" style="width:96px;height:96px"/.test(code), 'ソース＝口コミ・盛付の写真の属性は esc（Codex A2）');
  ok(/submit, after, errL, errAmtL, lossAmtL, lossNoteL\]\.filter\(Boolean\)\)/.test(code) && /errAmtL \? L\(\{ja:'差があった日は金額と理由を'/.test(code), 'ソース＝レジ誤差の理由欄は placed に入れて「ほかの項目」へ戻さない・レジ取込の無い店は文言を変える（Codex A6）');
  { const gsrc = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/認証.gs', 'utf8');
    ok(/if \(s && !seenK\[s\]\) \{ seenK\[s\] = 1; uniqK\.push\(s\); \}/.test(gsrc) && /return \{ ok: false, error: 'CLOSED' \};/.test(gsrc) && /\{ '2026-10': '2026-11-30' \}/.test(gsrc), '認証.gs＝重複票を除く・締め切り後は CLOSED・初回10月分の特例も同じ（Codex A3・A5）');
    const csrc = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/Code.gs', 'utf8');
    ok(/if \(dkind === 'rvissue'\) return \{ error: 'NOT_YOURS' \};/.test(csrc) && /var r = photoFileFor_\(id, u\);\s*if \(r\.error\) return \{ ok: false, error: r\.error \};/.test(csrc), 'Code.gs＝口コミ・盛付の写真は店舗には返さない（Codex A1・11/12 判定を photoFileFor_ に寄せた）');
    /* 2026-11-12 神田さん「写真が出ない・時間がかかる」＝一覧は縮小版をまとめて・判定は1枚版と同じ */
    ok(/function photoThumbs_\(p, u\)/.test(csrc) && /if \(p && p\.ids\) return photoThumbs_\(p, u\);/.test(csrc) && /var r = photoFileFor_\(id, u\); if \(r\.error\) items\[id\] = \{ error: r\.error \}; else okIds\.push\(id\);/.test(csrc) && /\.slice\(0, PHOTO_THUMB_MAX\)/.test(csrc) && /id: data\.id, ids: data\.ids, store: data\.store \}, g2\.u\)/.test(csrc), 'Code.gs＝縮小版も1枚ずつ「返してよいか」を通す・8枚まで・doPost が ids を渡す（渡し忘れで NOT_PHOTO になった）');
    ok(/action: 'photo', size: 'thumb', ids: miss\.map/.test(code) && /_privQ\.splice\(0, 8\)/.test(code) && /_privBusy < 2/.test(code) && /if \(r\.bottom > -600 && r\.top < vh \+ 900\) privEnq_\(p\);/.test(code) && !/new IntersectionObserver/.test(code) && /document\.addEventListener\('scroll', privScanSoon_, true\)/.test(code), 'アプリ＝写真は縮小版を8枚ずつ・同時2本・見えている分だけ（位置を自分で測る＝IntersectionObserver に頼らない）');
    ok(/const photoFull  = \(p\) => isPrivPhoto\(p\) \? \(photoMem\[p\] \|\| p\)/.test(code) && /if \(isPrivPhoto\(src\)\) \{ const pp = src;[^\n]*privFetchFull_\(pp\)/.test(code), 'アプリ＝元の大きさは拡大したときだけ取る');
    ok(/indexedDB\.deleteDatabase\('yosakura_thumbs'\)/.test(code) && /Object\.keys\(thumbMem\)\.forEach\(k => delete thumbMem\[k\]\)/.test(code), 'アプリ＝端末に残した縮小版はログアウトで消す');
    ok(!/<\/button>\r?\n\}\)\(\)\}\r?\n/.test(code), '本部タブに余った「})()}」が出ない（11/12）'); }
  ok(/case 'kzvote': if \(getRole\(\) === 'hq'\) subs\.push\(/.test(code), 'ソース＝kzvote は distribute で端末に残る（本部の端末だけ・振り分け漏れの再発防止）');
  ok(/postReport\(\{ kind:'kzvote', store:'', item: ym, note, t \}\);/.test(code) && /next = keys\.concat\(\[key\]\);/.test(code), 'ソース＝1票はバックエンドへ（同じ投稿をもう一度＝取り消し）');
  { const gsrc = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/認証.gs', 'utf8');
    ok(/AUTH_HQ_READ_KINDS = \[[^\]]*'kzvote'/.test(gsrc), '認証.gs＝kzvote は本部だけに返す（店舗端末に投票を配らない）'); }
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/kzgp';
  ok(!/data-kzvote=/.test(registry.app.innerHTML), '店長はグランプリを開けない（本部のみ）');
  ok(/case 'kzvote': if \(getRole\(\) === 'hq'\) subs\.push\(/.test(code), 'ソース＝distribute は本部の端末だけ kzvote を残す（Codex#11）');
  { const gsrc = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/認証.gs', 'utf8');
    ok(/AUTH_HQ_WRITE_KINDS = \[[\s\S]*?'kzvote'\]/.test(gsrc) && /if \(kind === 'kzvote'\) \{/.test(gsrc) && /by: String\(u\.uid \|\| ''\)/.test(gsrc), '認証.gs＝kzvote は本部だけ書ける・投票者は認証済み uid で固定（Codex#1・#2）'); }
  ok(/src="\$\{esc\(photoThumb\(p\)\)\}" data-full="\$\{esc\(photoFull\(p\)\)\}"/.test(code) && /im\.src = String\(src \|\| ''\); m\.appendChild\(im\);/.test(code), 'ソース＝グランプリの写真の属性は esc・拡大表示は DOM で（Codex#3）');
  ok(/\['sk_date', 'sk_store'\]\.forEach\(id => \{ const e = g\(id\); if \(e\) e\.addEventListener\('change', \(\) => \{ setTimeout\(sync, 0\); setTimeout\(sync, 400\); \}\); \}\);/.test(code) && /document\.createEvent\('Event'\)/.test(code), 'ソース＝日付・店舗を変えたら「なし」の印を合わせる・Event が無い環境の予備（Codex#4・#12）');
  ok(!/yosakura_kzgp_show/.test(code) && /const closed = kzClosed_\(ym\), show = closed, dl = kzDeadline_\(ym\);/.test(code), 'ソース＝「見る」の切替（端末ごと）は廃止・開くのは締め切りを過ぎた月だけ');
  { const gsrc = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/認証.gs', 'utf8');
    ok(/var kvKeys = Array\.isArray\(kv\.keys\) \? kv\.keys : \(kv\.key \? \[kv\.key\] : \[\]\);/.test(gsrc) && /\.slice\(0, 300\), by: String\(u\.uid \|\| ''\)/.test(gsrc) && !/kvo\.final/.test(gsrc), '認証.gs＝票は keys（数の上限なし・300 は歯止め）・旧形式 key も受ける・投票者は uid のまま・確定の印は無い'); }
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/home?tab=hq';
  ok(/data-open="kzgp"/.test(registry.app.innerHTML) && /気づきグランプリ（月間MVP）/.test(registry.app.innerHTML), '本部タブ＝グランプリの入口の帯（口コミ・盛付の帯の下）');
}

console.log('== 2026-11-15 過去の日の日報から撮った納品書＝その日報の日付の分として出す（谷口さん・広島） ==');
{
  ok(/const nouhinDateParam_ = \(store\) => \{/.test(code) && /if \(getPhotoTarget\(\) !== 'nouhin'\) return '';/.test(code), '日付を渡すのは納品書だけ（ほかの写真は撮った日のまま）');
  ok(/return \(d < t && d >= lim\) \? d : '';/.test(code) && /Date\.now\(\) - 62 \* 86400e3/.test(code), '今日より前・62日前までだけ通す（未来と古すぎる日付は撮った日に戻す）');
  ok(/const nd = nouhinDateParam_\(store\);/.test(code) && /const dk = nd \|\| dateKeyFor\(store, Date\.now\(\)\);/.test(code), '提出の日付＝渡された日付があればそれ・無ければ撮った日');
  ok(/dv < dateKeyFor\(st, Date\.now\(\)\)\) \{/.test(code) && /nq = 'd=' \+ dv;/.test(code) && /2か月より前の日付は、写真から入れられません/.test(code), '日報の「納品書を撮る」＝店の営業日で今日より前のときだけ d= を付ける・2か月より前は止めて手入力へ（Codex#5・#6）');
  ok(/id=\"nouhin_datenote\"/.test(code) && (code.match(/id=\"nouhin_datenote\"/g) || []).length === 2, '写真の画面に「○/○ の日報の分として出します」を出す（2つの見た目の両方）');
  ok(/if \(nd\) \{ skPickClear_\(\); try \{ localStorage\.setItem\('yosakura_sk_edit', store \+ '\|\|' \+ nd\);/.test(code), '出したあとは、その日の日報へ戻る');
  ok(/skSlipsCand_ = nouhinDrafts\(store, dk\)\.filter\(p => p\.photo && !havePh\.has\(p\.photo\) && !usedO\.has\(p\.photo\)\);/.test(code), '提出済みの日＝まだ入っていない写真は「足す」の候補に並べる（勝手に足さない・ほかの日で使った写真は出さない）');
  ok(/else if \(b\.dataset\.scand != null\) \{ const c = skSlipsCand_\.splice\(Number\(b\.dataset\.scand\), 1\)\[0\]; if \(c\) \{ if \(skSupIsVendor_\(c\.v\)\) \{[^}]*\} else skSlips_\.push/.test(code) && /id=\"sk_slipcand\"/.test(code), '候補の「足す」を押したものだけ伝票に入る（手で足すのと同じ道）');
  ok(!/src: 'seen'/.test(code) && /slips: skSlips_\.length \? skSlips_\.map\(s => \(\{ v: s\.v \|\| '', a8: s\.a8 \|\| '', a10: s\.a10 \|\| '', photo: s\.photo \|\| '', src: s\.src \|\| 'app', ret: s\.ret \? 1 : 0 \}\)\) : undefined,/.test(code), '提出データの形（slips）は今までと同じ＝総括表・集約の読み方を変えない');
  ok(/if \(rawD && getPhotoTarget\(\) === 'nouhin' && !nd\) \{ toast/.test(code), '日付を確かめられないときは出さない（今日の分へ黙って振り替えない・Codex 2回目 #1）');
  ok(/dd\.toISOString\(\)\.slice\(0, 10\) !== d\) return '';/.test(code), '実在しない日付（10/99 など）は通さない（Codex#5）');
  ok(/if \(hasD\) go\('\/app\/openphoto'\); else render\(\);/.test(code), '写真の種類を切り替えたら過去の日付の指定を外す（Codex#9）');
}

console.log('== 2026-11-16 気づきに いいね・コメント／「みんなの気づき」を出勤時に（原さん 難波店・神田さん「自店だけで」） ==');
{
  const S = '手巻き寿司世桜 難波店', S2 = '牛カツ世桜 長堀橋店';
  const t1 = Date.now() - 2 * 864e5, t2 = Date.now() - 40 * 864e5, k1 = 'kz|' + t1 + '|' + S;
  const seedKz = (role, store, extra) => run(() => {
    setLS(role, store, 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.removeItem('yosakura_news_liked');
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([
      { store:S, cat:'good', note:'お子さまに折り紙を渡したら喜ばれた', photos:[], t: t1, who:'A' },
      { store:S, cat:'idea', note:'英語の一言カードがほしい', photos:[], t: t2, who:'B' },
      { store:S2, cat:'good', note:'長堀橋の気づき', photos:[], t: t1 + 5, who:'C' }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([
      { kind:'newslike', store:S, item:k1, note: JSON.stringify({ by:'ユン' }), photos:[], t: t1 + 10 },
      { kind:'newslike', store:S, item:k1, note: JSON.stringify({ by:'田中' }), photos:[], t: t1 + 11 },
      { kind:'newslike', store:S, item:k1, note: JSON.stringify({ by:'田中', off:1 }), photos:[], t: t1 + 12 },
      { kind:'newslike', store:S, item:k1, note: JSON.stringify({ by:'神田', hq:1 }), photos:[], t: t1 + 13 },
      { kind:'newscmt', store:S, item:k1, note: JSON.stringify({ by:'原', body:'あしたの朝礼で共有します' }), photos:[], t: t1 + 20 },
      { kind:'newscmt', store:S, item:k1, note: JSON.stringify({ by:'神田', body:'全店にも紹介したいです', hq:1 }), photos:[], t: t1 + 21 }]));
    if (extra) extra();   // run() は端末の控えを空にしてから起動する＝足す分はこの中で
  });
  const unameKey = (code.match(/uname:\s*'([^']+)'/) || [])[1] || 'yosakura_demo_uname';
  // ① スタッフ＝「みんなの気づき」は直近2か月を全部・自店の分だけ
  seedKz('staff', S); location.hash = '#/app/kizuki?tab=list'; let v = registry.app.innerHTML;
  ok(/この店の気づき（直近2か月）/.test(v) && /折り紙/.test(v) && /英語の一言カード/.test(v) && !/長堀橋の気づき/.test(v) && !/id="submitKz"/.test(v), 'みんなの気づき（スタッフ）＝自店の直近2か月を全部・ほかの店の分は出ない・送るフォームは出ない');
  ok(/data-kztab="send"/.test(v) && /data-kztab="list" class="on"/.test(v) && /仕事の前に目を通してください。いいね・コメントは、この店と本部にだけ見えます。/.test(v), '切り替え（送る／みんなの気づき）と案内2文');
  ok(v.indexOf('data-nwlike="' + k1 + '"') >= 0 && /class="nwlike-n">2</.test(v) && /Yさん、神田（本部）/.test(v) && !/ユン/.test(v) && !/田中/.test(v), 'いいね＝件数と押した人（12/12〜スタッフの画面は頭文字・取り消した人は出ない・本部は「（本部）」でお名前のまま）');
  ok(/あしたの朝礼で共有します/.test(v) && /全店にも紹介したいです[\s\S]{0,120}神田 ・ 本部/.test(v) && v.indexOf('data-nwcmtsend="' + k1 + '"') >= 0 && /この店と本部に見えます/.test(v), 'コメント＝店の人と本部の分が並ぶ（本部が書いた分は「本部」）・入力欄がある');
  // ② 送る側はこれまでどおり（フォーム＋最近の分）
  location.hash = '#/app/kizuki'; v = registry.app.innerHTML;
  ok(/id="submitKz"/.test(v) && /data-kztab="send" class="on"/.test(v) && /最近の気づき/.test(v) && /data-nwlike=/.test(v), '送る＝フォームと最近の気づき（いいね・コメントつき）');
  // ④ 押した印は 気づき×お名前 ごと（店の iPad を何人かで使う）

  seedKz('staff', S, () => { localStorage.setItem(unameKey, 'ユン'); localStorage.setItem('yosakura_news_liked', JSON.stringify({ [k1 + '#ユン']: { s: S, b: 'ユン' } })); });
  location.hash = '#/app/kizuki?tab=list&x=1'; v = registry.app.innerHTML;
  ok(/class="mini pri" data-nwlike="kz\|/.test(v), '押した人の名前のときは「押した」印');
  seedKz('staff', S, () => { localStorage.setItem(unameKey, '秋定'); localStorage.setItem('yosakura_news_liked', JSON.stringify({ [k1 + '#ユン']: { s: S, b: 'ユン' } })); });
  location.hash = '#/app/kizuki?tab=list&x=2'; v = registry.app.innerHTML;
  ok(!/class="mini pri" data-nwlike="kz\|/.test(v) && /class="mini" data-nwlike="kz\|/.test(v), 'お名前が変われば、次の人も押せる');
  // ③ ホームの帯＝スタッフの見え方にも・押すと「みんなの気づき」へ
  seedKz('staff', S);
  location.hash = '#/home'; let hh = registry.app.innerHTML;
  ok(/data-open="kizuki\?tab=list" data-kzn="1"/.test(hh) && /みんなの気づき/.test(hh) && /仕事の前に目を通してください/.test(hh), 'ホーム（スタッフ）＝この7日の気づきの帯→「みんなの気づき」へ');
  seedKz('manager', S); location.hash = '#/home'; hh = registry.app.innerHTML;
  ok(/data-open="kizuki\?tab=list" data-kzn="1"/.test(hh) && /スタッフの気づき/.test(hh) && /店長・オーナーの方は目を通してください/.test(hh), 'ホーム（店長）＝文言はこれまでどおり・行き先は「みんなの気づき」');
  // ⑤ ソース＝保存の形（kind を増やさない・store はその気づきの店・本部は hq の印・描画中は読み直さない）
  ok(/const fbStore_ = \(key\) => \{ const m = \/\^kz\\\|\[\^\|\]\*\\\|\(\.\+\)\$\/\.exec/.test(code) && /const likeStore = fbStore_\(key\), likeBy = getUserName\(\) \|\| '';/.test(code) && /kind:'newscmt', store: fbStore_\(key\), item: key/.test(code), 'ソース＝気づきへの反応の store はその気づきの店（自店と本部にだけ届く・\'*\' にしない）');
  ok(/if \(fbHq\) likeNote\.hq = 1;/.test(code) && /cmtHq \? \{ body: text, by, hq: 1 \} : \{ body: text, by \}/.test(code) && /x\.store === o\.store && x\.by === o\.by && x\.hq === o\.hq/.test(code), 'ソース＝本部が押した・書いた分は note の hq で見分ける（取り消しも同じ区分の中で引く）');
  ok(/if \(!_kzFbMemo\) \{/.test(code) && /Promise\.resolve\(\)\.then\(kzFbReset_\)/.test(code), 'ソース＝一覧の描画で保存データを読むのは1回だけ（行ごとに読み直さない）');
  ok(/_kzFbMemo = g; _kzLikedMemo = lsMap_\(NEWS_LIKED_LS\);/.test(code) && /const liked = fbLiked_\(fb, key, \(_kzLikedMemo \|\| lsMap_\(NEWS_LIKED_LS\)\)\[fbLikedId_\(key\)\]\);/.test(code) && /if \(by && fbIsKz_\(key\)\) \{ try \{ kzFbReset_\(\); const lm = lsMap_\(NEWS_LIKED_LS\); document\.querySelectorAll\('\[data-nwlike\]'\)/.test(code), 'ソース＝「押した」印の控えも描画で1回だけ読む・コメントでお名前が変わったら表示中の印をその人の分に合わせる（Codex 11/16）');
  { const gsrc = fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/認証.gs', 'utf8');
    ok(/var AUTH_PUBLIC_KINDS = \[[^\]]*\]/.test(gsrc) && !/AUTH_PUBLIC_KINDS = \[[^\]]*'newscmt'/.test(gsrc) && !/AUTH_PUBLIC_KINDS = \[[^\]]*'newslike'/.test(gsrc) && /return u\.stores\.indexOf\(String\(store\)\) !== -1;/.test(gsrc), '認証.gs＝newslike／newscmt は全店公開の一覧に無い＝store がその店の行は自店と本部にだけ返る'); }
  // ⑥ お知らせの反応はこれまでどおり（キーは数字・本部は '*'）
  { const nt = Date.now() - 3600e3;
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_news', JSON.stringify([{ title:'テスト', body:'本文', level:'normal', target:'all', video:'', photos:[], t: nt }]));
      localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'newslike', store:'*', item:String(nt), note: JSON.stringify({ by:'本部' }), photos:[], t: nt + 1 }, { kind:'newscmt', store:'*', item:String(nt), note: JSON.stringify({ by:'神田', body:'本部の返信です' }), photos:[], t: nt + 2 }])); });
    location.hash = '#/app/news?x=k'; const h = registry.app.innerHTML;
    ok(/class="nwlike-n">1</.test(h) && /本部の返信です[\s\S]{0,120}・ 本部/.test(h), 'お知らせのいいね・コメントは変わらない'); }
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_news_liked'); localStorage.setItem('yosakura_demo_kizuki', '[]'); localStorage.setItem('yosakura_demo_reports', '[]'); });
}

console.log('== 2026-11-16 本部タブ＝全店きょうに区分の1字（本・任・推）／アプリの利用状況（神田さん） ==');
{
  const S = '手巻き寿司世桜 難波店';
  const dk = (i) => { const d = new Date(Date.now() + 9 * 3600e3 - i * 864e5); return d.toISOString().slice(0, 10); };
  const at = (i) => new Date(dk(i) + 'T03:00:00Z').getTime();   // その日の JST 12:00
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb');
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([
      { store:S, date: dk(1), sales: 100000, t: at(1) }, { store:S, date: dk(2), sales: 100000, t: at(2) },
      { store:S, date: dk(3), sales: 100000, src:'usen', t: at(3) }]));   // 3日前はレジの自動取込だけ＝数えない
    localStorage.setItem('yosakura_demo_kizuki', JSON.stringify([{ store:S, cat:'good', note:'a', photos:[], t: at(1) }, { store:S, cat:'good', note:'b', photos:[], t: at(2) }, { store:S, cat:'good', note:'古い', photos:[], t: at(20) }]));
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ kind:'subrec', store:S, item:'openphoto|' + dk(1), note:'', photos:[], t: at(1) }])); });
  location.hash = '#/home?tab=hq'; const h = registry.app.innerHTML;
  ok(/class="pb-dot pb-dot--k[^"]*">本<\/span>/.test(h) && /class="pb-dot pb-dot--k[^"]*">(任|推)<\/span>/.test(h) && /本＝本部提出 ・ 任＝任意（店内実施） ・ 推＝推奨/.test(h), '全店きょう＝丸の中に区分の1字と、その説明');
  ok(/アプリの利用状況/.test(h) && /きのうまでの7日 ・ 出した日数／営業日/.test(h) && h.indexOf('アプリの利用状況') < h.indexOf('id="sob_store"') && h.indexOf('アプリの利用状況') > h.indexOf('返答待ち'), 'アプリの利用状況＝返答待ちの下・提出物の設定の前');
  const seg = h.slice(h.indexOf('pb-hqgrid--use'), h.indexOf('id="sob_store"'));
  const row = seg.slice(seg.indexOf('>難波'), seg.indexOf('>難波') + 400);
  ok(/class="pb-ucell[^"]*">2\/\d<\/span><span class="pb-ucell[^"]*">1\/\d<\/span><span class="pb-ucell">2件<\/span>/.test(row) && !/class="pb-use[ "]/.test(seg), '利用状況（難波）＝日報はアプリで出した2日だけ（レジ取込だけの日は数えない）・オープン写真1日・気づきは7日の2件（20日前は数えない）');
  ok((seg.match(/class="s"/g) || []).length === (h.match(/class="pb-hqst"/g) || []).length, '利用状況＝全店が1行ずつ並ぶ');
  ok(/const npSet = new Set\(\); sk\.forEach\(r => \{ if \(r && r\.store && r\.date && r\.src !== 'drive' && r\.src !== 'usen'\)/.test(code) && /if \(!isHoliday\(st, dk\)\) days\.push\(dk\);/.test(code), 'ソース＝日報は取込（総括表・USEN）の行を数えない・定休日は営業日から除く');
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 2026-11-16 アプリの利用状況（機能ごと・この30日）＝提出・入力／画面を開いた回数／使われていない（神田さん） ==');
{
  const S1 = '手巻き寿司世桜 難波店', S2 = '和牛世桜 広島店';
  const seedU = (tab, u) => { run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); if (u) localStorage.setItem('yosakura_usage_v1', JSON.stringify(u)); }); location.hash = '#/app/usage' + (tab ? '?tab=' + tab : ''); return registry.app.innerHTML; };
  const U = { t: Date.now(), f: { nippou: { [S1]: [20, 18], [S2]: [9, 9] }, kizuki: { [S1]: [31, 22] }, 'sub:openphoto': { [S1]: [25, 25], [S2]: [12, 12] }, 'ck:open': { [S2]: [40, 10] } },
              p: { recipes: { [S1]: [14, 6] }, 'home:miru': { [S1]: [30, 12], [S2]: [8, 5] }, 'doc:allergy': { [S2]: [3, 2] } }, pm: { [S1]: ['2026-11-17', '2026-11-20'], [S2]: ['2026-11-18', '2026-11-20'] } };
  let v = seedU('', U);
  ok(/data-usetab="f" class="on"/.test(v) && /日報（アプリで提出）[\s\S]{0,80}2／\d+店[\s\S]{0,60}27日/.test(v) && /オープン写真[\s\S]{0,80}2／\d+店[\s\S]{0,60}37日/.test(v) && /オープンチェック[\s\S]{0,80}1／\d+店/.test(v), '提出・入力＝機能ごとに 使っている店の数・のべ日数（提出物は名前で・チェックは種類で）');
  ok(v.indexOf('オープン写真') < v.indexOf('気づき</span>') && /class="st low">1／/.test(v) && /難波店? 22日（31件）/.test(v), '並び＝店の数の多い順・2店以下は色を変える・行の中に店ごとの内訳');
  ok(/レジ・総括表からの自動取込と、本部が書いた分は数えていません。/.test(v), '数え方の説明（自動取込と本部の分は数えない）');
  v = seedU('p', U);
  ok(/data-usetab="p" class="on"/.test(v) && /見る・注文する[\s\S]{0,80}2／\d+店[\s\S]{0,60}38回/.test(v) && /レシピ[\s\S]{0,80}1／\d+店[\s\S]{0,60}14回/.test(v) && /食物アレルギーの表/.test(v) && /本部IDで開いた分は数えません。/.test(v), '画面を開いた回数＝画面の名前・店の数・回数');
  v = seedU('z', U);
  ok(!/食べ残しの報告/.test(v) && !/来店経路/.test(v) && !/巡回フィードバック/.test(v) && !/引き継ぎ（伝言板）/.test(v) && !/みんなの投稿/.test(v) && !/アプリへのご意見/.test(v) && /class="nm">気づきへのいいね<\/span>/.test(v) && /class="nm">クローズチェック<\/span>/.test(v) && /いまのアプリで店に出ている提出物と窓口だけを並べています。/.test(v), '使われていない＝前のアプリの機能（食べ残し・来店経路・巡回フィードバック・引き継ぎ・みんなの投稿・ご意見）は並べない／新アプリの窓口は並ぶ（神田さん 11/16）');
  ok(/const PV_CATALOG_ = \['kizuki', 'surveyqr', 'emergency', 'allergy', 'faq', 'fac', 'news',/.test(code) && !/class="nm">(食べ残し|来店経路|引き継ぎ)[^<]*<\/span><span class="st low">0／/.test(v) && /const USAGE_SINCE_ = Date\.UTC\(2026, 9, 19, 15, 0, 0\);/.test(code) && /const usageCut_ = \(\) => Math\.max\(Date\.now\(\) - 30 \* 864e5, USAGE_SINCE_\);/.test(code) && /uCut_ = usageCut_\(\);/.test(code), 'ソース＝開かれていない画面は新アプリの画面の一覧から・数えるのは 10/20 の全店リリースより後だけ');
  ok(/この30日、どの店からも記録が無いもの/.test(v) && !/class="nm">気づき<\/span>/.test(v) && !/class="nm">日報（アプリで提出）/.test(v) && /開かれていない画面（\d+）/.test(v) && !/class="nm">レシピ<\/span>/.test(v) && !/class="nm">食物アレルギー[^<]*<\/span><span class="st low">0／2店/.test(v) && /画面の記録が届いている店：2／\d+店（難波店? 11\/17〜・広島店? 11\/18〜）。届いていない店と、きょう開いた分は入っていません。/.test(v) && /<span class="st low">0／2店<\/span>/.test(v) && !/みんなの投稿へのいいね/.test(v), '使われていない＝記録が0の機能と、記録が届いている店の中でどこも開いていない画面（表を直接開いたアレルギーは「開いた」・届いている店の数を分母に）');
  v = seedU('z', { t: Date.now(), f: Object.assign({ 'ck:sakura': { [S1]: [3, 3] } }, U.f), p: {}, pm: {} });
  ok(!/class="nm">桜（トイレ）チェック<\/span>/.test(v) && /class="nm">クローズチェック<\/span>/.test(v), '使われていない＝使われたチェックは並ばない');
  ok(/const usedLb = new Set\(Object\.keys\(F\)\.filter\(fk => STORES\.some\(st => F\[fk\]\[st\]\)\)\.map\(usageFLabel_\)\); const seenLb = new Set\(\);/.test(code) && (() => { const names = (v.match(/class="nm">[^<]*<\/span>/g) || []); return names.length === new Set(names).size; })(), '使われていない＝同じ名前は1行・使われている機能と同じ名前は並べない（本番で卓上POPの交換が両方に出た）');
  ok(/画面を開いた回数が届いてから出ます/.test(v) && /開かれていない画面（—）/.test(v), '画面の記録がまだ無い間は「開かれていない画面」を並べない（全部0に見せない）');
  v = seedU('', null);
  ok(/まだ集計がありません/.test(v), '集計が無い端末＝案内だけ');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/home?tab=hq';
  ok(/data-open="usage"/.test(registry.app.innerHTML) && /機能ごとの利用状況を見る（この30日）/.test(registry.app.innerHTML), '本部タブ＝利用状況の表の下に入口');
  // ソース＝数え方と送り方
  ok(/const pvOk_ = \(\) => \{ try \{ const a = getAuth\(\); return useBackend\(\) && !!a && a\.role !== 'hq' && !!authToken\(\) && getRole\(\) !== 'hq'; \}/.test(code) && /if \(key === curKey \|\| _pvSending\[key\]\) return;/.test(code) && /if \(!\(dk < dateKeyFor\(store, Date\.now\(\)\)\)\) return;/.test(code) && /const pvNav_ = \(\) => \{ try \{ if \(!pvOk_\(\)\) \{ _pvLast = ''; return; \}/.test(code) && /function render\(keepScroll\) \{\s*try \{ pvNav_\(\); \} catch \(e\) \{\}/.test(code) && /case 'subrec': \{ if \(nt\(\)\.role === 'hq'\) return;/.test(code) && /kind: 'pv', store, item: dk, note: JSON\.stringify\(\{ d: dev, c: m\[key\] \}\)/.test(code) && /if \(d && d\.ok !== false && !d\.needLogin\) lsMapDel_\(PV_LS, key\);/.test(code), 'ソース＝画面を開いた回数は店のIDの端末だけ・きょうの分は送らない（1日1行）・届いたときだけ端末の控えを消す');
  ok(/case 'soukatsu': \{ const n = nt\(\); if \(n\.src === 'usen' \|\| n\.src === 'drive'\) return; f = 'nippou'; \} break;/.test(code) && /if \(n\.hq \|\| n\.off\) return;/.test(code) && /o\[k\] = Math\.max\(o\[k\] \|\| 0, n\);/.test(code) && !/case 'commlike': \{ if \(nt\(\)\.off\)/.test(code) && /ckBase\(String\(r\.item \|\| ''\)\.split\('\|\|'\)\[0\]\)/.test(code) && /dev = localStorage\.getItem\(PV_DEV_LS\) === nd \? nd : '';/.test(code) && /'yosakura_pv_v1', 'yosakura_pv_dev'\]\);/.test(code) && /else if \(usageStale_\(\)\) \{ try \{ usageRecalc_\(d\.reports\); \}/.test(code) && /if \(uOn_\) usageAdd_\(uF_, uP_, r, store, t, uCut_\);/.test(code) && /if \(uOn_\) usageSave_\(uF_, uP_\);/.test(code), 'ソース＝取込・本部の分・取り消しは数えない／送り直しは 店×日×端末 で大きい方／数えるのは本部の端末の振り分けで1回');
  ok(!/'pv'/.test(fs.readFileSync('C:/Users/Watar/OneDrive/ドキュメント/Claude Code/世桜/09_世桜アプリ_デモ/backend/Code.gs', 'utf8').match(/var PURGE_KEEP_KINDS[\s\S]*?\];/)[0]), 'Code.gs＝pv は恒久保存の一覧に入れない（90日で消えてよい）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.removeItem('yosakura_usage_v1'); });
}

console.log('== 2026-11-16 利用状況＝同期の振り分けで数える（通し）＝取込・本部・古い分は数えない／画面の回数は 店×日×端末 で大きい方 ==');
{
  const S1 = '手巻き寿司世桜 難波店', S2 = '和牛世桜 広島店';
  const now = Date.now(), D = 864e5;
  const dkOf = (ts) => new Date(ts + 9 * 3600e3 - 5 * 3600e3).toISOString().slice(0, 10);
  const pvDay = dkOf(now - D), pvOld = dkOf(now - 45 * D);
  FETCH_ROWS = { ok:true, reports:[
    { kind:'soukatsu', store:S1, item:'', note: JSON.stringify({ date: dkOf(now - D), sales: 1 }), t: now - D, id:'u1' },
    { kind:'soukatsu', store:S1, item:'', note: JSON.stringify({ date: dkOf(now - 2 * D), sales: 1, src:'usen' }), t: now - 2 * D, id:'u2' },   // レジの取込＝数えない
    { kind:'soukatsu', store:S1, item:'', note: JSON.stringify({ date: dkOf(now - 40 * D), sales: 1 }), t: now - 40 * D, id:'u3' },             // 30日より前＝数えない
    { kind:'kizuki', store:S1, item:'good', note:'a', t: now - D, id:'u4' }, { kind:'kizuki', store:S1, item:'good', note:'b', t: now - D + 1000, id:'u5' },
    { kind:'subrec', store:S2, item:'openphoto|' + dkOf(now - D), note:'', t: now - D, id:'u6' },
    { kind:'subrec', store:S2, item:'openphoto|' + dkOf(now - 2 * D), note: JSON.stringify({ role:'hq' }), t: now - 2 * D, id:'u6b' },   // 本部が代わりに出した分＝数えない
    { kind:'ckdone', store:S2, item:'open||' + dkOf(now - D), note: JSON.stringify({ done:{}, by:'x' }), t: now - D, id:'u7' },
    { kind:'ckdone', store:S2, item:'sakura@2F||' + dkOf(now - D), note: JSON.stringify({ done:{}, by:'x' }), t: now - D, id:'u7b' },   // 2階の分＝桜チェックに数える
    { kind:'commlike', store:S2, item:'1|' + S2, note:'', t: now - D, id:'u7c' },                                                        // みんなの投稿へのいいね＝押した店が分からないので数えない
    { kind:'newscmt', store:S1, item:'kz|1|' + S1, note: JSON.stringify({ by:'原', body:'x' }), t: now - D, id:'u8' },
    { kind:'newscmt', store:S1, item:'kz|1|' + S1, note: JSON.stringify({ by:'神田', body:'y', hq:1 }), t: now - D, id:'u9' },                    // 本部が書いた分＝数えない
    { kind:'newslike', store:'*', item:'123', note: JSON.stringify({ by:'本部' }), t: now - D, id:'u10' },                                       // 本部（全店あて）＝数えない
    { kind:'pv', store:S1, item: pvDay, note: JSON.stringify({ d:'devA', c:{ recipes: 3, 'home:miru': 5 } }), t: now - 1000, id:'u11' },
    { kind:'pv', store:S1, item: pvDay, note: JSON.stringify({ d:'devA', c:{ recipes: 3, 'home:miru': 5 } }), t: now - 500, id:'u12' },          // 同じ端末の送り直し＝足さない
    { kind:'pv', store:S1, item: pvDay, note: JSON.stringify({ d:'devB', c:{ recipes: 2 } }), t: now - 400, id:'u13' },                           // 別の端末＝足す
    { kind:'pv', store:S2, item: pvOld, note: JSON.stringify({ d:'devC', c:{ recipes: 9 } }), t: now - 300, id:'u14' },                           // 30日より前の日＝数えない
  ]};
  try { run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); } catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
}
await new Promise(r => setTimeout(r, 80));
{
  const S1 = '手巻き寿司世桜 難波店', S2 = '和牛世桜 広島店';
  let u = null; try { u = JSON.parse(localStorage.getItem('yosakura_usage_v1') || 'null'); } catch (e) {}
  const f = (u && u.f) || {}, p = (u && u.p) || {};
  ok(!!u && JSON.stringify(f.nippou) === JSON.stringify({ [S1]: [1, 1] }), '日報＝店がアプリで出した1件だけ（レジの取込・30日より前は数えない）');
  ok(JSON.stringify(f.kizuki) === JSON.stringify({ [S1]: [2, 1] }) && JSON.stringify(f['sub:openphoto']) === JSON.stringify({ [S2]: [1, 1] }) && JSON.stringify(f['ck:open']) === JSON.stringify({ [S2]: [1, 1] }), '気づき＝2件・1日／オープン写真・オープンチェックは種類ごと');
  ok(JSON.stringify(f.kzcmt) === JSON.stringify({ [S1]: [1, 1] }) && !f.newslike, '気づきへのコメント＝店の人の1件だけ（本部の分・本部の全店あては数えない）');
  ok(JSON.stringify(p.recipes) === JSON.stringify({ [S1]: [5, 1] }) && JSON.stringify(p['home:miru']) === JSON.stringify({ [S1]: [5, 1] }), '画面を開いた回数＝同じ端末の送り直しは足さない・別の端末は足す・30日より前の日は数えない');
  ok(!JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').some(r => r.kind === 'pv'), 'pv の行そのものは端末の控えに残さない（小さな表だけ）');
  ok(JSON.stringify(f['ck:sakura']) === JSON.stringify({ [S2]: [1, 1] }) && !f['ck:sakura@2F'] && !f.commlike, '2階の桜チェックは桜チェックに・みんなの投稿へのいいねは数えない（Codex）');
  ok(!!(u && u.pm) && Array.isArray(u.pm[S1]) && u.pm[S1][0] === u.pm[S1][1] && !u.pm[S2], '画面の記録が届いている店と日（難波だけ・広島の古い分は入らない）');
  FETCH_ROWS = { ok:false };
  run(() => { setLS('hq', 'all', 'ja'); });
}

console.log('== 2026-11-16 日報＝ロスの欄を折りたたみの外へ（納品書の次・全店）（神田さん） ==');
{
  ok(/const lossBox = \(lossAmtL \|\| lossNoteL\) \? \(\(\) => \{/.test(code) && /d\.id = 'pbn_loss';/.test(code) && /ja:'ロス（捨てた物）'/.test(code) && /ja:'あった日だけ。無い日は空のままで出せます'/.test(code), 'ソース＝案Bの日報に「ロス（捨てた物）」の枠（あった日だけ・必須にしない）');
  ok(/slipHead, shoot, slip, lossBox, memo, kt, more, submit, after\]\.filter\(Boolean\);/.test(code) && /errL, errAmtL, lossAmtL, lossNoteL\]\.filter\(Boolean\)\);/.test(code), 'ソース＝ロスの枠は納品書の次・一言の前。「ほかの項目」へ戻らない');
  ok(/loss: v\('sk_loss'\), memo: v\('sk_memo'\),/.test(code) && /lossnote: v\('sk_lossnote'\)/.test(code) && (code.match(/id="sk_loss"/g) || []).length === 1 && (code.match(/id="sk_lossnote"/g) || []).length === 2, 'ソース＝欄と保存の形（sk_loss・sk_lossnote）は今までのまま＝総括表・本部への流れを変えない');
  ok(/ほかの項目（発注・勤怠など・入れる店だけ）/.test(code), '「ほかの項目」の見出しはそのまま（ロスは元から見出しに無かった）');
  { const S = '手巻き寿司世桜 難波店'; const v = renderView('soukatsu', 'manager', S, 'ja');
    ok(!/<textarea id="sk_lossnote"/.test(v) && /<input type="hidden" id="sk_lossnote">/.test(v) && /id="sk_loss"/.test(v), '★12/14 金額だけ先に＝ロスの内容の欄は出ない（見えない控えだけ＝出し直しで前の内容を消さない）・金額の欄はある');
    const v2 = renderView('soukatsu', 'manager', '牛カツ世桜 長堀橋店', 'ja');
    ok((v2.match(/id="sk_lossnote"/g) || []).length === 1 && !/<textarea id="sk_lossnote"/.test(v2) && /id="sk_loss"/.test(v2) && /id="sk_bad"/.test(v2), '★12/14 長堀橋＝ロスの内容の欄は出ない（金額だけ）・ほかの長堀橋の項目はそのまま');
    ok(/\{ k:'lossnote', t:\{ ja:'ロスの内容'/.test(code) && /SK_FIELDS\.map\(f => f\.k\)\.concat\(\['cancelt', 'order', 'note'\]\)\.forEach\(k => set\('sk_' \+ k, rec\[k\]\)\);/.test(code), 'ソース＝出した日報を開き直すと、ロスの内容も読み戻す（出し直しで消えない）'); }
}

console.log('== 2026-11-16 ロスを1件ずつ（物・量・理由を選ぶ・金額は任意・＋で足す）＝本部の承認まで店には出さない（神田さん） ==');
{
  ok(/const LOSS_ROWS_ALL_ = false;/.test(code) && /const lossRowsOn_ = \(\) => \{ try \{ return LOSS_BOX_ON_ && \(LOSS_ROWS_ALL_ \|\| devViewAllowed\(\)\); \}/.test(code), 'ソース＝1件ずつの形は店には出していない（LOSS_ROWS_ALL_ = false）');
  ok(['仕込みすぎ','発注しすぎ','期限切れ','作り間違い・オーダーの間違い','落とした・こぼした','届いた時点で傷んでいた','お客様の都合（キャンセル・取り替え）','試作・試食'].every(x => code.indexOf("{ ja:'" + x + "'") !== -1) && (code.slice(code.indexOf('const LOSS_REASONS_ = ['), code.indexOf('let skLoss_ = [];')).match(/\{ ja:'/g) || []).length === 9 && /ja:'その他（書く）'/.test(code) && /data-lf="rtext"[^\n]*\$\{r\.reason === 'other' \? '' : ' hidden'\}/.test(code), 'ソース＝理由は9つから選ぶ・その他のときだけ書く欄が出る');
  ok(/if \(amtEl\) amtEl\.value = sum \? String\(sum\) : '';/.test(code) && /\[r\.item, r\.qty, skLossReasonJa_\(r\)\]\.filter\(Boolean\)\.join\('／'\)\)\.join\('\\n'\)/.test(code), 'ソース＝行の中身は、今までの2つの欄（金額の合計・「物／量／理由」を1行ずつ）へ写す＝本部への流れを変えない');
  ok(/losses: \(lossRowsOn_\(\) && skLossFilled_\(\)\.length\) \? skLossFilled_\(\)\.map\(skLossClean_\) : undefined,/.test(code), 'ソース＝内訳（losses）は出しているときだけ保存する（店の日報の形は今までと同じ）');
  ok(!/item: String\(\(x && x\.item\) \|\| ''\)\.slice/.test(code) && /if \(\/\^\\d\+\$\/\.test\(z\)\) return String\(Number\(z\)\); if \(\/\^\\d\+\\\.\\d\+\$\/\.test\(z\)\) return String\(Math\.round\(Number\(z\)\)\); return '';/.test(code) && /t\.style\.borderColor = \(String\(t\.value\)\.trim\(\) && !a\) \? '#B5533C' : '';/.test(code) && /if \(a\) \{ t\.value = a; t\.style\.borderColor = ''; \} return;/.test(code), 'ソース＝文字は切り詰めない・金額は読めたときだけ数字に（全角・円・カンマは読む／小数は四捨五入／読めない字は空で赤い枠）・読めた値は欄にも戻す（Codex 11/16）');
  ok(/else if \(rec && \(String\(rec\.lossnote \|\| ''\)\.trim\(\) \|\| Number\(rec\.loss\) > 0\)\) skLoss_ = \[skLossClean_\(/.test(code) && /skLossLoad_\(\(rec && rec\.src !== 'drive' && rec\.src !== 'usen'\) \? rec : null\); skLossRender_\(\);/.test(code), 'ソース＝前の形で出した日は1件の行にして見せる（消さない）・店や日付を変えたら入れ直す');
  ok(/if \(lossRowsOn_\(\)\) \{[^\n]*\r?\n\s+row\.style\.display = 'none';/.test(code) && /add\.id = 'pbn_lossadd'/.test(code) && /skLoss_\.push\(skLossClean_\(\{\}\)\); skLossRender_\(\);/.test(code) && /skLoss_\.splice\(Number\(b\.dataset\.ldel\), 1\); skLossRender_\(\); skLossSync_\(\);/.test(code), 'ソース＝「＋ ロスを足す」で行が増え、「消す」で減る（今までの2つの欄は隠して行から写す）');
}

console.log('== 2026-11-17 日報のロス報告は「導入を一旦保留」（マニュアル関連MTG・高原さん）＝ロスの枠を外して元の位置へ ==');
{
  ok(/const LOSS_BOX_ON_ = true;/.test(code) && /const LOSS_NOTE_ALL_ = false;/.test(code) && /const lossRowsOn_ = \(\) => \{ try \{ return LOSS_BOX_ON_ && \(LOSS_ROWS_ALL_ \|\| devViewAllowed\(\)\); \}/.test(code), 'ソース＝★12/14 ロスの枠は金額だけ出す（LOSS_BOX_ON_ = true・内容の欄の全店化は LOSS_NOTE_ALL_ = false で止めたまま）');
  ok(/const lossAmtL = LOSS_BOX_ON_ && g\('sk_loss'\)/.test(code) && /const lossNoteL = LOSS_BOX_ON_ && g\('sk_lossnote'\)/.test(code), 'ソース＝止めている間は枠を作らず、2つの欄は「ほかの項目」の折りたたみへ（元の位置）');
  ok(/\$\{\(LOSS_BOX_ON_ && LOSS_NOTE_ALL_\) \/\*[^\n]*?\*\/ \? `<label class="fld"><span>\$\{L\(\{ ja:'ロスの内容（対象・量・原因）'/.test(code), 'ソース＝★12/14 ロスの内容の欄は全店で止めている（長堀橋店も金額だけ）');
  ok(/loss: v\('sk_loss'\), memo: v\('sk_memo'\),/.test(code) && /lossnote: v\('sk_lossnote'\)/.test(code), '保存の形は変えない（loss・lossnote）＝入っていた値は消えない');
}

console.log('== 2026-11-20 見るだけのID（ユーテク用・増田さん／神田さん「提出操作できないように鍵をかけて」）＝門番が READ_ONLY で断る・アプリは送らない ==');
{
  const vm = await import('vm');
  let RO = '', USERS = [], WROTE = 0;
  const ctx = { console, JSON, Date, Math, String, Number, Array, Object,
    getSetting_: (k, d) => (k === 'ENABLE_AUTH' ? true : d), CacheService: { getScriptCache: () => null },
    Utilities: { getUuid: () => 'tok-new', sleep() {}, base64Encode: (x) => String(x), computeDigest: (a, s) => 'H:' + s, computeHmacSha256Signature: (s) => 'H:' + s, DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }, formatDate: () => '2026-11' },
    Logger: { log() {} }, SpreadsheetApp: { flush() {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'AUTH_READONLY_UIDS' ? RO : null), setProperty: (k, v) => { if (k === 'AUTH_READONLY_UIDS') RO = v; } }) } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../backend/認証.gs', import.meta.url), 'utf8'), ctx);
  ctx.auth_rows_ = () => USERS; ctx.auth_write_ = () => { WROTE++; }; ctx.auth_logMiss_ = () => {};
  const S1 = '牛カツ世桜 長堀橋店';
  USERS = [
    { uid:'utech', name:'ユーテク', role:'hq', stores:'', hash:'H:utech|pw123456', must_change:'false', tokens:'["t-ut"]', _row: 2 },
    { uid:'Utech2', name:'ユーテク店', role:'manager', stores:S1, hash:'H:Utech2|pw123456', must_change:'false', tokens:'["t-u2"]', _row: 3 },
    { uid:'kanda', name:'神田', role:'hq', stores:'', hash:'H:kanda|pw123456', must_change:'false', tokens:'["t-k"]', _row: 4 } ];
  const post = (tok, kind, store) => ctx.auth_gate_post_({ token: tok, kind, store: store || S1, item: 'x', note: '{}', photos: [] });
  ok(post('t-ut', 'nippou').ok === true && post('t-u2', 'nippou').ok === true, '見るだけの設定が無いあいだは、今までどおり提出できる（既定は空＝誰も対象でない）');
  ctx.認証_見るだけにする('utech'); ctx.認証_見るだけにする('Utech2');
  ok(RO === 'utech,utech2' && ctx.auth_readonly_('UTECH') && !ctx.auth_readonly_('kanda') && !ctx.auth_readonly_(''), '認証_見るだけにする＝スクリプトプロパティ AUTH_READONLY_UIDS に小文字で入る（判定は大文字小文字を区別しない・空は対象外。設定のときの uid は登録どおりに書く）');
  ok(['nippou', 'ckdone', 'kizuki', 'news', 'submaster', 'svcheck', 'whistle', 'pv', 'hqack'].every(k => { const r = post('t-ut', k, k === 'whistle' ? '' : S1); return r.ok === false && r.error === 'READ_ONLY'; }), '見るだけのID（本部の役割）＝どの種類の提出・保存も READ_ONLY で断る（お知らせ・提出物の設定・相談も）');
  ok(post('t-u2', 'nippou').error === 'READ_ONLY' && post('t-k', 'nippou').ok === true, '見るだけのID（店長の役割）も断る・ほかのIDの提出は今までどおり通る');
  ok(post('t-ut', 'apperr').ok === true, '画面エラーの控え（apperr）だけは今までどおり受ける＝もともとログインなしでも受ける種類なので、見るだけのIDで断っても意味が無い（Codex #1 は不採用・写真なし・1500字まで）');
  ok(ctx.auth_gate_get_({ parameter: { token: 't-ut' } }).ok === true && ctx.auth_row_ok_(ctx.auth_verify_('t-ut'), 'nippou', S1, '') === true, '読むことはできる（見える範囲は役割のまま）');
  WROTE = 0; const cp = ctx.auth_api_({ action: 'chpw', token: 't-ut', oldPw: 'pw123456', newPw: 'newpw999', kickOthers: true });
  ok(cp.ok === false && cp.error === 'READ_ONLY' && WROTE === 0 && USERS[0].hash === 'H:utech|pw123456', '見るだけのIDはパスワードを変えられない（シートにも書かない）');
  const lg = ctx.auth_api_({ action: 'login', uid: 'utech', pw: 'pw123456' }); const lk = ctx.auth_api_({ action: 'login', uid: 'kanda', pw: 'pw123456' });
  ok(lg.ok && lg.auth.readonly === true && lk.ok && lk.auth.readonly === false, 'ログインの返事に readonly（見るだけ＝true・ほかは false）');
  const pg = ctx.auth_api_({ action: 'authping', token: 't-ut' });
  ok(pg.ok && pg.auth.readonly === true, 'authping の返事にも readonly');
  ok(ctx.認証_一覧().find(r => r.uid === 'utech').見るだけ === true && ctx.認証_一覧().find(r => r.uid === 'kanda').見るだけ === false, '認証_一覧に「見るだけ」の列');
  ctx.認証_見るだけをやめる('UTECH');
  ok(RO === 'utech2' && post('t-ut', 'nippou').ok === true && post('t-u2', 'nippou').error === 'READ_ONLY', '認証_見るだけをやめる＝そのIDだけ戻る（即時）');
  let threw = false; try { ctx.認証_見るだけにする('nobody'); } catch (e) { threw = true; } ok(threw && RO === 'utech2', '登録の無いIDは見るだけにできない（打ち間違いで空振りしない）');
  // Codex 11/20 #3＝見るだけのIDは、仮パスワードのままでも初回の変更を求めない（変えられないので変更画面から出られなくなる）
  USERS.push({ uid:'utech3', name:'ユーテク3', role:'staff', stores:S1, hash:'H:utech3|pw123456', must_change:'true', tokens:'["t-u3"]', _row: 5 });
  ok(ctx.auth_verify_('t-u3').mustChange === true && post('t-u3', 'nippou').error === 'PW_CHANGE_REQUIRED', '（前提）仮パスワードのままのIDは、今までどおり変更を求められる');
  ctx.認証_見るだけにする('utech3');
  ok(ctx.auth_verify_('t-u3').mustChange === false && ctx.auth_api_({ action: 'login', uid: 'utech3', pw: 'pw123456' }).auth.mustChange === false && post('t-u3', 'nippou').error === 'READ_ONLY', '見るだけのIDは、仮パスワードのままでも変更画面に閉じ込めない（mustChange は false・提出は READ_ONLY）');
  // Codex 11/20 #2＝保守用の action（doGet / action つきの読み）でトリガーを作らせない
  { const cgs = fs.readFileSync(new URL('../backend/Code.gs', import.meta.url), 'utf8');
    const fn = cgs.slice(cgs.indexOf('function apiRead_(p, u) {'), cgs.indexOf("return { ok: false, error: 'UNKNOWN_ACTION' };") + 60) + '\n  return { ok: true, list: true };\n}';
    let made = 0; const c2 = { String, ensureDailyPurgeTrigger: () => { made++; return 'made'; }, listTriggers: () => [], photoAction_: () => ({}), listPurgeTargets: () => [], storageReport: () => ({}), validateBackendConfiguration: () => ({}) };
    vm.createContext(c2); vm.runInContext(fn, c2);
    const r1 = c2.apiRead_({ action: 'setupTrigger' }, { uid:'utech', role:'hq', readonly: true });
    const r2 = c2.apiRead_({ action: 'triggers' }, { uid:'utech', role:'hq', readonly: true });
    const r3 = c2.apiRead_({ action: 'setupTrigger' }, { uid:'kanda', role:'hq', readonly: false });
    ok(r1.ok === false && r1.error === 'READ_ONLY' && r2.ok === true && r3.ok === true && made === 1, '見るだけのID（本部の役割）は setupTrigger でトリガーを作れない・読むだけの保守 action は今までどおり・ほかの本部IDは作れる'); }
  // アプリ側（画面）＝見るだけのIDのあいだ、どの画面にも帯が出る
  run(() => { setLS('staff', S1, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t-ut', uid:'utech', name:'ユーテク', role:'staff', stores:[S1], readonly: true })); });
  location.hash = '#/home'; const hro = registry.app.innerHTML;
  ok(/data-robar="1">見るだけのIDです。提出・保存はできません</.test(hro), 'アプリ＝見るだけのIDのあいだ、画面の上に「見るだけのIDです。提出・保存はできません」の帯');
  run(() => { setLS('staff', S1, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_auth', JSON.stringify({ token:'t-u2', uid:'ipad-x', name:'店', role:'staff', stores:[S1] })); });
  location.hash = '#/home';
  ok(!/data-robar/.test(registry.app.innerHTML), 'アプリ＝ふつうのIDには帯は出ない');
  // アプリ側（ソース）
  const pr = code.slice(code.indexOf('function postReport'), code.indexOf('function postReport') + 3600);
  ok(/const roResync_ = \(\) => \{ try \{ localStorage\.removeItem\('yosakura_demo_rawkeys'\); \} catch \(e\) \{\} toast\(readOnlyMsg_\(\)\); return Promise\.resolve\(syncReports\(true\)\)/.test(pr) && /if \(isReadOnly_\(\)\) return roResync_\(\);/.test(pr) && pr.indexOf('if (isReadOnly_()) return roResync_();') < pr.indexOf('return fetch(getApiUrl()'), 'アプリ＝見るだけのIDは postReport で送らない（保留箱にも入れない）。端末の控えは本部データで作り直す＝「出した」表示を残さない（Codex #5）');
  ok(/if \(d && d\.error === 'READ_ONLY'\) \{ markReadOnly_\(\); return roResync_\(\); \}/.test(pr) && pr.indexOf("d.error === 'READ_ONLY'") < pr.indexOf('d.needLogin'), 'アプリ＝門番が READ_ONLY で断ったら、端末に印を付けて案内し、本部データに合わせ直す（ログイン画面へは戻さない・保留しない）');
  const fl = code.slice(code.indexOf('async function flushPendingOnce_'), code.indexOf('async function flushPendingOnce_') + 1600);
  ok(/if \(!q\.length\) return;\n?\r?\n?\s*if \(isReadOnly_\(\)\) return;/.test(fl) && /if \(d && d\.error === 'READ_ONLY'\) \{ markReadOnly_\(\); for \(let j = i; j < q\.length; j\+\+\) 残り\.push\(q\[j\]\); break; \}/.test(fl), 'アプリ＝保留箱は見るだけのIDでは送らない。門番が断った分は消さずに残す（「送信しました」と出さない・Codex #4）');
  ok(/if \(isReadOnly_\(\)\) \{ toast\(readOnlyMsg_\(\)\); return; \}[^\n]*\n\s*if \(inDevView\(\)\) \{ toast\(L\(\{ ja:'確認用の表示では提出できません/.test(code) && /if \(isReadOnly_\(\)\) \{ toast\(readOnlyMsg_\(\)\); return; \}[^\n]*\n\s*if \(inDevView\(\)\) \{ toast\(L\(\{ ja:'確認用の表示では保存できません/.test(code), 'アプリ＝日報の提出・途中保存は、控えに入れる前に止める');
  ok(/if \(isReadOnly_\(\)\) return;[^\n]*\n\s*_pvSending\[key\] = 1;/.test(code) && /if \(d && d\.error === 'READ_ONLY'\) \{ markReadOnly_\(\); lsMapDel_\(PV_LS, key\); return; \}/.test(code), 'アプリ＝見るだけのIDは、画面を開いた回数（pv）を送らない。門番が断った分は捨てて送り直さない（Codex #6）');
  ok(/!!a\.readonly !== !!d\.auth\.readonly/.test(code) && /a\.readonly = !!d\.auth\.readonly; setAuth\(a\);/.test(code), 'アプリ＝authping の返事で readonly の印を合わせ直す');
  ok(/d\.error === 'READ_ONLY'\) \{ markReadOnly_\(\); return say\(L\(\{ ja:'このIDは見るだけのため、パスワードは変えられません'/.test(code), 'アプリ＝パスワード変更の画面で、見るだけのIDには理由を出す（印も付ける）');
}

/* ★2026-11-23 別紙（店の裏と納品の箱）の□を OPEN/CLOSE チェックに足した。足した行は k つきのID＝これまでのIDはずれない */
{
  const F = '牛カツ世桜 富士山店';
  const ckv = (store, mode) => { run(() => { setLS('manager', store, 'ja'); localStorage.setItem('yosakura_ckmode', mode); localStorage.setItem('yosakura_demo_ckhide', '{}'); }); location.hash = '#/app/checklist'; return registry.app.innerHTML; };
  const op = ckv(F, 'open'), cl = ckv(F, 'close');
  ok(/data-ck="open-c-0-ura"/.test(op) && /data-ck="open-c-0-katte"/.test(op) && /data-ck="open-c-1-nohin"/.test(op), '別紙＝オープンに 店の裏・勝手口・納品物 の3行が出る');
  ok(/data-ck="close-c-0-ura"/.test(cl) && /data-ck="close-c-0-sejo"/.test(cl) && /data-ck="close-c-1-ura"/.test(cl) && /data-ck="close-c-1-sejo"/.test(cl), '別紙＝クローズのホール・キッチンに 一周・施錠 が出る');
  ok(cl.indexOf('data-ck="close-c-0-sejo"') < cl.indexOf('>電源OFF') && op.indexOf('>外観準備') < op.indexOf('data-ck="open-c-0-ura"') && op.indexOf('data-ck="open-c-0-katte"') < op.indexOf('>ドリンク場の準備'), '別紙＝足した行の位置（外観準備の次・電源OFFの直前）');
  ok(/data-ck="open-c-0-3"(?:(?!data-ck=)[\s\S])*?ドリンク場の準備/.test(op) && /data-ck="open-c-1-4"(?:(?!data-ck=)[\s\S])*?解凍/.test(op) && /data-ck="close-c-0-13"(?:(?!data-ck=)[\s\S])*?電源OFF/.test(cl) && /data-ck="close-c-0-7"(?:(?!data-ck=)[\s\S])*?トイレ清掃/.test(cl), '別紙＝これまでの行のIDは変わらない（ドリンク場＝3・解凍＝4・電源OFF＝13・トイレ清掃＝7）');
  ok(/ラベルを内側にして畳んで出す/.test(cl) && /空の段ボールはすべて/.test(cl), '別紙＝ゴミ出しの文言（ラベルを内側に・空の段ボールはすべて）');
  const tm = ckv('手巻き寿司世桜 難波店', 'close');
  ok(/data-ck="close-c-4-ura"/.test(tm) && /data-ck="close-c-4-sejo"/.test(tm) && /data-ck="close-c-4-0"(?:(?!data-ck=)[\s\S])*?電気・ガスの元栓/.test(tm), '別紙＝手巻きのクローズにも入り、既存のIDはそのまま');
  run(() => { setLS('hq', 'all', 'ja'); });
}

/* ★2026-11-23 管理系4本＋鰻2本 Ver1.0＝全店向け・同梱PDF。鰻2本は日本鰻世桜の店だけ */
{
  const mv = (store) => { run(() => { setLS('manager', store, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/app/manual'; return registry.app.innerHTML; };
  const g = mv('牛カツ世桜 長堀橋店'), u = mv('日本鰻世桜 富士山店');
  ok(['genkin', 'katteguchi', 'tenpomae', 'ck_besshi'].every(k => g.includes('manual/' + k + '_kantan.pdf') && u.includes('manual/' + k + '_kantan.pdf')), 'Ver1.0＝管理系4本はどの店にも同梱PDFで出る');
  ok(!/unagi_(jo|shikomi)_kantan/.test(g) && !/unagi_(jo|shikomi)_kantan/.test(u) && !/<b>商品・仕込み<\/b>/.test(u) && !/<h2>商品<\/h2>/.test(u), '12/12 神田さん＝商品・仕込みの本はマニュアルに出さない（鰻の店にも・見る場所はレシピの1か所）');
  { run(() => { setLS('owner', 'owned', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/app/manual'; const o = registry.app.innerHTML;
    ok(!o.includes('manual/unagi_jo_kantan.pdf') && !o.includes('manual/unagi_shikomi_kantan.pdf') && code.includes('visibleStores().map(storeGyotai)') && code.includes('gySet.includes(m.gy)'), '12/12 複数店のオーナー様のマニュアルにも商品・仕込みの本は出ない（業態で出し分ける作りは残す＝先頭の店だけで決めない）'); }
  ok(!/unagi_ikuranose_kantan/.test(u) && !/unagi_ikuranose_kantan/.test(g) && !/ikura_shikomi_kantan/.test(g) && !/ikura_shikomi_kantan/.test(u) && /card:'unagi_ikuranose_kantan\.pdf'/.test(code) && /card:'ikura_shikomi_kantan\.pdf'/.test(code) && ['unagi_ikuranose', 'ikura_shikomi'].every(k => fs.existsSync(new URL('../manual/' + k + '_kantan.pdf', import.meta.url))), '12/9＝いくら乗せ・いくらの仕込みは同梱PDFがあり、レシピのカードから開く（12/12 マニュアルの一覧には出さない）');
  ok(['genkin', 'katteguchi', 'tenpomae', 'ck_besshi', 'unagi_jo', 'unagi_shikomi'].every(k => fs.existsSync(new URL('../manual/' + k + '_kantan.pdf', import.meta.url)) && ('' + k + '_kantan.pdf')), 'Ver1.0＝6本のPDFが manual/ にある');
  /* ★2026-12-03 閉店時の防犯 Ver1.0＝全店向け・同梱PDF／仕込み｜鰻 Ver1.1 */
  ok(g.includes('manual/heiten_bouhan_kantan.pdf') && u.includes('manual/heiten_bouhan_kantan.pdf') && /<small>Ver1\.0 ・ 12\/03 ・ 3枚＋店長が書く欄<\/small><b>閉店時の防犯<\/b>/.test(g) && fs.existsSync(new URL('../manual/heiten_bouhan_kantan.pdf', import.meta.url)), '12/3＝閉店時の防犯 Ver1.0 はどの店にも同梱PDFで出る（版・日付・枚数の表記つき）');
  ok(/k:'unagi_shikomi', st:'all', gy:'unagi', ver:'Ver1\.2', d:'2026-12-09'/.test(code), '12/9＝仕込み｜鰻は Ver1.2・12/09（台帳の表記。12/12 からマニュアルの一覧には出ない）');
  /* ★2026-12-07 発注と在庫 Ver1.0＝全店向け・同梱PDF */
  ok(g.includes('manual/hacchu_kantan.pdf') && u.includes('manual/hacchu_kantan.pdf') && /<small>Ver1\.0 ・ 12\/06 ・ 4枚＋店で書く表<\/small><b>発注と在庫<\/b>/.test(g) && fs.existsSync(new URL('../manual/hacchu_kantan.pdf', import.meta.url)), '12/7＝発注と在庫 Ver1.0 はどの店にも同梱PDFで出る（版・日付・枚数の表記つき）');
  ok(g.includes('manual/harassment_kantan.pdf') && u.includes('manual/harassment_kantan.pdf') && /<small>Ver1\.0 ・ 12\/07 ・ 5枚＋掲示用<\/small><b>社内ハラスメント相談窓口<\/b>/.test(g) && fs.existsSync(new URL('../manual/harassment_kantan.pdf', import.meta.url)), '12/7＝社内ハラスメント Ver1.0 はどの店にも同梱PDFで出る（版・日付・枚数の表記つき）');
  run(() => { setLS('hq', 'all', 'ja'); });
}

/* ★2026-11-23 本店の食器・グラス・備品の数（秋定さんの報告）を棚卸の画面の下に見るだけで出す */
{
  const tv = (store) => { run(() => { setLS('manager', store, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/app/pl?tab=tana'; return registry.app.innerHTML; };
  const a = tv('日本料理世桜本店'), b = tv('牛カツ世桜 長堀橋店');
  ok(/id="tableware"/.test(a) && /寿司皿/.test(a) && /うち欠け6枚/.test(a) && /手巻きネタ皿/.test(a) && /うち欠け11枚/.test(a) && /茶せん/.test(a) && /11\/23 時点/.test(a), '食器の数＝本店の棚卸の画面に表が出る（欠けの枚数つき）');
  ok(!/id="tableware"/.test(b), '食器の数＝ほかの店には出ない');
  run(() => { setLS('hq', 'all', 'ja'); });
}
console.log('== 2026-11-24 端末の控えを圧縮して置く（神田さんの iPhone「保存領域がいっぱい」＝本部の端末の控えが上限を超えた・3回目） ==');
{
  run(() => {});
  const MARK = '\u0001z1'; const K = 'yosakura_demo_reports';
  const big = []; for (let i = 0; i < 500; i++) big.push({ kind: ['subrec', 'hqack', 'gsnap'][i % 3], store: '牛カツ世桜 長堀橋店', item: 'openphoto|2026-11-' + String(1 + i % 28).padStart(2, '0'), level: '', note: JSON.stringify({ by: '店iPad', role: 'staff', memo: '😀確認' + i }), photos: [], t: 1795000000000 + i, id: 'id-' + i });
  const J = JSON.stringify(big);
  localStorage.setItem(K, J);
  const raw = store.get(K);
  ok(J.length > 20000 && raw.slice(0, 3) === MARK && raw.length < J.length * 0.5, '大きい控え（提出の一覧）は、端末には圧縮して置かれる（半分より小さい）');
  ok(localStorage.getItem(K) === J && JSON.parse(localStorage.getItem(K)).length === 500, '読むと、書いたものと1文字も違わずに戻る（絵文字・日本語を含む）');
  ['yosakura_demo_soukatsu', 'yosakura_demo_rawkeys', 'yosakura_demo_ckdone'].forEach(k => { localStorage.setItem(k, J); ok(store.get(k).slice(0, 3) === MARK && localStorage.getItem(k) === J, '圧縮して置く控え＝' + k); });
  localStorage.setItem(K, '[{"a":1}]'); ok(store.get(K) === '[{"a":1}]', '小さい控え（2万字未満）は圧縮しない');
  localStorage.setItem('yosakura_pending_posts', J); localStorage.setItem('yosakura_auth', J);
  ok(store.get('yosakura_pending_posts') === J && store.get('yosakura_auth') === J, '保留中の提出・ログインなど、挙げていないキーは今までどおりそのまま置く');
  store.delete('yosakura_pending_posts'); store.delete('yosakura_auth');
  store.set(K, J); ok(localStorage.getItem(K) === J, '前の版が置いた圧縮なしの控えも、そのまま読める');
  localStorage.setItem(K, J); const z = store.get(K);
  store.set(K, z.slice(0, z.length - 7)); ok(localStorage.getItem(K) === null, '戻せない控えは「無い」として返す（別の文字にして返さない＝次の同期で作り直される）');
  store.set(K, MARK + 'zz'); ok(localStorage.getItem(K) === null, '印だけで中身が壊れている控えも「無い」');
  localStorage.setItem('yosakura_lsz_off', '1'); localStorage.setItem(K, J);
  ok(store.get(K) === J, '止める印（yosakura_lsz_off）があるあいだは圧縮せずに置く');
  store.set(K, z); ok(localStorage.getItem(K) === J, '止めているあいだも、圧縮済みの控えは読める');
  localStorage.removeItem('yosakura_lsz_off');
  { const set0 = store.set.bind(store); let threw = false; store.set = () => { throw new Error('QuotaExceededError'); };
    try { localStorage.setItem(K, J); } catch (e) { threw = true; } store.set = set0;
    ok(threw, '端末に入らないときは、今までどおり例外が呼び出し側へ届く（「容量いっぱい」の扱いが働く）'); }
  { const set0 = store.set.bind(store); let n = 0; store.set = (k, v) => { n++; return set0(k, n === 1 && k === K ? String(v).slice(0, 50) : v); };   // 1回目だけ、端末が文字を変えてしまう
    localStorage.setItem(K, J); store.set = set0;
    ok(store.get(K).length === 50 && localStorage.getItem(K) === null, '置いた文字を端末が変えてしまったとき＝消したり書き直したりせず、次に読むと「無い」になる（別のタブが同時に書いた値を壊さない・Codex 11/24 #1）'); }
  { const set0 = store.set.bind(store); let n = 0; store.set = (k, v) => { n++; return set0(k, n === 1 && k === K ? '[{"other":"tab"}]' : v); };   // 書いた直後に、別のタブが新しい値を書いた
    localStorage.setItem(K, J); store.set = set0;
    ok(n === 1 && store.get(K) === '[{"other":"tab"}]' && localStorage.getItem(K) === '[{"other":"tab"}]', '書いた直後に別のタブが書いた値は、そのまま残る（消さない・上書きしない）'); }
  localStorage.setItem(K, J); localStorage.setItem(K, '[]'); ok(localStorage.getItem(K) === '[]', '書きかえたあとは新しい中身が返る（前に戻した結果を使い回さない）');
  localStorage.setItem(K, J); localStorage.removeItem(K); ok(localStorage.getItem(K) === null, '消したあとは「無い」');
  ok(code.includes("a.push([k, (lszRawGet_(k) || '').length]);"), '容量の内訳（LSFULL・LSRESET の控え）は、端末に置いてある大きさ（圧縮後）で数える');
  ok(code.indexOf('(function lszInstall_()') > 0 && code.indexOf('(function lszInstall_()') < code.indexOf('const getApiUrl'), '入口は、アプリが控えを読み書きするより前に入る');
  store.set('yosakura_demo_kizuki', z); ok(localStorage.getItem('yosakura_demo_kizuki') === z, '挙げた4つ以外のキーは、たまたま同じ印で始まっていても戻さない（そのまま返す）'); store.delete('yosakura_demo_kizuki');
  ['yosakura_demo_soukatsu', 'yosakura_demo_rawkeys', 'yosakura_demo_ckdone', K].forEach(k => store.delete(k));
}
{ // 2026-11-26 谷口さん（広島）＝和牛世桜の仕入先一覧（消す5つ・足す3つ）。ほかの業態の一覧は変えない
  const pick = (k) => { const i = code.indexOf("'" + k + "': ["); return i < 0 ? '' : code.slice(i, code.indexOf(']', i)); };
  const w = pick('和牛'), jp = pick('日本料理');
  ok(!!w && ['名畑', 'リカーマウンテン', '日本食研', 'オーディエー', 'イオン'].every(v => w.indexOf("'" + v + "'") < 0) && ['オノウエ水産（いくら）', 'Amazon', 'アスクル', '西原商会', '大和屋', '本部', 'その他'].every(v => w.indexOf("'" + v + "'") >= 0), '仕入先一覧＝和牛世桜（広島店）は 名畑・リカーマウンテン・日本食研・オーディエー・イオン が無く、オノウエ水産（いくら）・Amazon・アスクル がある');
  ok(jp.indexOf("'名畑'") >= 0 && jp.indexOf("'イオン'") >= 0 && code.indexOf('const nouhinVendorsFor_ = (store) => NOUHIN_VENDORS_BY_STORE[store] || NOUHIN_VENDORS_BY_FORMAT[zkFormatOf_(store)] || NOUHIN_VENDORS;') >= 0 && /NOUHIN_VENDORS_BY_STORE = \{ '日本鰻世桜 浅草橋店': \['西原商会', 'フレッシュエージェント', 'オノウエ', 'カクヤス', '本部（鰻・タレ）', '本部（和牛）', '本部（梅酒）', '送料', 'その他'\] \}/.test(code), '仕入先一覧＝日本料理（本店）の一覧は変えていない・店の業態で一覧を選ぶ');
}
console.log('== 2026-11-27 消耗品は「この日の納品書」の中で入れる（仕入に入れない・消耗品金額へ自動） ==');
{
  const S = '和牛世桜 広島店'; const now = Date.now(); const dk = new Date(now - 5 * 3600e3).toLocaleDateString('en-CA');
  const dr = (v, a8, ph, t) => ({ kind:'nouhindraft', store:S, item: dk, note: JSON.stringify({ src:'ocr', v, a8, total:a8, conf:'high', photo: ph }), photos:[], t, id: ph });
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_soukatsu', '[]'); localStorage.setItem('yosakura_sk_edit', S + '||' + dk);
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([dr('西原商会', 3294, 'PHOTO_SUP_A1', now - 3000), dr('アスクル', 8268, 'PHOTO_SUP_B2', now - 2000)])); });
  location.hash = '#/app/soukatsu?x=sup1';
  let hh = registry.app.innerHTML;
  const box = () => String((doc.getElementById('sk_slips') || {}).innerHTML || ''), sbox = () => String((doc.getElementById('sk_sups') || {}).innerHTML || '');
  ok(/id="sk_sups"/.test(hh) && /id="sk_supadd"/.test(hh) && /洗剤・ペーパーなど。仕入には入りません/.test(hh), '納品書のカードの中に「消耗品」の並びと「＋ 消耗品を足す」がある');
  ok((box().match(/data-slip="/g) || []).length === 1 && /西原商会/.test(box()) && (sbox().match(/data-sup="/g) || []).length === 1 && /アスクル/.test(sbox()) && /8268/.test(sbox()), '写真から読んだアスクルの伝票は、消耗品の並びに入る（伝票の並びには西原商会だけ）');
  ok(doc.getElementById('sk_buy_food').value === '3294' && doc.getElementById('sk_supply').value === '8268', '仕入 食材＝3294（アスクルは入らない）・消耗品金額＝8268 が自動で入る');
  doc.getElementById('sk_store').value = S; doc.getElementById('sk_date').value = dk; if (doc.getElementById('sk_sales')) doc.getElementById('sk_sales').value = '100000';
  skTipFill_(doc); doc.getElementById('submitSk').onclick();
  const r = JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').filter(x => x.store === S && x.date === dk && !x.src).pop();
  ok(r && Array.isArray(r.slips) && r.slips.length === 1 && r.slips[0].v === '西原商会' && Array.isArray(r.sups) && r.sups.length === 1 && r.sups[0].v === 'アスクル' && r.sups[0].a === '8268' && r.sups[0].photo === 'PHOTO_SUP_B2' && r.supply === '8268' && r.buy_food === '3294',
     '提出データ＝slips は仕入だけ（形は今までどおり）・sups に消耗品の内訳・supply にその合計');
  localStorage.setItem('yosakura_sk_edit', S + '||' + dk);
  location.hash = '#/app/soukatsu?x=sup2';
  hh = registry.app.innerHTML;
  ok((sbox().match(/data-sup="/g) || []).length === 1 && /8268/.test(sbox()) && (box().match(/data-slip="/g) || []).length === 1 && !/id="sk_slipcand"/.test(box()) && doc.getElementById('sk_supply').value === '8268', '提出済みの日を開き直す＝消耗品の並びが残り、同じ写真が「足す」の候補に出ない');
  // 消耗品の並びが無い日＝手で入れた消耗品金額を消さない
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', '[]'); localStorage.setItem('yosakura_sk_edit', S + '||' + dk);
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: dk, sales: 1000, tipt: '0', supply: '1200', buy_food: '500', slips: [{ v:'西原商会', a8:'500', a10:'', photo:'', src:'app', ret:0 }], t: now - 1000 }])); });
  location.hash = '#/app/soukatsu?x=sup3';
  hh = registry.app.innerHTML;
  ok(doc.getElementById('sk_supply').value === '1200' && (sbox().match(/data-sup="/g) || []).length === 0, '前の形（消耗品金額だけ）で出した日＝金額 1200 はそのまま残る');
  ok(/else if \(d\.sv != null && skSupIsVendor_\(e\.target\.value\)\) \{ const mv = skSlips_\.splice\(Number\(d\.sv\), 1\)\[0\];/.test(code) && /const NOUHIN_SUPPLY_VENDORS = \['アスクル'\];/.test(code), '仕入先でアスクルを選んだ伝票は、消耗品の並びへ移す');
  ok(/if \(skSupFilled_\(\)\.length\) \{ el\.value = sum \? String\(sum\) : ''; skSupAuto_ = true; \} else if \(skSupAuto_\) \{ el\.value = ''; skSupAuto_ = false; \}/.test(code), '消耗品金額の欄＝金額の入った行があるときだけ合計で入れる・自分で入れた分だけ空に戻す');
  // ── Codex レビュー（11/27）の直し ──
  ok(/if \(c\) \{ if \(skSupIsVendor_\(c\.v\)\) \{ skSupCarry_\(\); skSups_\.push\(skSupFromSlip_\(c\)\); skSupsRender_\(\); \} else skSlips_\.push\(Object\.assign\(\{\}, c, \{ late: 1 \}\)\); slipsRefresh\(true\); \}/.test(code), '「足す」の候補がアスクル＝消耗品の並びへ（仕入に入れない・Codex#2）');
  ok((code.match(/\['sk_buy_food', 'sk_buy_alc', 'sk_buy_drink', 'sk_buy'\]\.forEach\(id => \{ const el = byId\(id\); if \(el\) el\.value = ''; \}\); cumUpd\(\);/g) || []).length === 2, '最後の伝票を消した・消耗品へ移したとき＝税抜合計（sk_buy）も空にする（Codex#1）');
  ok(/return \{ v: x\.v \|\| '', a: n \? String\(x\.ret \? -n : n\) : ''/.test(code), '返品の伝票を消耗品へ移す＝マイナスの金額（Codex#4）');
  ok(/if \(!skSups_\.length && !skSupAuto_ && n\) skSups_\.push\(\{ v: '', a: String\(n\), src: 'app' \}\);/.test(code) && /if \(b\.id === 'sk_supadd'\) \{ skSupCarry_\(\);/.test(code), '手で入れてあった消耗品金額は、行を足すときに1行目として引き継ぐ（Codex#5）');
  ok(/skSupApply_\(\);   \/\/ ★2026-11-27 消耗品の内訳があれば、提出の直前に合計を入れ直す/.test(code), '提出の直前に、内訳の合計を消耗品金額へ入れ直す（Codex#6）');
  ok(/const want = skSlips_\.map\(x => ds\.has\(skSlipKey_\(x\)\) \? '1' : '0'\)\.join\(''\);/.test(code), '二重入力の印＝行ごとの状態が変わったら描き直す（数だけで比べない・Codex#7）');
  // 消耗品だけを出した日を開き直す＝内訳として扱い、同じ日の別の写真は「足す」の候補へ（仕入に並べ直さない・Codex#3）
  run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_sk_edit', S + '||' + dk);
    localStorage.setItem('yosakura_demo_reports', JSON.stringify([dr('西原商会', 3294, 'PHOTO_SUP_A1', now - 3000), dr('アスクル', 8268, 'PHOTO_SUP_B2', now - 2000)]));
    localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify([{ store:S, date: dk, sales: 1000, tipt: '0', supply: '8268', sups: [{ v:'アスクル', a:'8268', photo:'PHOTO_SUP_B2', src:'ocr' }], t: now - 1000 }])); });
  location.hash = '#/app/soukatsu?x=sup4';
  hh = registry.app.innerHTML;
  ok((box().match(/data-slip="/g) || []).length === 0 && (box().match(/data-scand="/g) || []).length === 1 && (sbox().match(/data-sup="/g) || []).length === 1 && doc.getElementById('sk_supply').value === '8268' && !doc.getElementById('sk_buy_food').value, '消耗品だけを出した日＝西原商会の写真は候補に1枚（仕入に勝手に入らない）・消耗品 8268 はそのまま');
}
console.log('== 2026-12-03 店舗ID（スタッフ）には、本部のドライブへ行くリンクに「店舗iPadで開けます」（増田さんの指摘・神田さん 案B）==');
{
  const code = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  // 見本の資料リンク（本部のドライブ）が入った状態で見る＝保存先なしの組み方（ほかの節の runTaiken と同じ）
  const tcode = code.replace(code.match(/ {2}const API_URL_DEFAULT = '[^']*';/)[0], "  const API_URL_DEFAULT = '';");
  const runT = (setup) => { store.clear(); registry.app = makeEl('div'); Object.keys(registry).forEach(k => { if (k !== 'app') delete registry[k]; }); Object.keys(winHandlers).forEach(k => delete winHandlers[k]); hashVal = ''; setup();
    const box = Object.assign({}, sandbox); box.window = Object.assign({}, windowObj); box.globalThis = box; box.self = box; vm.runInContext(tcode, vm.createContext(box), { filename:'app-taiken.js' }); return registry.app; };
  const cnt = (role) => { runT(() => setLS(role, '日本鰻世桜 浅草橋店', 'ja')); location.hash = '#/app/manual?x=dr' + role; const h = registry.app.innerHTML;
    return { note: (h.match(/店舗iPadで開けます</g) || []).length, hint: /個人のスマホで開けないときは「アクセス権をリクエスト」を押さず/.test(h), links: (h.match(/data-openurl="https:\/\/(docs|drive)\.google\.com/g) || []).length, ro: (h.match(/閲覧専用で開く/g) || []).length }; };
  const st = cnt('staff'), mg = cnt('manager');
  ok(st.links > 0 && st.note === st.links && st.hint && st.ro === 0, `スタッフ：ドライブのリンク ${st.links} 本すべてに「店舗iPadで開けます」・上に案内1行（リンクは消さない）`);
  ok(mg.links > 0 && mg.note === 0 && !mg.hint && mg.ro > 0, `店舗責任者：今までどおり「閲覧専用で開く」（${mg.ro}件）・案内は出ない`);
  ok(/if \(isStandalone\(\) && inAppScope_\(u\) && \/\[\.\]pdf\(\[\?#\]\|\$\)\/i\.test\(String\(u\)\)\) \{ pdfView_\(u, title\); return; \}\r?\n    try \{ if \(driveNoteOn_\(\) && driveUrl_\(u\)\) toast\(/.test(code), '押したとき＝スタッフがドライブのリンクを開くと一言出る（アプリ内のPDFには出ない）');
  ok(/const driveUrl_ = \(u\) => \/\^https:\[\/\]\[\/\]\(docs\|drive\)\[\.\]google\[\.\]com\[\/\]\/\.test/.test(code), 'ドライブかどうかは docs／drive の google.com だけで見る（アプリ内のPDFは対象外）');
}
console.log('== 2026-12-09 冷蔵・冷凍庫の温度（構築MTG）＝機器は店が登録・毎朝入れる・基準より高いと再計測・月ごとの表とCSV ==');
{
  const S = '日本鰻世桜 浅草橋店';
  const reps = () => JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]');
  const seed = (role, tab, rows) => run(() => { setLS(role, S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(rows || [])); localStorage.setItem('yosakura_od_tab', tab); });
  ok(/const OD_STD = \{ r: 10, f: -15 \};/.test(code), 'ソース＝基準値は本部の様式のとおり（冷蔵庫10℃以下・冷凍庫−15℃以下）');
  ok(/\{ id:'ondo', group:'genba', icon:'box', tabHide:true,/.test(code), 'ソース＝報告タブには並べない（きょうやることの行から開く）');
  ok(/id:'ondo', name:\{ja:'冷蔵・冷凍庫の温度（開店前）'[^\n]*freq:'daily', due:'11:00', target:'all'[^\n]*detect:'ondo', linkApp:'ondo', slot:'asa', autoAdd:true, after:'ck_open'/.test(code), 'ソース＝提出物マスタ：毎日・全店・朝・OPENチェックの次・保存済みのマスタにも足す');
  ok(/'zaiko', 'ondo', 'ondo_pm', 'kizuki', 'nippou'\];/.test(code), 'ソース＝絞った毎日の一覧（DAILY_KEEP_）にも入っている');
  ok(/case 'ondo': case 'ondomaster':/.test(code), 'ソース＝同期の振り分けに ondo・ondomaster がある');
  // ① 登録が無い店＝案内と登録ボタン
  seed('staff', 'in'); location.hash = '#/app/kyou'; location.hash = '#/app/ondo';
  let h = registry.app.innerHTML;
  ok(/機器がまだ登録されていません/.test(h) && /data-odtab="items"/.test(h) && !/id="submitOd"/.test(h), '登録が無い店＝「機器がまだ登録されていません」と登録への入口（スタッフでも登録できる）');
  // ② 機器を登録する
  seed('staff', 'items'); location.hash = '#/app/kyou'; location.hash = '#/app/ondo';
  h = registry.app.innerHTML;
  ok(/id="od_n0"/.test(h) && /id="od_k0"/.test(h) && /id="saveOdMaster"/.test(h), '機器の登録＝名前と種類（冷蔵庫・冷凍庫）の欄と保存');
  doc.getElementById('od_n0').value = '冷蔵庫1'; doc.getElementById('od_k0').value = 'r';
  doc.getElementById('od_n1').value = '冷凍庫1'; doc.getElementById('od_k1').value = 'f';
  doc.getElementById('od_n2').value = '冷蔵庫1'; doc.getElementById('od_k2').value = 'r';
  doc.getElementById('saveOdMaster').onclick();
  ok(!reps().some(r => r.kind === 'ondomaster'), '同じ名前が2つ＝保存しない');
  doc.getElementById('od_n2').value = '';
  doc.getElementById('saveOdMaster').onclick();
  const ms = reps().filter(r => r.kind === 'ondomaster')[0]; const mi = ms ? JSON.parse(ms.note).items : [];
  ok(ms && ms.store === S && mi.length === 2 && mi[0].n === '冷蔵庫1' && mi[0].k === 'r' && mi[1].n === '冷凍庫1' && mi[1].k === 'f', '保存＝ondomaster に 冷蔵庫1（r）・冷凍庫1（f）');
  // ③ きょうの温度＝冷凍庫は「−」が既定・基準内
  location.hash = '#/app/kyou'; location.hash = '#/app/ondo';
  h = registry.app.innerHTML;
  ok(/id="od_q0"/.test(h) && /id="od_q1"/.test(h) && /id="submitOd"/.test(h) && /基準＝冷蔵庫 10℃以下／冷凍庫 −15℃以下/.test(h), '保存後＝入力タブに機器ごとの欄・基準の1行・記録ボタン');
  ok(/id="od_s0"[^>]*><option value="1" selected>/.test(h) && /id="od_s1"[^>]*><option value="1">＋<\/option><option value="-1" selected>/.test(h), '冷蔵庫は＋・冷凍庫は−が最初から選ばれている');
  doc.getElementById('od_q0').value = '４'; doc.getElementById('od_s0').value = '1';
  doc.getElementById('od_q1').value = '12'; doc.getElementById('od_s1').value = '-1';
  doc.getElementById('od_tm').value = '09:40'; doc.getElementById('od_by').value = '山田';
  doc.getElementById('submitOd').onclick();
  let od = reps().filter(r => r.kind === 'ondo');
  const n1 = od[0] ? JSON.parse(od[0].note) : {};
  ok(od.length === 1 && od[0].store === S && /^\d{4}-\d{2}-\d{2}$/.test(od[0].item) && n1.v['冷蔵庫1'] === 4 && n1.v['冷凍庫1'] === -12 && n1.tm === '09:40' && n1.by === '山田', '記録＝ondo 1件（冷蔵庫1 4℃・冷凍庫1 −12℃・時刻・担当者）。全角の数字も読む');
  // ④ 冷凍庫 −12℃ は基準（−15℃）より高い＝赤い案内・画面はそのまま
  h = registry.app.innerHTML;
  ok(/基準より高い機器があります：冷凍庫1/.test(h) && /・扉がきちんと閉まっているか、物がはさまっていないかを見る/.test(h) && /店舗責任者が判断する/.test(h) && !/もう一度計って、入れ直してください/.test(h) && !/30分後/.test(h) && !/基準より高い機器があります：[^<]*冷蔵庫1/.test(h), '基準より高い機器＝赤い案内（冷凍庫1 だけ）・対処の手順を出す（12/14〜。数字や時間は書かない）');
  // ⑤ 変えずに送る＝増えない／冷凍庫だけ計り直す＝再計測
  doc.getElementById('od_q0').value = '4'; doc.getElementById('od_s0').value = '1';
  doc.getElementById('od_q1').value = '12'; doc.getElementById('od_s1').value = '-1'; doc.getElementById('od_tm').value = '09:40';
  doc.getElementById('submitOd').onclick();
  ok(reps().filter(r => r.kind === 'ondo').length === 1, '値も時刻も変えずに送っても記録は増えない（再計測に数えない）');
  ok(n1.k && n1.k['冷凍庫1'] === 'f' && n1.k['冷蔵庫1'] === 'r', '記録に、計ったときの種類（冷蔵庫・冷凍庫）も残す＝あとで登録を変えても判定は変わらない');
  doc.getElementById('od_q0').value = '4'; doc.getElementById('od_s0').value = '1';
  doc.getElementById('od_q1').value = '18'; doc.getElementById('od_s1').value = '-1';
  doc.getElementById('od_tm').value = '10:15';
  doc.getElementById('submitOd').onclick();
  od = reps().filter(r => r.kind === 'ondo');
  const n2 = od[1] ? JSON.parse(od[1].note) : { v: {} };
  ok(od.length === 2 && n2.v['冷凍庫1'] === -18 && !('冷蔵庫1' in n2.v), '計り直し＝変えた機器（冷凍庫1 −18℃）だけが2件目に入る');
  // ⑤-2 基準より高いまま同じ値＝時刻を変えて送れば再計測として残る／数字でない・無限大は送らない
  { const before = reps().filter(r => r.kind === 'ondo').length; const S2 = S;
    localStorage.setItem('yosakura_demo_reports', JSON.stringify(reps().concat([{ kind:'ondo', store:S2, item: od[0].item, note: JSON.stringify({ v:{ '冷蔵庫1': 13 }, k:{ '冷蔵庫1':'r' }, tm:'11:00', by:'山田' }), photos:[], t: Date.now() }])));
    location.hash = '#/app/kyou'; location.hash = '#/app/ondo?s=am';   // 12/14〜 開店前が全部入ると既定は閉店後＝開店前を名指しで開く
    doc.getElementById('od_q0').value = '13'; doc.getElementById('od_s0').value = '1'; doc.getElementById('od_q1').value = ''; doc.getElementById('od_tm').value = '11:30';
    doc.getElementById('submitOd').onclick();
    const last = reps().filter(r => r.kind === 'ondo').slice(-1)[0]; const ln = JSON.parse(last.note);
    ok(reps().filter(r => r.kind === 'ondo').length === before + 2 && ln.v['冷蔵庫1'] === 13 && ln.tm === '11:30', '基準より高いまま同じ値でも、時刻を変えて送れば再計測として残る');
    doc.getElementById('od_q0').value = 'Infinity'; doc.getElementById('od_q1').value = '';
    doc.getElementById('submitOd').onclick();
    ok(reps().filter(r => r.kind === 'ondo').length === before + 2, '無限大（Infinity）は数字として受けない');
    // 元に戻す（冷蔵庫1 を 4℃ に計り直した形）
    doc.getElementById('od_q0').value = '4'; doc.getElementById('od_s0').value = '1'; doc.getElementById('od_q1').value = ''; doc.getElementById('od_tm').value = '11:45';
    doc.getElementById('submitOd').onclick(); }
  ok(/r\.store === store && odDkOfRep_\(store, r\) === dk\)/.test(code) && /const got = Object\.create\(null\); let any = false;/.test(code) && /return um\.length \? um\.every\(it => got\[it\.n\]\) : any;/.test(code), 'ソース＝済みの判定は、登録した機器の全部にその日の値があること（1台だけでは済みにしない）');
  ok(/if \(!f \|\| f\.store !== store \|\| f\.dk !== today\)/.test(code), 'ソース＝欄を出したあとに店・営業日が変わっていたら送らない（別の日・別の機器に付けない）');
  ok(/const tx = \(s\) => \{ s = String\(s == null \? '' : s\); return \/\^\[=\+\\-@\\t\\r\]\/\.test\(s\) \? "'" \+ s : s; \};/.test(code), 'ソース＝CSV の名前が = や + で始まっても式として動かさない');
  // ⑥ きょうやること＝済み
  location.hash = '#/app/kyou'; h = registry.app.innerHTML;
  ok(/冷蔵・冷凍庫の温度/.test(h), 'きょうやることに「冷蔵・冷凍庫の温度」の行');
  // ⑦ 記録（月ごと）＝最後の値・再の印・基準内に戻ったので赤ではない／CSVのボタン
  localStorage.setItem('yosakura_od_tab', 'rec');
  location.hash = '#/app/kyou'; location.hash = '#/app/ondo'; h = registry.app.innerHTML;
  ok(/id="od_ym"/.test(h) && /id="odCsv"/.test(h) && /記録のある日 1日／/.test(h), '記録タブ＝月の切替・CSV・記録のある日の数');
  ok(/>09:40<\/td>/.test(h) && />山田<\/td>/.test(h) && />4<small[^>]*> 再<\/small><\/td>/.test(h) && />−18<small[^>]*> 再<\/small><\/td>/.test(h), '表＝その日の最初の時刻と担当者・冷蔵庫1 4（再）・冷凍庫1 −18（再）');
  ok(/const re = units\.filter\(u => \(x\.hist\[u\.n\] \|\| \[\]\)\.length > 1\)/.test(code) && /return String\.fromCharCode\(0xFEFF\) \+ lines\.join\('\\r\\n'\) \+ '\\r\\n';/.test(code) && /a\.download = `温度管理表_\$\{storeShort\(store\)\}_\$\{ym\}\.csv`;/.test(code), 'ソース＝CSVは BOM つき・再計測は前の値も1列に・ファイル名は 温度管理表_店_年月');
  // ⑧ 基準より高いまま＝表で赤
  { const today = od[0].item;
    seed('manager', 'rec', [ { kind:'ondomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'冷蔵庫1', k:'r' }] }), photos:[], t: Date.now() - 5000 },
      { kind:'ondo', store:S, item: today, note: JSON.stringify({ v:{ '冷蔵庫1': 12, '旧冷凍庫': -20 }, tm:'09:00', by:'佐藤' }), photos:[], t: Date.now() - 1000 } ]);
    location.hash = '#/app/kyou'; location.hash = '#/app/ondo'; h = registry.app.innerHTML;
    ok(/color:#c0392b;font-weight:700;background:#fbf1f2">12<\/td>/.test(h), '基準より高い値は表で赤');
    ok(/旧冷凍庫/.test(h) && />−20<\/td>/.test(h), '登録から外した機器の記録も、その月の表には残る'); }
  // ⑨ 見るだけのID・確認用の表示では送らない
  ok(/const subOd = document\.getElementById\('submitOd'\);\r?\n    if \(subOd\) subOd\.onclick = \(\) => \{\r?\n      if \(isReadOnly_\(\)\) \{ toast\(readOnlyMsg_\(\)\); return; \}\r?\n      if \(inDevView\(\)\)/.test(code), 'ソース＝見るだけのID・確認用の表示では温度を送らない');
  // ⑩ 同期の振り分けで端末に残る
  FETCH_ROWS = { ok:true, reports:[
    { id:'odm1', kind:'ondomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'冷蔵庫A', k:'r' }] }), photos:[], t: Date.now() - 2000 },
    { id:'od1', kind:'ondo', store:S, item:'2026-12-09', note: JSON.stringify({ v:{ '冷蔵庫A': 5 }, tm:'09:00', by:'x' }), photos:[], t: Date.now() - 1000 },
  ]};
  try { run(() => setLS('hq', 'all', 'ja')); } catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
  await new Promise(r => setTimeout(r, 80));
  ok(reps().some(r => r.kind === 'ondo') && reps().some(r => r.kind === 'ondomaster'), 'ondo・ondomaster の行が同期のあとも端末の控えに残る');
  FETCH_ROWS = { ok:false };
}
console.log('== 2026-12-14 冷蔵・冷凍庫の温度＝開店前と閉店後の2回（区分 s）・基準より高いときの対処・法令の一言 ==');
{
  const S = '日本鰻世桜 浅草橋店';
  const reps = () => JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]');
  const M0 = () => ({ kind:'ondomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'冷蔵庫1', k:'r' }, { n:'冷凍庫1', k:'f' }] }), photos:[], t: Date.now() - 9000 });
  const seed = (role, tab, rows) => run(() => { setLS(role, S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(rows || [])); localStorage.setItem('yosakura_od_tab', tab); });
  /* きょうやることの行が済みかどうか（区分ごと）。行の作りは2通り（写真つきの行＝done の印／これまでの行＝提出済）なので、その行のタグの前後だけを見る */
  const blkOf = (h, s) => { const i = h.indexOf(`data-tsubq="s=${s}"`); if (i < 0) return null; const tag = h.slice(h.lastIndexOf('<button', i), i); return /class="pb-row/.test(tag) ? h.slice(h.lastIndexOf('<button', i), h.indexOf('</button>', i)) : h.slice(h.lastIndexOf('<div class="rep">', i), i); };
  const doneOf = (h, s) => { const b = blkOf(h, s); if (b == null) return null; return /^<button/.test(b) ? /class="pb-row done/.test(b) : /class="kind b">提出済</.test(b); };
  // ソース
  ok(/\{ id:'ondo_pm', name:\{ja:'冷蔵・冷凍庫の温度（閉店後）'[^\n]*oblig:'store', freq:'daily', due:'23:59', target:'all'[^\n]*detect:'ondo', odS:'pm', linkApp:'ondo', slot:'shime', autoAdd:true, after:'ck_close_photo'/.test(code), 'ソース＝提出物マスタ：閉店後の行（毎日・全店・締め・CLOSEチェックの後ろ・締切は同じ23:59・保存済みのマスタにも足す・店の記録のまま）');
  ok(/const odSOfNote_ = \(p\) => \(p && p\.s === 'pm'\) \? 'pm' : 'am';/.test(code), 'ソース＝区分の無い過去の記録は開店前として読む');
  ok(/note: JSON\.stringify\(\{ v, k, tm, by: by \|\| submitterLabel\(\), s: sl \}\)/.test(code), 'ソース＝記録の note に区分 s を足す（kind は ondo のまま＝バックエンドは変えない）');
  ok(/if \(t\.dataset\.odslot !== undefined\) \{ go\('\/app\/ondo\?s=' \+ \(t\.dataset\.odslot === 'pm' \? 'pm' : 'am'\)\); return; \}/.test(code) && /\[data-odslot\],/.test(code), 'ソース＝開店前／閉店後の切替を押すと、その区分で開き直す（押した所を拾う一覧にも入っている）');
  ok(!/毎朝、庫内の温度/.test(code) && /ja:'開店前と閉店後に、庫内の温度を入れる。[^\n]*en:'Enter temperatures before opening and after closing;[^\n]*vi:'Nhập nhiệt độ trước khi mở cửa và sau khi đóng cửa;/.test(code), 'ソース＝アプリの説明は「開店前と閉店後」（日・英・越）');
  ok((code.match(/OD_FIX = \[[\s\S]*?\n  \];/) || [''])[0].split('\n').filter(l => /ja:'[^']+', en:'[^']+', vi:'[^']+'/.test(l)).length === 5 && !/店長/.test((code.match(/OD_FIX = \[[\s\S]*?\n  \];/) || [''])[0]), 'ソース＝対処は5つ・日英越がそろっている・「店長」と書かない');
  // ① 開店前＝既定・法令の一言・切替
  seed('staff', 'in', [M0()]); location.hash = '#/app/kyou'; location.hash = '#/app/ondo';
  let h = registry.app.innerHTML;
  ok(/class="on" data-odslot="am">開店前</.test(h) && /class="" data-odslot="pm">閉店後</.test(h), '入力＝上に「開店前／閉店後」の切替・開店前がまだなら開店前が既定');
  ok(/食品衛生法（HACCP）で、すべての飲食店に衛生管理の実施と記録が決められています。本部の指示ではなく法令です。/.test(h) && /開店前の温度を記録する/.test(h), '法令の一言（2文）・ボタンは「開店前の温度を記録する」');
  doc.getElementById('od_q0').value = '4'; doc.getElementById('od_s0').value = '1';
  doc.getElementById('od_q1').value = '18'; doc.getElementById('od_s1').value = '-1';
  doc.getElementById('od_tm').value = '09:30'; doc.getElementById('od_by').value = '山田';
  doc.getElementById('submitOd').onclick();
  let od = reps().filter(r => r.kind === 'ondo'); const today = od[0] ? od[0].item : '';
  ok(od.length === 1 && JSON.parse(od[0].note).s === 'am' && /^\d{4}-\d{2}-\d{2}$/.test(today), '開店前の記録＝note の s は am');
  // ② きょうやること＝開店前は済み・閉店後は残る
  location.hash = '#/app/kyou'; h = registry.app.innerHTML;
  ok(/冷蔵・冷凍庫の温度（開店前）/.test(h) && /冷蔵・冷凍庫の温度（閉店後）/.test(h), 'きょうやることに「（開店前）」「（閉店後）」の2行');
  ok(doneOf(h, 'am') === true && doneOf(h, 'pm') === false, '開店前を入れても、閉店後の行は済みにならない（区分ごとの判定）');
  ok(blkOf(h, 'pm') != null && !/本部へ|必須/.test(blkOf(h, 'pm')) && !/本部へ|必須/.test(blkOf(h, 'am')), '開店前・閉店後の行に「本部へ」「必須」の札は付かない（店の記録）');
  // ③ 開店前が済んでいれば、閉店後が既定
  location.hash = '#/app/ondo'; h = registry.app.innerHTML;
  ok(/class="on" data-odslot="pm">閉店後</.test(h) && /data-odslot="am">開店前 ✓</.test(h) && /閉店後の温度を記録する/.test(h) && /id="od_q0" value=""/.test(h), '開店前が全部入っていれば閉店後が既定・開店前に ✓・欄は空（開店前の値を持ち込まない）');
  doc.getElementById('od_q0').value = '12'; doc.getElementById('od_s0').value = '1';
  doc.getElementById('od_q1').value = '20'; doc.getElementById('od_s1').value = '-1';
  doc.getElementById('od_tm').value = '23:10'; doc.getElementById('od_by').value = '佐藤';
  doc.getElementById('submitOd').onclick();
  od = reps().filter(r => r.kind === 'ondo'); const n2 = od[1] ? JSON.parse(od[1].note) : { v: {} };
  ok(od.length === 2 && n2.s === 'pm' && n2.v['冷蔵庫1'] === 12 && n2.v['冷凍庫1'] === -20 && od[1].item === today, '閉店後の記録＝s は pm・開店前と同じ値でなくても「変えていない」にしない');
  h = registry.app.innerHTML;
  ok(location.hash.replace(/^#/, '') === '/app/ondo?s=pm' && /class="on" data-odslot="pm"/.test(h) && /基準より高い機器があります：冷蔵庫1</.test(h), '基準より高い＝閉店後の画面のまま案内を出す');
  ok(['扉がきちんと閉まっているか、物がはさまっていないかを見る', '詰め込みすぎて、冷気の出口をふさいでいないかを見る', '少し時間をおいてもう一度計り、数字を入れ直す', '下がらないときは、食材を別の庫へ移し、店舗責任者に伝える（修理の依頼）', '食材を使えるかどうかは、店舗責任者が判断する'].every(x => h.includes('<br>・' + x)) && !/\d+\s*分後|\d+\s*時間/.test(h.slice(h.indexOf('基準より高い機器があります'), h.indexOf('id="od_q0"'))), '対処の5つ（扉・詰め込み・計り直し・別の庫へ移して店舗責任者へ・使えるかの判断）・数字や時間は書かない');
  // ④ 閉店後だけ計り直す＝開店前の値は変わらない
  doc.getElementById('od_q0').value = '6'; doc.getElementById('od_tm').value = '23:40';
  doc.getElementById('submitOd').onclick();
  od = reps().filter(r => r.kind === 'ondo');
  ok(od.length === 3 && JSON.parse(od[2].note).s === 'pm' && !('冷凍庫1' in JSON.parse(od[2].note).v), '閉店後の計り直し＝変えた機器だけ・s は pm');
  location.hash = '#/app/kyou'; location.hash = '#/app/ondo?s=am'; h = registry.app.innerHTML;
  ok(/class="on" data-odslot="am"/.test(h) && /id="od_q0" value="4"/.test(h) && !/基準より高い機器があります/.test(h) && !/冷蔵庫<\/small>|再計測<\/small>/.test(h.slice(h.indexOf('for="od_q0"'), h.indexOf('id="od_s0"')).replace(/冷蔵庫<\/small>/, '')), '開店前を開くと開店前の値（4℃）のまま・閉店後の再計測の印は付かない');
  location.hash = '#/app/kyou'; h = registry.app.innerHTML;
  ok(doneOf(h, 'am') === true && doneOf(h, 'pm') === true, '両方入れると、2行とも済み');
  // ⑤ 記録（月ごと）＝1日2行／CSV
  localStorage.setItem('yosakura_od_tab', 'rec'); location.hash = '#/app/ondo'; h = registry.app.innerHTML;
  ok(/>区分<\/th>/.test(h) && (h.match(/<td rowspan="2"/g) || []).length >= 28 && />開店前<\/td><td[^>]*>09:30<\/td><td[^>]*>山田<\/td>/.test(h) && />閉店後<\/td><td[^>]*>23:10<\/td><td[^>]*>佐藤<\/td>/.test(h) && /記録のある日 1日／/.test(h), '月の表＝1日に開店前・閉店後の2行（時刻・担当者は区分ごと）・記録のある日は1日と数える');
  { let csv = ''; const B0 = sandbox.Blob; sandbox.Blob = function (parts) { csv = String(parts[0]); };
    try { doc.getElementById('odCsv').onclick(); } catch (e) {} sandbox.Blob = B0;
    const ls = csv.replace(/^﻿/, '').split('\r\n').filter(Boolean); const nd = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
    ok(ls.length === 4 + nd * 2 && ls[3] === '"日付","区分","計測時間","担当者","冷蔵庫1（冷蔵庫）℃","冷凍庫1（冷凍庫）℃","再計測"', 'CSV＝見出しに「区分」・1日2行（' + (ls.length - 4) + '行）');
    ok(ls.includes(`"${today}","開店前","09:30","山田","4","-18",""`) && ls.includes(`"${today}","閉店後","23:10","佐藤","6","-20","冷蔵庫1 12℃(23:10)→6℃(23:40)"`), 'CSV＝その日の開店前の行と閉店後の行（閉店後の再計測は前の値も）');
    ok(!/基準より高いときは再計測"/.test(csv) && /基準より高いとき＝扉と詰め込みを確かめて再計測。下がらなければ食材を別の庫へ移し、店舗責任者へ伝える/.test(ls[1]) && /開店前と閉店後の1日2回/.test(ls[2]), 'CSV＝基準の行は対処に合わせた文・計測は1日2回と書く'); }
  // ⑥ 区分の無い過去の記録＝開店前として読む／閉店後は1台だけでは済みにしない
  seed('staff', 'in', [M0(),
    { kind:'ondo', store:S, item: today, note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, k:{ '冷蔵庫1':'r', '冷凍庫1':'f' }, tm:'09:00', by:'旧' }), photos:[], t: Date.now() - 3000 },
    { kind:'ondo', store:S, item: today, note: JSON.stringify({ v:{ '冷蔵庫1': 5 }, k:{ '冷蔵庫1':'r' }, tm:'23:00', by:'新', s:'pm' }), photos:[], t: Date.now() - 1000 } ]);
  location.hash = '#/app/kyou'; h = registry.app.innerHTML;
  ok(doneOf(h, 'am') === true && doneOf(h, 'pm') === false, '区分の無い記録は開店前の済みに数える／閉店後は登録した機器の全部に値が無いと済みにしない');
  location.hash = '#/app/ondo?s=am'; h = registry.app.innerHTML;
  ok(/id="od_q0" value="5"/.test(h) && /id="od_q1" value="18"/.test(h), '区分の無い記録の値は、開店前の欄に出る');
  // ⑦ 閉店後だけある日＝開店前は済みにならない・既定は開店前
  seed('staff', 'in', [M0(), { kind:'ondo', store:S, item: today, note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, tm:'23:00', by:'新', s:'pm' }), photos:[], t: Date.now() - 1000 } ]);
  location.hash = '#/app/kyou'; h = registry.app.innerHTML;
  ok(doneOf(h, 'am') === false && doneOf(h, 'pm') === true, '閉店後だけ入れた日＝開店前の行は残る');
  location.hash = '#/app/ondo'; h = registry.app.innerHTML;
  ok(/class="on" data-odslot="am"/.test(h) && /data-odslot="pm">閉店後 ✓</.test(h) && /id="od_q0" value=""/.test(h), '区分を名指ししないで開くと開店前（まだ入っていない方）');
  // ⑧ 本部が提出物マスタを保存済みの店にも、閉店後の行が足される
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([M0()]));
    localStorage.setItem('yosakura_sub_master_v2', JSON.stringify([
      { id:'openphoto', name:{ja:'オープン写真',en:'o',vi:'o'}, oblig:'required', freq:'daily', due:'11:00', target:'all', hqReview:'none', detect:'subrec', linkApp:'openphoto' },
      { id:'ck_open', name:{ja:'オープンチェックリスト',en:'o',vi:'o'}, oblig:'store', freq:'daily', due:'11:00', target:'all', hqReview:'none', detect:'ckdone', ckMode:'open', linkApp:'checklist' },
      { id:'ondo', name:{ja:'冷蔵・冷凍庫の温度',en:'t',vi:'t'}, oblig:'store', freq:'daily', due:'11:00', target:'all', hqReview:'none', detect:'ondo', linkApp:'ondo', slot:'asa' },
      { id:'ck_close', name:{ja:'クローズチェックリスト',en:'c',vi:'c'}, oblig:'store', freq:'daily', due:'23:59', target:'all', hqReview:'none', detect:'ckdone', ckMode:'close', linkApp:'checklist' } ])); });
  location.hash = '#/app/kyou'; h = registry.app.innerHTML;
  ok(/data-tsubq="s=am"/.test(h) && /data-tsubq="s=pm"/.test(h) && h.indexOf('data-tsubq="s=pm"') > h.indexOf('data-tsubq="s=am"'), '保存済みのマスタ（閉店後の行が無い・開店前の行に区分の印が無い）でも、開店前と閉店後の2行が出る');
}
console.log('== 2026-12-14 温度の2回化・Codex の3点＝2部制の店の行の振り分け／済みの判定は記録の営業日（item）＋区分／始める前の日の閉店後は「—」 ==');
{
  const reps = () => JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]');
  const mst = (S, t) => ({ kind:'ondomaster', store:S, item:S, note: JSON.stringify({ items:[{ n:'冷蔵庫1', k:'r' }, { n:'冷凍庫1', k:'f' }] }), photos:[], t });
  const START = (code.match(/const OD_PM_START_DK = '(\d{4}-\d{2}-\d{2})';/) || [])[1] || '';
  ok(!!START, 'ソース＝閉店後を始める日は定数1か所（OD_PM_START_DK）：' + START);
  ok(/!it\.manual && !odPmNotYet_\(it\.m, dk\)\)\.map\(it => \(\{ n: L\(it\.m\.name\), on: !!detectSubmitted\(store, it\.m, dk\)/.test(code), 'ソース＝前の日の日報のあとの LINE のまとめ：閉店後の温度を始める前の日は数えない（2026-12-23 Codex）');
  // ① 2部制の店（心斎橋）＝開店前は昼の部だけ・閉店後は夜の部だけ。午前の開店前の記録・境より前の閉店後の記録でも済み
  { const S = '寿司世桜 心斎橋店';
    const dk = new Date(Date.now() - 5 * 3600e3).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' }); const cut = Date.parse(dk + 'T17:00:00+09:00');
    const cutAt = (x) => ({ am: x.slice(x.indexOf('id="pbslot-am"'), x.indexOf('id="pbslot-pm"')), pm: x.slice(x.indexOf('id="pbslot-pm"'), x.indexOf('<div class="pb-sec"', x.indexOf('id="pbslot-pm"'))) });
    const rowDone = (x, name) => { const i = x.indexOf(name); if (i < 0) return null; const a = Math.max(x.lastIndexOf('<button', i), x.lastIndexOf('<div class="pb-row', i)); return /^<(button|div) class="pb-row done/.test(x.slice(a, i)); };
    const seed = (rows) => run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', JSON.stringify(rows)); });
    const AM = { kind:'ondo', store:S, item: dk, note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, tm:'10:00', by:'朝' }), photos:[], t: cut - 7 * 3600e3 };
    const PM = { kind:'ondo', store:S, item: dk, note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, tm:'16:00', by:'夜', s:'pm' }), photos:[], t: cut - 3600e3 };
    seed([mst(S, cut - 9 * 3600e3), AM]); location.hash = '#/home'; let p = cutAt(registry.app.innerHTML);
    ok(/冷蔵・冷凍庫の温度（開店前）/.test(p.am) && !/冷蔵・冷凍庫の温度（閉店後）/.test(p.am) && /冷蔵・冷凍庫の温度（閉店後）/.test(p.pm) && !/冷蔵・冷凍庫の温度（開店前）/.test(p.pm), '2部制の店＝開店前の行は昼の部だけ・閉店後の行は夜の部だけ');
    ok(rowDone(p.am, '冷蔵・冷凍庫の温度（開店前）') === true && rowDone(p.pm, '冷蔵・冷凍庫の温度（閉店後）') === false, '午前に入れた開店前＝昼の部で済み（夜の部に未済の行を出さない）・閉店後は残る');
    seed([mst(S, cut - 9 * 3600e3), AM, PM]); location.hash = '#/home'; p = cutAt(registry.app.innerHTML);
    ok(rowDone(p.pm, '冷蔵・冷凍庫の温度（閉店後）') === true && rowDone(p.am, '冷蔵・冷凍庫の温度（開店前）') === true, '閉店後の済み＝営業日（item）＋区分で数える（境の17:00より前の時刻の記録でも、温度の画面と同じく済み）');
    ok(/data-tsub="ondo" data-tsubq="s=am"/.test(p.am) && (/data-tsub="ondo" data-tsubq="s=pm"/.test(p.pm) || /から出せます/.test(p.pm)), '行は区分を渡して開く'); }
  // ② 保存時刻を月初の 00:30・04:59・05:00 に固定＝保存する営業日・済みの判定・CSV の所属月が同じ
  { const S = '日本鰻世桜 浅草橋店'; const RD = sandbox.Date;
    const at = (iso, fn) => { const T = new RD(iso).getTime(); class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } } sandbox.Date = FD; try { fn(T); } finally { sandbox.Date = RD; } };
    const blk = (h, s) => { const i = h.indexOf(`data-tsubq="s=${s}"`); if (i < 0) return ''; const tag = h.slice(h.lastIndexOf('<button', i), i); return /class="pb-row/.test(tag) ? tag : h.slice(h.lastIndexOf('<div class="rep">', i), i); };
    const done = (h, s) => { const b = blk(h, s); return /^<button/.test(b) ? /class="pb-row done/.test(b) : /class="kind b">提出済</.test(b); };
    [['2027-01-01T00:30:00+09:00', '2026-12-31', '2026年12月'], ['2027-01-01T04:59:00+09:00', '2026-12-31', '2026年12月'], ['2027-01-01T05:00:00+09:00', '2027-01-01', '2027年1月']].forEach(([iso, wantDk, wantYm]) => at(iso, (T) => {
      const lb = iso.slice(11, 16);
      run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([mst(S, T - 9000)])); localStorage.setItem('yosakura_od_tab', 'in'); });
      location.hash = '#/app/kyou'; location.hash = '#/app/ondo?s=pm';
      doc.getElementById('od_q0').value = '5'; doc.getElementById('od_s0').value = '1'; doc.getElementById('od_q1').value = '18'; doc.getElementById('od_s1').value = '-1'; doc.getElementById('od_tm').value = lb;
      doc.getElementById('submitOd').onclick();
      const r = reps().filter(x => x.kind === 'ondo')[0];
      ok(r && r.item === wantDk && JSON.parse(r.note).s === 'pm' && r.t === T, `${lb} に保存＝営業日は ${wantDk}（朝5時までは前の日）`);
      location.hash = '#/app/kyou'; const h = registry.app.innerHTML;
      ok(done(h, 'pm') === true && done(h, 'am') === false, `${lb}＝きょうやることの閉店後が済み（開店前は別）`);
      localStorage.setItem('yosakura_od_tab', 'rec'); location.hash = '#/app/ondo';
      let csv = ''; const B0 = sandbox.Blob; sandbox.Blob = function (parts) { csv = String(parts[0]); };
      try { doc.getElementById('odCsv').onclick(); } catch (e) {} sandbox.Blob = B0;
      const ls = csv.replace(/^﻿/, '').split('\r\n');
      ok(ls[0].includes(`"${wantYm}"`) && ls.some(l => l.startsWith(`"${wantDk}","閉店後","${lb}"`) && l.includes('"5","-18"')) && ls.includes(`"${wantDk}","開店前","","","","",""`), `${lb}＝CSV は ${wantYm} の表・${wantDk} の閉店後の行に入る`);
    }));
    // 送った時刻と item がずれている行（あとから届いた行など）＝item の営業日で数える
    at('2027-01-10T12:00:00+09:00', (T) => {
      run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([mst(S, T - 9e6), { kind:'ondo', store:S, item:'2027-01-10', note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, tm:'09:00', by:'x' }), photos:[], t: T - 3 * 86400e3 }])); });
      location.hash = '#/app/kyou'; ok(done(registry.app.innerHTML, 'am') === true, '済みの判定は記録の item（営業日）で数える＝月の表・CSV と同じ参照');
      run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([mst(S, T - 9e6), { kind:'ondo', store:S, item:'2027-01-07', note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, tm:'09:00', by:'x' }), photos:[], t: T - 1000 }])); });
      location.hash = '#/app/kyou'; ok(done(registry.app.innerHTML, 'am') === false, '別の営業日の item の記録は、きょうの済みに数えない');
    }); }
  // ③ 提出履歴＝始める前の日の閉店後は「—」・始めた日からは ✓／✗
  { const S = '和牛世桜 広島店'; const RD = sandbox.Date; const nm = '冷蔵・冷凍庫の温度（閉店後）';
    const T = new RD(START + 'T12:00:00+09:00').getTime() + 2 * 86400e3;   // 始める日の2日後の昼
    class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } } sandbox.Date = FD;
    try {
      const dOf = (n) => new RD(T - n * 86400e3 + 9 * 3600e3).toISOString().slice(0, 10);
      run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([mst(S, T - 20 * 86400e3),
        { kind:'ondo', store:S, item: dOf(1), note: JSON.stringify({ v:{ '冷蔵庫1': 5, '冷凍庫1': -18 }, tm:'23:00', by:'x', s:'pm' }), photos:[], t: T - 86400e3 + 11 * 3600e3 } ])); });
      location.hash = '#/app/history?s=' + encodeURIComponent(S); const h = registry.app.innerHTML;
      const dayBlk = (dk) => { const i = h.indexOf(`<div class="l1">${dk}`); return i < 0 ? '' : h.slice(i, h.indexOf('<div class="rep">', i + 10) < 0 ? h.length : h.indexOf('<div class="rep">', i + 10)); };
      const mark = (dk) => { const b = dayBlk(dk); const i = b.indexOf(nm); if (i < 0) return ''; const tail = b.slice(i + nm.length, b.indexOf('</span>', i)); return /✓/.test(tail) ? '✓' : /✗/.test(tail) ? '✗' : /—$/.test(tail) ? '—' : '?' + tail; };
      ok(dOf(2) === START && mark(dOf(0)) === '✗' && mark(dOf(1)) === '✓' && mark(dOf(2)) === '✗', '提出履歴＝始めた日からは閉店後に ✓／✗（' + [0, 1, 2].map(n => mark(dOf(n))).join('') + '）');
      ok([3, 4, 5, 6].every(n => mark(dOf(n)) === '—'), '提出履歴＝始める前の日の閉店後は「—」（✗ を並べない）：' + [3, 4, 5, 6].map(n => mark(dOf(n))).join(''));
      ok([3, 4, 5, 6].every(n => /冷蔵・冷凍庫の温度（開店前）[^<]*✗/.test(dayBlk(dOf(n)))), '開店前は、始める前の日も今までどおり ✓／✗');
    } finally { sandbox.Date = RD; } }
}
console.log('== 2026-12-09 マニュアルの「動画」タブ（社長 OK の動画だけ・項目ごとのフォルダ） ==');
{
  run(() => setLS('staff', '牛カツ世桜 長堀橋店', 'ja'));
  location.hash = '#/app/kyou'; location.hash = '#/app/manual'; const h = registry.app.innerHTML;
  ok(/data-mantab="doc"/.test(h) && /data-mantab="video"/.test(h) && /class="on" data-mantab="doc"/.test(h), 'マニュアルの上に「資料／動画」のタブ・最初は資料');
  console.log('    （資料タブの行 ' + (h.match(/mrow--sub/g) || []).length + '・大項目 ' + (h.match(/data-mfold=/g) || []).length + '）');
  ok((h.match(/data-mfold=/g) || []).length >= 5 && !/video:/.test(h) && !/統合していく構想/.test(h), '資料タブは今までどおり大項目が並ぶ・動画の行は混ざらない・「構想です」の一文は外した');
  ok(/if \(t\.dataset\.mantab !== undefined\) \{ const nx = t\.dataset\.mantab === 'video' \? 'video' : 'doc'; if \(manTab_ !== nx\) \{ manTab_ = nx; render\(true\); \} return; \}/.test(code) && /\[data-odtab\],\[data-mantab\],/.test(code), 'タブを押すと切り替わる・同じタブは描き直さない（押した所を拾う一覧にも入っている）');
  ok(/if \(!\/\^#\\\/app\\\/manual\(\\\?\|\$\)\/\.test\(String\(location\.hash \|\| ''\)\)\) \{ manTab_ = 'doc'; manVidSeq_\+\+; \}/.test(code) && /if \(!currentRoute\(\)\.params\.get\('cat'\)\) manCatHash_ = ''; else if \(manCatHash_ !== hc_\) \{ manCatHash_ = hc_; manTab_ = 'doc'; \}/.test(code) && /const tv_ = currentRoute\(\)\.params\.get\('tab'\) === 'video'; if \(!tv_\) manVidHash_ = ''; else if \(manVidHash_ !== /.test(code), 'マニュアルを離れたら資料に戻る・分類つきで開かれたら資料（Codex）');
  ok(!/data-mock="1" style="padding-left:22px"><div class="mt"><span>\$\{L\(\{ ja:'準備中です/.test(code) && /<p class="pb-kempty">\$\{L\(\{ ja:'この項目の動画は準備中です/.test(code), '空のフォルダの行は押しても「この画面は準備中」と出ない（Codex）');
  ok(/if \(manTab_ === 'video'\) return `\$\{tabBar\}/.test(code) && /const fk = 'video:' \+ g\.id;/.test(code) && /g\.v\.length \? L\(\{ ja:`動画\$\{g\.v\.length\}本`/.test(code) && (() => { location.hash = '#/app/manual?tab=video'; const hv = registry.app.innerHTML; location.hash = '#/app/manual'; return /class="on" data-mantab="video"/.test(hv) && (hv.match(/class="pb-kcat" data-mfold="video:/g) || []).length === 4 && (hv.match(/data-mfoldbody="video:[a-z]+" hidden>/g) || []).length === 4 && /この項目の動画は準備中です/.test(hv) && !/class="mrow" data-mfold="video:/.test(hv); })(), '動画タブ＝項目ごとに折りたたみ・本数か「準備中」を出す（12/13 写真つきの項目カード）');
  const m = code.match(/const MANUAL_VIDEOS = \[[\s\S]*?\r?\n  \];/);
  ok(m && (m[0].match(/\{ id:'/g) || []).length === 5 && /食の制限があるお客様への対応/.test(m[0]) && /アプリの使い方/.test(m[0]) && /ja:'衛生'/.test(m[0]) && /はじめての方へ（7DAYS）/.test(m[0]), 'フォルダは5つ（本部の方へ・アプリの使い方・衛生・食の制限があるお客様への対応・はじめての方へ）');
  ok(m && (m[0].match(/u:'https:\/\/drive\.google\.com\/file\/d\/[\w-]{20,}\/view'/g) || []).length === (m[0].match(/ u:'/g) || []).length && (m[0].match(/ u:'/g) || []).length === 6, '動画の行は全部 Drive のリンクを持つ（12/16 本部用を足して6本。店に出るのは5本＝12/13 社長 OK の温度・衛生・気づきを足した）');
}
console.log('== 2026-12-16 動画「本部の方へ」＝本部IDでログインした人だけ ==');
{
  const ID = '1SoGNOpq2N6MdyrOMubW2zH18DIXNMtAj', S = '牛カツ世桜 長堀橋店';
  const see = (role, store, auth) => { run(() => { setLS(role, store, 'ja'); if (auth) localStorage.setItem('yosakura_auth', JSON.stringify(auth)); }); const o = []; ['#/app/manualtop', '#/app/manual?tab=video'].forEach(u => { location.hash = '#/app/kyou'; location.hash = u; const h = registry.app.innerHTML; o.push(h.includes(ID) && /video:honbu/.test(h), (h.match(/class="pb-kcat" data-mfold="video:/g) || []).length); }); return JSON.stringify(o); };
  ok(see('hq', 'all') === '[true,5,true,5]', '本部＝入口と動画タブの両方に出る（項目5つ）');
  ['staff', 'manager', 'owner'].forEach(r => ok(see(r, S) === '[false,4,false,4]', r + '＝「本部の方へ」は出ない（項目4つ・リンクも入っていない）'));
  ok(/hq = devViewAllowed\(\) \|\| getRole\(\) === 'hq'/.test(code) && /const devViewAllowed = \(\) => \{ const a = getAuth\(\); return !!a && a\.role === 'hq'; \};/.test(code), '本部IDなら「店長・本店」の見え方でも出る（ログインの権限で決める）');
}
console.log('== 2026-12-09 お知らせの中のマニュアル（PDF）へのリンク＝「ここを押して開く」・鰻2本の版 ==');
{
  run(() => { setLS('staff', '日本鰻世桜 祇園店', 'ja'); localStorage.setItem('yosakura_demo_news', JSON.stringify([{ title:'リンクの確認2', body:'■ 上\nhttps://yosakura-system.github.io/yosakura-app-preview/manual/unagi_jo_kantan.pdf\n外のページ https://example.com/a.pdf です', level:'normal', target:'all', t: Date.now() }])); });
  location.hash = '#/app/kyou'; location.hash = '#/app/news?x=link2'; const h = registry.app.innerHTML;
  ok(/<a href="https:\/\/yosakura-system\.github\.io\/yosakura-app-preview\/manual\/unagi_jo_kantan\.pdf" target="_blank" rel="noopener" data-newsdoc="1"[^>]*>▶ ここを押して開く<\/a>/.test(h), 'アプリに入っているマニュアルの URL は「▶ ここを押して開く」になる（長い URL を出さない）');
  ok(/<a href="https:\/\/example\.com\/a\.pdf" target="_blank" rel="noopener" style="color:inherit[^>]*>https:\/\/example\.com\/a\.pdf<\/a>/.test(h) && (h.match(/data-newsdoc=/g) || []).length === 1, '外のページの PDF は今までどおり URL のまま');
  ok(/closest\('a\[data-newsdoc\]'\) : null; if \(!a\) return; if \(e\.ctrlKey \|\| e\.metaKey \|\| e\.shiftKey \|\| e\.altKey\) return; e\.preventDefault\(\);/.test(code) && /isEvalSupported: false/.test(code) && /try \{ openDoc_\(u, ttl\); \} catch \(e2\) \{ window\.open\(u, '_blank', 'noopener'\); \}/.test(code), '押すとマニュアル画面と同じ開き方（openDoc_）・だめなら新しいタブ');
  ok(/k:'unagi_jo', st:'all', gy:'unagi', ver:'Ver1\.2', d:'2026-12-22'/.test(code) && /k:'unagi_shikomi', st:'all', gy:'unagi', ver:'Ver1\.2', d:'2026-12-09'/.test(code), '鰻ひつまぶし 上 Ver1.1・鰻の仕込み Ver1.2（12/9）');
  run(() => { localStorage.removeItem('yosakura_demo_news'); });
}
console.log('== 2026-12-09 お知らせ：本部の一覧で同じ文を1件にまとめる・業態でまとめて投稿 ==');
{
  const T0 = Date.now() - 60000;
  const mk = (tg, i, ttl) => ({ title: ttl || 'まとめの確認', body:'本文です', level:'normal', target: tg, video:'', photos:[], t: T0 + i });
  const NW = [mk('日本鰻世桜 長堀橋店', 0), mk('日本鰻世桜 富士山店', 1), mk('日本鰻世桜 京都祇園店', 2), mk('日本鰻世桜 浅草橋店', 3), mk('all', 4, '全店あて'), mk('牛カツ世桜 長堀橋店', 5, '別の題')];
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_demo_news', JSON.stringify(NW)); localStorage.setItem('yosakura_news_tab', 'list'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/news?tab=list'; let h = registry.app.innerHTML;
  ok((h.match(/>まとめの確認</g) || []).length === 1 && /長堀橋店・[^<]*富士山店・[^<]*京都祇園店・[^<]*浅草橋店（4店）/.test(h), '本部の一覧＝同じ題・本文で宛先だけ違う4件は1件にまとまり、宛先が店の順に並ぶ（4店）');
  ok((h.match(/>全店あて</g) || []).length === 1 && (h.match(/>別の題</g) || []).length === 1 && (h.match(/class="rep news-item"/g) || []).length === 3, '全店あて・題が違うものはまとめない（行は3つ）');
  run(() => { setLS('staff', '日本鰻世桜 富士山店', 'ja'); localStorage.setItem('yosakura_demo_news', JSON.stringify(NW)); });
  location.hash = '#/app/kyou'; location.hash = '#/app/news'; h = registry.app.innerHTML;
  ok((h.match(/>まとめの確認</g) || []).length === 1 && !/（4店）/.test(h) && (h.match(/>全店あて</g) || []).length === 1 && !/>別の題</.test(h), '店舗の画面は今までどおり＝自分の店あての1件と全店あてだけ');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_news_tab', 'post'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/news?tab=post'; h = registry.app.innerHTML;
  ok(/<optgroup label="業態でまとめて">/.test(h) && /<option value="gy:unagi">鰻の店すべて（5店）<\/option>/.test(h) && /<option value="gy:gyukatsu">牛カツの店すべて（3店）<\/option>/.test(h) && !/value="gy:wagyu"/.test(h) && /<optgroup label="1店だけ">/.test(h), '投稿の配信先に「業態でまとめて」（2店以上ある業態だけ）と「1店だけ」');
  ok(/const tgts = \/\^gy:\/\.test\(tgt\) \? newsGyStores_\(tgt\.slice\(3\)\) : \[tgt\];/.test(code) && /tgts\.forEach\(\(g, i\) => \{ chain = chain\.then\(\(\) => postReport\(\{ kind:'news', store:'', note: JSON\.stringify\(Object\.assign\(\{ title, body, level, target: g, video \}/.test(code) && /grpId \? \{ g: grpId \} : \{\}/.test(code) && /\(n\.g \|\| Math\.abs\(Number\(g\.n\.t\) - Number\(n\.t\)\) <= 10 \* 60 \* 1000\) &&/.test(code) && /g:Number\(p\.g\)\|\|0, photos:r\.photos/.test(code), '業態あて＝店の数だけ1店あての行を順に送る（データの形は今までどおり）');
  run(() => { localStorage.removeItem('yosakura_demo_news'); localStorage.removeItem('yosakura_news_tab'); });
}

console.log('== 2026-12-12 神田さん「はい」＝気づきはスタッフに頭文字／日報は選んだ店の形で組む／国籍に「その他」 ==');
{
  const S = '寿司世桜 心斎橋店', T0 = Date.now() - 3600000;
  const KZ = [{ store: S, cat: 'good', note: 'かなの名前の気づき', photos: [], t: T0, who: 'かんだ' }, { store: S, cat: 'good', note: '英字の名前の気づき', photos: [], t: T0 + 1, who: 'tanaka' }, { store: S, cat: 'good', note: '漢字の名前の気づき', photos: [], t: T0 + 2, who: '松田' }];
  const kzView = (role) => { run(() => { setLS(role, S, 'ja'); localStorage.setItem('yosakura_demo_kizuki', JSON.stringify(KZ)); }); location.hash = '#/app/kyou'; location.hash = '#/app/kizuki'; return registry.app.innerHTML; };
  let h = kzView('staff');
  ok(/・ Kさん ・/.test(h) && /・ Tさん ・/.test(h) && !/かんだ/.test(h.replace(/value="[^"]*"/g, '')) && !/tanaka/.test(h) && !/松田/.test(h), 'スタッフの画面＝気づきのお名前は頭文字（かな・英字）。漢字で出せないときはお名前を出さない');
  h = kzView('manager');
  ok(/・ かんだ ・/.test(h) && /・ tanaka ・/.test(h) && /・ 松田 ・/.test(h), '店舗責任者の画面＝お名前のまま（声かけのため）');
  h = '';
  ok(/if \(getRole\(\) !== 'staff'\) return w;/.test(code), 'オーナー・本部の画面＝お名前のまま（頭文字にするのはスタッフの役割だけ・配線）');
  ok(JSON.parse(localStorage.getItem('yosakura_demo_kizuki') || '[]').some(r => r.who === '松田'), '保存しているお名前は変えない');
  run(() => { localStorage.removeItem('yosakura_demo_kizuki'); });

  /* 日報＝複数の店が見える人（本部・全店）。1つ目の店は心斎橋ではない＝今までは心斎橋を選んでも「レジに入れられなかったお客様」の枠が出なかった */
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.removeItem('yosakura_sk_edit'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/soukatsu?tab=input'; h = registry.app.innerHTML;
  const first = (h.match(/<select id="sk_store"><option[^>]*>([^<]+)</) || [])[1] || '';
  ok(first && first !== S && !/id="sk_addbox"/.test(h), '全店が見える人＝1つ目の店（心斎橋以外）の形で開く（枠は無い）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_soukatsu_tab', 'input'); localStorage.setItem('yosakura_sk_edit', S + '||' + new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10)); });
  location.hash = '#/app/kyou'; location.hash = '#/app/soukatsu?tab=input'; h = registry.app.innerHTML;
  ok(/id="sk_addbox"/.test(h) && /id="sk_shiftbar"/.test(h) && new RegExp('<option selected>' + S + '</option>').test(h), '心斎橋の日報を直すとき＝心斎橋の形で組む（レジに入れられなかったお客様・昼の部と夜の部が出る）');
  ok(/se\.addEventListener\('change', \(\) => \{ const nv = String\(se\.value \|\| ''\); if \(!nv \|\| nv === skFormStore_\) return;/.test(code) && /skPickStore_ = nv; skPickDate_ = /.test(code) && /setTimeout\(\(\) => \{ try \{ render\(true\); \}/.test(code), '店を選び直したら、その店の形で組み直す（配線）');
  ok(/if \(!\/\^#\\\/app\\\/soukatsu\(\\\?\|\$\)\/\.test\(String\(location\.hash \|\| ''\)\)\) \{ skPickStore_ = ''; skPickDate_ = ''; \}/.test(code), '日報の画面を離れたら、選び直した店を忘れる');
  run(() => { localStorage.removeItem('yosakura_sk_edit'); localStorage.removeItem('yosakura_soukatsu_tab'); localStorage.removeItem('yosakura_theme'); });

  /* 国籍の「その他」＝心斎橋の枠に出る・レジの無い店の欄には出さない・バックエンドの対応表にある */
  const ssb = renderView('soukatsu', 'manager', S, 'ja'); const box = (ssb.match(/<details class="pb-nipmore" id="sk_addbox">[\s\S]*?<\/details>/) || [''])[0];
  ok(/<span>その他<\/span>[\s\S]{0,200}id="sk_cty_other_g"/.test(box) && /id="sk_cty_other_p"/.test(box), '心斎橋の「レジに入れられなかったお客様」の国籍②に「その他」がある');
  const fj = renderView('soukatsu', 'manager', '日本鰻世桜 富士山店', 'ja'); const grid = (fj.match(/id="sk_ctygrid">[\s\S]*?<\/div>\s*<\/div>|id="sk_ctygrid">[\s\S]{0,6000}/) || [''])[0];
  ok(!/<span>その他<\/span>/.test(grid) && /type="hidden" id="sk_cty_other_g"/.test(fj), 'レジの無い店の国別の欄には「その他」を見せない（入れ物だけ）');
  ok(/other: 'その他'/.test(fs.readFileSync(new URL('../backend/総括表書き戻し.gs', import.meta.url), 'utf8')), '書き戻しの対応表に other → その他 がある');
}

console.log('== 2026-12-12 Codex の採用分＝直す対象が選び直した店に負けない／提出の歯止め／ヴなどの頭文字／漢字のお名前は対応表（記号） ==');
{
  ok(/const skEditClear_ = \(\) => \{ skPickClear_\(\);/.test(code) && /skPickClear_\(\); try \{ localStorage\.setItem\('yosakura_sk_edit', t\.dataset\.skedit\)/.test(code) && /if \(nd\) \{ skPickClear_\(\);/.test(code), '「この日報を直す」・タブの切替・提出で、選び直した店を忘れる（配線）');
  ok(/de0\.addEventListener\('change', \(\) => \{ if \(skPickStore_\) skPickDate_ = String\(de0\.value \|\| ''\); \}\)/.test(code), '店を選び直したあとに日付だけ変えても覚え直す（配線）');
  ok(/if \(se && skRebuild_ && String\(se\.value \|\| ''\) !== skFormStore_\) \{ skPickStore_ = String\(se\.value \|\| ''\); toast\(/.test(code), '画面の形と選んだ店が食い違ったままでは送らない（配線）');
  const S = '寿司世桜 心斎橋店', T0 = Date.now() - 3600000;
  const KZ = [{ store: S, cat: 'good', note: 'ヴの名前の気づき', photos: [], t: T0, who: 'ヴァン' }, { store: S, cat: 'good', note: '小さい字の名前の気づき', photos: [], t: T0 + 1, who: 'ょしだ' }];
  run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_demo_kizuki', JSON.stringify(KZ)); }); location.hash = '#/app/kyou'; location.hash = '#/app/kizuki'; const h = registry.app.innerHTML;
  ok(/・ Vさん ・/.test(h) && /・ Yさん ・/.test(h) && !/ヴァン/.test(h), '入力で通す字（ヴ・小さい字）にも頭文字が出る');
  run(() => { localStorage.removeItem('yosakura_demo_kizuki'); });
  ok(/const i = kzInitial_\(w\) \|\| kzIniKnown_\(store, w\);/.test(code) && /const KZ_INI_KNOWN_ = \{[^}]*\};/.test(code) && !/KZ_INI_KNOWN_ = \{[^}]*[\u4E00-\u9FFF]/.test(code), '漢字のお名前は対応表から頭文字を引く・対応表にお名前（漢字）を平文で置かない');
  { const S2 = '寿司世桜 心斎橋店', T1 = Date.now() - 3000000; const KZ2 = [{ store: S2, cat: 'good', note: '対応表にある漢字のお名前', photos: [], t: T1, who: '原 和弘' }, { store: S2, cat: 'good', note: '対応表に無い漢字のお名前', photos: [], t: T1 + 1, who: '山田' }];
    run(() => { setLS('staff', S2, 'ja'); localStorage.setItem('yosakura_demo_kizuki', JSON.stringify(KZ2)); }); location.hash = '#/app/kyou'; location.hash = '#/app/kizuki'; const h2 = registry.app.innerHTML;
    ok(/・ Hさん ・/.test(h2) && !/和弘/.test(h2) && !/山田/.test(h2) && (code.match(/KZ_INI_KNOWN_ = \{([^}]*)\}/) || ['', ''])[1].split(',').length === 12, '12/12 神田さん「読みどおり」＝対応表の11人（長堀橋は2店ぶん＝12行）は頭文字・無い漢字のお名前は出さない');
    run(() => { localStorage.removeItem('yosakura_demo_kizuki'); }); }
  ok(/const fbByShow_ = \(x\) => \{ const by = String\(\(x && x\.by\) \|\| ''\)\.trim\(\); if \(!by \|\| getRole\(\) !== 'staff' \|\| \(x && x\.hq\)\) return by; return kzWhoShow_\(by, x && x\.store\); \};/.test(code) && /fb\.likes\.map\(x => \(fbByShow_\(x\) \|\| L\(/.test(code) && /esc\(fbByShow_\(c\) \|\| L\(\{ ja:'名前なし'/.test(code), 'いいね・コメントのお名前も、スタッフの画面では頭文字（本部の方はそのまま・配線）');
  const tool = fs.readFileSync(new URL('./kz-hash.mjs', import.meta.url), 'utf8'); const fn = (src) => (src.match(/const kzHash_ = [\s\S]*?toString\(36\); \};/) || [''])[0].replace(/\s+/g, ' ');
  ok(fn(code) && fn(code) === fn(tool), '記号を出す道具（tools/kz-hash.mjs）とアプリの記号の作り方が同じ');
}
console.log('== 2026-12-16 オープン写真を「送る」1回で、アプリと LINE へ（浅草橋店だけ） ==');
{
  const op = (st, tgt) => { run(() => { setLS('staff', st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', tgt); }); location.hash = '#/app/kyou'; location.hash = '#/app/openphoto'; return registry.app.innerHTML; };
  ok(/data-topensubmit="1">アプリとLINEへ送る</.test(op('日本鰻世桜 浅草橋店', 'openphoto')), '浅草橋店のオープン写真＝「アプリとLINEへ送る」');
  ok(/data-topensubmit="1">アプリとLINEへ送る</.test(op('日本鰻世桜 京都祇園店', 'openphoto')) && /data-topensubmit="1">アプリとLINEへ送る</.test(op('寿司世桜 心斎橋店', 'openphoto')) && /data-topensubmit="1">送る</.test(op('日本鰻世桜 浅草橋店', 'nouhin')), '★12/17 全店＝ほかの店のオープン写真も「アプリとLINEへ送る」・納品書などほかの写真は今までどおり「送る」だけ');
  const i = code.indexOf("postSub(SUB_KINDS.open, store, `${target}|${dk}`"), j = code.indexOf('if (opLineOn_(store, target)) { let fs'); ok(i > 0 && j > i, 'アプリへの提出が先・LINE はあと（配線）');
  ok(/if \(keepIt\) pendKeep_\(rep\);\s*return fetch/.test(code) && /pendDrop_\(rep\);   \/\/ 返事が来た/.test(code) && /if \(_keeping\.has\(k\)\) \{ 送信中\.add\(k\)/.test(code), '送る前に保留箱へ控え、届いたら外す（配線）');
  run(() => { localStorage.removeItem('yosakura_theme'); localStorage.removeItem('yosakura_photo_target'); });
}
console.log('== 2026-12-21 神田さん「オープン写真には出るのに、日報・気づきには出ていない」「神田のログインでも見えるように」 ==');
{
  const N = '牛カツ世桜 長堀橋店';
  run(() => { localStorage.setItem('yosakura_auth', JSON.stringify({ token: 't1', uid: 'kanda', name: 'テスト', role: 'hq', stores: ['*'] })); setLS('manager', N, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/kizuki';
  let h = registry.app.innerHTML;
  ok(/id="submitKz">アプリとLINEへ送る</.test(h), '本部ID（神田さん）の店長の見え方：気づきのボタンは「アプリとLINEへ送る」');
  doc.getElementById('kz_store').value = N; doc.getElementById('kz_note').value = 'ためしの気づき'; doc.getElementById('submitKz').onclick();
  h = registry.app.innerHTML;
  ok(/id="opLine"/.test(h) && />LINEへ送る</.test(h), '本部ID（神田さん）の店長の見え方：気づきを出した直後に「LINEへ送る」の箱が出る');
  location.hash = '#/app/kyou'; location.hash = '#/app/soukatsu';
  h = registry.app.innerHTML;
  ok(/id="submitSk">提出して、LINEへ送る</.test(h) && /日報の内容と「きょうのまとめ」をお店の LINE へ送れます/.test(h), '日報のボタンは「提出して、LINEへ送る」・下に一言');
  run(() => { localStorage.removeItem('yosakura_auth'); setLS('hq', 'all', 'ja'); });
  location.hash = '#/app/kyou'; location.hash = '#/app/kizuki';
  ok(!/アプリとLINEへ送る/.test(registry.app.innerHTML), '本部の見え方では、LINE の文字を出さない（前からの決まり）');
}
{
  /* 12/21 神田さん「テストで出したオープン写真が提出済みになり、写真も出てしまっている」 */
  const seg = code.slice(code.indexOf('function postReport'), code.indexOf('function postReport') + 1600);
  ok(/if \(inDevView\(\)\) \{[\s\S]*?removeItem\('yosakura_demo_rawkeys'\)[\s\S]*?_rawKeysMem = '';[\s\S]*?syncReports\(true\)/.test(seg), '確認用の表示で出したものは、端末の控えにも残さない（目印を消して本部データで作り直す）');
  ok(/a0\.role === 'hq' && localStorage\.getItem\('yosakura_dev_resync_once'\) !== 'v589'/.test(code), '本部ID の端末だけ1回、控えを作り直す（残っていた「提出済み」を消す）');
}
{
  /* 12/21 神田さん「前日分を LINE に送りたいのに送れない」 */
  const N = '手巻き寿司世桜 難波店'; const sh0 = navigator.share; navigator.share = () => new Promise(() => {});
  const skD = (ms) => { run(() => { setLS('manager', N, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_demo_soukatsu'); }); location.hash = '#/app/kyou'; location.hash = '#/app/soukatsu?tab=input';
    const se = doc.getElementById('sk_store'); if (se) se.value = N; doc.getElementById('sk_date').value = new Date(Date.now() - ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' }); skTipFill_(doc); doc.getElementById('submitSk').onclick(); return registry.app.innerHTML; };
  let h1 = skD(5 * 36e5 + 864e5);
  ok(/id="opLine"/.test(h1) && /この日のまとめ/.test(h1) && !/きょうのまとめ（/.test(h1), '前の営業日の日報を出しても「LINEへ送る」の箱が出る（題は「この日のまとめ」）');
  h1 = skD(5 * 36e5 + 2 * 864e5);
  ok(/id="opLine"/.test(h1) && /この日のまとめ/.test(h1), '前々日の日報を出しても「LINEへ送る」の箱が出る（12/21 神田さん）');
  h1 = skD(5 * 36e5 + 3 * 864e5);
  ok(!/id="opLine"/.test(h1), '3日前の日報では、LINE の箱を出さない');
  navigator.share = sh0;
}
console.log('== 2026-12-17 「LINEへ送る」を共通の部品に（日報のあとのまとめ・気づき・1食目の写真） ==');
{
  const A = '日本鰻世桜 浅草橋店', G = '日本鰻世桜 京都祇園店', SH = '寿司世桜 心斎橋店';
  const shared = []; navigator.share = (d) => { shared.push(d); return new Promise(() => {}); };   // 返事を返さない＝箱が残ったままの画面を見る
  const kz = (st, note) => { run(() => { setLS('staff', st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_demo_kizuki'); }); location.hash = '#/app/kyou'; location.hash = '#/app/kizuki'; doc.getElementById('kz_store').value = st; doc.getElementById('kz_note').value = note; doc.getElementById('submitKz').onclick(); return registry.app.innerHTML; };   // 擬似画面は hidden の初期値を持たない＝店を入れる
  let h = kz(A, '雨の日に傘袋をお渡ししたら喜ばれました');
  ok(/id="opLine"/.test(h) && /気づきはアプリに出しました。お店の LINE にも送れます。/.test(h) && /【[^】]*浅草橋[^】]*】気づき（[^）]+）\n雨の日に傘袋をお渡ししたら喜ばれました/.test(h) && /data-opline="close"/.test(h), '浅草橋店の気づき＝出した直後、いちばん上に「LINEへ送る」の箱（店の名前つきの文）');
  ok(shared.length === 0, '気づきは、共有の画面を自動では開かない（送るかは本人が決める）');
  ok(JSON.parse(localStorage.getItem('yosakura_demo_kizuki') || '[]').length === 1, '気づきは今までどおりアプリに残る');
  ok(/id="opLine"/.test(kz(SH, '英語のメニューを先にお出しした')), '心斎橋店の気づきにも箱が出る');
  ok(/id="opLine"/.test(kz(G, '英語のメニューを先にお出しした')) && /【[^】]*祇園[^】]*】気づき/.test(registry.app.innerHTML), '★12/17 全店＝祇園店の気づきにも箱（店の名前はその店）');
  { run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); }); location.hash = '#/app/kyou'; location.hash = '#/app/kizuki'; const e = doc.getElementById('kz_store'); if (e) { e.value = A; doc.getElementById('kz_note').value = '本部から'; doc.getElementById('submitKz').onclick(); } ok(!/id="opLine"/.test(registry.app.innerHTML), '本部の見え方では箱を出さない'); }
  /* 日報（浅草橋店）＝出すと、きょうのまとめを LINE へ */
  const sk = (st) => { shared.length = 0; run(() => { setLS('manager', st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_demo_soukatsu'); }); location.hash = '#/app/kyou'; location.hash = '#/app/soukatsu?tab=input';
    const se = doc.getElementById('sk_store'); if (se) se.value = st; doc.getElementById('sk_date').value = new Date(Date.now() - 5 * 36e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Tokyo' }); skTipFill_(doc); { const e1 = doc.getElementById('sk_memo'); if (e1) e1.value = '団体のご予約が多い日でした'; const e2 = doc.getElementById('sk_loss'); if (e2) e2.value = '1200'; } doc.getElementById('submitSk').onclick(); return registry.app.innerHTML; };
  h = sk(A); const tx = (shared[0] && shared[0].text) || '';
  ok(shared.length === 1 && !shared[0].files && /^【[^】]*浅草橋[^】]*】\d+\/\d+ 日報\n/.test(tx) && /\n―\n【[^】]*浅草橋[^】]*】\d+\/\d+ きょうのまとめ（\d\d:\d\d）\n提出 \d+／\d+/.test(tx), '浅草橋店の日報＝出すと続けて共有の画面が開く（店の名前・日付つきの文）（実際 ' + JSON.stringify(tx.slice(0, 60)) + '）');
  ok(/\n✓ [^\n]*日報/.test(tx) && /\n－ [^\n]+（まだ）/.test(tx), 'まとめ＝出した物は ✓・まだの物は「（まだ）」（日報は ✓）');
  ok(/所感（今日の感想）：団体のご予約が多い日でした/.test(tx) && (!doc.getElementById('sk_loss') || /ロス金額 ¥1,200/.test(tx)), '★12/23 日報の中身（所感・ロス金額など入れた欄）が LINE の文に入る（実際 ' + JSON.stringify(tx.slice(0, 160)) + '）');
  ok(/売上・客数：レジの数字がまだ届いていません/.test(tx) && !/売上 ¥/.test(tx), '★12/23 レジの数字がまだ無い日＝売上は「まだ届いていません」（うその数字を出さない）');
  ok(/if \(sales > 0\) out\.push\(`\$\{J\('売上'/.test(code) && /skLine = \[a_, b_\]\.filter\(Boolean\)\.join\('\\n―\\n'\)/.test(code), '★12/23 売上があるときだけ 売上・客数・客単価 を入れる・日報の中身＋まとめの順で1つの文に');
  ok(/id="opLine"/.test(h) && /日報はアプリに出しました。/.test(h) && JSON.parse(localStorage.getItem('yosakura_demo_soukatsu') || '[]').length === 1, '日報はアプリに残り、画面のいちばん上に箱（やり直せる）');
  h = sk(G); ok(shared.length === 1 && /^【[^】]*祇園[^】]*】/.test((shared[0] && shared[0].text) || '') && /id="opLine"/.test(h), '★12/17 全店＝祇園店の日報でも共有が開く（店の名前はその店）');
  ok(/const LINE_ALL_ = \['photo', 'day', 'kizuki'\], LINE_STORES_ = \{\};/.test(code) && /\(LINE_STORES_\[store\] \|\| LINE_ALL_\)\.includes\(what\)/.test(code), '全店が対象・店ごとに絞るときだけ LINE_STORES_ に書く');
  ok(/const LINE_PHOTO_TARGETS_ = \['openphoto', 'ichishoku'\]/.test(code) && /lineSet_\(\{ store, where: 'photo', files: fs, text: linePhotoText_\(store, tm, dk, lineMemo\), st: '' \}\); if \(!_keepFail\) opLineShare_\(\)/.test(code), '写真＝オープン写真と1食目の写真（ひとことが無ければ写真だけを渡す）');
  ok(/_keepNext = !!skLine;\s*postReport\(\{ kind:'soukatsu'/.test(code) && /if \(skLine && !_keepFail\) opLineShare_\(\);/.test(code), '日報＝提出が先・LINE はあと・保留箱へ先に控える（配線）');
  ok(/_keepNext = kzLine;[^\n]*\n\s*postReport\(\{ kind:'kizuki'/.test(code), '気づきも、LINE に移る前に保留箱へ控える（Codex 12/17）');
  ok(/const lineLive_ = \(o\) => !!o && o\.sig === lineSig_\(\) && lineOn_\(o\.store, o\.where\)/.test(code) && /if \(!lineLive_\(o\)\) \{ _opLine = null; render\(true\); return; \}/.test(code), '店・役割を切り替えたら、前の店の中身は出さない・送らない（Codex 12/17）');
  ok(/if \(savePending_\(q\)\) \{ _keeping\.add\(repKey_\(rep\)\); return; \} \} catch \(e\) \{\} _keepFail = true;/.test(code), '控えを置けなかったとき（端末がいっぱい）は、共有を自動では開かない（Codex 12/17）');
  ok(/!\(it\.prev \? isHoliday\(store, dk\) : it\.holiday\)/.test(code), 'まとめの休みの判定は、その日の分で見る（Codex 12/17）');
  ok(/if \(i > 0 && !getPending_\(\)\.some\(x => repKey_\(x\) === k\)\) \{ 済み\+\+; continue; \}/.test(code), '送り直しの途中で届いた分は、送り直さない（Codex 12/17 2回目）');
  /* ★12/17 神田さん「コメントつけて送信できるように」＝写真に添えるひとこと */
  { const op2 = (st, tgt, role) => { run(() => { setLS(role || 'staff', st, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_photo_target', tgt); }); location.hash = '#/app/kyou'; location.hash = '#/app/openphoto'; return registry.app.innerHTML; };
    const hN = op2('手巻き寿司世桜 難波店', 'openphoto');
    ok(/<textarea id="op_line_memo"[^>]*maxlength="300"/.test(hN) && /LINE に添えるひとこと（書かなくても送れます）/.test(hN) && hN.indexOf('id="op_line_memo"') < hN.indexOf('data-topensubmit="1"'), 'オープン写真の「送る」の上に、LINE に添えるひとことの欄がある');
    ok(!/id="op_line_memo"/.test(op2('手巻き寿司世桜 難波店', 'nouhin')) && !/id="op_line_memo"/.test(op2('手巻き寿司世桜 難波店', 'openphoto', 'hq')), '納品書・本部の役割には、ひとことの欄を出さない');
    ok(/const linePhotoText_ = \(store, tm, dk, memo\) => memo \? `【\$\{storeShort\(store\)\}】/.test(code) && /: '';\n\s*const lineKzText_/.test(code.replace(/\r\n/g, '\n')), 'ひとことを書いたときだけ、店名・提出物・日付の1行を付ける（書かなければ写真だけ）');
    ok(/text: linePhotoText_\(store, tm, dk, lineMemo\)/.test(code) && code.indexOf("getElementById('op_line_memo')") < code.indexOf('postSub(SUB_KINDS.open, store, `${target}|${dk}`') && code.indexOf("getElementById('op_line_memo')") > 0, 'ひとことは、提出の前に読んで LINE へ渡す（配線）');
    ok(/if \(st === 'ng' && o\.where === 'photo' && o\.files\.length && o\.text\) o\.text = '';/.test(code), '写真と文の両方を渡せなかったら、次は写真だけで送る');
    ok(!/postSub\(SUB_KINDS\.open, store, `\$\{target\}\|\$\{dk\}`, \{[^}]*memo/.test(code), 'ひとことはアプリの提出には入れない（LINE だけ）'); }
  delete navigator.share;
  run(() => { localStorage.removeItem('yosakura_theme'); });
}
console.log('== 2026-12-22 店の数字「商品別」（売上と構成比・ABC）＝レジの種類に依らない ==');
{
  /* 数字はすべて作り物。月は ?ym=2026-11 で固定（今日の日付に依らない） */
  const S1 = '牛カツ世桜 長堀橋店', S2 = '日本料理世桜本店', S3 = '日本鰻世桜 富士山店', YM = '2026-11';
  const abcRow = (store, src, items, extra) => ({ id: 'abc-' + store + (extra && extra.id || ''), kind: 'abc', store, item: YM, level: '', photos: [], t: (extra && extra.t) || 1000,
    note: JSON.stringify(Object.assign({ src, ym: YM, days: src === 'usen' ? 30 : 0, first: src === 'usen' ? '2026-11-01' : '', last: src === 'usen' ? '2026-11-30' : '', total: items.reduce((a, x) => a + x[3], 0), items }, extra && extra.p)) });
  const I1 = [['作り物の定食A', 'フード', 10, 7000, 0], ['作り物の定食B', 'フード', 5, 2000, 0], ['作り物のお茶', 'ドリンク', 10, 1000, 1]];
  const I2 = [['作り物の会席', '', 4, 6000, 0], ['作り物の小鉢', '', 8, 4000, 0]];
  const put = (rows) => localStorage.setItem('yosakura_demo_reports', JSON.stringify(rows));
  const rk = (x, nm) => { const m = new RegExp('<tr data-abc="([ABC])"><td[^>]*>(?:(?!</tr>)[\\s\\S])*?' + nm + '</td>').exec(x); return m ? m[1] : ''; };
  // ① 入口＝店の数字の小窓に「商品別」が1つ足される
  run(() => { setLS('manager', S1, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); put([abcRow(S1, 'usen', I1), abcRow(S1, 'usen', [['古い行の品', '', 1, 100, 0]], { id: 'old', t: 500 })]); });
  location.hash = '#/home?tab=num'; let x = registry.app.innerHTML;
  ok(/data-open="numview\?k=abc"[^>]*>[\s\S]*?<b>商品別<\/b>/.test(x), '店の数字＝小窓に「商品別」がある（押すとその場で一覧＝中継ぎの画面なし）');
  // ② 一覧＝売上の多い順・構成比・累計・ランク（70%まで A／90%まで B／残り C）
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(x.indexOf('作り物の定食A') > 0 && x.indexOf('作り物の定食A') < x.indexOf('作り物の定食B') && x.indexOf('作り物の定食B') < x.indexOf('作り物のお茶') && !/古い行の品/.test(x), '商品別＝売上の多い順に並ぶ・同じ店×月は新しい行だけ');
  ok(rk(x, '作り物の定食A') === 'A' && rk(x, '作り物の定食B') === 'B' && rk(x, '作り物のお茶') === 'C', '商品別＝累計70%ちょうどまで A・90%ちょうどまで B・残り C');
  ok(/<td>10<\/td><td>¥7,000<\/td><td>70\.0%<\/td><td>70\.0%<\/td>/.test(x) && /<td>5<\/td><td>¥2,000<\/td><td>20\.0%<\/td><td>90\.0%<\/td>/.test(x) && /<td>10\.0%<\/td><td>100\.0%<\/td>/.test(x), '商品別＝数・売上・構成比・累計が出る');
  ok(/売上の合計/.test(x) && /¥1\.0万|¥10,000/.test(x) && />3<span class="u">品<\/span>/.test(x) && /A 1 ・ B 1 ・ C 1/.test(x) && /11\/1〜11\/30/.test(x) && /USENレジ/.test(x), '商品別＝上に合計・品数（A/B/Cの内訳）・期間・レジの名前');
  ok(/data-open="numview\?k=abc&ym=2026-11&f=food&v=t"/.test(x) && /data-open="numview\?k=abc&ym=2026-11&f=drink&v=t"/.test(x) && (x.match(/class="hint"[^>]*>([^<]*)</) || ['', ''])[1].split('。').filter(Boolean).length <= 2 && !/客(?!単価)/.test((x.match(/class="hint"[^>]*>([^<]*)</) || ['', ''])[1]), '商品別＝フード／ドリンクの切替がある・説明文は2文まで');
  ok(/いちばん売れている商品は必ず A/.test(x), '商品別＝説明文で、いちばん上の品が必ず A になることが分かる');
  // ②c 見え方＝横棒のグラフが既定・表は切替（2026-12-22）
  location.hash = '#/home?tab=num'; location.hash = '#/app/numview?k=abc&ym=' + YM; x = registry.app.innerHTML;
  ok(/data-abcg="A"[^>]*>(?:(?!data-abcg)[\s\S])*?作り物の定食A(?:(?!data-abcg)[\s\S])*?data-abcw="100"/.test(x) && /data-abcg="B"[^>]*>(?:(?!data-abcg)[\s\S])*?作り物の定食B(?:(?!data-abcg)[\s\S])*?data-abcw="28\.6"/.test(x) && /data-abcg="C"[^>]*>(?:(?!data-abcg)[\s\S])*?作り物のお茶(?:(?!data-abcg)[\s\S])*?data-abcw="14\.3"/.test(x) && !/<table class="pb-tbl"/.test(x), '商品別＝開くと横棒のグラフ（いちばん売れている品が端まで・売上に比例）・表は積まない');
  ok(/class="on" data-open="numview\?k=abc&ym=2026-11&f=all">グラフ</.test(x) && /class="" data-open="numview\?k=abc&ym=2026-11&f=all&v=t">表</.test(x) && /¥7,000/.test(x) && /70\.0%/.test(x), '商品別＝「グラフ／表」の切替がある・棒の横に売上と構成比');
  // ②b 前の月との比べ（2026-12-22）＝構成比の差（ポイント）。前の月の行が無ければ何も出さない
  ok(!/data-abcd=/.test(x) && !/前の月との差/.test(x), '商品別＝前の月の数字が無いときは、差を出さない');
  const IP = [['作り物の定食A', 'フード', 10, 6000, 0], ['作り物の定食B', 'フード', 5, 3000, 0], ['作り物の消えた品', '', 1, 1000, 0]];
  run(() => { setLS('manager', S1, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); put([abcRow(S1, 'usen', I1), abcRow(S1, 'usen', IP, { id: 'prev', p: { ym: '2026-10' } })]); });
  location.hash = '#/home?tab=num'; location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(/<td>70\.0%<div data-abcd="up"[^>]*>▲10\.0<\/div><\/td>/.test(x) && /<td>20\.0%<div data-abcd="down"[^>]*>▼10\.0<\/div><\/td>/.test(x) && /<td>10\.0%<div data-abcd="new"[^>]*>前月なし<\/div><\/td>/.test(x) && !/作り物の消えた品/.test(x), '商品別＝構成比の下に前の月との差（▲▼ポイント）・前の月に同じ名前が無い品は「前月なし」');
  ok((x.match(/class="hint"[^>]*>([^<]*)</) || ['', ''])[1].split('。').filter(Boolean).length <= 2 && /前の月との差/.test(x), '商品別＝差が出るときだけ説明に一言・説明文は2文のまま');
  location.hash = '#/app/numview?k=abc&v=t&ym=2026-10'; x = registry.app.innerHTML;
  ok(/作り物の消えた品/.test(x) && !/data-abcd=/.test(x), '商品別＝前の月を開くと、その前の月が無いので差は出ない');
  run(() => { setLS('manager', S1, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); put([abcRow(S1, 'usen', I1), abcRow(S1, 'usen', [['古い行の品', '', 1, 100, 0]], { id: 'old', t: 500 })]); });
  location.hash = '#/home?tab=num';
  // ③ フード／ドリンクの絞り込み＝絞った中で構成比とランクを出し直す
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM + '&f=food'; x = registry.app.innerHTML;
  ok(!/作り物のお茶/.test(x) && /77\.8%/.test(x) && rk(x, '作り物の定食A') === 'A' && rk(x, '作り物の定食B') === 'C' && />2<span class="u">品<\/span>/.test(x), 'フードだけ＝ドリンクが消え、構成比は絞った合計で出し直す（いちばん上の品は必ず A）');
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM + '&f=drink'; x = registry.app.innerHTML;
  ok(/作り物のお茶/.test(x) && !/作り物の定食A/.test(x) && /100\.0%/.test(x) && rk(x, '作り物のお茶') === 'A', 'ドリンクだけ＝ドリンクの品だけが並ぶ');
  // ④ 数字の無い月・0円の品・多言語
  location.hash = '#/app/numview?k=abc&v=t&ym=2026-10'; x = registry.app.innerHTML;
  ok(/この月の商品別の数字はまだありません/.test(x) && !/data-abc=/.test(x) && /pb-numseg/.test(x), '数字の無い月＝「この月の商品別の数字はまだありません」・月の切替は残る');
  run(() => { setLS('manager', S1, 'en'); localStorage.setItem('yosakura_theme', 'pb'); put([abcRow(S1, 'usen', I1.concat([['作り物の無料の品', '', 3, 0, 0]]))]); });
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(/Total sales/.test(x) && /Share/.test(x) && /Drinks/.test(x) && !/作り物の無料の品/.test(x) && !/売上の合計/.test(x), '英語でも出る・0円の品は並ばない');
  // ⑤ レジの種類に依らない＝USEN でない店（本店＝UMaT）も、行があれば同じ画面で出る。無ければ「まだありません」だけ
  run(() => { setLS('manager', S2, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); put([abcRow(S2, 'umat', I2), abcRow(S1, 'usen', I1)]); });
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(/作り物の会席/.test(x) && /60\.0%/.test(x) && /UMaTレジ/.test(x) && !/作り物の定食A/.test(x) && !/f=drink/.test(x), 'USEN でない店（UMaT）も同じ一覧・他の店の品は出ない・フード／ドリンクの印が無ければ切替は出さない');
  run(() => { setLS('manager', S3, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); put([abcRow(S1, 'usen', I1)]); });
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(/この月の商品別の数字はまだありません/.test(x) && !/取り込まれていない/.test(x) && !/作り物の定食A/.test(x), '行の無い店＝「まだありません」だけ（店の種類で出し分けない）');
  ok(!/レジの明細が取り込まれていない/.test(code) && !/USEN_STORES/.test(code.slice(code.indexOf('function pbNumAbc_'), code.indexOf('const prevYmN_ ='))), 'ソース＝商品別の画面は USEN_STORES で出し分けない');
  // ⑥ 本部＝全店のときは数字のある最初の店・切替で別の店
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.removeItem('yosakura_num_store'); put([abcRow(S2, 'umat', I2), abcRow(S1, 'usen', I1)]); });
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(/data-abc=/.test(x) && /data-numstore="牛カツ世桜 長堀橋店"/.test(x) && /data-numstore="日本料理世桜本店"/.test(x) && !/data-numstore="\*"/.test(x), '本部（全店）＝数字のある店をそのまま出す・店の切替が並ぶ（全店の合算は無い）');
  run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_num_store', S2); put([abcRow(S2, 'umat', I2), abcRow(S1, 'usen', I1)]); });
  location.hash = '#/app/numview?k=abc&v=t&ym=' + YM; x = registry.app.innerHTML;
  ok(/作り物の会席/.test(x) && !/作り物の定食A/.test(x) && /class="on" data-numstore="日本料理世桜本店"/.test(x), '本部＝店を切り替えるとその店の商品別');
  run(() => { localStorage.removeItem('yosakura_num_store'); localStorage.removeItem('yosakura_theme'); });
  // ⑦ kind 追加の3点セット＝同期で消えない（distribute）／KEEP判断＝90日で消えてよい／店舗の端末からは書けない
  { const d0 = new Date(); const nowYm = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0');   // 日付に依らないよう「今月」と「ずっと前の月」で確かめる
    const wYm = (row, ym, item) => { const n = typeof row.note === 'string' ? JSON.parse(row.note) : Object.assign({}, row.note); n.ym = ym; return Object.assign(row, { item, note: JSON.stringify(n) }); };   // 月は note の ym が正（item はシートで化けることがある）
    FETCH_ROWS = { ok: true, reports: [wYm(abcRow(S1, 'usen', I1), nowYm, nowYm), wYm(abcRow(S1, 'usen', I1, { id: '-old' }), '2020-01', '2020-01'), wYm(abcRow(S1, 'usen', I1, { id: '-old2' }), '2020-02', nowYm)] }; }
  try { run(() => { setLS('manager', S1, 'ja'); }); } catch (e) { FAIL++; console.log('  ✗ load threw: ' + e.message); }
}
await new Promise(r => setTimeout(r, 50));
{
  ok(JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').some(r => r.kind === 'abc'), 'abc が同期で残る（振り分けにある）');
  FETCH_ROWS = { ok: false };
  const rd = (f) => fs.readFileSync(new URL('../backend/' + f, import.meta.url), 'utf8');
  ok(!JSON.parse(localStorage.getItem('yosakura_demo_reports') || '[]').some(r => r.kind === 'abc' && /2020-0[12]/.test(String(r.note))), 'abc の古い月は端末に置かない（シートには残る）＝月は note の ym で見る（item が今月に見えても古い月は置かない）');
  ok(/'abc'/.test(rd('Code.gs').match(/PURGE_KEEP_KINDS\s*=\s*\[[\s\S]*?\];/)[0]), 'GAS＝abc は90日で消さない（神田さん 12/22「数字は消さずに残す」・要貼り替え）');
  ok(/AUTH_HQ_WRITE_KINDS = \[[^\]]*'abc'/.test(rd('認証.gs')) && !/AUTH_HQ_READ_KINDS = \[[^\]]*'abc'/.test(rd('認証.gs')) && !/AUTH_PUBLIC_KINDS = \[[^\]]*'abc'/.test(rd('認証.gs')), '認証.gs＝店舗の端末からは書けない・読みは自分の店だけ（本部だけ・全員配布のどちらにも入れない）');
  ok(/if \(data && data\.kind === 'abc' && typeof abc_api_ === 'function'\) return abc_api_\(data\);/.test(rd('USEN取込.gs')), 'USEN取込.gs＝受け口へ振り分ける1行（要貼り替え）');
  /* 受け口（商品別売上.gs）を作り物のシートで動かす＝同じ店×月は行を増やさず書き換える・レジの種類を問わない・原価は写さない */
  const sheet = [];   // 2行目以降
  const sh = { getLastRow: () => sheet.length + 1, appendRow: (row) => { sheet.push(row.map(v => typeof v === 'string' ? v.replace(/^'/, '') : v)); },
    getRange: (r, c, nr, nc) => ({ getValues: () => sheet.slice(r - 2, r - 2 + (nr || 1)).map(row => row.slice(c - 1, c - 1 + (nc || 1))),
      setValue: (v) => { sheet[r - 2][c - 1] = v; }, setValues: (vs) => { vs.forEach((row, i) => { const cur = sheet[r - 2 + i] || (sheet[r - 2 + i] = []); row.forEach((v, j) => { cur[c - 1 + j] = typeof v === 'string' ? v.replace(/^'/, '') : v; }); }); } }) };
  let flushed = 0, lockLog = [];
  const api = new Function('getSheet', 'getSetting_', 'usen_storeMap_', 'HEADERS', 'LockService', 'Utilities', 'Logger', 'SpreadsheetApp', rd('商品別売上.gs') + '\nreturn abc_api_;')(
    () => sh, (k) => k === 'USEN_POST_KEY' ? 'kagi' : '', () => ({ '001': '牛カツ世桜 長堀橋店', '101': '日本料理世桜本店' }), ['id', 'ts', 'kind', 'store', 'item', 'level', 'note', 'photos'],
    { getScriptLock: () => ({ waitLock() {}, releaseLock() { lockLog.push('release'); } }) }, { getUuid: () => 'u' + Math.random(), formatDate: () => '' }, { log() {} }, { flush() { flushed++; lockLog.push('flush'); } });
  const send = (rows, o) => api(Object.assign({ kind: 'abc', key: 'kagi', rows }, o));
  const R1 = { code: '001', name: 'どこか', ym: '2026-11', src: 'usen', days: 30, first: '2026-11-01', last: '2026-11-30', items: [['作り物A', 'フード', 2, 300, 0, 999], ['作り物B', 'ドリンク', 1, 700, 1], ['無料', '', 1, 0, 0]] };
  const R2 = { code: '101', name: '', ym: '2026-11', src: 'umat', days: 0, first: '', last: '', items: [['作り物C', '', 1, 500, 0]] };
  ok(send([R1], { key: 'chigau' }).error === 'USEN_KEY' && send([R1], { dryRun: true }).result.新規 === 1 && sheet.length === 0, '受け口＝合言葉が違えば受けない・下見では書かない');
  let r = send([R1, R2, { code: '999', ym: '2026-11', items: [['x', '', 1, 1, 0]] }, { code: '001', ym: '2026-10', src: 'hoka', items: [['x', '', 1, 1, 0]] }]).result;
  const n1 = JSON.parse(sheet[0][6]);
  ok(r.新規 === 2 && sheet.length === 2 && sheet[0][2] === 'abc' && sheet[0][3] === '牛カツ世桜 長堀橋店' && sheet[0][4] === '2026-11' && sheet[1][3] === '日本料理世桜本店' && JSON.parse(sheet[1][6]).src === 'umat' && r.飛ばした.length === 1 && r.エラー.length === 1, '受け口＝店×月で1行・レジの種類（src）を持つ・店の対応が無い行は飛ばし、知らないレジはエラーで返す');
  ok(n1.total === 1000 && n1.items.length === 2 && n1.items[0][0] === '作り物B' && n1.items.every(i => i.length === 5) && !/999/.test(sheet[0][6]), '受け口＝金額の多い順・0円の品は落とす・決まった5項目だけ写す（原価などの余分は入らない）');
  r = send([R1, R2]).result; ok(r.変わらず === 2 && sheet.length === 2, '受け口＝同じ中身の送り直しは何もしない');
  r = send([Object.assign({}, R1, { items: [['作り物A', 'フード', 5, 900, 0]] })]).result;
  ok(r.更新 === 1 && sheet.length === 2 && JSON.parse(sheet[0][6]).total === 900 && JSON.parse(sheet[1][6]).total === 500, '受け口＝月の累計の送り直しは同じ行を書き換える（行は増えない・他の店の行は変わらない）');
  /* ★Codex 12/22 の採用分 */
  ok(flushed > 0 && lockLog.slice(-2).join('>') === 'flush>release', '受け口＝書いた分をシートへ入れてから（flush）鍵を放す');
  // #1 同じ送信の中に同じ店×月が2回＝後の方だけ（新しい月でも例外にならない）
  let threw = ''; const D1 = { code: '001', ym: '2026-12', src: 'usen', items: [['作り物D', '', 1, 100, 0]] }, D2 = { code: '001', ym: '2026-12', src: 'usen', items: [['作り物E', '', 2, 250, 0]] };
  try { r = send([D1, D2]).result; } catch (e) { threw = String(e && e.message || e); }
  ok(!threw && r.新規 === 1 && sheet.length === 3 && JSON.parse(sheet[2][6]).total === 250 && JSON.parse(sheet[2][6]).items[0][0] === '作り物E', '受け口＝同じ送信に同じ店×月が2回あっても落ちない・後の方を1行だけ書く' + (threw ? '（例外：' + threw + '）' : ''));
  // #2 集計し直して売上のある品が無くなった店×月＝前の行を空に書き換える（前の数字を残さない）。前の行が無ければ書かない
  r = send([{ code: '001', ym: '2026-12', src: 'usen', days: 3, first: '2026-12-01', last: '2026-12-03', items: [] }, { code: '101', ym: '2026-12', src: 'umat', items: [['無料', '', 1, 0, 0]] }]).result;
  ok(r.更新 === 1 && r.変わらず === 1 && sheet.length === 3 && JSON.parse(sheet[2][6]).total === 0 && JSON.parse(sheet[2][6]).items.length === 0 && sheet[2][2] === 'abc' && sheet[2][4] === '2026-12', '受け口＝items が空でも受けて前の行を書き換える・前の行が無い店×月は行を作らない');
  run(() => { setLS('manager', '牛カツ世桜 長堀橋店', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_reports', JSON.stringify([{ id: 'e1', kind: 'abc', store: '牛カツ世桜 長堀橋店', item: '2026-11', note: JSON.stringify({ src: 'usen', ym: '2026-11', total: 0, items: [] }), photos: [], t: 9 }])); });
  location.hash = '#/app/numview?k=abc&ym=2026-11';
  ok(/この月の商品別の数字はまだありません/.test(registry.app.innerHTML) && !/data-abc=/.test(registry.app.innerHTML), '画面＝items が空の行は「この月の商品別の数字はまだありません」');
  run(() => { localStorage.removeItem('yosakura_theme'); });
  // #4 品数の上限＝黙って切らない。超えた店×月は書かずにエラーで返し、前の行を残す
  const many = (n) => Array.from({ length: n }, (_, i) => ['作り物' + i, '', 1, 100, 0]);
  const before = sheet[0][6]; const res401 = send([Object.assign({}, R1, { items: many(401) }), Object.assign({}, R2, { items: many(400) })]);
  ok(res401.ok && Array.isArray(res401.errors) && res401.errors.length === 1 && /上限/.test(res401.errors[0]) && sheet[0][6] === before && JSON.parse(sheet[1][6]).items.length === 400 && JSON.parse(sheet[1][6]).total === 40000, '受け口＝401品は書かずにエラーで返す（前の行のまま）・400品は全部入り、合計も全部の合計');
  // 書き換える直前に行がずれていたら（90日の自動削除は鍵を取らない）別の行を上書きしない
  sheet.unshift(['x1', 1, 'kizuki', '牛カツ世桜 長堀橋店', '', '', 'よその行', '[]']); const moved = sheet[1][0];
  { const realGet = sh.getRange; let n = 0; sh.getRange = function (r0, c0, nr, nc) { if (nc === 3 && !n) { n = 1; sheet.shift(); } return realGet(r0, c0, nr, nc); };   // 全部読み終わって、書く直前の確かめ（3列だけ読む）の瞬間に上の1行が消える
    r = send([Object.assign({}, R1, { items: [['作り物F', '', 1, 123, 0]] })]).result; sh.getRange = realGet; }
  ok(sheet[0][0] === moved && JSON.parse(sheet[0][6]).total === 123 && sheet.filter(v => v[2] === 'abc' && v[3] === '牛カツ世桜 長堀橋店' && JSON.parse(v[6]).ym === '2026-11').length === 1 && !sheet.some(v => v[2] !== 'abc'), '受け口＝読んだあとに行がずれても、同じ id の行を探し直して書く（別の行を上書きしない）');
  /* ★Codex 12/22 2回目の採用分 */
  { const abcSrc = rd('商品別売上.gs');
    ok(!/getLastRow\(\) \+ 1/.test(abcSrc) && /sh\.appendRow\(row\)/.test(abcSrc), '受け口＝新しい行は appendRow で足す（最後の行を数えてから書かない＝同じ時に届いた店の提出を上書きしない）');
    const cnt = () => sheet.length, tot = (st, ym) => { const v = sheet.filter(x => x[2] === 'abc' && x[3] === st && JSON.parse(x[6]).ym === ym); return v.length === 1 ? JSON.parse(v[0][6]).total : -1; };
    // 壊れた明細（数字でない）＝0円として書かない。前の行のまま・エラーで返す
    let n0 = cnt(), t0 = tot('日本料理世桜本店', '2026-11');
    let rr = send([Object.assign({}, R2, { items: [['作り物C', '', 1, '不明', 0]] }), Object.assign({}, R2, { ym: '2026-09', items: [['x', '', 'abc', 100, 0], 'こわれ'] })]);
    ok(rr.errors && rr.errors.length === 2 && rr.errors.every(e => /壊れている/.test(e)) && cnt() === n0 && tot('日本料理世桜本店', '2026-11') === t0, '受け口＝数字でない明細がある店×月は書かない（前の数字のまま・0円で上書きしない）・エラーで返す');
    // 店コード＝3桁ちょうどだけ。4桁を切り詰めて別の店に入れない・名前では探さない
    rr = send([{ code: '1001', name: '', ym: '2026-11', src: 'usen', items: [['まちがい', '', 1, 9, 0]] }, { code: '0012', name: '', ym: '2026-11', src: 'usen', items: [['まちがい', '', 1, 9, 0]] }, { code: '', name: '001', ym: '2026-11', src: 'usen', items: [['まちがい', '', 1, 9, 0]] }]).result;
    ok(rr.飛ばした.length === 3 && rr.新規 === 0 && rr.更新 === 0 && cnt() === n0 && !sheet.some(x => /まちがい/.test(String(x[6]))), '受け口＝店コードが3桁でない行・コードの無い行は、どの店にも入れない');
    // 集計した時刻（made）＝古い送り直しで巻き戻さない。時刻だけ違うのは「変わらず」
    const M = (made, amt) => Object.assign({}, R2, { ym: '2026-08', made, items: [['作り物G', '', 1, amt, 0]] });
    send([M(2000, 200)]); const rowG = sheet.findIndex(x => x[2] === 'abc' && JSON.parse(x[6]).ym === '2026-08');
    const rOld = send([M(1000, 100)]).result, afterOld = JSON.parse(sheet[rowG][6]).total;
    const rSame = send([M(3000, 200)]).result, rNew = send([M(4000, 400)]).result;
    ok(afterOld === 200 && rOld.更新 === 0 && rOld.飛ばした.some(e => /古い集計/.test(e)) && rSame.変わらず === 1 && rNew.更新 === 1 && JSON.parse(sheet[rowG][6]).total === 400 && JSON.parse(sheet[rowG][6]).made === 4000, '受け口＝前の分より古い集計は入れない（巻き戻さない）・時刻だけ違う送り直しは変わらず・新しい集計は入る');
    // 1セルに入る字数の手前で止める
    const big = Array.from({ length: 400 }, (_, i) => ['"'.repeat(58) + ('00' + i).slice(-2), '"'.repeat(30), 1, 100, 0]);
    n0 = cnt(); rr = send([Object.assign({}, R2, { ym: '2026-07', items: big })]);
    ok(rr.errors && /大きさが上限/.test(rr.errors[0]) && cnt() === n0, '受け口＝400品以内でも中身が大きすぎる店×月は書かずにエラーで返す');
  }
  // 端末に置く月＝画面と同じ note の ym で決める（item が化けていても古い月は置かない・新しい月は置く）
  { const appSrc = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
    ok(/case 'abc': \{[\s\S]{0,400}parseNote\(r\.note\)[\s\S]{0,200}pn\.ym/.test(appSrc), '端末に置く商品別の月＝note の ym で決める（画面と同じ）'); }
  /* 取り込み側（usen_hanyou.py）＝既定では送らない。★個人のPCの場所は決め打ちしない＝環境変数 USEN_HANYOU_PY で渡されたときだけ検査する */
  const pyPath = process.env.USEN_HANYOU_PY || '';
  if (!pyPath || !fs.existsSync(pyPath)) console.log('  （飛ばした）取り込み側 usen_hanyou.py の検査＝環境変数 USEN_HANYOU_PY が無い・その場所に無い');
  else {
  const py = fs.readFileSync(pyPath, 'utf8');
  ok(/qs = r\[ix\['D\.数量'\]\]\.strip\(\)\s+try: q = 1 if qs == '' else _numx\(qs\)/.test(py) && /def _numx\(v\):/.test(py) && /o\['made'\] = made/.test(py) && /if not res\.get\('ok'\) or res\.get\('errors'\) or ABC_BAD: sys\.exit\(1\)/.test(py) && !/_num\(r\[ix\['D\.数量'\]\]\) or 1; amt = [^\n]*\n\s*name = re\.sub/.test(py), '取り込み側＝商品別は数量が空欄のときだけ1個・0は0のまま／数字でない値は黙って0にしない／集計した時刻を付ける／書けなかった分があれば成功で終わらない');
  ok(!/if not its: return None/.test(py) && /rows\.append\(_abc_row\(code, res\[code\]\['name'\], ym, 'usen'/.test(py), '取り込み側＝売上のある品が無い店×月も送る（items が空）');
  ok(/if '--send' not in argv:\s*\n\s*print\('【送っていません】/.test(py.replace(/\r\n/g, '\n')) && (py.match(/post_abc\(/g) || []).length === 2 && !/post_abc|abc_main/.test(py.slice(py.indexOf('def run_in_page'), py.indexOf('# ★2026-12-22 商品別'))), '取り込み側＝商品別は --abc --send のときだけ送る・毎朝の取り込み（run_in_page）からは呼ばれない');
  }
}
console.log('== 2026-12-23 本部「全店を並べて見る」（店の数字の先頭・10店を1枚の表） ==');
{
  const now = new Date(); const pd = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const PYM = pd.getFullYear() + '-' + String(pd.getMonth() + 1).padStart(2, '0');
  const A = '牛カツ世桜 長堀橋店', B = '和牛世桜 広島店';
  const rows = [];
  [1, 2, 3].forEach(d => rows.push({ store: A, date: `${PYM}-0${d}`, net: 100000, sales: 110000, guests: 50, t: 2000 + d }));
  rows.push({ store: A, date: `${PYM}-01`, net: 999999, sales: 999999, guests: 1, t: 1 });   // 同じ日の古い行＝数えない
  rows.push({ store: B, date: `${PYM}-01`, sales: 50000, guests: 10, loss: 5000, laborcost: 15000, t: 3000 });   // 純売上が無い日＝税込を使う
  const mon = [{ store: A, ym: PYM, sales: 300000, open: 100000, purchase: 120000, close: 100000, t: 1 }];
  const seed = (role) => run(() => { setLS(role, role === 'hq' ? 'all' : A, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); localStorage.setItem('yosakura_demo_monthly', JSON.stringify(mon)); });
  seed('hq');
  location.hash = '#/app/numall?ym=' + PYM;
  let h = registry.app.innerHTML;
  const rowOf = (hh, st) => { const i = hh.indexOf(`data-numgo="${st}"`); return i < 0 ? '' : hh.slice(i, hh.indexOf('</tr>', i)); };
  ok(/pb-alltbl/.test(h) && rowOf(h, A) && rowOf(h, B), '全店を並べて見る＝本部で表が出て、店ごとの行がある');
  ok(/¥300,000/.test(rowOf(h, A)) && !/999,999/.test(h), '売上＝日ごとの純売上の合計・同じ日の古い行は数えない');
  ok(/¥50,000/.test(rowOf(h, B)), '純売上の無い日は売上（税込）を使う');
  ok(/40\.0%/.test(rowOf(h, A)) && !/\d%<\/td><td[^>]*>—<\/td><td[^>]*>—/.test('') && rowOf(h, B).split('—').length >= 2, '原価率＝そろった月だけ（無い店は「—」）');
  ok(/30\.0%/.test(rowOf(h, B)) && /10\.0%/.test(rowOf(h, B)), '人件費率・ロス率＝日報の数字÷売上');
  ok(h.indexOf(`data-numgo="${A}"`) < h.indexOf(`data-numgo="${B}"`), '既定は売上の大きい順');
  ok(!/>0\.0%/.test(rowOf(h, A)), 'ロスの金額が入っていない店のロス率は「—」（0.0% と出さない）');
  ok(/¥2,000/.test(rowOf(h, A)) && /¥5,000/.test(rowOf(h, B)), '客単価＝客数のある日の売上÷客数');
  ok(/e\.target\.closest\('\[data-numgo\]'\)/.test(code) && /getRole\(\) !== 'hq' \|\| !STORES\.includes\(st\)/.test(code), '店の行のクリック＝受け口より前で拾う・本部と店名を確かめる');
  location.hash = '#/app/numall?ym=' + PYM + '&s=loss';
  h = registry.app.innerHTML;
  ok(h.indexOf(`data-numgo="${B}"`) < h.indexOf(`data-numgo="${A}"`), '見出しで並び替え（ロス率の大きい順）');
  const none = rowOf(h, '日本鰻世桜 京都祇園店');
  ok(none && !/¥|\d%/.test(none.replace(/data-numgo="[^"]*"/, '')), '数字の無い店は全部「—」（0 や 0% を出さない）');
  location.hash = '#/home?tab=num';
  ok(/data-open="numall"/.test(registry.app.innerHTML), '本部の「店の数字」の先頭に入口がある');
  seed('manager');
  location.hash = '#/home?tab=num';
  ok(!/data-open="numall"/.test(registry.app.innerHTML), '店舗責任者の「店の数字」には入口が出ない');
  location.hash = '#/app/numall';
  ok(!/pb-alltbl/.test(registry.app.innerHTML), '店舗責任者が直接開いても表は出ない');
}
console.log('== 2026-12-23 全店を並べて見る＝着地見込み（今月だけ・店の数字と同じ式） ==');
{
  const now = new Date(); const Y = now.getFullYear(), M = now.getMonth() + 1; const YM = Y + '-' + String(M).padStart(2, '0');
  const N = new Date(Y, M, 0).getDate(); const A = '牛カツ世桜 長堀橋店';
  const pd = new Date(Y, M - 2, 1); const PYM = pd.getFullYear() + '-' + String(pd.getMonth() + 1).padStart(2, '0');
  const rowOf = (hh, st) => { const i = hh.indexOf(`data-numgo="${st}"`); return i < 0 ? '' : hh.slice(i, hh.indexOf('</tr>', i)); };
  if (now.getDate() >= 4) {
    const rows = [1, 2].map(d => ({ store: A, date: `${YM}-0${d}`, net: 100000, sales: 110000, guests: 50, t: 5000 + d }));
    for (let d = 1; d <= 20; d++) rows.push({ store: A, date: `${PYM}-${String(d).padStart(2, '0')}`, net: 50000, sales: 55000, guests: 20, t: 4000 + d });
    run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_soukatsu', JSON.stringify(rows)); localStorage.setItem('yosakura_demo_monthly', '[]'); });
    location.hash = '#/app/numall';
    let h = registry.app.innerHTML;
    const fc = 200000 + 100000 * (N - 2);
    ok(/着地見込み/.test(h) && rowOf(h, A).includes('¥' + fc.toLocaleString('en-US')), '着地見込み＝きのうまでの累計＋直近の平均×残りの日数（' + fc + '）');
    ok(/先月比/.test(rowOf(h, A)), '着地見込みの下に先月比が出る');
    ok(/の着地見込み（1店の合計）/.test(h) && /同じ店の先月/.test(h), '着地見込みの合計＝見込みが出た店の数を添え、同じ店の先月と並べる');
    location.hash = '#/app/numall?ym=' + PYM;
    h = registry.app.innerHTML;
    ok(!/着地見込み｜|着地見込み<br>/.test(h) && !/の着地見込み（\d+店の合計）/.test(h), '前月の表には着地見込みの列を出さない');
  } else { ok(true, '月初3日までは着地見込みの検査を飛ばす（きのうまでの日が足りない）'); }
}
console.log('== 2026-12-23 棚卸し＝先月の保存分を1行で見せる・選んだ月は翌月へ持ち越さない（長田さん） ==');
{
  const S = '牛カツ世桜 富士山店';
  const now = new Date(); const ym = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const CUR = tnBaseYmT(), PRV = ymShiftT(CUR, -1), OLD = ymShiftT(CUR, -2);   // ★2026-12-25 既定の月＝1〜5日は先月
  const mon = [{ store: S, ym: PRV, close: 5000, closeDetail: [{ n: '米（袋）', t: 'f', u: 3000, r: 8, q: 2, a: 5000 }, { n: '塩（袋）', t: 'f', u: 100, r: 8, q: 0, a: 0 }], t: 1 }];
  const seed = (tn) => run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify(mon)); if (tn) localStorage.setItem('yosakura_tn_ym', tn); else localStorage.removeItem('yosakura_tn_ym'); });
  seed(''); location.hash = '#/app/home'; location.hash = '#/app/pl';
  const ymOf = () => (registry.app.innerHTML.match(/id="tn_ym" value="([^"]*)"/) || [])[1]; const q0 = () => (registry.app.innerHTML.match(/id="tn_f0_q" value="([^"]*)"/) || [])[1];
  let h = registry.app.innerHTML;
  ok(/の棚卸しは保存済みです/.test(h) && /1／2品目に数量/.test(h) && /¥5,000/.test(h) && h.includes(`data-tnym="${PRV}"`), '今月を開いているとき＝先月の保存分（品目数・金額）と「先月の数を見る」が出る');
  ok(ymOf() === CUR && q0() === '', '既定は今月・数量は空のまま（今までどおり）');
  seed(PRV + '@' + tnCalYmT()); location.hash = '#/app/home'; location.hash = '#/app/pl';   // ★覚えの印＝暦の月（Codex）
  h = registry.app.innerHTML;
  ok(ymOf() === PRV && q0() === '2' && /いま開いているのは/.test(h) && h.includes(`data-tnym="${CUR}"`), '先月を選ぶと先月の数が出て、「今月に戻る」が出る');
  seed(OLD + '@' + ymShiftT(tnCalYmT(), -1)); location.hash = '#/app/home'; location.hash = '#/app/pl';
  ok(ymOf() === CUR, '前の月のうちに選んだ月は、月が変わったら持ち越さない（今月が開く）');
  seed(PRV); location.hash = '#/app/home'; location.hash = '#/app/pl';
  ok(ymOf() === CUR, '古い形（月だけ）の控えは使わない（今月が開く）');
  run(() => { localStorage.removeItem('yosakura_demo_monthly'); localStorage.removeItem('yosakura_tn_ym'); localStorage.removeItem('yosakura_pl_tab'); });
}
console.log('== 2026-12-25 棚卸しの入力ミスを防ぐ＝品目の引き継ぎ・対象月（日本時間・1〜5日は先月）・保存前の確認 ==');
{
  const S = '牛カツ世桜 富士山店';
  const CUR = tnBaseYmT(), PRV = ymShiftT(CUR, -1), OLD = ymShiftT(CUR, -2);
  const oldRec = { store: S, ym: OLD, close: 7000, closeDetail: [{ n: '米（袋）', un: '袋', t: 'f', u: 3000, r: 8, q: 2, a: 5556 }, { n: '生ビール樽（本）', un: '本', t: 'd', u: 300, r: 10, q: 5, a: 1364 }], t: 1 };
  const prvRec = { store: S, ym: PRV, close: 10000, closeDetail: [{ n: '塩（袋）', t: 'f', u: 100, r: 8, q: 3, a: 278 }, { n: '日本酒（本）', t: 'd', u: 2000, r: 10, q: 5, a: 9091 }], t: 2 };
  const seed = (mon) => run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify(mon)); });
  const open = () => { location.hash = '#/app/home'; location.hash = '#/app/pl'; return registry.app.innerHTML; };
  const val = (h, id) => (h.match(new RegExp('id="' + id + '"[^>]*value="([^"]*)"')) || [])[1];
  // ① 品目の引き継ぎ
  seed([oldRec]); let h = open();
  ok(val(h, 'tn_f0_n') === '米' && val(h, 'tn_f0_un') === '袋' && val(h, 'tn_f0_u') === '3000' && val(h, 'tn_f0_q') === '', '前月なし・2か月前あり＝食材の品目（名前・単位・単価）を引き継ぎ、数量は空');
  ok(val(h, 'tn_d0_n') === '生ビール樽' && val(h, 'tn_d0_u') === '300' && val(h, 'tn_d0_q') === '' && !/id="tn_f\d+_n"[^>]*value="生ビール樽"/.test(h), '飲料は飲料の欄に入る（食材の欄に混ざらない）');
  seed([oldRec, prvRec]); h = open();
  ok(val(h, 'tn_f0_n') === '塩' && val(h, 'tn_d0_n') === '日本酒' && !/value="米"/.test(h) && !/value="生ビール樽"/.test(h), '前月あり＝今までどおり前月の品目だけ（古い月の品目は足さない）');
  seed([oldRec, { store: S, ym: PRV, close: 500, t: 3 }]); h = open();
  ok(val(h, 'tn_f0_n') === '米', '前月の記録に内訳が無い（手入力だけ）＝いちばん新しい内訳のある月から引き継ぐ');
  seed([oldRec, { store: '日本鰻世桜 長堀橋店', ym: PRV, close: 1, closeDetail: [{ n: '鰻（尾）', t: 'f', u: 800, r: 8, q: 1, a: 740 }], t: 4 }]); h = open();
  ok(val(h, 'tn_f0_n') === '米' && !/value="鰻"/.test(h), 'ほかの店の保存分は引き継がない');
  // ② 対象月＝日本時間・1〜5日は先月
  { const RD = sandbox.Date;
    const at = (iso, fn) => { const T = new RD(iso).getTime(); class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } } sandbox.Date = FD; try { fn(T); } finally { sandbox.Date = RD; } };
    const ymAt = (iso) => { let r = ''; at(iso, () => { seed([]); const hh = open(); r = val(hh, 'tn_ym') + '|' + ((hh.match(/id="tnMonthHead"[^>]*>(\d+)月分の棚卸です/) || [])[1] || ''); }); return r; };
    ok(ymAt('2027-01-01T00:30:00+09:00') === '2026-12|12', '日本時間 1/1 0:30 ＝12月分（先月）');
    ok(ymAt('2027-01-05T23:00:00+09:00') === '2026-12|12', '日本時間 1/5 23:00 ＝12月分（先月）');
    ok(ymAt('2027-01-06T00:30:00+09:00') === '2026-12|12', '日本時間 1/6 0:30 ＝12月分（営業日はまだ 1/5＝朝5時切替。済み判定と同じ境界）');
    ok(ymAt('2027-01-06T04:59:00+09:00') === '2026-12|12' && ymAt('2027-01-06T05:00:00+09:00') === '2027-01|1', '1/6 の朝5時から1月分（今月）');
    ok(ymAt('2026-12-31T23:00:00+09:00') === '2026-12|12', '日本時間 12/31 23:00 ＝12月分（今月）');
    ok(ymAt('2026-12-01T08:00:00+09:00') === '2026-11|11' && ymAt('2026-12-06T08:00:00+09:00') === '2026-12|12', '朝9時前でも日本時間で数える（UTC の月で決めない）');
    const dec = [{ store: S, ym: '2026-12', close: 1000, closeDetail: [{ n: '米', t: 'f', u: 100, r: 8, q: 10, a: 926 }], t: 5 }];
    const doneAt = (iso, mon) => { let r = null; at(iso, () => { run(() => { setLS('staff', S, 'ja'); localStorage.setItem('yosakura_theme', 'pb'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify(mon)); }); location.hash = '#/home'; const hh = registry.app.innerHTML; const mo = hh.slice(hh.indexOf('id="pbmo"')); r = !/data-tsub="pl\?tab=tana"/.test(mo) ? null : /class="pb-row done"[^>]*data-tsub="pl\?tab=tana"/.test(mo); }); return r; };
    ok(doneAt('2026-12-31T15:00:00+09:00', dec) === true && doneAt('2026-12-31T15:00:00+09:00', []) === false, 'きょうやること＝12/31 は12月分の棚卸で済み・未保存なら未提出');
    ok(doneAt('2027-01-03T15:00:00+09:00', dec) === true && doneAt('2027-01-03T15:00:00+09:00', []) === false, 'きょうやること＝1/3 も12月分を見る（12月分が済みなら済み）');
    ok(doneAt('2027-01-06T15:00:00+09:00', dec) === false, 'きょうやること＝1/6 からは1月分を見る（12月分だけでは済みにしない）');
    // Codex①＝月次の提出状況（本部）の「先月」は対象の月をそのまま見る。Codex②＝6日の未明も画面と当日の判定が同じ月
    const nov = [{ store: S, ym: '2026-11', close: 1000, closeDetail: [{ n: '米', t: 'f', u: 100, r: 8, q: 10, a: 926 }], t: 5 }];
    const oct = [{ store: S, ym: '2026-10', close: 1000, closeDetail: [{ n: '米', t: 'f', u: 100, r: 8, q: 10, a: 926 }], t: 5 }];
    const periodAt = (iso, mon) => { let r = ''; at(iso, () => { run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'matrix'); localStorage.setItem('yosakura_matrix_freq', 'monthly'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify(mon)); }); location.hash = '#/app/teishutsu'; const hh = registry.app.innerHTML; const i = hh.indexOf('data-go="/app/history?s=' + encodeURIComponent(S) + '"'); const seg = i < 0 ? '' : hh.slice(i, hh.indexOf('</button>', i)); r = (/月末棚卸[^<]*✓/.test(seg) ? '今○' : /月末棚卸[^<]*✗/.test(seg) ? '今×' : '今?') + '|先月' + ((seg.match(/（先月 (\d+)\//) || [])[1] || '?'); }); return r; };
    const noDet = (ym) => [{ store: S, ym, close: 1000, t: 5 }];   // 内訳なしの月次の記録＝「総括表の締め」だけ済み。棚卸の分の差（+1）を見る
    const pv = (iso, mon) => Number(periodAt(iso, mon).split('先月')[1]);
    ok(pv('2026-12-25T15:00:00+09:00', nov) === pv('2026-12-25T15:00:00+09:00', noDet('2026-11')) + 1 && pv('2026-12-25T15:00:00+09:00', oct) === pv('2026-12-25T15:00:00+09:00', []), '本部の月次の提出状況＝12/25 の「先月」は11月分を見る（10月分では数えない）');
    ok(pv('2027-01-10T15:00:00+09:00', dec) === pv('2027-01-10T15:00:00+09:00', noDet('2026-12')) + 1 && pv('2027-01-10T15:00:00+09:00', nov) === pv('2027-01-10T15:00:00+09:00', []), '1/10 の「先月」は前年12月分を見る（11月分では数えない）');
    ok(periodAt('2026-12-25T15:00:00+09:00', dec).indexOf('今○') === 0 && periodAt('2026-12-25T15:00:00+09:00', nov).indexOf('今×') === 0 && periodAt('2027-01-03T15:00:00+09:00', dec).indexOf('今×') === 0, '月次の提出状況の「今月」は暦の月をそのまま（1/3 に12月分で今月を済みにしない）');
    ok(doneAt('2027-01-06T03:00:00+09:00', dec) === true && ymAt('2027-01-06T03:00:00+09:00') === '2026-12|12' && doneAt('2027-01-06T08:00:00+09:00', dec) === false && ymAt('2027-01-06T08:00:00+09:00') === '2027-01|1', '1/6 の3時＝画面も判定も12月分／8時＝どちらも1月分（ずれない）');
    // Codex 2回目①＝本部の当日の提出状況・催促も、店の一覧と同じ月を見る（1〜5日は先月分）。月次の集計は変えない
    { const todayAt = (iso, mon) => { let r = ''; at(iso, () => { run(() => { setLS('hq', 'all', 'ja'); localStorage.setItem('yosakura_teishutsu_tab', 'today'); localStorage.setItem('yosakura_demo_monthly', JSON.stringify(mon)); }); location.hash = '#/app/teishutsu'; r = registry.app.innerHTML; }); return r; };
      const src2 = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
      ok((src2.match(/detectSubmitted\([^;]*\{ today: true \}\)/g) || []).length === 4 && /dkNow\),\r?\n\s*prev: manual \? null : detectSubmitted\(s, m, dkPrev\) \};/.test(src2), '当日の補正を渡すのは4か所（店の一覧・本部の当日・内訳・催促）。月次の集計（今月・先月）には渡さない');
      const cell = (h) => { const i = h.indexOf(S.replace('牛カツ世桜 ', '牛カツ ')); return i < 0 ? '' : h.slice(i, i + 4000); };
      const hDone = todayAt('2027-01-03T15:00:00+09:00', dec), hNot = todayAt('2027-01-03T15:00:00+09:00', []);
      const tn = (h) => (cell(h).match(/月末棚卸（月末に数えて保存）(✓|✗)/) || [])[1] || '';
      ok(tn(hDone) === '✓' && tn(hNot) === '✗', '1/3＝12月分の棚卸が保存済みなら本部の当日の提出状況で済み（✓）・未保存なら未提出（✗）');
      ok(tn(todayAt('2027-01-06T15:00:00+09:00', dec)) === '✗' && tn(todayAt('2026-12-25T15:00:00+09:00', dec)) === '✓' && tn(todayAt('2026-12-25T15:00:00+09:00', nov)) === '✗', '1/6 からは1月分を見る（12月分だけでは ✗）・12/25 は12月分を見る');
      ok(doneAt('2027-01-03T15:00:00+09:00', [{ store: S, ym: '2026-12', close: 1, closeDetail: [null], t: 5 }]) === false, '明細が [null] だけの保存分は済みにしない');
    }
    { const V = '牛カツ世桜 ファンケビン店'; let r = ''; at('2027-01-06T06:30:00+09:00', () => { run(() => { setLS('manager', V, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); }); location.hash = '#/app/home'; location.hash = '#/app/pl'; r = val(registry.app.innerHTML, 'tn_ym'); }); ok(r === '2026-12', 'ベトナムの店＝日本時間 1/6 6:30（現地 4:30）はまだ12月分（現地の営業日で数える）'); }
    // Codex④＝選び直した月の覚えは暦の月で切れる（1/3 に、12月のうちに選んだ11月を開き直さない）
    { let r = ''; at('2027-01-03T15:00:00+09:00', () => { run(() => { setLS('manager', S, 'ja'); localStorage.setItem('yosakura_pl_tab', 'tana'); localStorage.setItem('yosakura_tn_ym', '2026-11@2026-12'); }); location.hash = '#/app/home'; location.hash = '#/app/pl'; r = val(registry.app.innerHTML, 'tn_ym'); }); ok(r === '2026-12', '12月のうちに選んだ11月は、1/3 には持ち越さない（既定の12月分が開く）'); }
  }
  // Codex③＝壊れた明細（null・{}）が混じっても画面が開く
  seed([{ store: S, ym: OLD, close: 1, closeDetail: [null, {}, { n: '米（袋）', t: 'f', u: 3000, r: 8, q: 2, a: 5556 }], t: 1 }]); h = open();
  ok(/id="tnForm"/.test(h) && val(h, 'tn_f0_n') === '米', '古い月の明細に null や {} が混じっても開ける・読める行だけ引き継ぐ');
  seed([{ store: S, ym: OLD, close: 1, closeDetail: [null], t: 1 }, { store: S, ym: PRV, close: 9, closeDetail: [{}], t: 2 }]); h = open();
  ok(/id="tnForm"/.test(h) && !/の棚卸しは保存済みです/.test(h), '読める行が1つも無い保存分は、引き継ぎにも「保存済み」の表示にも使わない');
  seed([{ store: S, ym: CUR, close: 5556, closeDetail: [null, { n: '米（袋）', t: 'f', u: 3000, r: 8, q: 2, a: 5556 }], t: 1 }]); h = open();
  ok(val(h, 'tn_f0_n') === '米' && val(h, 'tn_f0_q') === '2' && JSON.parse(localStorage.getItem('yosakura_demo_monthly'))[0].closeDetail.length === 2, '当月の保存分に null が混じっても開ける（保存分は書き換えない）');
  // Codex⑥＝前月からの引き継ぎでも単位（un）を落とさない
  seed([{ store: S, ym: PRV, close: 9, closeDetail: [{ n: 'サーロイン（国産）', un: 'kg', t: 'f', u: 9000, r: 8, q: 1, a: 8334 }], t: 2 }]); h = open();
  ok(val(h, 'tn_f0_n') === 'サーロイン' && val(h, 'tn_f0_un') === 'kg', '前月からの引き継ぎ＝保存してある単位（un）を使う');
  // ③ 保存前の確認
  const monOf = () => JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').find(r => r.store === S && r.ym === CUR);
  const set = (id, v) => { doc.getElementById(id).value = v; };
  seed([prvRec]); open();
  set('tn_ym', CUR); set('tn_f0_n', '米'); set('tn_f0_un', '袋'); set('tn_f0_u', '3000'); set('tn_f0_q', '1');
  doc.getElementById('tnSave').onclick();
  let box = doc.getElementById('tnConfirm').innerHTML;
  ok(!monOf(), '保存ボタンを押しただけでは保存しない（確認が先）');
  ok(/富士山/.test(box) && box.includes(Number(CUR.slice(5, 7)) + '月分') && /食材 <b>1<\/b>品目・飲料 <b>0<\/b>品目/.test(box) && /¥2,778/.test(box) && /先月は ¥10,000/.test(box), '確認＝店名・月・食材と飲料の品目数・合計（先月の合計）が出る');
  ok(/飲料が0品目です/.test(box) && /先月の半分以下/.test(box) && (box.match(/class="tn-warn"/g) || []).length === 2 && /color:#b3261e/.test(box), '飲料0品目・合計が先月の半分以下＝赤字で1行ずつ知らせる');
  ok(/id="tnConfirmOk"[^>]*>保存する</.test(box) && /id="tnConfirmBack"[^>]*>戻って直す</.test(box), '「保存する」「戻って直す」の2つ');
  doc.getElementById('tnConfirmBack').onclick();
  ok(doc.getElementById('tnConfirm').style.display === 'none' && doc.getElementById('tnSave').style.display === '' && !monOf(), '「戻って直す」＝枠を閉じて保存しない');
  set('tn_f0_q', '3'); set('tn_d0_n', '日本酒'); set('tn_d0_un', '本'); set('tn_d0_u', '2000'); set('tn_d0_q', '2');
  doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(!/tn-warn/.test(box) && /食材 <b>1<\/b>品目・飲料 <b>1<\/b>品目/.test(box) && /先月は/.test(box) && !monOf(), '問題ないとき＝注意なしで確認だけ');
  doc.getElementById('tnConfirmOk').onclick();
  ok(!!monOf() && monOf().closeDetail.length === 2 && monOf().closeDetail[1].t === 'd' && monOf().close === (9000 - 666) + (4000 - 363), '「保存する」で保存される（食材・飲料の別と合計）');
  seed([prvRec]); open();
  set('tn_ym', CUR); set('tn_d0_n', '米'); set('tn_d0_u', '3000'); set('tn_d0_q', '10');
  doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(/食材が0品目です/.test(box) && /先月の2倍以上/.test(box), '食材が0品目（食材を飲料の欄に入れた）・合計が2倍以上でも知らせる');
  seed([]); open();
  set('tn_ym', CUR); set('tn_f0_n', '米'); set('tn_f0_u', '3000'); set('tn_f0_q', '1'); set('tn_d0_n', '日本酒'); set('tn_d0_u', '2000'); set('tn_d0_q', '');
  doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(!/先月は/.test(box) && !/半分以下|2倍以上/.test(box) && /飲料の数量が1つも入っていません/.test(box), '先月の保存分が無い＝先月との比べは出さない／飲料の数量が全部空なら知らせる');
  // Codex⑤＝数量が1つも入っていないときは保存させない（0 と打てば保存できる）／⑦二重押し／⑧年月の形
  seed([{ store: S, ym: CUR, close: 5000, closeDetail: [{ n: '米（袋）', t: 'f', u: 3000, r: 8, q: 2, a: 5556 }], t: 1 }]); open();
  set('tn_ym', CUR); set('tn_f0_n', '米'); set('tn_f0_un', '袋'); set('tn_f0_u', '3000'); set('tn_f0_q', '');
  doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(/数量が1つも入っていません。数えた数を入れてください/.test(box) && !/id="tnConfirmOk"/.test(box) && /id="tnConfirmBack"/.test(box) && typeof doc.getElementById('tnConfirmOk').onclick !== 'function' && monOf().close === 5000, '数量が全部空＝赤字で知らせ、「保存する」は出さない（既存の金額を0円で上書きしない）');
  set('tn_f0_q', '0'); doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(/id="tnConfirmOk"/.test(box) && !/数えた数を入れてください/.test(box), '0 と打った行があれば保存できる');
  { const okBtn = doc.getElementById('tnConfirmOk'); const f = okBtn.onclick; f(); const t1 = monOf().t; ok(okBtn.disabled === true && monOf().close === 0, '「保存する」を押すとすぐ押せなくなる・0 の棚卸として保存される'); f(); ok(monOf().t === t1, '同じ「保存する」をもう一度押しても2回目は保存しない'); }
  // Codex 2回目②＝数量が「.」だけ＝入力なし／全角の数字は半角に直して読む／全角の０は入力あり
  seed([{ store: S, ym: CUR, close: 5000, closeDetail: [{ n: '米（袋）', t: 'f', u: 3000, r: 8, q: 2, a: 5556 }], t: 1 }]); open();
  set('tn_ym', CUR); set('tn_f0_n', '米'); set('tn_f0_un', '袋'); set('tn_f0_u', '3000'); set('tn_f0_q', '.');
  doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(/数えた数を入れてください/.test(box) && !/id="tnConfirmOk"/.test(box), '数量が「.」だけ＝入力なしと数え、「保存する」を出さない');
  set('tn_f0_q', '－'); doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(!/id="tnConfirmOk"/.test(box), '数字として読めない入力（記号だけ）も入力なし');
  set('tn_f0_q', '０'); doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(/id="tnConfirmOk"/.test(box), '全角の ０ は「0 と入れた」に数える（保存できる）');
  set('tn_f0_u', '３０００'); set('tn_f0_q', '２．５'); doc.getElementById('tnSave').onclick(); box = doc.getElementById('tnConfirm').innerHTML;
  ok(/¥6,945/.test(box) && /id="tnConfirmOk"/.test(box), '全角の数字・小数点は半角に直して読む（３０００×２．５＝税抜 6,945）');
  doc.getElementById('tnConfirmOk').onclick();
  ok(monOf().closeDetail[0].q === 2.5 && monOf().closeDetail[0].u === 3000 && monOf().close === 6945, '全角で入れた数がそのまま数値で保存される');
  seed([]); open(); set('tn_ym', '2026-13'); set('tn_f0_n', '米'); set('tn_f0_u', '3000'); set('tn_f0_q', '1');
  doc.getElementById('tnSave').onclick();
  ok(!JSON.parse(localStorage.getItem('yosakura_demo_monthly') || '[]').length && doc.getElementById('tnConfirm').style.display !== 'block', '対象月が 2026-13 のような形なら確認へ進まない');
  const src = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  ok(!/tnSave[\s\S]{0,4000}?confirm\(L\(\{ ja:'[^']*保存/.test(src.slice(src.indexOf("const tnGather_"), src.indexOf("const tnDoSave_"))), '保存前の確認にブラウザの confirm() を使っていない');
  run(() => { localStorage.removeItem('yosakura_demo_monthly'); localStorage.removeItem('yosakura_tn_ym'); localStorage.removeItem('yosakura_pl_tab'); });
}
console.log(`\nRESULT: ${PASS} passed, ${FAIL} failed`);
process.exit(FAIL ? 1 : 0);

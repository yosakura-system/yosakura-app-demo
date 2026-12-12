// 気づきの「漢字のお名前 → 頭文字」の対応表（app.js KZ_INI_KNOWN_）に入れる記号を出す。
// 使い方： node tools/kz-hash.mjs "店の名前" "お名前" [頭文字]
// お名前そのものは app.js に書かない（公開される JS に平文で置かない）。出てきた1行だけを KZ_INI_KNOWN_ に足す。
const kzHash_ = (s) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
const kzWhoKey_ = (store, who) => kzHash_(String(store || '').trim() + '|' + String(who || '').normalize('NFKC').replace(/[\s　]+/g, ''));
const [store, who, ini] = process.argv.slice(2);
if (!store || !who) { console.error('使い方： node tools/kz-hash.mjs "店の名前" "お名前" [頭文字]'); process.exit(1); }
console.log(`'${kzWhoKey_(store, who)}':'${(ini || '?').toUpperCase()}',`);

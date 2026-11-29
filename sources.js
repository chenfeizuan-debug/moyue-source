// 浏览器端凭证拉取 + 源生成
// 墨阅的发布接口带 Access-Control-Allow-Origin: * ，所以 GitHub Pages 页面可以直接 fetch，
// 不需要任何后端代理、不需要 GitHub Actions 存密钥。

const API_BASE = 'https://www.wuxie.qd.je/api/c';
const PUBLISH = 'https://www.wuxie.qd.je/api/src/booksource?ch=release';

/** 拉取当日签发的凭证（匿名可访问，30 天有效） */
export async function fetchCredential() {
  const res = await fetch(PUBLISH + '&_t=' + Date.now(), {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('发布接口 HTTP ' + res.status);
  const arr = await res.json();
  if (!Array.isArray(arr) || !arr.length) throw new Error('发布接口返回异常');
  const src = arr[0];
  const hdr = JSON.parse(src.header || '{}');
  const token = hdr['X-MY-SRC'] || '';
  if (!token) throw new Error('发布接口未带 X-MY-SRC');
  return {
    token,
    channel: hdr['X-MY-SRC-CH'] || 'release',
    version: src.bookSourceName || '',
    expiresAt: readExp(token),
  };
}

/** 从两段式凭证里读出过期时间（payload 是 base64url JSON） */
export function readExp(token) {
  try {
    const p = token.split('.')[0];
    const b = p.replace(/-/g, '+').replace(/_/g, '/');
    const pad = '='.repeat((4 - (b.length % 4)) % 4);
    const json = JSON.parse(atob(b + pad));
    return new Date(json.exp);
  } catch (e) {
    return null;
  }
}

/** 剩余天数 */
export function daysLeft(exp) {
  if (!exp) return null;
  return Math.floor((exp.getTime() - Date.now()) / 86400000);
}

// ---------------------------------------------------------------- 香色源
const RANKS = [
  ['月票榜', 'yuepiao'], ['畅销榜', 'hotsales'], ['推荐榜', 'rec'],
  ['阅读榜', 'readindex'], ['新书榜', 'newbook'], ['更新榜', 'update'],
  ['签约榜', 'sign'], ['书友榜', 'newfans'], ['新人榜', 'newauthor'],
];
const CATS = ['玄幻', '奇幻', '武侠', '仙侠', '都市', '历史',
              '军事', '游戏', '体育', '科幻', '灵异', '轻小说'];
const STATES = ['全部', '连载', '完本'];
const SORTS = [['默认', 'default'], ['人气', 'hot'], ['字数', 'words'],
               ['点击', 'click'], ['月票', 'month'], ['推荐', 'rec']];

function headers(hdr) {
  return JSON.parse(JSON.stringify(hdr));
}

const JS_LIB = `function MDJ(v) {
  try {
    if (v && typeof v === 'object') return v;
    return JSON.parse(String(v == null ? '' : v));
  } catch (e) { return null; }
}
function MDs(v) { return (v === undefined || v === null) ? '' : String(v); }

function MD_bid(v) {
  var s = '';
  try {
    if (v == null) return '';
    if (typeof v === 'object') {
      s = String(v.bookUrl || v.detailUrl || v.tocUrl || v.url || v.id || '');
      if (!s && v.bookId) s = String(v.bookId);
    } else { s = String(v); }
  } catch (e) { return ''; }
  if (!s) return '';
  var m = s.match(/\\/book\\/([0-9]{4,})/);
  if (m) return m[1];
  m = s.match(/\\/toc\\/([0-9]{4,})/);
  if (m) return m[1];
  m = s.match(/bookId=([0-9]{4,})/);
  if (m) return m[1];
  m = s.match(/([0-9]{4,})/);
  if (m) return m[1];
  return '';
}

function MD_reload() {
  try {
    if (typeof java !== 'undefined' && java && java.refreshExplore) java.refreshExplore();
  } catch (e) {}
}`;

const BOOK_URL = `@js:
var id = '';
try { id = String((result && result.id) || ''); } catch (e) { id = ''; }
if (!id) {
  try { id = String(result || ''); } catch (e1) { id = ''; }
  var m = id.match(/([0-9]{4,})/);
  id = m ? m[1] : '';
}
return '${API_BASE}/book/' + id;`;

const COVER_URL = `@js:
var c = '';
try { c = String((result && result.coverUrl) || ''); } catch (e) { c = ''; }
if (c) return c;
var id = '';
try { id = String((result && result.id) || ''); } catch (e1) { id = ''; }
return id ? '${API_BASE}/cover/' + id : '';`;

const WORD_COUNT = `@js:
var w = '';
try { w = String((result && result.wordsText) || ''); } catch (e) { w = ''; }
if (w) return w;
try {
  var n = Number((result && result.words) || 0);
  if (n > 0) return (n >= 10000 ? (n / 10000).toFixed(1) + '\\u4e07\\u5b57' : n + '\\u5b57');
} catch (e1) {}
return '';`;

const SEARCH_REQ = `@js:
var kw = '';
try { if (params && params.keyWord != null) kw = String(params.keyWord); } catch (e) {}
var pg = 1;
try { if (params && params.page != null) pg = parseInt(String(params.page), 10) || 1; } catch (e) {}
return '${API_BASE}/search?key=' + encodeURIComponent(kw) + '&page=' + pg;`;

const BID_RESOLVE = `var bid = '';
try {
  var r0 = result;
  if (r0 && typeof r0 === 'object') bid = String(r0.bookId || r0.id || '');
  else bid = String(r0 == null ? '' : r0);
} catch (e) {}
if (!bid) {
  try {
    var q = params && params.queryInfo;
    if (q && typeof q === 'object') bid = String(q.detailUrl || q.bookUrl || q.tocUrl || q.url || '');
  } catch (e1) {}
}
if (!bid) { try { bid = String((params && params.responseUrl) || ''); } catch (e2) {} }
var m = String(bid).match(/([0-9]{4,})/);
bid = m ? m[1] : '';
if (!bid) return '';`;

const DETAIL_REQ = `@js:
${BID_RESOLVE}
return '${API_BASE}/book/' + bid;`;

const TOC_REQ = `@js:
${BID_RESOLVE}
return '${API_BASE}/toc/' + bid;`;

const CONTENT_REQ = `@js:
var u = '';
try {
  var q = params && params.queryInfo;
  if (q && typeof q === 'object') u = String(q.url || q.chapterUrl || '');
} catch (e) {}
if (u.indexOf('book-content') < 0) {
  try { u = String((params && params.responseUrl) || ''); } catch (e1) {}
}
if (u.indexOf('book-content') < 0) {
  try { u = String(result == null ? '' : result); } catch (e2) {}
}
if (u.indexOf('book-content') < 0) return '';
var mb = u.match(/bookId=([0-9]+)/);
var mc = u.match(/chapterId=([0-9]+)/);
if (!mb || !mc) return '';
var mt = u.match(/chapterTime=([0-9]+)/);
var mv = u.match(/vip=([01])/);
return '${API_BASE}/book-content?bookId=' + mb[1] +
       '&chapterId=' + mc[1] +
       '&chapterTime=' + (mt ? mt[1] : '0') +
       '&vip=' + (mv ? mv[1] : '0');`;

const TOC_LIST = `@js:
var raw = String(result == null ? '' : result);
if (!raw) return [];
var d = null;
try { d = JSON.parse(raw); } catch (e) { return []; }
var arr = (d && d.chapters) ? d.chapters : [];
if (!arr || !arr.length) return [];
var list = [];
for (var i = 0; i < arr.length; i++) {
  var c = arr[i] || {};
  var bid = String(c.bookId || d.bookId || '');
  var cid = String(c.id || '');
  if (!bid || !cid) continue;
  var vip = (c.vip === true || c.vip === 'True' || c.vip === 'true' || c.vip === 1) ? 1 : 0;
  list.push({
    chapterName: String(c.title || ('\\u7b2c' + (c.seq || (i + 1)) + '\\u7ae0')),
    chapterUrl: '${API_BASE}/book-content?bookId=' + bid + '&chapterId=' + cid +
                '&chapterTime=' + String(c.published || 0) + '&vip=' + vip,
    isVip: vip,
    updateTime: String(c.updateTime || '')
  });
}
return list;`;

// 正文解析：result 可能是对象也可能是字符串。
// 直接 String(对象) 会得到 "[object Object]"，JSON.parse 必失败、正文变成空串 ——
// 这是香色/轻悦两边的老陷阱，必须先判类型。
const CONTENT_BODY = `@js:
var d = result;
if (typeof d === 'string') {
  if (!d) return '';
  try { d = JSON.parse(d); } catch (e) { return ''; }
}
if (!d || typeof d !== 'object') return '';
if (d.code) return '';
var b = String(d.body || d.content || '');
if (!b) return '';
if (b.indexOf('\\u4e66\\u6e90\\u9700\\u8981\\u66f4\\u65b0') >= 0) return '';
if (b.indexOf('\\u6b63\\u6587\\u7ae0\\u8282\\u4ec5\\u5bf9\\u5df2\\u5f00\\u901a') >= 0) return '';
if (d.locked === true || d.locked === 'True' || d.locked === 'true') {
  return '\\uff3b\\u672c\\u7ae0\\u6682\\u4e0d\\u53ef\\u8bfb\\uff1a' + String(d.reason || 'locked') + '\\uff3d';
}
b = b.replace(/\\r\\n?/g, '\\n');
b = b.replace(/[\\u00a0\\u3000]/g, ' ');
var lines = b.split('\\n');
var out = [];
for (var i = 0; i < lines.length; i++) {
  out.push(lines[i].replace(/^[ \\t]+|[ \\t]+$/g, ''));
}
b = out.join('\\n').replace(/\\n{3,}/g, '\\n\\n').replace(/^\\s+|\\s+$/g, '');
return b;`;

function bwEntry(hdr, req, idx) {
  return {
    actionID: 'bookWorld',
    parserID: 'DOM',
    validConfig: '',
    host: 'https://www.wuxie.qd.je',
    httpHeaders: headers(hdr),
    responseFormatType: 'json',
    requestInfo: req,
    list: '$.books',
    name: '$.title',
    bookName: '$.title',
    author: '$.author',
    bookUrl: BOOK_URL,
    detailUrl: BOOK_URL,
    coverUrl: COVER_URL,
    intro: '$.intro',
    kind: '$.kind',
    lastChapter: '',
    wordCount: WORD_COUNT,
    nextPageUrl: '',
    _sIndex: idx,
  };
}

function rankReq(kind) {
  return `@js:\nreturn '${API_BASE}/qrank?kind=${kind}&page=' + String(page || 1);`;
}

function catReq(sort) {
  return `@js:
var i = {};
try { if (typeof infoMap !== 'undefined' && infoMap) i = infoMap; } catch (e) {}
var cat = String(i['\\u5206\\u7c7b'] || '\\u7384\\u5e7b');
var st  = String(i['\\u72b6\\u6001'] || '\\u5168\\u90e8');
if (!cat) cat = '\\u7384\\u5e7b';
if (!st) st = '\\u5168\\u90e8';
return '${API_BASE}/cat?cat=' + encodeURIComponent(cat) +
       '&sort=${sort}&state=' + encodeURIComponent(st) +
       '&page=' + String(page || 1);`;
}

function buildExplore() {
  const out = [];
  for (const [label, kind] of RANKS) {
    out.push({
      title: label,
      url: API_BASE + '/qrank?kind=' + kind + '&page={{page}}',
      style: { layout_flexGrow: 1, layout_flexBasisPercent: 0.25 },
    });
  }
  out.push({
    title: '分类', type: 'select', chars: CATS, default: '玄幻',
    action: 'MD_reload();',
    style: { layout_flexGrow: 1, layout_flexBasisPercent: 0.5, layout_wrapBefore: true },
  });
  out.push({
    title: '状态', type: 'select', chars: STATES, default: '全部',
    action: 'MD_reload();',
    style: { layout_flexGrow: 1, layout_flexBasisPercent: 0.5 },
  });
  for (const [label, sort] of SORTS) {
    const urlJs =
      "@js:var i2={};try{if(typeof infoMap!=='undefined'&&infoMap)i2=infoMap;}catch(e){}" +
      "var c2=String(i2['\u5206\u7c7b']||'\u7384\u5e7b');" +
      "var s2=String(i2['\u72b6\u6001']||'\u5168\u90e8');" +
      "result='" + API_BASE + "/cat?cat='+encodeURIComponent(c2)+'&sort=" + sort +
      "&state='+encodeURIComponent(s2)+'&page='+String(page||1);";
    out.push({
      title: label, type: 'url', url: urlJs,
      style: { layout_flexGrow: 1, layout_flexBasisPercent: 0.2 },
    });
  }
  return '@js:\nresult = JSON.stringify(' + JSON.stringify(out) + ');';
}

/** 生成香色 2.56.1 结构化源 */
export function buildXiangseSource(hdr) {
  const bw = {};
  let idx = 0;
  for (const [label, kind] of RANKS) bw[label] = bwEntry(hdr, rankReq(kind), idx++);
  for (const [label, sort] of SORTS) bw[label + '\u00b7\u5206\u7c7b'] = bwEntry(hdr, catReq(sort), idx++);

  return {
    '墨阅\u3258': {
      sourceName: '墨阅\u3258',
      sourceUrl: 'https://www.wuxie.qd.je',
      sourceType: 'text',
      enable: 1,
      weight: '9999',
      miniAppVersion: '2.56.1',
      header: JSON.stringify(hdr),
      jsLib: JS_LIB,
      exploreUrl: buildExplore(),
      searchBook: {
        actionID: 'searchBook', parserID: 'DOM', validConfig: '',
        host: 'https://www.wuxie.qd.je',
        httpHeaders: headers(hdr),
        responseFormatType: 'json',
        requestInfo: SEARCH_REQ,
        list: '$.books', name: '$.title', bookName: '$.title',
        author: '$.author', bookUrl: BOOK_URL, detailUrl: BOOK_URL,
        coverUrl: COVER_URL, intro: '$.intro', kind: '$.kind',
        lastChapter: '', wordCount: WORD_COUNT, nextPageUrl: '',
      },
      bookDetail: {
        actionID: 'bookDetail', parserID: 'DOM', validConfig: '',
        host: 'https://www.wuxie.qd.je',
        httpHeaders: headers(hdr),
        responseFormatType: 'json',
        requestInfo: DETAIL_REQ,
        name: '$.title', title: '$.title', author: '$.author',
        coverUrl: '$.coverUrl', intro: '$.intro', kind: '$.kind',
        lastChapter: '$.lastChapter', wordCount: '$.wordsText',
        tocUrl: '/api/c/toc/{{$.id}}',
      },
      // 注意：JSON 源的「列表」必须用 JSONPath（$.chapters），
      // 字段规则再从**每个条目**上取值。用 @js 造列表时，
      // 验证器会把整段当成一个条目，chapterName/url 取不到 —— 实测报
      // 「chapterList first item missing title / missing url」。
      chapterList: {
        actionID: 'chapterList', parserID: 'DOM', validConfig: '',
        host: 'https://www.wuxie.qd.je',
        httpHeaders: headers(hdr),
        responseFormatType: 'json',
        requestInfo: TOC_REQ,
        list: '$.chapters',
        // 香色验证沙箱不注入 jsLib —— 每条字段规则必须自包含，不能调外部函数
        chapterName: "@js:\nvar d = result;\nif (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }\nif (!d || typeof d !== 'object') return '';\nvar t = d.title;\nif (t === undefined || t === null || t === '') { t = '\\u7b2c' + String(d.seq || 1) + '\\u7ae0'; }\nreturn String(t);",
        title: "@js:\nvar d = result;\nif (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }\nif (!d || typeof d !== 'object') return '';\nvar t = d.title;\nif (t === undefined || t === null || t === '') { t = '\\u7b2c' + String(d.seq || 1) + '\\u7ae0'; }\nreturn String(t);",
        chapterUrl: "@js:\nvar d = result;\nif (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }\nif (!d || typeof d !== 'object') return '';\nvar bid = String(d.bookId || '');\nvar cid = String(d.id || '');\nif (!cid) return '';\nvar v = d.vip;\nvar vip = (v === true || v === 'True' || v === 'true' || v === 1) ? 1 : 0;\nreturn '${API_BASE}/book-content?bookId=' + bid + '&chapterId=' + cid + '&chapterTime=' + String(d.published || 0) + '&vip=' + vip;",
        url: "@js:\nvar d = result;\nif (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }\nif (!d || typeof d !== 'object') return '';\nvar bid = String(d.bookId || '');\nvar cid = String(d.id || '');\nif (!cid) return '';\nvar v = d.vip;\nvar vip = (v === true || v === 'True' || v === 'true' || v === 1) ? 1 : 0;\nreturn '${API_BASE}/book-content?bookId=' + bid + '&chapterId=' + cid + '&chapterTime=' + String(d.published || 0) + '&vip=' + vip;",
        isVip: "@js:\nvar d = result;\nif (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }\nif (!d || typeof d !== 'object') return '0';\nvar v = d.vip;\nreturn (v === true || v === 'True' || v === 'true' || v === 1) ? '1' : '0';",
        updateTime: '$.updateTime',
        nextPageUrl: '',
      },
      chapterContent: {
        actionID: 'chapterContent', parserID: 'DOM', validConfig: '',
        host: 'https://www.wuxie.qd.je',
        httpHeaders: headers(hdr),
        responseFormatType: 'json',
        requestInfo: CONTENT_REQ,
        content: CONTENT_BODY,
      },
      bookWorld: bw,
    },
  };
}

// ---------------------------------------------------------------- 轻悦源
const L_JS_LIB = `function MDJ(v) {
  try {
    if (v && typeof v === 'object') return v;
    return JSON.parse(String(v == null ? '' : v));
  } catch (e) { return null; }
}
function MDs(v) { return (v === undefined || v === null) ? '' : String(v); }
function MDbid(v) {
  var s = MDs(v);
  var m = s.match(/\\/book\\/([0-9]{4,})/);
  if (m) return m[1];
  m = s.match(/\\/toc\\/([0-9]{4,})/);
  if (m) return m[1];
  m = s.match(/bookId=([0-9]{4,})/);
  if (m) return m[1];
  m = s.match(/([0-9]{4,})/);
  return m ? m[1] : '';
}
function MDbookRow(b) {
  if (!b || typeof b !== 'object') return '';
  var id = MDs(b.id);
  if (!id) return '';
  return JSON.stringify({
    name: MDs(b.title || b.name),
    author: MDs(b.author || b.authorName),
    bookUrl: '${API_BASE}/book/' + id,
    coverUrl: MDs(b.coverUrl),
    intro: MDs(b.intro),
    kind: MDs(b.kind || b.catName),
    lastChapter: MDs(b.lastChapter),
    wordCount: MDs(b.wordsText)
  });
}
function MDbody(d) {
  if (!d || typeof d !== 'object') return '';
  if (d.code) return '';
  var b = MDs(d.body || d.content);
  if (!b) return '';
  if (b.indexOf('\\u4e66\\u6e90\\u9700\\u8981\\u66f4\\u65b0') >= 0) return '';
  if (b.indexOf('\\u6b63\\u6587\\u7ae0\\u8282\\u4ec5\\u5bf9\\u5df2\\u5f00\\u901a') >= 0) return '';
  if (d.locked === true || d.locked === 'True' || d.locked === 'true') {
    return '\\uff3b\\u672c\\u7ae0\\u6682\\u4e0d\\u53ef\\u8bfb\\uff1a' + MDs(d.reason) + '\\uff3d';
  }
  b = b.replace(/\\r\\n?/g, '\\n').replace(/[\\u00a0\\u3000]/g, ' ');
  var lines = b.split('\\n'), out = [];
  for (var i = 0; i < lines.length; i++) {
    out.push(lines[i].replace(/^[ \\t]+|[ \\t]+$/g, ''));
  }
  return out.join('\\n').replace(/\\n{3,}/g, '\\n\\n').replace(/^\\s+|\\s+$/g, '');
}`;

const L_SEARCH = `@js:
var k = '';
try { if (typeof key !== 'undefined' && key != null) k = String(key); } catch (e) {}
if (!k) { try { if (typeof keyWord !== 'undefined' && keyWord != null) k = String(keyWord); } catch (e1) {} }
if (!k) { try { if (typeof params !== 'undefined' && params && params.keyWord != null) k = String(params.keyWord); } catch (e2) {} }
var p = 1;
try { if (typeof page !== 'undefined' && page != null) p = parseInt(String(page), 10) || 1; } catch (e3) {}
if (p <= 0) p = 1;
return '${API_BASE}/search?key=' + encodeURIComponent(k) + '&page=' + p;`;

const L_BOOK_LIST = `@js:
var d = MDJ(result);
if (!d) return [];
var arr = d.books || d.list || [];
if (!arr || !arr.length) return [];
var out = [];
for (var i = 0; i < arr.length; i++) {
  var row = MDbookRow(arr[i]);
  if (row) out.push(row);
}
return out;`;

const L_TOC_LIST = `@js:
var d = MDJ(result);
if (!d) return [];
var arr = d.chapters || d.list || [];
if (!arr || !arr.length) return [];
var bid = MDs(d.bookId);
if (!bid && arr[0]) bid = MDs(arr[0].bookId);
var out = [];
for (var i = 0; i < arr.length; i++) {
  var c = arr[i] || {};
  var cid = MDs(c.id);
  if (!cid) continue;
  var b2 = MDs(c.bookId) || bid;
  var v = c.vip;
  var vip = (v === true || v === 'True' || v === 'true' || v === 1) ? 1 : 0;
  out.push(JSON.stringify({
    chapterName: MDs(c.title) || ('\\u7b2c' + (i + 1) + '\\u7ae0'),
    chapterUrl: '${API_BASE}/book-content?bookId=' + b2 +
                '&chapterId=' + cid +
                '&chapterTime=' + MDs(c.published || 0) +
                '&vip=' + vip,
    isVip: vip,
    updateTime: MDs(c.updateTime)
  }));
}
return out;`;

// 轻悦版：bookList 返回**对象数组**（不是 JSON 字符串），
// 字段规则 @js 自包含地从 result 取值。
const L_BOOK_OBJ = `@js:
var d = MDJ(result);
if (!d) return [];
var arr = d.books || d.list || [];
if (!arr || !arr.length) return [];
var out = [];
for (var i = 0; i < arr.length; i++) {
  var b = arr[i];
  if (!b || typeof b !== 'object') continue;
  var id = MDs(b.id);
  if (!id) continue;
  out.push({
    name: MDs(b.title || b.name),
    author: MDs(b.author || b.authorName),
    bookUrl: '${API_BASE}/book/' + id,
    coverUrl: MDs(b.coverUrl),
    intro: MDs(b.intro),
    kind: MDs(b.kind || b.catName),
    lastChapter: MDs(b.lastChapter),
    wordCount: MDs(b.wordsText)
  });
}
return out;`;

const L_PICK = `var d = result;
if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
if (!d || typeof d !== 'object') return '';`;

const L_NAME = `@js:
${L_PICK}
return MDs(d.name || d.title);`;

const L_AUTHOR = `@js:
${L_PICK}
return MDs(d.author || d.authorName);`;

const L_COVER = `@js:
${L_PICK}
return MDs(d.coverUrl);`;

const L_INTRO = `@js:
${L_PICK}
return MDs(d.intro);`;

const L_KIND = `@js:
${L_PICK}
return MDs(d.kind || d.catName);`;

const L_LAST = `@js:
${L_PICK}
return MDs(d.lastChapter);`;

const L_WORDS = `@js:
${L_PICK}
return MDs(d.wordCount);`;

const L_BOOK_URL = `@js:
${L_PICK}
return MDs(d.bookUrl);`;

function lf(expr, fb = "''") {
  return `@js:
var d = MDJ(result);
if (!d) return ${fb};
return ${expr};`;
}

const L_TOC_URL = `@js:
var d = MDJ(result);
var id = '';
if (d) id = MDs(d.id);
if (!id) { try { id = MDbid(String(result == null ? '' : result)); } catch (e) {} }
if (!id) id = MDbid(String(baseUrl == null ? '' : baseUrl));
if (!id) return '';
return '${API_BASE}/toc/' + id;`;

/** 生成轻悦时光（Legado 容器）源 */
export function buildLegadoSource(hdr) {
  const items = [];
  for (const [label, kind] of RANKS) {
    items.push({ title: label, url: API_BASE + '/qrank?kind=' + kind + '&page={{page}}' });
  }
  for (const cat of CATS) {
    for (const st of STATES) {
      items.push({
        title: cat + '\u00b7' + st,
        url: API_BASE + '/cat?cat=' + encodeURIComponent(cat) +
             '&sort=default&state=' + encodeURIComponent(st) + '&page={{page}}',
      });
    }
  }
  for (const [label, sort] of SORTS) {
    items.push({
      title: '\u5168\u7ad9\u00b7' + label,
      url: API_BASE + '/cat?cat=&sort=' + sort + '&state=&page={{page}}',
    });
  }

  const explore = '@js:\nreturn JSON.stringify(' + JSON.stringify(items) + ');';

  return [{
    bookSourceComment: '\u514d\u767b\u5f55\u76f4\u8fde\uff0c\u51ed\u8bc1\u89c1 header',
    bookSourceGroup: '\u{1F352}\u4e2a\u4eba',
    bookSourceName: '\u{1F4D6}\u58a8\u9605\u00b7\u514d\u767b\u5f55',
    bookSourceType: 0,
    bookSourceUrl: 'https://www.wuxie.qd.je',
    concurrentRate: '500',
    customOrder: 0,
    enabled: true,
    enabledCookieJar: false,
    enabledExplore: true,
    header: JSON.stringify(hdr),
    jsLib: L_JS_LIB,
    lastUpdateTime: Date.now(),
    respondTime: 180000,
    searchUrl: L_SEARCH,
    exploreUrl: explore,
    // 轻悦：bookList 返回 JSON 字符串数组，子字段用裸名读取。
    // 但 bookUrl 需要「从字符串数组项里再取出 id 拼 URL」，裸名做不到，
    // 所以这里对 bookList 改成「返回对象数组」+ 字段规则 @js 自包含。
    ruleSearch: {
      bookList: L_BOOK_OBJ, name: L_NAME, author: L_AUTHOR,
      bookUrl: L_BOOK_URL, coverUrl: L_COVER, intro: L_INTRO,
      kind: L_KIND, lastChapter: L_LAST, wordCount: L_WORDS,
    },
    ruleExplore: {
      bookList: L_BOOK_OBJ, name: L_NAME, author: L_AUTHOR,
      bookUrl: L_BOOK_URL, coverUrl: L_COVER, intro: L_INTRO,
      kind: L_KIND, lastChapter: L_LAST, wordCount: L_WORDS,
    },
    ruleBookInfo: {
      name: lf('MDs(d.title || d.name)'),
      author: lf('MDs(d.author || d.authorName)'),
      coverUrl: lf('MDs(d.coverUrl)'),
      intro: lf('MDs(d.intro)'),
      kind: lf('MDs(d.kind || d.kindText || d.catName)'),
      lastChapter: lf('MDs(d.lastChapter)'),
      wordCount: lf('MDs(d.wordsText)'),
      tocUrl: L_TOC_URL,
    },
    // 轻悦：chapterList 返回 JSON 字符串数组，子字段用 @js 自解析，
    // 这样裸名/对象两种求值环境都能工作（裸名在部分实现里读不到）。
    ruleToc: {
      chapterList: L_TOC_LIST,
      chapterName: `@js:
${L_PICK}
return MDs(d.chapterName);`,
      chapterUrl: `@js:
${L_PICK}
return MDs(d.chapterUrl);`,
      isVip: `@js:
${L_PICK}
return MDs(d.isVip);`,
      updateTime: `@js:
${L_PICK}
return MDs(d.updateTime);`,
    },
    ruleContent: { content: '@js:\nvar d = MDJ(result);\nif (d) return MDbody(d);\nreturn \'\';' },
    variable: {},
  }];
}
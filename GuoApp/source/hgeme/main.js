// 观影小站（观影 / HGE）站源模块
// 站点需要登录，域名较多（在 挂了.com 发布新域名），提供磁力与在线播放。
// 运行环境为 goja：无 fetch/URL/TextEncoder，模块函数必须同步返回。

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PAGE_LIMIT = 4 * 1024 * 1024;
const AJAX_LIMIT = 2 * 1024 * 1024;
const REQUEST_TIMEOUT = 16000;
const POW_FRESH_MS = 115000;
const POW_MIN_DELAY_MS = 1500;
const MAGNET_GAP_MS = 1100;
const MAGNET_CACHE_MS = 6 * 60 * 60 * 1000;
const RESOURCE_CACHE_MS = 3 * 60 * 1000;
const DISCOVER_TTL_MS = 6 * 60 * 60 * 1000;
const IMG_HOST_DEFAULT = "https://img.1234cdn.com";
const MAX_MAGNET_CHAPTERS = 120;
const MAX_ONLINE_LINES = 4;
const MAX_ONLINE_CHAPTERS = 400;

const PUBLISH_URL = "https://www.xn--ykq321c.com/check.js";
const PUBLISH_REFERER = "https://www.xn--ykq321c.com/";

const STATIC_WWW_HOSTS = [
  "www.hgeme.org",
  "www.hgeme.com",
  "www.hgeme.net",
  "www.xn--wcv59z.com",
  "www.xn--kivn76b41nnhi.com",
  "www.xn--10vr61a3xc5x3b.com",
  "www.xn--vcsx1ip8b8w4i.com",
  "www.xn--74qz10cqsltibh40akss.com",
];

// 已知中文域名 → punycode（与发布页当前列表对应，避免依赖运行环境 IDN 转换）
const IDN_MAP = {
  "教父.com": "xn--wcv59z.com",
  "星际穿越.com": "xn--kivn76b41nnhi.com",
  "盗梦空间.com": "xn--10vr61a3xc5x3b.com",
  "黑客帝国.com": "xn--vcsx1ip8b8w4i.com",
  "肖申克的救赎.com": "xn--74qz10cqsltibh40akss.com",
  "阿甘正传.com": "xn--dpqv20e8ug6r8a.com",
};

const STATIC_BARE_SET = {};
for (let i = 0; i < STATIC_WWW_HOSTS.length; i++) {
  const full = STATIC_WWW_HOSTS[i];
  STATIC_BARE_SET[full] = true;
  STATIC_BARE_SET[full.replace(/^www\./, "")] = true;
}

const CATEGORY_LIST = [
  { id: "mv", name: "电影" },
  { id: "tv", name: "剧集" },
  { id: "ac", name: "动漫" },
];
const DIR_NAMES = { mv: "电影", tv: "剧集", ac: "动漫" };
const DIR_SET = { mv: true, tv: true, ac: true };

const PLAYLIST_ORDER = ["暴风", "如意", "奇异", "天堂", "非凡", "牛牛", "ikun", "量子", "淘片", "无尽", "光速", "红牛", "猫眼", "西瓜"];

const WORD_DICT = ["美国", "大陆", "日本", "剧情", "科幻", "动作", "喜剧", "爱情", "冒险", "犯罪", "悬疑", "儿童", "歌舞", "音乐", "奇幻", "动画", "恐怖", "惊悚", "丧尸", "战争", "传记", "纪录", "西部", "灾难", "古装", "武侠", "家庭", "短片", "校园", "文艺", "运动", "青春", "同性", "励志", "人性", "美食", "女性", "治愈", "历史", "真人秀", "脱口秀", "萌系", "日常", "热血", "机战", "游戏", "情色", "搞笑", "恋爱", "后宫", "百合", "基腐", "致郁", "异世界", "泡面", "战斗", "加拿大", "香港", "台湾", "韩国", "印度", "德国", "法国", "英国", "意大利", "巴西", "泰国", "澳大利亚", "荷兰", "西班牙", "墨西哥"];
const PREVIEW_WORDS = ["预告", "高清", "标清", "低清", "抢先版"];

const NAMED_ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&#39;": "'", "&nbsp;": " ", "&lrm;": "", "&rlm;": "" };

// ---------------- 基础工具 ----------------

function isArray(value) {
  return Object.prototype.toString.call(value) === "[object Array]";
}

function isObject(value) {
  return value !== null && typeof value === "object" && !isArray(value);
}

function trimText(value) {
  return String(value == null ? "" : value).replace(/^\s+|\s+$/g, "");
}

function unescapeHtml(text) {
  let out = String(text == null ? "" : text);
  for (let round = 0; round < 3; round++) {
    const next = out
      .replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp|lrm|rlm);/g, function (entity) {
        return NAMED_ENTITIES[entity] != null ? NAMED_ENTITIES[entity] : entity;
      })
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, hex) {
        let code = parseInt(hex, 16);
        return isFinite(code) ? fromCodePointSafe(code) : "";
      })
      .replace(/&#(\d+);/g, function (_, dec) {
        let code = parseInt(dec, 10);
        return isFinite(code) ? fromCodePointSafe(code) : "";
      });
    if (next === out) break;
    out = next;
  }
  return out;
}

function clean(text) {
  if (text == null) return "";
  return unescapeHtml(String(text).replace(/<[^>]*>/g, " "))
    .replace(/\u3000/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^\s+|\s+$/g, "");
}

function fromCodePointSafe(code) {
  if (code <= 0xffff) return String.fromCharCode(code);
  const v = code - 0x10000;
  return String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff));
}

function pad2(n) {
  n = parseInt(n, 10);
  if (!isFinite(n)) return "00";
  return n < 10 ? "0" + n : String(n);
}

function parseJson(text) {
  try {
    return JSON.parse(String(text == null ? "" : text));
  } catch (e) {
    return null;
  }
}

function bodyText(response) {
  if (!response) return "";
  const body = response.body;
  if (typeof body === "string") return body;
  if (body == null) return "";
  try {
    return host.utf8Decode(body);
  } catch (e) {
    return String(body);
  }
}

function headerValues(headers, name) {
  if (!headers) return [];
  const lower = String(name).toLowerCase();
  const keys = Object.keys(headers);
  for (let i = 0; i < keys.length; i++) {
    if (keys[i].toLowerCase() !== lower) continue;
    const value = headers[keys[i]];
    if (isArray(value)) {
      const out = [];
      for (let j = 0; j < value.length; j++) out.push(String(value[j]));
      return out;
    }
    return [String(value)];
  }
  return [];
}

function toInt(value) {
  if (value == null || value === "") return NaN;
  const n = Number(String(value).replace(/,/g, "").replace(/\s+/g, ""));
  return isFinite(n) ? Math.floor(n) : NaN;
}

function encodeForm(value) {
  return encodeURIComponent(String(value == null ? "" : value));
}

function cookieHeader(jar) {
  const keys = Object.keys(jar || {});
  const parts = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const value = jar[key];
    if (key && value != null && value !== "" && value !== "deleted") parts.push(key + "=" + value);
  }
  return parts.join("; ");
}

function absorbCookies(ctx, headers) {
  const lines = headerValues(headers, "set-cookie");
  for (let i = 0; i < lines.length; i++) {
    const first = String(lines[i]).split(";")[0];
    const index = first.indexOf("=");
    if (index <= 0) continue;
    const name = trimText(first.slice(0, index));
    const value = trimText(first.slice(index + 1));
    if (!name) continue;
    if (!value || value === "deleted") {
      delete ctx.jar[name];
    } else {
      ctx.jar[name] = value;
    }
  }
}

function cleanLongJar(jar) {
  const out = {};
  const keys = Object.keys(jar || {});
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key === "browser_pow" || key === "browser_verified") continue;
    const value = jar[key];
    if (value == null || value === "" || value === "deleted") continue;
    out[key] = value;
  }
  return out;
}

function parseCookieInput(raw) {
  let text = trimText(raw);
  if (!text) return {};
  text = text.replace(/^cookie\s*:\s*/i, "");
  const out = {};
  const parts = text.split(/[;\r\n]+/);
  for (let i = 0; i < parts.length; i++) {
    const part = trimText(parts[i]);
    if (!part) continue;
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const name = trimText(part.slice(0, index));
    let value = trimText(part.slice(index + 1));
    if (value.length >= 2 && value.charAt(0) === '"' && value.charAt(value.length - 1) === '"') {
      value = value.slice(1, -1);
    }
    if (name && value) out[name] = value;
  }
  delete out.browser_pow;
  delete out.browser_verified;
  return out;
}

function loginRequiredError(message) {
  const failure = new Error(message);
  failure.loginRequired = true;
  return failure;
}

// ---------------- Punycode（IDN 兜底） ----------------

function codePointsOf(text) {
  const out = [];
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    let code = s.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
      const low = s.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00);
        i++;
      }
    }
    out.push(code);
  }
  return out;
}

function punycodeAdapt(delta, numPoints, firstTime) {
  delta = firstTime ? Math.floor(delta / 700) : delta >> 1;
  delta += Math.floor(delta / numPoints);
  let k = 0;
  while (delta > 455) {
    delta = Math.floor(delta / 35);
    k += 36;
  }
  return k + Math.floor((36 * delta) / (delta + 38));
}

function punycodeDigit(digit) {
  return String.fromCharCode(digit + 22 + 75 * (digit < 26 ? 1 : 0));
}

function punycodeEncode(unicode) {
  const input = codePointsOf(unicode);
  const base = 36;
  const tMin = 1;
  const tMax = 26;
  const output = [];
  let n = 128;
  let delta = 0;
  let bias = 72;
  let handled = 0;
  for (let i = 0; i < input.length; i++) {
    if (input[i] < 0x80) {
      output.push(String.fromCharCode(input[i]));
      handled++;
    }
  }
  const basicLength = handled;
  if (basicLength > 0) output.push("-");
  while (handled < input.length) {
    let m = 0x7fffffff;
    for (let i = 0; i < input.length; i++) {
      if (input[i] >= n && input[i] < m) m = input[i];
    }
    delta += (m - n) * (handled + 1);
    if (delta > 0x7fffffff) throw new Error("IDN 编码失败");
    n = m;
    for (let i = 0; i < input.length; i++) {
      const c = input[i];
      if (c < n) {
        delta++;
        if (delta > 0x7fffffff) throw new Error("IDN 编码失败");
      }
      if (c === n) {
        let q = delta;
        for (let k = base; ; k += base) {
          const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
          if (q < t) break;
          output.push(punycodeDigit(t + ((q - t) % (base - t))));
          q = Math.floor((q - t) / (base - t));
        }
        output.push(punycodeDigit(q));
        bias = punycodeAdapt(delta, handled + 1, handled === basicLength);
        delta = 0;
        handled++;
      }
    }
    delta++;
    n++;
  }
  return output.join("");
}

function idnToAscii(hostname) {
  let host = trimText(hostname).toLowerCase();
  host = host.replace(/^https?:\/\//, "").split("/")[0].split("?")[0].split("#")[0];
  host = host.replace(/:\d+$/, "").replace(/\.$/, "");
  if (!host) return "";
  if (/^[a-z0-9.-]+$/.test(host)) return host;
  const hasWww = host.indexOf("www.") === 0;
  const bare = hasWww ? host.slice(4) : host;
  if (IDN_MAP[bare]) return (hasWww ? "www." : "") + IDN_MAP[bare];
  const labels = host.split(".");
  const out = [];
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    if (!label) continue;
    if (/^[a-z0-9-]+$/.test(label)) {
      out.push(label);
    } else {
      try {
        out.push("xn--" + punycodeEncode(label));
      } catch (e) {
        return "";
      }
    }
  }
  return out.join(".");
}

// ---------------- 页面 _obj 提取 ----------------

function extractObj(html, name) {
  const src = typeof html === "string" ? html : String(html == null ? "" : html);
  if (!src) return null;
  const patterns = ["_obj." + name + "=", "_obj." + name + " =", "_obj." + name + "\n="];
  let start = -1;
  for (let i = 0; i < patterns.length && start < 0; i++) start = src.indexOf(patterns[i]);
  if (start < 0) {
    const reg = new RegExp("_obj\\s*\\.\\s*" + name + "\\s*=");
    const match = reg.exec(src);
    if (!match) return null;
    start = match.index + match[0].length;
  } else {
    start = src.indexOf("=", start) + 1;
  }
  let i = start;
  while (i < src.length && /\s/.test(src.charAt(i))) i++;
  const ch = src.charAt(i);
  if (ch !== "{" && ch !== "[") {
    // 数字/字符串等简单值
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let esc = false;
      for (let j = i + 1; j < src.length; j++) {
        const c = src.charAt(j);
        if (esc) {
          esc = false;
          continue;
        }
        if (c === "\\") {
          esc = true;
          continue;
        }
        if (c === quote) {
          const raw = src.slice(i, j + 1);
          if (quote === '"') return parseJson(raw);
          try {
            return JSON.parse('"' + raw.slice(1, -1).replace(/"/g, '\\"') + '"');
          } catch (e) {
            return null;
          }
        }
      }
    }
    const match = src.slice(i).match(/^(?:true|false|null|-?\d+(?:\.\d+)?)/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (e) {
        return null;
      }
    }
    return null;
  }
  const stack = [];
  let inStr = false;
  let esc = false;
  for (let c = i; c < src.length; c++) {
    const cur = src.charAt(c);
    if (inStr) {
      if (esc) {
        esc = false;
      } else if (cur === "\\") {
        esc = true;
      } else if (cur === '"') {
        inStr = false;
      }
      continue;
    }
    if (cur === '"') {
      inStr = true;
      continue;
    }
    if (cur === "{" || cur === "[") {
      stack.push(cur);
      continue;
    }
    if (cur === "}" || cur === "]") {
      const want = stack.length ? (stack[stack.length - 1] === "{" ? "}" : "]") : "";
      if (cur !== want) return null;
      stack.pop();
      if (!stack.length) {
        let raw = src.slice(i, c + 1);
        let value = parseJson(raw);
        if (value == null) {
          // 容忍站点偶尔输出的 JS 字面量（尾逗号 / 单引号 / \/）
          raw = raw.replace(/\\\//g, "/").replace(/,\s*([}\]])/g, "$1");
          value = parseJson(raw);
        }
        return value;
      }
    }
  }
  return null;
}

function extractHeader(html) {
  const header = extractObj(html, "header");
  return isObject(header) ? header : null;
}

function extractNickname(html) {
  const header = extractHeader(html);
  if (!header || !header.u || !isObject(header.u)) return "";
  const user = header.u;
  return clean(user.n || user.username || user.name || user.nickname || "");
}

function pageInfoOf(html) {
  const page = extractObj(html, "page");
  return isObject(page) ? page : {};
}

function hasMoreFromPage(pageObj, page) {
  const pages = toInt(pageObj && (pageObj.pages != null ? pageObj.pages : pageObj.totalPages != null ? pageObj.totalPages : pageObj.pagecount));
  if (isFinite(pages) && pages > 0) return pages > page;
  return false;
}

// ---------------- 时间 / 清晰度 / 标签 / 大小 ----------------

function formatListedAt(raw) {
  let s = clean(raw);
  if (!s) return "";
  let match = s.match(/(\d{4})[-\/年](\d{1,2})[-\/月](\d{1,2})/);
  if (match) return match[1] + "/" + pad2(match[2]) + "/" + pad2(match[3]);
  if (/^\d{10}$/.test(s)) {
    const d = new Date(parseInt(s, 10) * 1000);
    return d.getFullYear() + "/" + pad2(d.getMonth() + 1) + "/" + pad2(d.getDate());
  }
  if (/^\d{13}$/.test(s)) {
    const d = new Date(parseInt(s, 10));
    return d.getFullYear() + "/" + pad2(d.getMonth() + 1) + "/" + pad2(d.getDate());
  }
  const now = new Date();
  let days = 0;
  let matched = true;
  if (/刚刚|今天|今日|分钟前|小时前/.test(s)) {
    days = 0;
  } else if (/昨天/.test(s)) {
    days = 1;
  } else if (/前天/.test(s)) {
    days = 2;
  } else {
    match = s.match(/(\d+)\s*(秒|分钟|分|小时|时|天|日|周|星期|个月|月|年)前/);
    if (match) {
      const n = parseInt(match[1], 10);
      const unit = match[2];
      if (unit === "秒" || unit === "分钟" || unit === "分" || unit === "小时" || unit === "时") days = 0;
      else if (unit === "天" || unit === "日") days = n;
      else if (unit === "周" || unit === "星期") days = n * 7;
      else if (unit === "个月" || unit === "月") days = n * 30;
      else if (unit === "年") days = n * 365;
    } else {
      matched = false;
    }
  }
  if (!matched) return "";
  const d = new Date(now.getTime() - days * 86400000);
  return d.getFullYear() + "/" + pad2(d.getMonth() + 1) + "/" + pad2(d.getDate());
}

function parseResolution(text) {
  const s = String(text || "");
  if (/\b8k\b|4320p/i.test(s)) return "8K";
  if (/2160p|\b4k\b|\buhd\b/i.test(s)) return "4K";
  if (/1080p|1080i/i.test(s)) return "1080P";
  if (/720p/i.test(s)) return "720P";
  if (/480p/i.test(s)) return "480P";
  if (/360p/i.test(s)) return "360P";
  return "";
}

function parseTags(text) {
  const s = String(text || "");
  const tags = [];
  function add(tag) {
    if (tag && tags.indexOf(tag) < 0) tags.push(tag);
  }
  if (/中英双字|中英字幕|中英双语|双语字幕|简繁字幕|简英字幕|中英/.test(s)) {
    add("中字");
    add("中英字幕");
  } else if (/中字|简中|繁中|简繁|中文|双字|字幕/.test(s)) {
    add("中字");
  }
  if (/国语|普通话|国配/.test(s)) add("国语");
  if (/粤语|广东话|粤配/.test(s)) add("粤语");
  if (/英语|英文/.test(s)) add("英语");
  if (/日语|日文/.test(s)) add("日语");
  if (/韩语|韩文/.test(s)) add("韩语");
  if (/法语|法文/.test(s)) add("法语");
  if (/德语|德文/.test(s)) add("德语");
  if (/泰语|泰文/.test(s)) add("泰语");
  if (/俄语|俄文/.test(s)) add("俄语");
  if (/西班牙语/.test(s)) add("西班牙语");
  if (/无对白/.test(s)) add("无对白");
  return tags;
}

function parseSizeBytes(text) {
  const s = String(text || "").replace(/,/g, "").replace(/\s+/g, "");
  const match = s.match(/([\d.]+)\s*(TB|GB|MB|KB|B|T|G|M|K)/i);
  if (!match) return 0;
  const value = parseFloat(match[1]);
  if (!isFinite(value) || value <= 0) return 0;
  const unit = match[2].toUpperCase();
  const factor =
    unit === "TB" || unit === "T" ? 1024 * 1024 * 1024 * 1024 :
    unit === "GB" || unit === "G" ? 1024 * 1024 * 1024 :
    unit === "MB" || unit === "M" ? 1024 * 1024 :
    unit === "KB" || unit === "K" ? 1024 : 1;
  return Math.round(value * factor);
}

function coverUrl(dir, id, size) {
  dir = String(dir || "mv");
  id = String(id || "");
  if (!id) return "";
  return IMG_HOST_DEFAULT + "/img/" + encodeURIComponent(dir) + "/" + encodeURIComponent(id) + "/" + (size || 256) + ".webp";
}

// ---------------- 列表 / 搜索解析 ----------------

function toDir(value, fallback) {
  const s = String(value == null ? "" : value).toLowerCase();
  if (s === "1" || s === "mv" || s === "movie") return "mv";
  if (s === "2" || s === "tv" || s === "drama" || s === "series") return "tv";
  if (s === "3" || s === "ac" || s === "anime") return "ac";
  return DIR_SET[fallback] ? fallback : "mv";
}

function atValue(arr, index) {
  if (isArray(arr)) return arr[index];
  if (index === 0) return arr;
  return undefined;
}

function mapWords(arr) {
  if (!isArray(arr)) return [];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    let value = arr[i];
    if (value == null || value === "" || value === 0) continue;
    if (i > 0) {
      const mapped = WORD_DICT[Number(value)];
      if (mapped) value = mapped;
    }
    out.push(String(value));
  }
  return out;
}

function epText(raw, dir) {
  if (raw == null || raw === "") return "";
  const n = Number(raw);
  if (!isFinite(n)) return String(raw);
  if (dir === "mv" || n === 0) return PREVIEW_WORDS[n] || String(raw);
  return n < 1 ? "更至" + Math.abs(n) + "集" : n + "集全";
}

function makeListItem(dir, id, title, remark, extra) {
  dir = toDir(dir, "mv");
  id = String(id || "");
  title = clean(title) || "未命名";
  const sourceId = dir + ":" + id;
  const item = {
    id: host.dramaId(sourceId),
    source: host.source,
    sourceId: sourceId,
    title: title,
    name: title,
    cover: coverUrl(dir, id, 256),
    desc: clean(remark || ""),
    intro: clean(remark || ""),
    categoryName: DIR_NAMES[dir],
    remark: clean(remark || ""),
  };
  if (extra) {
    for (const key in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, key) && extra[key] !== "" && extra[key] != null) item[key] = extra[key];
    }
  }
  return item;
}

function parseInlist(inlist, fallbackDir, page, pageObj) {
  const items = [];
  if (!inlist) return { items: items, hasMore: false };
  if (isArray(inlist)) {
    // 极少数版本直接给出行对象数组
    for (let i = 0; i < inlist.length; i++) {
      const row = inlist[i];
      if (!isObject(row)) continue;
      const id = String(row.i != null ? row.i : row.id != null ? row.id : "");
      const title = clean(row.t != null ? row.t : row.title);
      if (!id || !title) continue;
      const dir = toDir(row.d != null ? row.d : row.dir != null ? row.dir : row.ty, fallbackDir);
      const remark = [row.q, row.g ? epText(row.g, dir) : ""].filter(Boolean).join(" · ");
      items.push(makeListItem(dir, id, title, remark, {}));
    }
    return { items: items, hasMore: hasMoreFromPage(pageObj, page) };
  }
  if (!isObject(inlist)) return { items: items, hasMore: false };

  const ids = inlist.i != null ? inlist.i : inlist.id != null ? inlist.id : inlist.ids;
  const titles = inlist.t != null ? inlist.t : inlist.title != null ? inlist.title : inlist.titles;
  if (!isArray(ids) || !ids.length) return { items: items, hasMore: false };
  const dirs = inlist.d != null ? inlist.d : inlist.dir != null ? inlist.dir : inlist.dirs;
  const defaultDir = toDir(inlist.ty, fallbackDir);
  const tyList = inlist.ty;

  const seen = {};
  for (let idx = 0; idx < ids.length; idx++) {
    const id = String(ids[idx] == null ? "" : ids[idx]);
    const title = clean(atValue(titles, idx));
    if (!id || !title) continue;
    let dir;
    if (isArray(dirs)) dir = toDir(dirs[idx], defaultDir);
    else if (typeof dirs === "string" && dirs) dir = toDir(dirs, defaultDir);
    else if (isArray(tyList)) dir = toDir(tyList[idx], defaultDir);
    else if (tyList != null) dir = toDir(tyList, defaultDir);
    else dir = defaultDir;
    const key = dir + ":" + id;
    if (seen[key]) continue;
    seen[key] = true;

    const words = mapWords(isArray(inlist.a) ? inlist.a[idx] : null);
    const qualityRaw = isArray(inlist.q) ? inlist.q[idx] : "";
    const quality = isArray(qualityRaw) ? qualityRaw.map(clean).filter(Boolean).join(" ") : clean(qualityRaw);
    const ep = epText(isArray(inlist.g) ? inlist.g[idx] : null, dir);
    const counts = [];
    if (isArray(inlist.b) && toInt(inlist.b[idx]) > 0) counts.push("磁" + toInt(inlist.b[idx]));
    if (isArray(inlist.w) && toInt(inlist.w[idx]) > 0) counts.push("盘" + toInt(inlist.w[idx]));
    if (isArray(inlist.z) && toInt(inlist.z[idx]) > 0) counts.push("播" + toInt(inlist.z[idx]));
    const lines = [quality, ep].concat(counts).filter(Boolean).join(" · ");
    const wordText = words.join(" / ");
    const remark = dir === "mv" ? (wordText || lines) : (lines || words.slice(1).join(" / "));
    const year = words.length && /^(19|20)\d{2}$/.test(words[0]) ? words[0] : "";
    const extra = {};
    if (year) extra.onlineDate = year;
    if (words.length > 1) extra.tags = words.slice(1, 6);
    items.push(makeListItem(dir, id, title, remark, extra));
  }
  return { items: items, hasMore: hasMoreFromPage(pageObj, page) };
}

// 首页 _obj.inlist 是三组「最近更新」（电影/剧集/动漫各一组），每组自带 ty 与
// 平行数组 i/t/q/a/g/r；与分类页 inlist 的行结构不同（g 为「全8集/预告」等状态串）。
function parseHomeGroups(groups) {
  if (!isArray(groups)) return null;
  const items = [];
  const seen = {};
  for (let gi = 0; gi < groups.length; gi++) {
    const group = groups[gi];
    if (!isObject(group)) continue;
    const dir = toDir(group.ty != null ? group.ty : group.d, "mv");
    const ids = group.i != null ? group.i : group.id;
    const titles = group.t != null ? group.t : group.title;
    if (!isArray(ids) || !isArray(titles)) continue;
    for (let idx = 0; idx < ids.length; idx++) {
      const id = String(ids[idx] == null ? "" : ids[idx]);
      const title = clean(atValue(titles, idx));
      if (!id || !title || id.indexOf(",") >= 0 || title.indexOf(",") >= 0) continue;
      const key = dir + ":" + id;
      if (seen[key]) continue;
      seen[key] = true;
      const words = mapWords(isArray(group.a) ? group.a[idx] : null);
      const qualityRaw = isArray(group.q) ? group.q[idx] : "";
      const quality = isArray(qualityRaw) ? qualityRaw.map(clean).filter(Boolean).join(" ") : clean(qualityRaw);
      const status = epText(isArray(group.g) ? group.g[idx] : null, dir);
      const lines = [quality, status].filter(Boolean).join(" · ");
      const wordText = words.join(" / ");
      const remark = dir === "mv" ? (wordText || lines) : (lines || words.slice(1).join(" / "));
      const year = words.length && /^(19|20)\d{2}$/.test(words[0]) ? words[0] : "";
      const extra = {};
      if (year) extra.onlineDate = year;
      if (words.length > 1) extra.tags = words.slice(1, 6);
      items.push(makeListItem(dir, id, title, remark, extra));
    }
  }
  return { items: items, hasMore: false };
}

function parseSearchHtml(html, page) {
  const pageObj = pageInfoOf(html);
  const search = extractObj(html, "search");
  let l = isObject(search) ? search.l : null;
  if (!isObject(l) && isObject(search) && (isArray(search.i) || isArray(search.title))) l = search;
  if (!l) return { items: [], hasMore: false };
  const ids = l.i != null ? l.i : l.id != null ? l.id : l.ids;
  const titles = l.title != null ? l.title : l.t != null ? l.t : l.titles;
  if (!isArray(ids) || !isArray(titles)) return { items: [], hasMore: false };
  const dirs = l.d != null ? l.d : l.dir != null ? l.dir : l.dirs;
  const years = l.year != null ? l.year : l.years;
  const infos = l.info != null ? l.info : l.infos;
  const types = l.type != null ? l.type : l.types;
  const pf = isObject(l.pf) ? l.pf : {};
  const dbScores = isObject(pf.db) && isArray(pf.db.s) ? pf.db.s : [];
  const imScores = isObject(pf.im) && isArray(pf.im.s) ? pf.im.s : [];
  const items = [];
  const seen = {};
  for (let i = 0; i < ids.length; i++) {
    const id = String(ids[i] == null ? "" : ids[i]);
    const title = clean(atValue(titles, i));
    if (!id || !title) continue;
    const dir = toDir(isArray(dirs) ? dirs[i] : dirs, "mv");
    const key = dir + ":" + id;
    if (seen[key]) continue;
    seen[key] = true;
    const year = clean(atValue(years, i));
    const info = clean(atValue(infos, i));
    let typeName = DIR_NAMES[dir];
    const rawType = clean(atValue(types, i));
    if (rawType && rawType !== "0") typeName = rawType;
    let score = clean(atValue(dbScores, i));
    if (!score) score = clean(atValue(imScores, i));
    const remarkParts = [];
    if (year && year !== "0") remarkParts.push(year);
    if (typeName) remarkParts.push(typeName);
    if (score) remarkParts.push("评分 " + score);
    if (info && info !== year) remarkParts.push(info);
    const remark = remarkParts.join(" · ");
    const extra = {};
    if (year && year !== "0") extra.onlineDate = year;
    if (score) extra.score = score;
    if (info) extra.desc = remark;
    items.push(makeListItem(dir, id, title, remark, extra));
  }
  return { items: items, hasMore: hasMoreFromPage(pageObj, page) };
}

// ---------------- 账号状态 / 会话 ----------------

function loadAccountState() {
  let state = null;
  try {
    const raw = host.loadState("account");
    if (raw) state = parseJson(raw);
  } catch (e) {
    state = null;
  }
  if (!isObject(state)) state = {};
  const jar = {};
  if (isObject(state.jar)) {
    const keys = Object.keys(state.jar);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (key === "browser_pow" || key === "browser_verified") continue;
      if (state.jar[key] != null && state.jar[key] !== "") jar[key] = String(state.jar[key]);
    }
  }
  return {
    jar: jar,
    username: typeof state.username === "string" ? state.username : "",
    password: typeof state.password === "string" ? state.password : "",
    loggedIn: state.loggedIn === true,
    name: typeof state.name === "string" ? state.name : "",
    lastHost: typeof state.lastHost === "string" ? state.lastHost : "",
    discoverAt: typeof state.discoverAt === "number" ? state.discoverAt : 0,
    extraHosts: isArray(state.extraHosts) ? state.extraHosts.filter(function (v) { return typeof v === "string" && v; }) : [],
  };
}

function saveAccountState(state) {
  try {
    host.saveState("account", JSON.stringify({
      jar: state.jar,
      username: state.username,
      password: state.password,
      loggedIn: state.loggedIn === true,
      name: state.name || "",
      lastHost: state.lastHost || "",
      discoverAt: state.discoverAt || 0,
      extraHosts: state.extraHosts || [],
    }));
  } catch (e) {}
}

function runtimeLoad() {
  try {
    const raw = host.cacheGet("hgeme-runtime");
    if (!raw) return null;
    const value = parseJson(raw);
    if (!isObject(value) || !isObject(value.jar)) return null;
    if (!value.verifiedAt || Date.now() - value.verifiedAt >= POW_FRESH_MS) return null;
    return value;
  } catch (e) {
    return null;
  }
}

function runtimeSave(ctx) {
  try {
    if (!ctx.verifiedAt || Date.now() - ctx.verifiedAt >= POW_FRESH_MS) return;
    host.cacheSet("hgeme-runtime", JSON.stringify({
      base: ctx.base,
      jar: ctx.jar,
      verifiedAt: ctx.verifiedAt,
      at: Date.now(),
    }), POW_FRESH_MS);
  } catch (e) {}
}

function hostnameOf(raw) {
  let s = trimText(raw).toLowerCase();
  s = s.replace(/^https?:\/\//, "");
  s = s.split("/")[0].split("?")[0].split("#")[0];
  s = s.replace(/:\d+$/, "").replace(/\.$/, "");
  return s;
}

function addHost(candidates, seen, hostname) {
  let host = hostnameOf(hostname);
  if (!host || !/^[a-z0-9.-]+$/.test(host) || host.indexOf(".") < 0) return;
  const url = "https://" + host;
  if (seen[url]) return;
  seen[url] = true;
  candidates.push(url);
}

function hostCandidates(state) {
  const candidates = [];
  const seen = {};
  if (state.lastHost) addHost(candidates, seen, state.lastHost);
  for (let i = 0; i < STATIC_WWW_HOSTS.length; i++) addHost(candidates, seen, STATIC_WWW_HOSTS[i]);
  if (isArray(state.extraHosts)) {
    for (let i = 0; i < state.extraHosts.length; i++) {
      let host = hostnameOf(state.extraHosts[i]);
      if (host && !/^[a-z0-9.-]+$/.test(host)) host = idnToAscii(host);
      if (host) {
        if (host.indexOf(".") >= 0 && host.split(".").length === 2) addHost(candidates, seen, "www." + host);
        addHost(candidates, seen, host);
      }
    }
  }
  let dynamic = [];
  try {
    dynamic = host.dynamicHosts() || [];
  } catch (e) {
    dynamic = [];
  }
  for (let i = 0; i < dynamic.length; i++) {
    const bare = hostnameOf(dynamic[i]);
    if (!bare) continue;
    if (bare.indexOf("www.") === 0) addHost(candidates, seen, bare);
    else {
      addHost(candidates, seen, "www." + bare);
      addHost(candidates, seen, bare);
    }
  }
  return candidates;
}

function parsePublishedHosts(text) {
  const result = [];
  const seen = {};
  const reg = /https?:\/\/([^\s'"<>\\)，,;]+)/g;
  let match;
  while ((match = reg.exec(String(text || ""))) !== null) {
    let rawHost = match[1].split("/")[0].split("?")[0].split("#")[0];
    if (!rawHost) continue;
    let host = idnToAscii(rawHost);
    if (!host || !/^[a-z0-9.-]+\.[a-z0-9-]+$/.test(host)) continue;
    if (STATIC_BARE_SET[host] || STATIC_BARE_SET[host.replace(/^www\./, "")]) continue;
    if (host.indexOf("www.") !== 0) host = "www." + host;
    if (seen[host]) continue;
    seen[host] = true;
    result.push(host);
  }
  return result;
}

function maybeDiscoverHosts(state) {
  const now = Date.now();
  if (state.discoverAt && now - state.discoverAt < DISCOVER_TTL_MS) return false;
  state.discoverAt = now;
  let text = "";
  try {
    const response = host.fetch({
      url: PUBLISH_URL + "?t=" + now,
      method: "GET",
      headers: {
        "User-Agent": UA,
        "Accept-Language": "zh-CN,zh;q=0.9",
        Referer: PUBLISH_REFERER,
      },
      timeoutMs: 6000,
      limit: 128 * 1024,
      anyStatus: true,
    });
    if (response && response.status >= 200 && response.status < 300) text = bodyText(response);
  } catch (e) {
    host.log("发布页获取新域名失败：" + (e && e.message ? e.message : "网络错误"));
    return false;
  }
  if (!text) return false;
  const newHosts = parsePublishedHosts(text);
  state.extraHosts = newHosts.slice(0, 16);
  const dynamicBare = [];
  const seenBare = {};
  for (let i = 0; i < newHosts.length && dynamicBare.length < 8; i++) {
    const bare = newHosts[i].replace(/^www\./, "");
    if (STATIC_BARE_SET[bare] || seenBare[bare]) continue;
    seenBare[bare] = true;
    dynamicBare.push(bare);
  }
  try {
    const existing = host.dynamicHosts() || [];
    if (dynamicBare.length > 0) {
      const all = [];
      for (let i = 0; i < dynamicBare.length && all.length < 8; i++) all.push(dynamicBare[i]);
      for (let i = 0; i < existing.length && all.length < 8; i++) {
        if (all.indexOf(existing[i]) < 0) all.push(existing[i]);
      }
      host.setDynamicHosts(all);
    } else if (existing.length > 0) {
      host.setDynamicHosts([]);
    }
  } catch (e) {
    host.log("注册动态域名失败：" + (e && e.message ? e.message : "未知错误"));
  }
  return true;
}

function chooseBase(state, candidates) {
  if (candidates.length === 0) throw new Error("没有可用的站点域名");
  if (state.lastHost) {
    const last = "https://" + hostnameOf(state.lastHost);
    if (candidates.indexOf(last) >= 0) return last;
  }
  return candidates[0];
}

function switchHost(ctx) {
  const total = ctx.candidates.length;
  for (let step = 1; step <= total; step++) {
    const nextIndex = (ctx.candidateIndex + step) % total;
    const next = ctx.candidates[nextIndex];
    if (ctx.triedHosts[next]) continue;
    ctx.triedHosts[next] = true;
    ctx.candidateIndex = nextIndex;
    ctx.base = next;
    ctx.state.lastHost = next;
    delete ctx.jar.browser_pow;
    delete ctx.jar.browser_verified;
    ctx.verifiedAt = 0;
    host.log("切换站点域名：" + next);
    return true;
  }
  return false;
}

function sessionRun(fn) {
  return host.exclusive(function () {
    const state = loadAccountState();
    try {
      maybeDiscoverHosts(state);
    } catch (e) {}
    const candidates = hostCandidates(state);
    let base = chooseBase(state, candidates);
    const rt = runtimeLoad();
    let jar = {};
    let verifiedAt = 0;
    if (rt && rt.base === base) {
      const keys = Object.keys(rt.jar || {});
      for (let i = 0; i < keys.length; i++) jar[keys[i]] = String(rt.jar[keys[i]]);
      verifiedAt = rt.verifiedAt;
    } else {
      const keys = Object.keys(state.jar);
      for (let i = 0; i < keys.length; i++) jar[keys[i]] = state.jar[keys[i]];
    }
    let candidateIndex = candidates.indexOf(base);
    if (candidateIndex < 0) candidateIndex = 0;
    const ctx = {
      state: state,
      base: base,
      candidates: candidates,
      candidateIndex: candidateIndex,
      jar: jar,
      verifiedAt: verifiedAt,
      triedHosts: {},
      explicitLogin: false,
      discardSession: false,
      loginTried: 0,
      baseReferer: base + "/",
    };
    ctx.triedHosts[base] = true;
    let result;
    let error = null;
    try {
      result = fn(ctx);
    } catch (e) {
      error = e;
    }
    if (!ctx.discardSession) {
      try {
        state.jar = cleanLongJar(ctx.jar);
        if (ctx.state.lastHost) state.lastHost = ctx.state.lastHost;
        saveAccountState(state);
        runtimeSave(ctx);
      } catch (e) {}
    }
    if (error) throw error;
    return result;
  });
}

// ---------------- 请求 / POW / 登录 ----------------

function rawFetch(ctx, path, options) {
  options = options || {};
  const url = /^https?:\/\//i.test(path) ? path : ctx.base + path;
  const headers = {
    "User-Agent": UA,
    "Accept-Language": "zh-CN,zh;q=0.9",
    Referer: options.referer || (ctx.base + "/"),
  };
  if (options.headers) {
    const hkeys = Object.keys(options.headers);
    for (let i = 0; i < hkeys.length; i++) headers[hkeys[i]] = options.headers[hkeys[i]];
  }
  const ck = cookieHeader(ctx.jar);
  if (ck && options.useCookie !== false) headers.Cookie = ck;
  const request = {
    url: url,
    method: options.method || "GET",
    headers: headers,
    timeoutMs: options.timeoutMs || REQUEST_TIMEOUT,
    limit: options.limit || PAGE_LIMIT,
    anyStatus: true,
  };
  if (options.body != null) request.body = options.body;
  if (options.binary) request.binary = true;
  let response;
  try {
    response = host.fetch(request);
  } catch (e) {
    if (!options.noFailover && switchHost(ctx)) return rawFetch(ctx, path, options);
    throw new Error("连接站点失败：" + (e && e.message ? e.message : "网络错误"));
  }
  absorbCookies(ctx, response && response.headers);
  return response;
}

function isPowText(text) {
  if (!text) return false;
  const s = String(text);
  return s.indexOf("浏览器安全验证") >= 0 ||
    s.indexOf("powSolve-") >= 0 ||
    s.indexOf("pow.worker-") >= 0 ||
    /window\.powChallengeId\s*=/.test(s) ||
    /"code"\s*:\s*419/.test(s) ||
    s.indexOf("浏览器验证已过期") >= 0;
}

function isLoginWallText(text) {
  if (!text) return false;
  const s = String(text);
  if (s.indexOf("未登录，访问受限") >= 0) return true;
  if (s.indexOf("/nologin-") >= 0 || s.indexOf("nologin-") >= 0) return true;
  if (s.indexOf("请登录后继续") >= 0) return true;
  if (/_BT\.PC\.HTML\(['"]?(?:nologin|login)/.test(s)) return true;
  const trimmed = s.replace(/^\s+|\s+$/g, "");
  if (trimmed.indexOf("{") === 0) {
    const data = parseJson(trimmed);
    if (data && Number(data.code) === 403 && /登录/.test(String(data.msg || ""))) return true;
  }
  return false;
}

function isLoginResponse(res) {
  const text = bodyText(res);
  const status = Number(res && res.status ? res.status : 0);
  if (text && isLoginWallText(text)) return true;
  if (status === 403 && (text.trim() === "" || text.trim() === "0")) return true;
  if (status === 401) return true;
  return false;
}

function dropPow(ctx) {
  delete ctx.jar.browser_pow;
  delete ctx.jar.browser_verified;
  ctx.verifiedAt = 0;
}

function performPow(ctx, initialText) {
  let homeText = initialText || "";
  if (!homeText) {
    dropPow(ctx);
    const home = rawFetch(ctx, "/", { noFailover: false });
    homeText = bodyText(home);
  }
  if (!isPowText(homeText)) {
    ctx.verifiedAt = Date.now();
    return homeText;
  }
  let pageId = "";
  const idMatch = homeText.match(/window\.powChallengeId\s*=\s*["']([^"']+)["']/);
  if (idMatch) pageId = idMatch[1];

  const challengeResponse = rawFetch(ctx, "/res/pow", {
    headers: {
      Accept: "application/json",
      "X-Pow-Id": pageId,
    },
    referer: ctx.base + "/",
  });
  const challengeText = bodyText(challengeResponse);
  if (isPowText(challengeText) && challengeText.indexOf("success") < 0) {
    // 挑战接口返回 HTML 也可能是新挑战页，重试一次首页拿新的 pageId
    throw new Error("站点安全验证初始化失败");
  }
  const challenge = parseJson(challengeText);
  if (!challenge || !challenge.N || !challenge.x) {
    throw new Error("站点安全验证返回异常，请稍后重试");
  }
  const steps = parseInt(challenge.t, 10);
  if (!isFinite(steps) || steps <= 0 || steps > 5000000) {
    throw new Error("站点安全验证参数异常，请稍后重试");
  }
  const nHex = trimText(challenge.N).replace(/^0x/i, "");
  const xHex = trimText(challenge.x).replace(/^0x/i, "");
  let modulus;
  let value;
  try {
    modulus = BigInt("0x" + nHex);
    value = BigInt("0x" + xHex);
  } catch (e) {
    throw new Error("站点安全验证参数无效");
  }
  const started = Date.now();
  for (let i = 0; i < steps; i++) {
    value = (value * value) % modulus;
  }
  const cost = Date.now() - started;
  if (cost < POW_MIN_DELAY_MS) {
    try {
      host.sleep(POW_MIN_DELAY_MS - cost);
    } catch (e) {}
  }
  const challengeId = challenge.challenge_id || pageId || "";
  const body = "y=" + value.toString(16) + "&id=" + encodeURIComponent(challengeId);
  const submit = rawFetch(ctx, "/res/pow", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      "X-Pow-Id": pageId || challengeId,
    },
    body: body,
    referer: ctx.base + "/",
  });
  const submitText = bodyText(submit);
  const submitData = parseJson(submitText);
  if (!submitData || submitData.success !== true) {
    throw new Error("站点安全验证未通过，请稍后重试");
  }
  ctx.verifiedAt = Date.now();
  // 验证通过后再取一次首页
  const after = rawFetch(ctx, "/", { noFailover: true });
  return bodyText(after);
}

function ensureVerified(ctx, force) {
  if (!force && ctx.verifiedAt && Date.now() - ctx.verifiedAt < POW_FRESH_MS) return;
  // 先请求首页；若是挑战页就计算 POW
  const home = rawFetch(ctx, "/", { noFailover: false });
  const text = bodyText(home);
  if (isPowText(text)) {
    performPow(ctx, text);
  } else {
    ctx.verifiedAt = Date.now();
  }
}

function request(ctx, path, options) {
  options = options || {};
  let attempts = 0;
  let powRetries = 0;
  let loginRetries = 0;
  let failovers = 0;
  while (attempts < 8) {
    attempts++;
    const response = rawFetch(ctx, path, options);
    const status = Number(response && response.status ? response.status : 0);
    const text = bodyText(response);
    if (isPowText(text) || status === 419) {
      if (powRetries >= 2) throw new Error("站点安全验证未通过，请稍后重试");
      powRetries++;
      performPow(ctx, isPowText(text) ? text : "");
      continue;
    }
    if (status >= 500) {
      if (failovers < 2 && switchHost(ctx)) {
        failovers++;
        continue;
      }
      throw new Error("站点服务异常（HTTP " + status + "），请稍后重试");
    }
    if (isLoginResponse(response)) {
      if (options.allowLoginWall) return response;
      if (loginRetries >= 2) {
        throw loginRequiredError("登录状态已失效，请在模块页重新登录");
      }
      loginRetries++;
      ensureLogin(ctx);
      continue;
    }
    if (options.acceptStatus && options.acceptStatus.indexOf(status) >= 0) return response;
    if (status < 200 || status >= 300) {
      let detail = "";
      const data = parseJson(text);
      if (data && data.msg) detail = "：" + String(data.msg);
      throw new Error("站点请求失败（HTTP " + status + "）" + detail);
    }
    return response;
  }
  throw new Error("站点请求重试次数过多，请稍后重试");
}

function postForm(ctx, path, fields, extraHeaders, referer) {
  const parts = [];
  const keys = Object.keys(fields);
  for (let i = 0; i < keys.length; i++) {
    parts.push(encodeURIComponent(keys[i]) + "=" + encodeURIComponent(fields[keys[i]] == null ? "" : String(fields[keys[i]])));
  }
  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json, text/plain, */*",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (extraHeaders) {
    const hkeys = Object.keys(extraHeaders);
    for (let i = 0; i < hkeys.length; i++) headers[hkeys[i]] = extraHeaders[hkeys[i]];
  }
  return rawFetch(ctx, path, {
    method: "POST",
    headers: headers,
    body: parts.join("&"),
    referer: referer || (ctx.base + "/"),
  });
}

function confirmLoggedIn(ctx, fallbackName) {
  let home = rawFetch(ctx, "/", { noFailover: false });
  let text = bodyText(home);
  if (isPowText(text)) {
    performPow(ctx);
    home = rawFetch(ctx, "/", { noFailover: true });
    text = bodyText(home);
  }
  let logged = !isLoginWallText(text);
  let nickname = extractNickname(text);
  if (!logged) {
    // 有些会话首页缓存滞后，用 /res/historys 再确认
    try {
      const history = rawFetch(ctx, "/res/historys", {
        headers: { Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" },
        referer: ctx.base + "/",
      });
      const htext = bodyText(history).replace(/^\s+|\s+$/g, "");
      if (htext && (htext.charAt(0) === "{" || htext.charAt(0) === "[") && !isLoginWallText(htext)) logged = true;
    } catch (e) {}
  }
  if (!logged) throw new Error("登录未生效，请检查账号是否被限制或需要验证");
  ctx.state.loggedIn = true;
  ctx.state.name = nickname || fallbackName || ctx.state.name || "已登录";
  ctx.state.lastHost = ctx.base;
  ctx.state.jar = cleanLongJar(ctx.jar);
}

function handleLoginResponse(ctx, data, username, password, totp, explicit) {
  if (!isObject(data)) throw new Error("登录接口返回异常，站点可能维护中");
  const code = Number(data.code);
  if (code === 200) {
    confirmLoggedIn(ctx, username);
    if (explicit) {
      ctx.state.username = username;
      ctx.state.password = password;
    }
    return;
  }
  if (code === 202 && data.challenge) {
    if (!totp) {
      const err = new Error("该账号开启了两步验证，请重新填写账号、密码，并在「两步验证码」中填写 6 位动态码或备用码后再登录");
      err.need2fa = true;
      throw err;
    }
    const fields = { dosubmit: "1", op: "verify_2fa", challenge: String(data.challenge) };
    if (/^\d{6}$/.test(totp)) fields.totp_code = totp;
    else fields.recovery_code = totp;
    const verifyRes = postForm(ctx, "/user/login", fields, null, ctx.base + "/user/login/");
    const verifyText = bodyText(verifyRes);
    const verifyData = parseJson(verifyText);
    if (!isObject(verifyData)) throw new Error("两步验证接口返回异常，请稍后重试");
    const vcode = Number(verifyData.code);
    if (vcode === 200) {
      confirmLoggedIn(ctx, username);
      if (explicit) {
        ctx.state.username = username;
        ctx.state.password = password;
      }
      return;
    }
    if (vcode === 202 && /expired/i.test(String(verifyData.msg || verifyData.error || ""))) {
      throw new Error("两步验证已过期，请重新提交账号密码和新的验证码");
    }
    throw new Error(verifyData.msg || "两步验证失败，请检查验证码是否正确");
  }
  if (data.captcha || code === 201) {
    const err = new Error("站点要求完成点选验证码：请先在手机浏览器登录 www.hgeme.org，再把浏览器里的整段 Cookie 粘贴到本模块的「Cookie」输入框");
    err.captcha = true;
    throw err;
  }
  throw new Error(data.msg || "登录失败，请检查账号密码");
}

function loginWithPassword(ctx, username, password, totp, explicit) {
  ensureVerified(ctx, false);
  let act = false;
  if (!ctx.verifiedAt || Date.now() - ctx.verifiedAt >= POW_FRESH_MS) {
    ensureVerified(ctx, true);
    act = true;
  }
  // 打开登录页获取初始 Cookie
  try {
    rawFetch(ctx, "/user/login/", { noFailover: false });
  } catch (e) {}
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = postForm(ctx, "/user/login", {
      code: "",
      siteid: "1",
      dosubmit: "1",
      cookietime: "10506240",
      username: username,
      password: password,
    }, null, ctx.base + "/user/login/");
    const text = bodyText(response);
    if (isPowText(text)) {
      dropPow(ctx);
      performPow(ctx);
      lastError = new Error("站点安全验证已过期，请重试");
      continue;
    }
    const data = parseJson(text);
    if (!isObject(data)) {
      // 可能是 HTML 登录/验证页面
      if (isLoginWallText(text) || text.indexOf("<html") >= 0 || text.indexOf("<!DOCTYPE") >= 0) {
        lastError = new Error("站点返回了网页而不是登录结果，可能需要验证码或站点维护");
        dropPow(ctx);
        performPow(ctx);
        continue;
      }
      lastError = new Error("登录接口返回异常，请稍后重试");
      continue;
    }
    if (Number(data.code) === 200 || (Number(data.code) === 202 && data.challenge)) {
      handleLoginResponse(ctx, data, username, password, totp, explicit);
      return;
    }
    if (data.captcha || Number(data.code) === 201) {
      handleLoginResponse(ctx, data, username, password, totp, explicit);
      return;
    }
    const msg = data.msg || "登录失败，请检查账号密码";
    // 如果站点说验证过期，重算一次 POW 再试
    if (attempt === 0 && /验证|过期|稍后/.test(String(msg))) {
      lastError = new Error(msg);
      dropPow(ctx);
      performPow(ctx);
      continue;
    }
    throw new Error(msg);
  }
  throw lastError || new Error("登录失败，请稍后重试");
}

function ensureLogin(ctx) {
  const state = ctx.state;
  if (!state.username || !state.password) {
    throw loginRequiredError("该站点需要登录后才能搜索、查看资源和播放，请先在模块页登录账号");
  }
  try {
    loginWithPassword(ctx, state.username, state.password, "", false);
  } catch (e) {
    if (e && e.loginRequired) throw e;
    let msg = (e && e.message) ? e.message : "登录已失效，请重新登录";
    if (e && e.need2fa) msg = "该账号开启了两步验证，自动登录需要重新输入动态码，请在模块页重新登录";
    if (e && e.captcha) msg = "站点要求点选验证码，请在浏览器登录后把 Cookie 粘贴到模块页的 Cookie 字段";
    throw loginRequiredError(msg);
  }
}

// ---------------- 资源解析 ----------------

function pickColumn(obj, keys) {
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (obj[key] != null) return obj[key];
  }
  return undefined;
}

function columnLen(value) {
  if (isArray(value)) return value.length;
  if (value == null || value === "") return 0;
  return 1;
}

function normalizeTorrentRows(listObj) {
  if (!listObj) return [];
  if (isArray(listObj)) {
    const rows = [];
    for (let i = 0; i < listObj.length; i++) {
      const row = listObj[i];
      if (isObject(row)) {
        rows.push({
          m: row.m != null ? row.m : row.hash != null ? row.hash : row.hashes,
          t: row.t != null ? row.t : row.title != null ? row.title : row.name,
          s: row.s != null ? row.s : row.size,
          e: row.e != null ? row.e : row.seeds != null ? row.seeds : row.seeders,
          d: row.d != null ? row.d : row.peers != null ? row.peers : row.leechers,
          c: row.c != null ? row.c : row.completed,
          n: row.n != null ? row.n : row.time != null ? row.time : row.date,
          u: row.u != null ? row.u : row.id != null ? row.id : row.ids,
        });
      }
    }
    return rows;
  }
  if (!isObject(listObj)) return [];
  const m = pickColumn(listObj, ["m", "hash", "hashes", "magnet", "magnets"]);
  const t = pickColumn(listObj, ["t", "title", "titles", "name", "names"]);
  const s = pickColumn(listObj, ["s", "size", "sizes"]);
  const e = pickColumn(listObj, ["e", "seeds", "seeders"]);
  const d = pickColumn(listObj, ["d", "peers", "leechers", "downloads"]);
  const c = pickColumn(listObj, ["c", "completed", "completions"]);
  const n = pickColumn(listObj, ["n", "time", "times", "date"]);
  const u = pickColumn(listObj, ["u", "id", "ids", "bid", "btid"]);
  const total = Math.max(columnLen(t), columnLen(m), columnLen(u), columnLen(s));
  const rows = [];
  for (let i = 0; i < total; i++) {
    rows.push({
      m: atValue(m, i),
      t: atValue(t, i),
      s: atValue(s, i),
      e: atValue(e, i),
      d: atValue(d, i),
      c: atValue(c, i),
      n: atValue(n, i),
      u: atValue(u, i),
    });
  }
  return rows;
}

function isValidHash(value) {
  const s = String(value || "");
  return /^[0-9a-fA-F]{40}$/.test(s) || /^[A-Za-z2-7]{32}$/.test(s);
}

function magnetFromValue(value, title) {
  let text = value == null ? "" : String(value);
  if (isObject(value)) {
    text = value.magnet || value.hash || "";
  }
  text = trimText(text);
  if (!text) return "";
  if (text.indexOf("magnet:") === 0) {
    const line = text.split(/\r?\n/)[0];
    return line;
  }
  const firstLine = text.split(/\r?\n/)[0];
  const parts = firstLine.split(/\s+/);
  for (let i = 0; i < parts.length; i++) {
    let token = parts[i];
    if (isValidHash(token)) {
      const hash = /^[0-9a-fA-F]{40}$/.test(token) ? token.toLowerCase() : token.toUpperCase();
      let magnet = "magnet:?xt=urn:btih:" + hash;
      if (title) magnet += "&dn=" + encodeURIComponent(title);
      return magnet;
    }
    const hashMatch = token.match(/btih:([0-9a-fA-F]{40}|[A-Za-z2-7]{32})/);
    if (hashMatch) return "magnet:?xt=urn:btih:" + hashMatch[1];
  }
  return "";
}

function parseMagnetChapters(resources, dir, id, sourceId) {
  const downlist = isObject(resources) ? resources.downlist : null;
  if (!downlist) return [];
  let listObj = downlist.list != null ? downlist.list : downlist;
  if (isObject(listObj) && listObj.downlist && listObj.downlist.list) listObj = listObj.downlist.list;
  const rows = normalizeTorrentRows(listObj);
  const chapters = [];
  const seen = {};
  for (let i = 0; i < rows.length && chapters.length < MAX_MAGNET_CHAPTERS; i++) {
    const row = rows[i];
    const title = clean(row.t) || "磁力资源";
    const rawHash = row.m == null ? "" : trimText(row.m);
    const siteId = row.u == null ? "" : trimText(row.u);
    let videoUrl = "";
    let hashForDedupe = "";
    if (rawHash.indexOf("magnet:") === 0) {
      videoUrl = rawHash.split(/\r?\n/)[0];
      hashForDedupe = videoUrl.toLowerCase();
    } else if (isValidHash(rawHash)) {
      const magnet = magnetFromValue(rawHash, title);
      if (magnet) {
        videoUrl = magnet;
        hashForDedupe = rawHash.toLowerCase();
      }
    }
    if (!videoUrl) {
      if (siteId) {
        videoUrl = "hmagnet:" + encodeURIComponent(siteId) + ":" + i;
      } else if (rawHash) {
        videoUrl = "hmagnet:" + encodeURIComponent(rawHash) + ":" + i;
      }
    }
    if (!videoUrl) continue;
    const dedupeKey = hashForDedupe || (siteId + ":" + i);
    if (seen[dedupeKey]) continue;
    seen[dedupeKey] = true;

    const sizeBytes = parseSizeBytes(row.s);
    const resolution = parseResolution(title);
    const tags = ["磁力"].concat(parseTags(title));
    const listedAt = formatListedAt(row.n);
    const chapter = {
      id: host.chapterId(sourceId, "m" + i + "_" + chapters.length),
      source: host.source,
      title: "【磁力】" + title,
      videoUrl: videoUrl,
      currentEpisode: chapters.length + 1,
      mediaSize: sizeBytes > 0 ? sizeBytes : 0,
    };
    const seeders = toInt(row.e);
    const leechers = toInt(row.d);
    if (isFinite(seeders) && seeders >= 0) chapter.seeders = seeders;
    if (isFinite(leechers) && leechers >= 0) chapter.leechers = leechers;
    if (resolution) chapter.resolution = resolution;
    if (listedAt) chapter.listedAt = listedAt;
    if (tags.length) chapter.tags = tags;
    chapters.push(chapter);
  }
  return chapters;
}

function expandTemplateRange(template, range) {
  if (!isArray(template) || !isArray(range) || range.length < 2) return null;
  const start = parseInt(range[0], 10);
  const end = parseInt(range[1], 10);
  if (!isFinite(start) || !isFinite(end) || start <= 0 || end < start || end - start > 500) return null;
  const prefix = clean(template[0] == null ? "" : template[0]);
  const suffix = clean(template[1] == null ? "" : template[1]);
  const out = [];
  for (let ep = start; ep <= end; ep++) out.push({ ep: out.length + 1, label: prefix + ep + suffix });
  return out;
}

function expandEpisodes(list) {
  const out = [];
  if (!isArray(list)) return out;
  // 某些版本 line.list 本身就是 [["第","集"], [1, 10]] 的区间模板
  if (list.length === 2) {
    const whole = expandTemplateRange(list[0], list[1]);
    if (whole) return whole;
  }
  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    if (raw == null) continue;
    if (typeof raw === "string" || typeof raw === "number") {
      const ep = i + 1;
      const label = clean(String(raw)) || ("第" + ep + "集");
      out.push({ ep: ep, label: label });
      continue;
    }
    if (isArray(raw)) {
      if (raw.length === 2) {
        const expanded = expandTemplateRange(raw[0], raw[1]);
        if (expanded) {
          for (let j = 0; j < expanded.length; j++) out.push(expanded[j]);
          continue;
        }
      }
      const ep = i + 1;
      const label = clean(raw.join ? raw.join(" ") : String(raw)) || ("第" + ep + "集");
      out.push({ ep: ep, label: label });
      continue;
    }
    if (isObject(raw)) {
      // 播放页路由固定为 /py/{pid}/{index+1}，不取原始集号，避免对象里的 i/ep
      // 是资源编号或从 0 开始导致请求到错误分集。
      const ep = i + 1;
      const label = clean(raw.name || raw.title || raw.t || "") || ("第" + ep + "集");
      out.push({ ep: ep, label: label });
    }
  }
  return out;
}

function lineOrderRank(name) {
  const lower = String(name || "").toLowerCase();
  for (let i = 0; i < PLAYLIST_ORDER.length; i++) {
    if (lower.indexOf(PLAYLIST_ORDER[i].toLowerCase()) >= 0) return i;
  }
  return 99;
}

function parseOnlineChapters(resources, sourceId) {
  let playlist = isObject(resources) ? resources.playlist : null;
  if (isObject(playlist) && !isArray(playlist)) {
    const values = [];
    const keys = Object.keys(playlist);
    for (let i = 0; i < keys.length; i++) if (isObject(playlist[keys[i]])) values.push(playlist[keys[i]]);
    playlist = values;
  }
  if (!isArray(playlist)) return [];
  const lines = [];
  for (let i = 0; i < playlist.length; i++) {
    let line = playlist[i];
    if (!isObject(line)) continue;
    if (isArray(line.list) && line.list.length === 1 && isObject(line.list[0]) && (line.list[0].i != null || line.list[0].id != null) && Array.isArray(line.list[0].list)) {
      line = line.list[0];
    }
    let pid = line.i != null ? line.i : line.id != null ? line.id : line.pid != null ? line.pid : line.sourceId;
    pid = pid == null ? "" : String(pid).trim();
    if (!pid) continue;
    const name = clean(line.t || line.name || line.title || "") || ("线路" + (lines.length + 1));
    const episodes = expandEpisodes(line.list || line.episodes || line.urls || line.eps);
    if (!episodes.length) continue;
    lines.push({ pid: pid, name: name, episodes: episodes, order: i, rank: lineOrderRank(name) });
  }
  lines.sort(function (a, b) {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.order - b.order;
  });
  const selected = lines.slice(0, MAX_ONLINE_LINES);
  const chapters = [];
  const seen = {};
  for (let li = 0; li < selected.length && chapters.length < MAX_ONLINE_CHAPTERS; li++) {
    const line = selected[li];
    for (let ei = 0; ei < line.episodes.length && chapters.length < MAX_ONLINE_CHAPTERS; ei++) {
      const ep = line.episodes[ei];
      const key = line.pid + ":" + ep.ep;
      if (seen[key]) continue;
      seen[key] = true;
      const label = clean(ep.label) || ("第" + ep.ep + "集");
      const title = line.name + " " + label;
      const resolution = parseResolution(line.name + " " + label);
      const chapter = {
        id: host.chapterId(sourceId, "o" + key),
        source: host.source,
        title: "【在线】" + title,
        videoUrl: "online:" + encodeURIComponent(line.pid) + ":" + String(ep.ep),
        currentEpisode: ep.ep,
        tags: ["在线"],
      };
      if (resolution) chapter.resolution = resolution;
      chapters.push(chapter);
    }
  }
  return chapters;
}

function parseDetailMeta(html, dir, id) {
  let data = extractObj(html, "d");
  if (!isObject(data)) data = extractObj(html, "info");
  if (!isObject(data)) data = extractObj(html, "detail");
  if (!isObject(data)) data = extractObj(html, "vod");
  if (!isObject(data)) data = {};
  const titleFromHtml = clean((String(html || "").match(/<title>([\s\S]*?)<\/title>/i) || ["", ""])[1]).replace(/\s*[-_|｜]\s*.*$/, "");
  const title = clean(data.title || data.name || data.t || titleFromHtml) || "未命名";
  const year = clean(data.year || data.y || data.release_year || "");
  const summary = clean(data.summary || data.desc || data.content || data.intro || data.description || "");
  const status = clean(data.status || data.remark || data.state || "");
  const genres = joinMetaText(data.leixing || data.genre || data.genres || data.type);
  const areas = joinMetaText(data.diqu || data.area || data.region || data.country);
  const actors = joinMetaText(data.zhuyan || data.actor || data.actors || data.cast);
  const directors = joinMetaText(data.daoyan || data.director || data.directors);
  let score = clean(data.score || data.pingfen || "");
  if (!score && isObject(data.pf)) {
    if (isObject(data.pf.db) && data.pf.db.s != null) score = clean(data.pf.db.s);
    else if (isObject(data.pf.im) && data.pf.im.s != null) score = clean(data.pf.im.s);
  }
  const parts = [];
  if (year) parts.push(year);
  if (areas) parts.push(areas);
  if (genres) parts.push(genres);
  if (directors) parts.push("导演：" + directors);
  if (actors) parts.push("主演：" + actors);
  let desc = summary;
  if (!desc && parts.length) desc = parts.join("；");
  const remarkParts = [];
  if (status) remarkParts.push(status);
  if (year) remarkParts.push(year);
  if (areas) remarkParts.push(areas);
  const remark = remarkParts.join(" · ");
  const tags = [];
  const rawTags = [];
  if (genres) rawTags.push.apply(rawTags, genres.split(/\s*\/\s*/));
  if (areas) rawTags.push.apply(rawTags, areas.split(/\s*\/\s*/));
  for (let i = 0; i < rawTags.length && tags.length < 8; i++) {
    const tag = clean(rawTags[i]);
    if (tag && tags.indexOf(tag) < 0) tags.push(tag);
  }
  const meta = {
    title: title,
    year: year,
    desc: desc,
    remark: remark,
    score: score,
    tags: tags,
  };
  return meta;
}

function joinMetaText(value) {
  if (value == null) return "";
  if (isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i++) {
      const text = clean(value[i]);
      if (text) out.push(text);
    }
    return out.join(" / ");
  }
  if (isObject(value)) return "";
  return clean(value);
}

function fetchResources(ctx, dir, id) {
  const cacheKey = "hgeme-res:" + dir + ":" + id;
  try {
    const cached = host.cacheGet(cacheKey);
    if (cached) {
      const parsed = parseJson(cached);
      if (isObject(parsed) && (parsed.downlist || parsed.playlist || parsed.panlist)) return parsed;
    }
  } catch (e) {}

  const path = "/res/downurl/" + encodeURIComponent(dir) + "/" + encodeURIComponent(id);
  const referer = ctx.base + "/" + dir + "/" + encodeURIComponent(id);
  const headers = {
    Accept: "application/json, text/plain, */*",
    "X-Requested-With": "XMLHttpRequest",
  };
  let merged = { code: 200, downlist: null, panlist: null, playlist: null };
  let gotAny = false;
  let primaryError = null;

  function mergeData(data) {
    if (!isObject(data)) return false;
    if (data.downlist && isObject(data.downlist)) merged.downlist = data.downlist;
    if (data.panlist && isObject(data.panlist)) merged.panlist = data.panlist;
    if (data.playlist && (isArray(data.playlist) || isObject(data.playlist))) merged.playlist = data.playlist;
    return true;
  }

  function callEndpoint(urlPath) {
    const response = request(ctx, urlPath, { headers: headers, referer: referer, limit: AJAX_LIMIT });
    const text = bodyText(response).replace(/^\s+|\s+$/g, "");
    if (!text || text === "0") return null;
    const data = parseJson(text);
    if (isObject(data) && Number(data.code) === 403) {
      throw loginRequiredError(String(data.msg || "请先登录"));
    }
    if (isObject(data) && data.code != null && Number(data.code) !== 200) {
      primaryError = new Error(String(data.msg || ("资源接口返回异常（" + data.code + "）")));
      return null;
    }
    return data;
  }

  try {
    const first = callEndpoint(path);
    if (first) {
      mergeData(first);
      gotAny = true;
    }
  } catch (e) {
    if (e && e.loginRequired) throw e;
    primaryError = e;
  }

  // 主接口没有磁力（旧接口可能直接返回字面量 0）时尝试磁力 tab
  if (!merged.downlist) {
    try {
      const bt = callEndpoint(path + "?tab=bt");
      if (bt) {
        mergeData(bt);
        gotAny = true;
      }
    } catch (e) {
      if (e && e.loginRequired && !gotAny) throw e;
    }
  }
  // 在线 playlist 未包含时尝试播放 tab（失败可忽略）
  if (!merged.playlist) {
    try {
      const play = callEndpoint(path + "?tab=play");
      if (play) {
        mergeData(play);
        gotAny = true;
      }
    } catch (e) {
      if (e && e.loginRequired && !gotAny) throw e;
    }
  }
  // 仅在完全没有可用磁力与在线线路时再探测网盘 tab，用于给出正确提示
  if (!merged.downlist && !merged.playlist) {
    try {
      const pan = callEndpoint(path + "?tab=pan");
      if (pan) {
        mergeData(pan);
        gotAny = true;
      }
    } catch (e) {
      if (e && e.loginRequired && !gotAny) throw e;
    }
  }

  if (!gotAny) {
    if (primaryError) throw primaryError;
    throw new Error("站点未返回可用资源");
  }
  try {
    host.cacheSet(cacheKey, JSON.stringify(merged), RESOURCE_CACHE_MS);
  } catch (e) {}
  return merged;
}

function parseSourceId(raw) {
  const text = String(raw == null ? "" : raw).trim();
  const match = text.match(/^(mv|tv|ac)[:\/]([A-Za-z0-9_-]+)$/);
  if (!match) throw new Error("观影小站影片 ID 无效");
  return { dir: match[1], id: match[2] };
}

// ---------------- 在线播放 ----------------

function originOfUrl(raw) {
  const match = String(raw || "").match(/^(https?):\/\/([^\/?#]+)/i);
  if (!match) return "";
  return match[1].toLowerCase() + "://" + match[2].toLowerCase();
}

function decodeMediaUrl(raw) {
  let value = clean(String(raw == null ? "" : raw));
  value = value
    .replace(/\\u002[fF]/g, "/")
    .replace(/\\u0026/g, "&")
    .replace(/&amp;/gi, "&")
    .replace(/\\\//g, "/");
  if (value.indexOf("//") === 0) value = "https:" + value;
  return value;
}

function mediaExtPattern() {
  return /\.(?:m3u8|mp4|flv|ts|mkv|mov|webm|m4v|mp3|m4a|aac)(?:$|[?#])/i;
}

function findMediaUrlInText(text) {
  const src = String(text || "");
  const patterns = [
    /https?:\/\/[^"'\\\s<>]+?\.m3u8(?:\?[^"'\\\s<>]*)?/i,
    /https?:\/\/[^"'\\\s<>]+?\.mp4(?:\?[^"'\\\s<>]*)?/i,
    /"url"\s*:\s*"([^"]+?\.(?:m3u8|mp4)[^"]*)"/i,
  ];
  for (let i = 0; i < patterns.length; i++) {
    const match = patterns[i].exec(src);
    if (!match) continue;
    const value = decodeMediaUrl(match[1] || match[0]);
    if (/^https?:\/\//i.test(value)) return value;
  }
  return "";
}

// 站点的 browser_pow / browser_verified 只用于通过页面防爬，不应跟随媒体请求
// 发给视频 CDN，也避免 Cookie 头过长。
function cookieForMedia(jar) {
  const filtered = {};
  const keys = Object.keys(jar || {});
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key === "browser_pow" || key === "browser_verified") continue;
    if (jar[key] != null && jar[key] !== "") filtered[key] = jar[key];
  }
  return cookieHeader(filtered);
}

function resolveOnlinePlayer(ctx, pid, ep) {
  const path = "/py/" + encodeURIComponent(pid) + "/" + encodeURIComponent(String(ep));
  const requestedPage = ctx.base + path;
  const response = request(ctx, path, {
    headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
    referer: ctx.base + "/",
  });
  const responseUrl = response && typeof response.url === "string" && /^https?:\/\//i.test(response.url) ? response.url : "";
  // 站点可能从裸域重定向到 www 域；页面地址、Referer 与凭据 Origin 必须使用
  // 最终页面地址，否则媒体请求拿不到同站 Cookie。
  const pageUrl = (responseUrl || requestedPage).split("#")[0];
  const html = bodyText(response);
  let player = extractObj(html, "player");
  let url = "";
  if (isObject(player)) {
    url = player.url || player.playurl || player.playUrl || player.play_url || player.src || player.m3u8 || player.link || "";
  }
  if (!url) {
    const match = html.match(/_obj\.player\s*=\s*\{[\s\S]*?"url"\s*:\s*"([^"]+)"/);
    if (match) url = match[1];
  }
  url = decodeMediaUrl(url);
  let referer = pageUrl;
  if (isObject(player) && typeof player.referer === "string" && /^https?:\/\//i.test(player.referer)) referer = player.referer;
  const origin = originOfUrl(pageUrl);
  if (url && url.indexOf("/") === 0 && url.indexOf("//") !== 0) {
    url = origin + url;
  }
  if (!url || !mediaExtPattern().test(url)) {
    // player.url 不是常见的直链媒体时，尝试从播放页里再找一次 m3u8/mp4 直链。
    const candidate = findMediaUrlInText(html);
    if (candidate) url = candidate;
  }
  if (!/^https?:\/\//i.test(url)) throw new Error("播放页未返回可用的视频地址，可能需要登录或该线路已失效");
  return { url: url, referer: referer, cookie: cookieForMedia(ctx.jar), origin: origin };
}

function resolveOnlineMedia(ctx, pid, ep) {
  const media = resolveOnlinePlayer(ctx, pid, ep);
  const cleanPath = String(media.url || "").split("?")[0].split("#")[0];
  if (!/\.m3u8$/i.test(cleanPath)) return media;
  const root = (media.origin || ctx.base) + "/";
  const full = { userAgent: UA, referer: media.referer, cookie: media.cookie || "", origin: media.origin || "" };
  // 依次尝试播放页 Referer / 站点首页 Referer，以及带/不带同站 Cookie。
  // 站点或 CDN 的防盗链策略不一致时，取第一个能拉到 M3U8 的组合。
  const strategies = [
    { referer: media.referer, credentials: full },
    { referer: root, credentials: { userAgent: UA, referer: root, cookie: full.cookie, origin: full.origin } },
    { referer: media.referer, credentials: { userAgent: UA, referer: media.referer } },
    { referer: root, credentials: { userAgent: UA, referer: root } },
  ];
  let lastError = null;
  for (let i = 0; i < strategies.length; i++) {
    const strategy = strategies[i];
    try {
      const playlist = host.fetchPlaylist({
        url: media.url,
        referer: strategy.referer,
        credentials: strategy.credentials,
      });
      if (playlist && typeof playlist.playlist === "string" && playlist.playlist.indexOf("#EXTM3U") >= 0) {
        const resolved = {
          url: playlist.url || media.url,
          referer: strategy.referer,
          credentials: strategy.credentials,
          playlist: playlist.playlist,
        };
        if (playlist.durationMs > 0) resolved.durationMs = playlist.durationMs;
        host.log("播放列表解析成功（策略 " + (i + 1) + "）");
        return resolved;
      }
      lastError = new Error("站点返回的不是有效 M3U8");
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error("播放列表加载失败：" + (lastError && lastError.message ? lastError.message : "站点未返回有效播放列表"));
}

// ---------------- 磁力获取 ----------------

function lookupListMagnet(list, index) {
  if (list == null) return null;
  if (isArray(list)) {
    if (index >= 0 && index < list.length) return list[index];
    if (list.length === 1) return list[0];
    return null;
  }
  if (!isObject(list)) return null;
  const keys = Object.keys(list);
  if (!keys.length) return null;
  if (Object.prototype.hasOwnProperty.call(list, String(index))) return list[String(index)];
  // 有些接口用 1 起始key
  if (Object.prototype.hasOwnProperty.call(list, String(index + 1))) return list[String(index + 1)];
  if (keys.length === 1) return list[keys[0]];
  // 按数字键排序后取第 index 个
  const numeric = [];
  for (let i = 0; i < keys.length; i++) if (/^\d+$/.test(keys[i])) numeric.push(keys[i]);
  numeric.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
  if (numeric.length > 0) {
    if (Object.prototype.hasOwnProperty.call(list, String(index))) return list[String(index)];
    if (index >= 0 && index < numeric.length) return list[numeric[index]];
  }
  return null;
}

function resolveMagnetById(ctx, siteId, index) {
  const singleKey = "hgeme-mg:" + siteId + ":" + index;
  try {
    const cached = host.cacheGet(singleKey);
    if (cached) {
      const magnet = magnetFromValue(cached);
      if (magnet) return magnet;
    }
  } catch (e) {}
  const listKey = "hgeme-mgl:" + siteId;
  try {
    const cachedList = host.cacheGet(listKey);
    if (cachedList) {
      const parsedList = parseJson(cachedList);
      const found = lookupListMagnet(parsedList, index);
      if (found != null) {
        const magnet = magnetFromValue(found);
        if (magnet) {
          host.cacheSet(singleKey, magnet, MAGNET_CACHE_MS);
          return magnet;
        }
      }
    }
  } catch (e) {}

  let wait = 0;
  try {
    const last = Number(host.cacheGet("hgeme-mg-last") || 0);
    if (isFinite(last) && last > 0) wait = Math.max(0, MAGNET_GAP_MS - (Date.now() - last));
  } catch (e) {}
  if (wait > 0) {
    try {
      host.sleep(wait);
    } catch (e) {}
  }
  try {
    host.cacheSet("hgeme-mg-last", String(Date.now()), 0);
  } catch (e) {}

  const response = request(ctx, "/res/magnet/" + encodeURIComponent(siteId), {
    headers: { Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" },
    referer: ctx.base + "/",
    limit: AJAX_LIMIT,
  });
  const data = parseJson(bodyText(response));
  if (!isObject(data)) throw new Error("磁力接口返回异常，请稍后重试");
  if (data.code != null && Number(data.code) !== 200) {
    if (Number(data.code) === 403) throw loginRequiredError(String(data.msg || "请先登录"));
    throw new Error(String(data.msg || ("获取磁力失败（" + data.code + "）")));
  }
  let magnet = "";
  if (data.magnet || data.hash) magnet = magnetFromValue(data.magnet || data.hash);
  if (!magnet && data.list != null) {
    try {
      host.cacheSet(listKey, JSON.stringify(data.list), MAGNET_CACHE_MS);
    } catch (e) {}
    const found = lookupListMagnet(data.list, index);
    if (found != null) magnet = magnetFromValue(found);
  }
  if (!magnet) throw new Error("磁力接口未返回可用链接，请稍后重试");
  try {
    host.cacheSet(singleKey, magnet, MAGNET_CACHE_MS);
  } catch (e) {}
  return magnet;
}

// ---------------- 导出接口 ----------------

function validCategory(category) {
  if (category == null || category === "") return true;
  return DIR_SET[String(category)] === true;
}

function normalizeCategory(category) {
  const value = String(category == null ? "" : category);
  return DIR_SET[value] ? value : "mv";
}

module.exports = {
  categories() {
    return CATEGORY_LIST;
  },

  validCategory: validCategory,

  catalogPage(page, category) {
    const current = Math.max(1, parseInt(page, 10) || 1);
    const raw = String(category == null ? "" : category);
    if (!validCategory(category)) throw new Error("观影小站没有分类 " + category);
    // 顶层「全部」直接对应站点首页：混合电影/剧集/动漫的最新发布内容
    if (raw === "" || raw === "all") {
      return sessionRun(function (ctx) {
        const path = "/" + (current > 1 ? "?page=" + current : "");
        const response = request(ctx, path, {
          headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
          referer: ctx.base + "/",
        });
        const html = bodyText(response);
        const inlist = extractObj(html, "inlist");
        const grouped = parseHomeGroups(inlist);
        if (grouped) return grouped;
        if (inlist) return parseInlist(inlist, null, current, pageInfoOf(html));
        // 改版兜底：首页可能以 JSON 形式下发 inlist
        const data = parseJson(html);
        if (isObject(data) && data.inlist) {
          return parseInlist(data.inlist, null, current, isObject(data.page) ? data.page : {});
        }
        return { items: [], hasMore: false };
      });
    }
    const dir = normalizeCategory(category);
    return sessionRun(function (ctx) {
      const path = "/res/" + dir + (current > 1 ? "?page=" + current : "");
      const response = request(ctx, path, {
        headers: { Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" },
        referer: ctx.base + "/" + dir,
      });
      const text = bodyText(response);
      const data = parseJson(text);
      if (isObject(data) && data.inlist) {
        return parseInlist(data.inlist, dir, current, isObject(data.page) ? data.page : {});
      }
      // 兜底：老接口返回 HTML 壳
      const inlist = extractObj(text, "inlist");
      const pageObj = extractObj(text, "page") || {};
      if (inlist) return parseInlist(inlist, dir, current, isObject(pageObj) ? pageObj : {});
      // 再兜底请求分类页 HTML
      if (current > 0) {
        const htmlRes = request(ctx, "/" + dir + (current > 1 ? "?page=" + current : ""), {
          headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
          referer: ctx.base + "/",
        });
        const html = bodyText(htmlRes);
        return parseInlist(extractObj(html, "inlist"), dir, current, pageInfoOf(html));
      }
      return { items: [], hasMore: false };
    });
  },

  search(page, query) {
    const keyword = trimText(query);
    if (!keyword) return { items: [], hasMore: false };
    const current = Math.max(1, parseInt(page, 10) || 1);
    return sessionRun(function (ctx) {
      let path = "/search?q=" + encodeURIComponent(keyword) + "&type=0&mode=2";
      if (current > 1) path += "&page=" + current;
      const response = request(ctx, path, {
        headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
        referer: ctx.base + "/",
      });
      let result = parseSearchHtml(bodyText(response), current);
      if (!result.items.length && current === 1) {
        // 无结果时用联想接口兜底
        try {
          const suggestRes = request(ctx, "/res/search_suggest?q=" + encodeURIComponent(keyword), {
            headers: { Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" },
            referer: ctx.base + "/",
            limit: 256 * 1024,
          });
          const list = parseJson(bodyText(suggestRes));
          if (isArray(list) && list.length) {
            const items = [];
            const seen = {};
            for (let i = 0; i < list.length; i++) {
              const row = list[i];
              if (!isObject(row)) continue;
              const id = String(row.id != null ? row.id : row.i != null ? row.i : "");
              const title = clean(row.title || row.t || "");
              if (!id || !title) continue;
              const dir = toDir(row.dir || row.d, "mv");
              const key = dir + ":" + id;
              if (seen[key]) continue;
              seen[key] = true;
              const year = clean(row.year || "");
              const typeName = clean(row.type || DIR_NAMES[dir]);
              const remark = [year && year !== "0" ? year : "", typeName, clean(row.score || "") ? "评分 " + clean(row.score) : ""].filter(Boolean).join(" · ");
              const extra = {};
              if (year && year !== "0") extra.onlineDate = year;
              if (clean(row.score || "")) extra.score = clean(row.score);
              if (row.ename) extra.desc = clean(row.ename);
              items.push(makeListItem(dir, id, title, remark, extra));
            }
            result = { items: items, hasMore: false };
          }
        } catch (e) {
          if (e && e.loginRequired) throw e;
        }
      }
      return result;
    });
  },

  detail(sourceId) {
    const parsed = parseSourceId(sourceId);
    const dir = parsed.dir;
    const id = parsed.id;
    const canonicalSourceId = dir + ":" + id;
    return sessionRun(function (ctx) {
      let metaHtml = "";
      let metaError = null;
      try {
        const metaRes = request(ctx, "/" + dir + "/" + encodeURIComponent(id), {
          headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
          referer: ctx.base + "/",
        });
        metaHtml = bodyText(metaRes);
      } catch (e) {
        if (e && e.loginRequired) throw e;
        metaError = e;
      }
      let resources = null;
      let resourceError = null;
      try {
        resources = fetchResources(ctx, dir, id);
      } catch (e) {
        if (e && e.loginRequired) throw e;
        resourceError = e;
      }
      if (!resources && metaError) throw metaError;
      if (!resources && resourceError) throw resourceError;
      const meta = parseDetailMeta(metaHtml, dir, id);
      const magnetChapters = parseMagnetChapters(resources, dir, id, canonicalSourceId);
      const onlineChapters = parseOnlineChapters(resources, canonicalSourceId);
      const chapters = magnetChapters.concat(onlineChapters);
      // 磁力与多条在线线路都从第 1 集编号，统一改成全局唯一序号，避免
      // 播放进度串集、列表 key 冲突和预开/连播选错分集。
      for (let ci = 0; ci < chapters.length; ci++) chapters[ci].currentEpisode = ci + 1;
      if (!chapters.length) {
        if (resources && resources.panlist && (Array.isArray(resources.panlist.url) ? resources.panlist.url.length > 0 : true)) {
          throw new Error("该影片目前只有网盘分享，暂不支持直接播放");
        }
        throw new Error("该影片暂无可用的磁力或在线播放资源");
      }
      const drama = {
        id: host.dramaId(canonicalSourceId),
        source: host.source,
        sourceId: canonicalSourceId,
        title: meta.title,
        name: meta.title,
        cover: coverUrl(dir, id, 384),
        desc: meta.desc,
        intro: meta.desc,
        score: meta.score,
        categoryName: DIR_NAMES[dir],
        remark: meta.remark,
        onlineDate: meta.year,
        totalEpisode: chapters.length,
      };
      if (meta.tags && meta.tags.length) drama.tags = meta.tags;
      return { drama: drama, chapters: chapters };
    });
  },

  resolveMedia(task) {
    const chapter = task && task.chapter ? task.chapter : {};
    const raw = String(chapter.videoUrl || "").trim();
    if (!raw) throw new Error("观影小站播放信息无效");
    if (raw.indexOf("magnet:") === 0) {
      return { magnet: raw };
    }
    if (raw.indexOf("hmagnet:") === 0) {
      const rest = raw.slice(8);
      let splitAt = rest.lastIndexOf(":");
      let siteId = rest;
      let index = 0;
      if (splitAt > 0) {
        const parsedIndex = parseInt(rest.slice(splitAt + 1), 10);
        if (isFinite(parsedIndex) && parsedIndex >= 0) {
          siteId = rest.slice(0, splitAt);
          index = parsedIndex;
        }
      }
      try {
        siteId = decodeURIComponent(siteId);
      } catch (e) {}
      if (!siteId) throw new Error("磁力编号无效");
      const magnet = sessionRun(function (ctx) {
        return resolveMagnetById(ctx, siteId, index);
      });
      return { magnet: magnet };
    }
    if (raw.indexOf("online:") === 0) {
      const rest = raw.slice(7);
      const splitAt = rest.indexOf(":");
      if (splitAt <= 0) throw new Error("在线播放信息无效");
      let pid = rest.slice(0, splitAt);
      let ep = rest.slice(splitAt + 1);
      try {
        pid = decodeURIComponent(pid);
      } catch (e) {}
      const media = sessionRun(function (ctx) {
        return resolveOnlineMedia(ctx, pid, ep);
      });
      const resolved = {
        url: media.url,
        referer: media.referer,
        credentials: media.credentials || {
          userAgent: UA,
          referer: media.referer,
          cookie: media.cookie || "",
          origin: media.origin || "",
        },
      };
      if (media.playlist) resolved.playlist = media.playlist;
      if (media.durationMs > 0) resolved.durationMs = media.durationMs;
      return resolved;
    }
    if (/^https?:\/\//i.test(raw)) {
      return { url: raw, referer: "" };
    }
    throw new Error("观影小站播放信息无效");
  },

  account(command, payload) {
    const value = payload && typeof payload === "object" ? payload : {};
    switch (command) {
      case "":
        return accountStatus();
      case "login":
        return accountLogin(value);
      case "logout":
        host.exclusive(function () {
          saveAccountState({ jar: {}, username: "", password: "", loggedIn: false, name: "", lastHost: "", discoverAt: 0, extraHosts: [] });
          try {
            host.cacheSet("hgeme-runtime", null, 0);
          } catch (e) {}
        });
        return { loggedIn: false, name: "" };
      default:
        throw new Error("不支持的账号操作");
    }
  },
};

function accountStatus() {
  const state = loadAccountState();
  const fields = [
    {
      key: "username",
      label: "账号",
      type: "text",
      required: false,
      maxLength: 64,
      hint: "填写站点账号（用户名/邮箱/手机号）",
    },
    {
      key: "password",
      label: "密码",
      type: "password",
      required: false,
      maxLength: 128,
      hint: "填写站点登录密码",
    },
    {
      key: "totp",
      label: "两步验证码（可选）",
      type: "text",
      required: false,
      maxLength: 32,
      hint: "账号开启两步验证时填写 6 位动态验证码或备用码",
    },
    {
      key: "cookie",
      label: "Cookie（可选）",
      type: "multiline",
      required: false,
      maxLength: 4096,
      hint: "若登录时要求点选验证码，请在手机浏览器登录后复制整段 Cookie 粘贴到这里",
    },
  ];
  if (state.loggedIn) {
    return {
      loggedIn: true,
      name: state.name || state.username || "已登录",
      fields: fields,
    };
  }
  return {
    loggedIn: false,
    name: "",
    hint: "该站点需要登录后才能搜索、查看资源和播放。可填写账号密码登录；若登录时出现点选验证码，请先在浏览器登录 www.hgeme.org，再把整段 Cookie 粘贴到下方 Cookie 字段。",
    registerUrl: "",
    fields: fields,
  };
}

function accountLogin(input) {
  const value = input && typeof input === "object" ? input : {};
  const cookieInput = trimText(value.cookie);
  const username = trimText(value.username || value.identifier);
  const password = value.password == null ? "" : String(value.password);
  const totp = trimText(value.totp || value.code);
  if (!cookieInput && (!username || !password)) {
    throw new Error("请输入账号和密码，或粘贴浏览器登录后的 Cookie");
  }
  try {
    return sessionRun(function (ctx) {
      ctx.explicitLogin = true;
      if (cookieInput) {
        const parsed = parseCookieInput(cookieInput);
        if (!Object.keys(parsed).length) throw new Error("Cookie 格式无效，请复制浏览器里的完整 Cookie 请求头");
        ctx.jar = parsed;
        ctx.verifiedAt = 0;
        try {
          ensureVerified(ctx, true);
        } catch (e) {
          ctx.discardSession = true;
          throw new Error("Cookie 验证失败：" + (e && e.message ? e.message : "无法连接站点"));
        }
        let home = "";
        try {
          const res = rawFetch(ctx, "/", { noFailover: false });
          home = bodyText(res);
          if (isPowText(home)) {
            performPow(ctx, home);
            res = rawFetch(ctx, "/", { noFailover: true });
            home = bodyText(res);
          }
        } catch (e) {
          ctx.discardSession = true;
          throw new Error("Cookie 验证失败：" + (e && e.message ? e.message : "无法连接站点"));
        }
        if (isLoginWallText(home)) {
          ctx.discardSession = true;
          throw new Error("Cookie 无效或已过期，请重新登录后复制完整的 Cookie");
        }
        let name = extractNickname(home);
        if (!name) {
          try {
            const history = rawFetch(ctx, "/res/historys", {
              headers: { Accept: "application/json, text/plain, */*", "X-Requested-With": "XMLHttpRequest" },
              referer: ctx.base + "/",
            });
            const htext = bodyText(history).replace(/^\s+|\s+$/g, "");
            if (!htext || (htext.charAt(0) !== "{" && htext.charAt(0) !== "[") || isLoginWallText(htext)) {
              ctx.discardSession = true;
              throw new Error("Cookie 无效或已过期，请重新登录后复制完整的 Cookie");
            }
          } catch (e) {
            ctx.discardSession = true;
            throw e;
          }
        }
        ctx.state.loggedIn = true;
        ctx.state.name = name || username || "已登录";
        ctx.state.jar = cleanLongJar(ctx.jar);
        ctx.state.lastHost = ctx.base;
        if (username && password) {
          ctx.state.username = username;
          ctx.state.password = password;
        } else {
          ctx.state.username = "";
          ctx.state.password = "";
        }
        return { loggedIn: true, name: ctx.state.name };
      }
      try {
        loginWithPassword(ctx, username, password, totp, true);
      } catch (e) {
        ctx.discardSession = true;
        throw new Error(e && e.message ? e.message : "登录失败");
      }
      return { loggedIn: true, name: ctx.state.name || username };
    });
  } catch (e) {
    if (e && e.loginRequired) throw new Error(e.message);
    throw e;
  }
}

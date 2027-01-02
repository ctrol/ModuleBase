// LIBVIO 站源模块
// 苹果CMS 结构，视频地址在播放页 var player_aaaa 中明文给出，CDN 校验 Referer。
// 域名可能失效，自动从发布页 XOR 解码最新域名并轮换。

var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
var DEFAULT_HOSTS = [
  "https://www.libvio.to",
  "https://libvio.host",
  "https://libviobd.com",
  "https://www.libviobd.com",
];
var PUBLISH_PAGES = [
  "https://libviogroup.github.io/",
  "https://libviofabu.com/",
  "https://libvio.app/",
  "https://libfabu.com/",
];
var XOR_KEY = "lv2025";
var DEFAULT_TYPE = "1";

var CATEGORIES = [
  { id: "1", name: "电影" },
  { id: "2", name: "剧集" },
  { id: "4", name: "番剧" },
  { id: "3", name: "综艺" },
  { id: "21", name: "纪录片" },
  { id: "6", name: "动作" },
  { id: "7", name: "喜剧" },
  { id: "8", name: "爱情" },
  { id: "9", name: "科幻" },
  { id: "10", name: "恐怖" },
  { id: "11", name: "剧情" },
  { id: "12", name: "战争" },
  { id: "13", name: "国剧" },
  { id: "14", name: "港台" },
  { id: "15", name: "日韩" },
  { id: "16", name: "欧美" },
  { id: "23", name: "动画" },
  { id: "24", name: "泰国剧" },
];

// ---------- 域名管理 ----------

function isValidHtml(body) {
  return (
    !!body &&
    body.length > 800 &&
    !/verifying your browser|正在验证|cdndefend|SafeLine|Just a moment|challenge-platform/i.test(body)
  );
}

function isChallenge(body) {
  return !!body && /正在验证您的浏览器|__cdn_pow|x-cdn-challenge|browser verification required/i.test(body);
}

function candidateHosts() {
  var list = [];
  var cached = host.cacheGet("baseUrl");
  if (cached) list.push(cached);
  var pub = host.cacheGet("publishHosts");
  if (pub) list = list.concat(pub.split(","));
  list = list.concat(DEFAULT_HOSTS);
  var seen = {}, out = [];
  for (var i = 0; i < list.length; i++) {
    var h = (list[i] || "").replace(/\/+$/, "");
    if (h && !seen[h]) { seen[h] = 1; out.push(h); }
  }
  return out;
}

function xorDecode(enc, key) {
  var parts = enc.split(","), out = "";
  for (var i = 0; i < parts.length; i++) {
    out += String.fromCharCode(parseInt(parts[i], 10) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

function refreshFromPublish(until) {
  var found = [];
  for (var i = 0; i < PUBLISH_PAGES.length; i++) {
    if (until && Date.now() > until) break;
    try {
      var resp = host.fetch({ url: PUBLISH_PAGES[i], headers: { "User-Agent": UA }, timeoutMs: 8000 });
      if (resp.status !== 200 || !resp.body) continue;
      var seg = resp.body.split("_BACKUP")[1];
      if (!seg) continue;
      var end = seg.indexOf("];");
      seg = seg.substring(0, end > 0 ? end : 2500);
      var re = /xorDecode\('([0-9,]+)'/g, m;
      while ((m = re.exec(seg))) {
        var decoded = xorDecode(m[1], XOR_KEY);
        var hm = decoded.match(/([a-z0-9][a-z0-9.-]*\.(?:com|net|org|host|to|app|me|cc|tv|xyz|io))/i);
        if (hm) {
          var u = "https://" + hm[1];
          if (found.indexOf(u) < 0) found.push(u);
        }
      }
      if (found.length) break;
    } catch (e) {}
  }
  if (found.length) host.cacheSet("publishHosts", found.join(","), 21600000);
  return found;
}

// ---------- 反爬：PoW(cookie __cdn_pow) 解算 ----------

function browserHeaders(base, cookie, referer) {
  var h = {
    "User-Agent": UA,
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,application/apng,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Referer": referer || base + "/",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
    "Upgrade-Insecure-Requests": "1",
  };
  if (cookie) h["Cookie"] = cookie;
  return h;
}

function requestRaw(url, base, cookie, referer) {
  try {
    var resp = host.fetch({
      url: url,
      headers: browserHeaders(base, cookie, referer),
      timeoutMs: 12000,
      noRedirect: true,
      anyStatus: true,
    });
    return { status: resp.status || 0, body: resp.body || "", headers: resp.headers || {}, url: resp.url || url };
  } catch (e) {
    return { status: e.status || 0, body: e.body || "", headers: {}, error: e.message || "" };
  }
}

function postJson(url, base, cookie, body, referer) {
  try {
    var headers = browserHeaders(base, cookie, referer);
    headers["Content-Type"] = "application/json";
    headers["Origin"] = base;
    headers["Sec-Fetch-Mode"] = "cors";
    headers["Sec-Fetch-Dest"] = "empty";
    headers["Sec-Fetch-Site"] = "same-origin";
    delete headers["Sec-Fetch-User"];
    delete headers["Upgrade-Insecure-Requests"];
    var resp = host.fetch({
      method: "POST",
      url: url,
      headers: headers,
      body: body,
      timeoutMs: 15000,
      noRedirect: true,
      anyStatus: true,
    });
    return { status: resp.status || 0, body: resp.body || "", headers: resp.headers || {}, url: resp.url || url };
  } catch (e) {
    return { status: e.status || 0, body: e.body || "", headers: {}, error: e.message || "" };
  }
}

function headerValues(headers, name) {
  var out = [];
  if (!headers) return out;
  var target = name.toLowerCase();
  for (var key in headers) {
    if (key.toLowerCase() !== target) continue;
    var value = headers[key];
    if (value === null || value === undefined) continue;
    if (typeof value === "string") out.push(value);
    else if (value.length !== undefined) {
      for (var i = 0; i < value.length; i++) out.push(String(value[i]));
    } else out.push(String(value));
  }
  return out;
}

function splitCookies(cookie) {
  var out = {};
  if (!cookie) return out;
  var parts = String(cookie).split(";");
  for (var i = 0; i < parts.length; i++) {
    var part = parts[i].replace(/^\s+|\s+$/g, "");
    if (!part) continue;
    var index = part.indexOf("=");
    if (index <= 0) continue;
    out[part.substring(0, index).trim()] = part.substring(index + 1).trim();
  }
  return out;
}

function joinCookies(map) {
  var parts = [];
  for (var name in map) {
    if (map[name] === null || map[name] === undefined || map[name] === "") continue;
    parts.push(name + "=" + map[name]);
  }
  return parts.join("; ");
}

function responseCookies(headers) {
  var out = {};
  var values = headerValues(headers, "set-cookie");
  for (var i = 0; i < values.length; i++) {
    var first = String(values[i]).split(";")[0];
    var index = first.indexOf("=");
    if (index <= 0) continue;
    var name = first.substring(0, index).trim();
    var value = first.substring(index + 1).trim();
    out[name] = value === "" ? null : value;
  }
  return out;
}

function cacheCookieKey(base, name) {
  return name + ":" + hostName(base);
}

// 完整 Cookie 罐：浏览器会话会长期携带站点下发的全部 Cookie（含解析限流会话标识），
// App 之前只保留 __cdn_pow/__cdn_verified，每次解析都像新访客，容易被按会话限流。
function jarKey(base) {
  return "cookies:" + hostName(base);
}

function loadAllCookies(base) {
  var jar = {};
  try {
    var raw = host.cacheGet(jarKey(base));
    if (raw) {
      var parsed = JSON.parse(raw);
      for (var name in parsed) {
        if (parsed[name]) jar[name] = parsed[name];
      }
    }
  } catch (e) {}
  // 兼容旧版本按名缓存的反爬 Cookie
  var names = ["__cdn_pow", "__cdn_verified"];
  for (var i = 0; i < names.length; i++) {
    var value = host.cacheGet(cacheCookieKey(base, names[i]));
    if (value) jar[names[i]] = value;
  }
  return jar;
}

function persistCookies(base, updates) {
  var jar = loadAllCookies(base);
  var changed = false;
  for (var name in updates) {
    if (updates[name] === null || updates[name] === "") {
      if (jar[name] !== undefined) { delete jar[name]; changed = true; }
      if (name.indexOf("__cdn_") === 0) host.cacheSet(cacheCookieKey(base, name), null, 0);
    } else {
      jar[name] = updates[name];
      changed = true;
      if (name.indexOf("__cdn_") === 0) host.cacheSet(cacheCookieKey(base, name), updates[name], 1500000);
    }
  }
  if (changed) {
    try { host.cacheSet(jarKey(base), JSON.stringify(jar), 21600000); } catch (e) {}
  }
}

function loadCookies(base) {
  return loadAllCookies(base);
}

// 清空该域名的普通会话 Cookie（保留反爬 PoW），下一次请求相当于换一个新会话
function resetSessionCookies(base) {
  var jar = loadAllCookies(base);
  var cleaned = {};
  for (var name in jar) {
    if (name.indexOf("__cdn_") === 0) cleaned[name] = jar[name];
  }
  try { host.cacheSet(jarKey(base), JSON.stringify(cleaned), 21600000); } catch (e) {}
}

function requestFollowing(base, path, cookie, referer) {
  var current = base + path;
  var jar = splitCookies(cookie);
  var last = null;
  for (var hop = 0; hop < 5; hop++) {
    var r = requestRaw(current, base, joinCookies(jar), referer);
    var updates = responseCookies(r.headers);
    for (var name in updates) {
      if (updates[name] === null) delete jar[name];
      else jar[name] = updates[name];
    }
    persistCookies(base, updates);
    last = r;
    if (r.status >= 300 && r.status < 400) {
      var location = headerValues(r.headers, "location")[0];
      if (!location) break;
      var next;
      try {
        next = host.resolveUrl(current, location);
      } catch (e) {
        break;
      }
      if (hostName(next) !== hostName(base)) {
        r.status = 0;
        r.error = "站点跳转到其他域名：" + hostName(next);
        return r;
      }
      current = next;
      continue;
    }
    return r;
  }
  if (last && last.status >= 300 && last.status < 400) {
    last.status = 0;
    last.error = "站点重定向异常";
  }
  return last || { status: 0, body: "", headers: {}, error: "未收到响应" };
}

function sha256Hex(input) {
  var d = host.sha256(input);
  if (typeof d === "string") return d.toLowerCase();
  var out = "";
  for (var i = 0; i < d.length; i++) {
    var b = d[i] & 0xff;
    out += (b < 16 ? "0" : "") + b.toString(16);
  }
  return out;
}

function solvePow(html) {
  var tm = html.match(/TS\s*=\s*"(\d+)"/);
  var sm = html.match(/SIG\s*=\s*"([0-9a-fA-F]+)"/);
  var dm = html.match(/DIFF\s*=\s*"([0-9a-fA-F]+)"/);
  var mm = html.match(/MODE\s*=\s*"([A-Za-z0-9_]+)"/);
  if (!tm || !sm || !dm) return null;
  var TS = tm[1], SIG = sm[1], DIFF = dm[1].toLowerCase(), MODE = mm ? mm[1] : "auto";
  var max = 3000000, nonce = -1;
  for (var i = 0; i < max; i++) {
    if (sha256Hex(SIG + i).indexOf(DIFF) === 0) { nonce = i; break; }
  }
  if (nonce < 0) return null;
  return { cookie: "__cdn_pow=" + TS + "_" + MODE + "_" + nonce + "_" + SIG, ts: parseInt(TS, 10) };
}

function hostName(base) {
  return base.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
}

function httpError(r, base) {
  var name = hostName(base);
  if (!r.status) {
    var message = (r.error || "").replace(/\s+/g, " ").trim();
    if (message.length > 80) message = message.substring(0, 80) + "…";
    var net = new Error(name + " 连接失败" + (message ? "：" + message : "（未收到响应）"));
    net.status = 0;
    return net;
  }
  var e = new Error(name + " HTTP " + r.status);
  e.status = r.status;
  return e;
}

function requestFollowingRetry(base, path, cookie) {
  var r = requestFollowing(base, path, cookie);
  if (!r.status && r.error) return r;
  if (!r.status) {
    host.sleep(400);
    return requestFollowing(base, path, cookie);
  }
  return r;
}

function clearHostCookies(base) {
  host.cacheSet(cacheCookieKey(base, "__cdn_pow"), null, 0);
  host.cacheSet(cacheCookieKey(base, "__cdn_verified"), null, 0);
}

// 带反爬处理地请求：优先用该域名缓存的 PoW/验证 Cookie，失效则重新解算一次
function fetchFromHost(base, path) {
  var cookie = joinCookies(loadCookies(base));
  if (cookie) {
    var r0 = requestFollowingRetry(base, path, cookie);
    if (r0.status === 200 && isValidHtml(r0.body)) {
      host.cacheSet("baseUrl", base, 3600000);
      return { body: r0.body, base: base };
    }
    if (isChallenge(r0.body)) {
      clearHostCookies(base);
    } else if (r0.status && r0.status !== 200) {
      throw httpError(r0, base);
    } else if (r0.error) {
      throw httpError(r0, base);
    }
  }

  var r = requestFollowingRetry(base, path, "");
  if (r.status === 200 && isValidHtml(r.body)) {
    host.cacheSet("baseUrl", base, 3600000);
    return { body: r.body, base: base };
  }
  if (!isChallenge(r.body)) throw httpError(r, base);

  var sol = solvePow(r.body);
  if (!sol) throw new Error("站点安全验证页面解析失败");
  host.cacheSet(cacheCookieKey(base, "__cdn_pow"), sol.cookie, 600000);

  var r2 = requestFollowing(base, path, sol.cookie);
  if (r2.status === 200 && isValidHtml(r2.body)) {
    host.cacheSet("baseUrl", base, 3600000);
    return { body: r2.body, base: base };
  }
  if (isChallenge(r2.body)) {
    clearHostCookies(base);
    throw new Error("站点安全验证未通过（" + hostName(base) + "）");
  }
  throw httpError(r2, base);
}

function fetchPage(path) {
  var hosts = candidateHosts();
  var start = Date.now();
  var firstError = null, lastError = null;
  function attempt(base) {
    try {
      return fetchFromHost(base, path);
    } catch (e) {
      if (!firstError) firstError = e;
      lastError = e;
      return null;
    }
  }
  for (var i = 0; i < hosts.length; i++) {
    if (Date.now() - start > 38000) break;
    var hit = attempt(hosts[i]);
    if (hit) return hit;
  }
  var fresh = Date.now() - start < 42000 ? refreshFromPublish(start + 46000) : [];
  for (var j = 0; j < fresh.length; j++) {
    if (hosts.indexOf(fresh[j]) >= 0 || Date.now() - start > 52000) continue;
    var hitFresh = attempt(fresh[j]);
    if (hitFresh) return hitFresh;
  }
  if (lastError && lastError.status === 0) {
    var blocked = new Error(lastError.message + "（所有线路均无法连接，请检查网络或切换代理）");
    blocked.status = 0;
    throw blocked;
  }
  throw lastError || firstError || new Error("LIBVIO 所有域名均不可用");
}

// ---------- 解析 ----------

function attr(tag, name) {
  var m = tag.match(new RegExp(name + '="([^"]*)"'));
  return m ? m[1] : "";
}

function fullCover(url) {
  if (!url) return "";
  if (url.indexOf("//") === 0) return "https:" + url;
  return url;
}

function makeDrama(sourceId, title, cover, badge, score) {
  var d = {
    id: host.dramaId(sourceId),
    source: host.source,
    sourceId: sourceId,
    title: title,
    cover: fullCover(cover),
  };
  if (badge) d.badge = badge;
  if (score && score !== "0.0") d.score = score.replace(/分$/, "");
  return d;
}

function parseVodList(html) {
  var items = [];
  var re = /<a class="stui-vodlist__thumb\b[\s\S]*?<\/a>/g, m;
  while ((m = re.exec(html))) {
    var tag = m[0];
    var href = attr(tag, "href");
    var id = (href.match(/detail\/(\d+)\.html/) || [])[1];
    if (!id) continue;
    var badge = (tag.match(/pic-text text-right">([^<]*)</) || [])[1] || "";
    var score = (tag.match(/pic-tag pic-tag-top">([^<]*)</) || [])[1] || "";
    items.push(makeDrama(id, attr(tag, "title"), attr(tag, "data-original"), badge, score));
  }
  return items;
}

function totalPages(body) {
  var m = body.match(/active num"><a>\s*\d+\s*\/\s*(\d+)\s*</);
  return m ? parseInt(m[1], 10) : 0;
}

function hasMorePage(body, items, page) {
  var total = totalPages(body);
  if (total > 0) return page < total;
  return items.length > 0 && body.indexOf("下一页") >= 0;
}

// 返回第一条线路的分集，同时记录该剧所有在线线路（/w/<vid>-<sid>-<ep>.html 里的 sid）
// 网盘资源标题（如 视频下载 (夸克)）→ 只留平台名
function netdiskProviders(body) {
  var out = [];
  var re = /<span class="netdisk-provider">([^<]*)<\/span>/g, m;
  while ((m = re.exec(body))) {
    var label = m[1].replace(/<[^>]+>/g, "").replace(/^\s+|\s+$/g, "");
    var pm = label.match(/[（(]([^）)]+)[）)]/);
    if (pm) label = pm[1];
    if (label && out.indexOf(label) < 0) out.push(label);
  }
  return out;
}

function parseChapters(body, vodId) {
  var panels = body.split('<div class="playlist-panel');
  for (var i = 1; i < panels.length; i++) {
    var seg = panels[i];
    if (seg.indexOf("stui-content__playlist") < 0) continue;
    var lists = seg.match(/<ul class="stui-content__playlist clearfix">([\s\S]*?)<\/ul>/g) || [];
    if (!lists.length) continue;
    var chapters = [];
    var sids = [];
    for (var j = 0; j < lists.length; j++) {
      var re = /<a href="\/w\/(\d+)-(\d+)-(\d+)\.html"[^>]*>([^<]*)<\/a>/g, m;
      while ((m = re.exec(lists[j]))) {
        var vid = m[1], from = m[2], ep = m[3], title = m[4];
        if (sids.indexOf(from) < 0) sids.push(from);
        if (j > 0) continue;
        chapters.push({
          id: host.chapterId(vid, from + "-" + ep),
          source: host.source,
          title: title,
          currentEpisode: ep,
          videoUrl: "/w/" + vid + "-" + from + "-" + ep + ".html",
        });
      }
    }
    if (chapters.length) {
      sids.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
      host.cacheSet("lines:" + vodId, JSON.stringify(sids), 86400000);
      return chapters;
    }
  }
  return [];
}

function decodePlayerUrl(d) {
  var u = d.url || "";
  if (!u) return "";
  if (u.indexOf("http") !== 0) {
    if (d.encrypt === 1) { try { u = unescape(u); } catch (e) {} }
    else if (d.encrypt === 2) { try { u = host.utf8Decode(host.base64Decode(u)); } catch (e) {} }
  }
  if (u.indexOf("//") === 0) u = "https:" + u;
  return u;
}

// encrypt = 3：播放页只给加密串，真正地址要经 yd 播放器页 + parse.php 换取
function resolveEncrypt3(data, base, playPath, retried) {
  var query = "url=" + encodeURIComponent(data.url || "") +
    "&next=" + encodeURIComponent(data.link_next || "") +
    "&id=" + encodeURIComponent(data.id || "") +
    "&nid=" + encodeURIComponent(data.nid === undefined || data.nid === null ? "" : String(data.nid));
  var ydPath = "/vid/yd.php?" + query;
  var cookie = joinCookies(loadCookies(base));
  var yd = requestFollowing(base, ydPath, cookie, base + playPath);
  if (yd.status !== 200) throw httpError(yd, base);
  var cfgMatch = yd.body.match(/window\.LIBVIO_CFG\s*=\s*(\{[\s\S]*?\});/);
  if (!cfgMatch) throw new Error("未找到播放器配置，该集可能是网盘资源");
  var cfg;
  try {
    cfg = JSON.parse(cfgMatch[1]);
  } catch (e) {
    throw new Error("播放器配置解析失败");
  }
  // yd 配置里已直接给出正片地址时优先使用，不再走会限流的 parse 接口
  var direct = cfg.rawUrl || data.url || "";
  if (direct.indexOf("http") === 0 && !isNoticeUrl(direct)) {
    return direct;
  }
  var parsePath = cfg.parseUrl || "";
  if (!parsePath) throw new Error("播放解析参数缺失");
  var parseUrl = parsePath.indexOf("http") === 0 ? parsePath : base + parsePath;
  var payload = JSON.stringify({ url: direct, ep: cfg.ep || "direct" });
  var res = postJson(parseUrl, base, joinCookies(loadCookies(base)), payload, base + ydPath);
  var parsed = null;
  try {
    parsed = JSON.parse(res.body);
  } catch (e) {}
  // 站点有时在返回 403 挑战头的同时仍附带合法 JSON，只要正片地址有效就采用
  if (parsed && parsed.fatal) throw new Error(parsed.msg || "播放地址解析失败");
  if (parsed && parsed.url && parsed.url.indexOf("http") === 0 && !isNoticeUrl(parsed.url)) {
    return parsed.url;
  }
  if (isNoticeUrl(parsed && parsed.url)) {
    // 提示视频大概率是按会话限流：清掉普通会话 Cookie 换新会话，再重试一次
    if (!retried) {
      resetSessionCookies(base);
      return resolveEncrypt3(data, base, playPath, true);
    }
    throw new Error("站点返回的是提示视频（解析次数受限），请稍后再试或换其他站源");
  }
  throw new Error("播放地址解析失败（HTTP " + (res.status || 0) + "）");
}

// 站点对部分线路做了登录/订阅门禁，服务端不会下发 player_aaaa
function gateMessage(body) {
  if (/data-lv-gate-code=["']VIP_EXPIRED["']/i.test(body)) {
    return "该线路需要 LIBVIO 有效订阅，请换其他站源";
  }
  if (/data-lv-gate-code=["']NEED_LOGIN["']|data-lv-req=["']sub["']|当前线路需登录后观看/i.test(body)) {
    return "该线路需要登录 LIBVIO 账号后观看，请换其他站源";
  }
  return "";
}

// 解析单条线路的播放页，返回 { url, base }
function resolvePlayPage(path) {
  var r = fetchPage(path);
  var pm = r.body.match(/var player_aaaa=(\{[\s\S]*?\})/);
  if (!pm) {
    var gate = gateMessage(r.body);
    if (gate) throw new Error(gate);
    throw new Error("未找到播放地址，该集可能是网盘资源");
  }
  var data;
  try {
    data = JSON.parse(pm[1]);
  } catch (e) {
    throw new Error("播放参数解析失败");
  }
  var url;
  if (String(data.encrypt) === "3") url = resolveEncrypt3(data, r.base, path);
  else url = decodePlayerUrl(data);
  if (!url || url.indexOf("http") !== 0) throw new Error("播放地址解析失败");
  if (isNoticeUrl(url)) throw new Error("站点返回的是提示视频（解析次数受限），请稍后再试或换其他站源");
  return { url: url, base: r.base };
}

function playPathInfo(path) {
  var m = String(path || "").match(/\/w\/(\d+)-(\d+)-(\d+)\.html/);
  return m ? { vid: m[1], sid: m[2], ep: m[3] } : null;
}

function lineOrder(vodId, preferredSid) {
  var out = [];
  try {
    var raw = host.cacheGet("lines:" + vodId);
    if (raw) {
      var list = JSON.parse(raw);
      for (var i = 0; i < list.length; i++) {
        if (out.indexOf(String(list[i])) < 0) out.push(String(list[i]));
      }
    }
  } catch (e) {}
  if (preferredSid !== "" && out.indexOf(String(preferredSid)) < 0) out.push(String(preferredSid));
  if (!out.length) out = ["1", "2", "3"];
  out.sort(function (a, b) { return parseInt(a, 10) - parseInt(b, 10); });
  return out;
}

// Cloudflare 线路在国内移动网络下容易超时或返回异常提示视频，优先使用其它线路
function isUnstableLine(url) {
  return /(^|\/\/)([^\/]*\.)?vimsec\.app(\/|$)/i.test(url);
}

// 站点解析受限时会返回 15 秒提示视频（notice.libvio.mov/notice.mp4），不能当成正片播放
function isNoticeUrl(url) {
  if (!url) return false;
  if (/\/notice\.(mp4|m3u8)(\?|$)/i.test(url)) return true;
  return /(^|\/\/)([^\/]*\.)?notice\.libvio\.(mov|com|to|app|me|cc)(\/|$)/i.test(url);
}

// ---------- 导出 ----------

module.exports = {
  validCategory: function (category) {
    if (category === "") return true;
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === category) return true;
    }
    return false;
  },

  categories: function () {
    return CATEGORIES;
  },

  catalogPage: function (page, category) {
    var type = category || DEFAULT_TYPE;
    var r = fetchPage("/show/" + type + "--------" + page + "---.html");
    var items = parseVodList(r.body);
    return { items: items, hasMore: hasMorePage(r.body, items, page) };
  },

  search: function (page, query) {
    var q = (query || "").trim();
    if (!q) return { items: [], hasMore: false };
    var r = fetchPage("/search/" + encodeURIComponent(q) + "----------" + page + "---.html");
    var items = parseVodList(r.body);
    return { items: items, hasMore: hasMorePage(r.body, items, page) };
  },

  detail: function (sourceId) {
    var r = fetchPage("/detail/" + sourceId + ".html");
    var body = r.body;
    var title = (body.match(/<h1 class="title">([^<]*)<\/h1>/) || [])[1] || "";
    var cover = (body.match(/vod-poster[\s\S]*?data-original="([^"]*)"/) || [])[1] || "";
    var score = (body.match(/<span class="score">([^<]*)<\/span>/) || [])[1] || "";
    var desc = (body.match(/<span class="detail-content"[^>]*>([\s\S]*?)<\/span>/) || [])[1] || "";
    var metaItems = body.match(/<span class="meta-item">([\s\S]*?)<\/span>/g) || [];
    var tags = [], year = "", area = "", total = "";
    for (var i = 0; i < metaItems.length && i < 6; i++) {
      var t = metaItems[i].replace(/<[^>]+>/g, "").trim();
      if (/^\d{4}$/.test(t)) year = t;
      else if (/集/.test(t) && !total) total = t;
      else if (i < 3 && t && t.length < 30) tags.push(t);
    }
    var drama = makeDrama(sourceId, title, cover, "", score);
    drama.desc = desc.trim();
    drama.intro = desc.trim();
    if (year) drama.onlineDate = year;
    if (tags.length) drama.tags = tags;
    var totalM = total.match(/(\d+)/);
    if (totalM) drama.totalEpisode = parseInt(totalM[1], 10);
    var chapters = parseChapters(body, sourceId);
    if (!chapters.length) {
      var providers = netdiskProviders(body);
      if (providers.length) {
        throw new Error("该剧仅提供网盘资源（" + providers.join("、") + "），暂不支持在线播放");
      }
      throw new Error("该剧没有可播放的在线分集");
    }
    return { drama: drama, chapters: chapters };
  },

  resolveMedia: function (task) {
    var ch = task.chapter || {};
    var path = ch.videoUrl;
    var info = playPathInfo(path);
    if (!info) {
      var parts = (ch.id || "").split(":");
      var key = parts[parts.length - 1] || "";
      var vodId = parts[parts.length - 2] || "";
      if (!vodId || !key) throw new Error("缺少播放地址");
      path = "/w/" + vodId + "-" + key + ".html";
      info = playPathInfo(path);
    }
    if (!info) throw new Error("缺少播放地址");
    var cacheKey = "play:" + info.vid + "-" + info.sid + "-" + info.ep;
    // 同一集短时间内重复播放直接复用地址，少消耗站点解析次数
    try {
      var saved = host.cacheGet(cacheKey);
      if (saved) {
        var cached = JSON.parse(saved);
        if (cached && cached.url && cached.base && !isNoticeUrl(cached.url)) {
          return { url: cached.url, referer: cached.base + "/" };
        }
      }
    } catch (e) {}
    function remember(result) {
      try {
        host.cacheSet(cacheKey, JSON.stringify({ url: result.url, base: result.base }), 300);
      } catch (e) {}
      return { url: result.url, referer: result.base + "/" };
    }
    var unstable = null;
    var lastError = null;
    // 1. 先试章节所在线路（提示视频已在 resolvePlayPage 内拦截）
    try {
      return remember(resolvePlayPage(path));
    } catch (e) {
      lastError = e;
    }
    // 2. 主线路失败时再依次尝试其它线路，优先非 Cloudflare 线路
    var sids = lineOrder(info.vid, info.sid);
    var ordered = sids.filter(function (sid) { return sid !== info.sid; });
    ordered.sort(function (a, b) { return (a === "1" ? 1 : 0) - (b === "1" ? 1 : 0); });
    for (var i = 0; i < ordered.length; i++) {
      var alt = "/w/" + info.vid + "-" + ordered[i] + "-" + info.ep + ".html";
      try {
        var got = resolvePlayPage(alt);
        if (!isUnstableLine(got.url)) return remember(got);
        if (!unstable) unstable = got;
      } catch (e) {
        lastError = e;
      }
    }
    if (unstable) return remember(unstable);
    throw lastError || new Error("播放地址解析失败");
  },
};

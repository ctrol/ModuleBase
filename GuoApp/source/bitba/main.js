const baseUrl = "https://m.bitba.net";
const userAgent = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
const pcBaseUrl = "https://www.bitba.net";
const pcUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const pageLimit = 4 * 1024 * 1024;
const timeoutMs = 15000;
const pcDetailCacheMs = 30 * 60 * 1000;

const categories = [
  {
    id: "1",
    name: "电影",
    children: [
      { id: "1-7", name: "动作" },
      { id: "1-13", name: "喜剧" },
      { id: "1-19", name: "爱情" },
      { id: "1-12", name: "科幻" },
      { id: "1-15", name: "恐怖" },
      { id: "1-16", name: "惊悚" },
      { id: "1-20", name: "悬疑" },
      { id: "1-17", name: "冒险" },
      { id: "1-27", name: "动画" },
      { id: "1-53", name: "犯罪" },
    ],
  },
  {
    id: "2",
    name: "剧集",
    children: [
      { id: "2-8", name: "剧情" },
      { id: "2-39", name: "动作" },
      { id: "2-30", name: "喜剧" },
      { id: "2-29", name: "爱情" },
      { id: "2-38", name: "惊悚" },
      { id: "2-58", name: "奇幻" },
      { id: "2-64", name: "科幻" },
      { id: "2-88", name: "短剧" },
    ],
  },
  { id: "3", name: "综艺" },
  { id: "9", name: "动画" },
  { id: "11", name: "纪录片" },
  { id: "10", name: "短片" },
  { id: "56", name: "音乐" },
];

const cardPattern = /<li class="pcard">([\s\S]*?)<\/li>/g;
const cardLinkPattern = /<a[^>]*class="pcard-link"[^>]*href="[^"]*\/bt\/(\d+)\.html"[^>]*title="([^"]*)"[\s\S]*?<img[^>]*src="([^"]+)"/i;
const cardTitlePattern = /<div class="pcard-title">([\s\S]*?)<\/div>/i;
const scorePattern = /<span class="pcard-score">([\s\S]*?)<\/span>/i;
const yearPattern = /<span class="pcard-year">([\s\S]*?)<\/span>/i;
const badgePattern = /<span class="pcard-badge">([\s\S]*?)<\/span>/i;
const updatedPattern = /<span class="pcard-updated">([\s\S]*?)<\/span>/i;
const titleTagPattern = /<title>([\s\S]*?)<\/title>/i;
const detailTitlePattern = /<h1>([\s\S]*?)<\/h1>/i;
const detailCoverPattern = /<div class="item-poster">[\s\S]*?<img[^>]*src="([^"]+)"/i;
const detailInfoPattern = /<div class="item-info-row"><b class="label">([^<]*)<\/b>([\s\S]*?)<\/div>/gi;
const detailScorePattern = /<span class="score">([\s\S]*?)<\/span>/i;
const introPattern = /<h2>简介详情<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/i;
const torrentListPattern = /<ul class="torrent-list"[^>]*>([\s\S]*?)<\/ul>/i;
const torrentPattern = /<li([^>]*)>([\s\S]*?)<\/li>/gi;
const torrentNamePattern = /<a[^>]*class="torrent-name"[^>]*>([\s\S]*?)<\/a>/i;
const torrentSizePattern = /<span class="torrent-size">([\s\S]*?)<\/span>/i;
const torrentResPattern = /data-res="([^"]*)"/i;
const torrentBtihPattern = /data-btih="([0-9a-fA-F]{40})"/i;
const torrentRidPattern = /data-rid="([0-9a-fA-F]{40})"/i;
const torrentDatePattern = /data-date="(\d{8})"/i;
const torrentSeedPattern = /data-seed="(\d+)"/i;
const torrentSubPattern = /data-sub="([^"]*)"/i;
const torrentLeechPattern = /下载中[:：]?\s*(\d+)/;
const nextPagePattern = /<a[^>]*href="[^"]*"[^>]*>\s*下一页\s*<\/a>/i;
const tagPattern = /<[^>]+>/g;
const namedEntities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&#39;": "'", "&nbsp;": " " };

function unescapeHtml(text) {
  for (let round = 0; round < 3; round++) {
    const next = text
      .replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g, (entity) => namedEntities[entity])
      .replace(/&#x([0-9a-fA-F]+);/g, (entity, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (entity, decimal) => String.fromCodePoint(parseInt(decimal, 10)));
    if (next === text) {
      break;
    }
    text = next;
  }
  return text;
}

function clean(text) {
  if (!text) {
    return "";
  }
  return unescapeHtml(text.replace(tagPattern, " "))
    .replace(/　/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

function truncate(text, limit) {
  const characters = Array.from(text);
  return characters.length <= limit ? text : characters.slice(0, limit).join("") + "...";
}

function fixUrl(raw) {
  const value = (raw || "").trim();
  if (value === "") {
    return "";
  }
  if (value.startsWith("//")) {
    return "https:" + value;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  return value.startsWith("/") ? baseUrl + value : baseUrl + "/" + value;
}

function headerValues(headers, name) {
  if (!headers) {
    return [];
  }
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() !== lower) {
      continue;
    }
    const value = headers[key];
    return Array.isArray(value) ? value.map((item) => String(item)) : [String(value)];
  }
  return [];
}

function isChallenge(text) {
  if (typeof text !== "string") {
    return false;
  }
  return text.includes("正在加载") && text.includes("/hb") && text.includes("sessionStorage");
}

function apiFetchHeaders(userAgentValue, referer, origin, extra) {
  const headers = {
    "User-Agent": userAgentValue,
    Referer: referer,
    Origin: origin,
    Accept: "application/json, text/plain, */*",
    // 站点的防刷校验会区分浏览器 XHR 与整页导航；模块默认的导航头会被
    // 判定为异常请求并返回 429 校验页，这里显式声明为同源 XHR 请求。
    "Sec-Fetch-Site": "same-origin",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Dest": "empty",
  };
  if (extra && typeof extra === "object") {
    const keys = Object.keys(extra);
    for (let i = 0; i < keys.length; i++) headers[keys[i]] = extra[keys[i]];
  }
  return headers;
}

let cookie = host.loadState("cookie") || "";

function refreshCookie() {
  const response = host.fetch({
    url: baseUrl + "/hb",
    method: "POST",
    headers: apiFetchHeaders(userAgent, baseUrl + "/", baseUrl),
    timeoutMs: 12000,
    limit: 4096,
    anyStatus: true,
  });
  let found = "";
  for (const value of headerValues(response.headers, "Set-Cookie")) {
    const match = value.match(/(?:^|;\s*|,\s*)bh=([^;,\s]+)/i);
    if (match) {
      found = match[1];
      break;
    }
  }
  if (found === "") {
    throw new Error("BiT吧验证失败，请稍后重试");
  }
  cookie = "bh=" + found;
  host.saveState("cookie", cookie);
}

function pageHeaders() {
  return { Referer: baseUrl + "/", "User-Agent": userAgent, Cookie: cookie };
}

function openPage(url) {
  if (cookie === "") {
    refreshCookie();
  }
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    try {
      response = host.fetch({ url, headers: pageHeaders(), timeoutMs, limit: pageLimit });
    } catch (failure) {
      lastError = failure;
      const status = failure && failure.status;
      const body = failure && typeof failure.body === "string" ? failure.body : "";
      // 站点经常用 HTTP 429 返回防刷校验页（bh Cookie 缺失/过期时）：这不是
      // 真正的限流，重新 POST /hb 换 Cookie 后立即重试即可恢复。
      // 只有不带校验页的真实 429 才直接抛出，避免继续加重限流。
      const challenge = isChallenge(body);
      if (attempt < 2 && (challenge || (status !== 429 && (status === 403 || cookie === "")))) {
        refreshCookie();
        continue;
      }
      throw failure;
    }
    const text = typeof response.body === "string" ? response.body : "";
    if (!isChallenge(text)) {
      return text;
    }
    lastError = new Error("BiT吧要求验证");
    refreshCookie();
  }
  throw lastError || new Error("BiT吧要求验证，请稍后重试");
}

let pcCookie = host.loadState("pcCookie") || "";

function refreshPcCookie() {
  const response = host.fetch({
    url: pcBaseUrl + "/hb",
    method: "POST",
    headers: apiFetchHeaders(pcUserAgent, pcBaseUrl + "/", pcBaseUrl),
    timeoutMs: 12000,
    limit: 4096,
    anyStatus: true,
  });
  let found = "";
  for (const value of headerValues(response.headers, "Set-Cookie")) {
    const match = value.match(/(?:^|;\s*|,\s*)bh=([^;,\s]+)/i);
    if (match) {
      found = match[1];
      break;
    }
  }
  if (found === "") {
    throw new Error("BiT吧桌面版验证失败，请稍后重试");
  }
  pcCookie = "bh=" + found;
  host.saveState("pcCookie", pcCookie);
}

function pcPageHeaders() {
  return { Referer: pcBaseUrl + "/", "User-Agent": pcUserAgent, Cookie: pcCookie };
}

function openPcPage(url) {
  if (pcCookie === "") {
    refreshPcCookie();
  }
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let response;
    try {
      response = host.fetch({ url, headers: pcPageHeaders(), timeoutMs, limit: pageLimit });
    } catch (failure) {
      lastError = failure;
      const status = failure && failure.status;
      const body = failure && typeof failure.body === "string" ? failure.body : "";
      const challenge = isChallenge(body);
      if (attempt < 1 && (challenge || (status !== 429 && (status === 403 || pcCookie === "")))) {
        refreshPcCookie();
        continue;
      }
      throw failure;
    }
    const text = typeof response.body === "string" ? response.body : "";
    if (!isChallenge(text)) {
      return text;
    }
    lastError = new Error("BiT吧桌面版要求验证");
    refreshPcCookie();
  }
  throw lastError || new Error("BiT吧桌面版要求验证，请稍后重试");
}

function validCategory(category) {
  if (category === "") {
    return true;
  }
  return categories.some((entry) =>
    entry.id === category || (entry.children || []).some((child) => child.id === category)
  );
}

function categoryUrl(category, page) {
  const parts = (category || "1").split("-");
  const type = /^\d+$/.test(parts[0] || "") ? parts[0] : "1";
  const genre = /^\d+$/.test(parts[1] || "") ? parts[1] : "0";
  const suffix = page > 1 ? "?page=" + page : "";
  return baseUrl + "/filter-" + type + "-" + genre + "-0-0-0-0-0.html" + suffix;
}

function parseCards(html) {
  const items = [];
  const seen = new Set();
  cardPattern.lastIndex = 0;
  let match;
  while ((match = cardPattern.exec(html)) !== null) {
    const block = match[1];
    const link = block.match(cardLinkPattern);
    if (!link) {
      continue;
    }
    const sourceId = link[1];
    if (seen.has(sourceId)) {
      continue;
    }
    seen.add(sourceId);
    const title = clean(link[2]) || clean((block.match(cardTitlePattern) || ["", ""])[1]) || "未命名";
    const cover = fixUrl(link[3]);
    const score = clean((block.match(scorePattern) || ["", ""])[1]);
    const year = clean((block.match(yearPattern) || ["", ""])[1]);
    const badge = clean((block.match(badgePattern) || ["", ""])[1]);
    const updated = clean((block.match(updatedPattern) || ["", ""])[1]);
    items.push({
      id: host.dramaId(sourceId),
      source: host.source,
      sourceId,
      title,
      name: title,
      cover,
      desc: "",
      intro: "",
      score,
      onlineDate: year,
      badge,
      remark: updated || badge,
    });
  }
  return items;
}

function parseSize(text) {
  const match = String(text || "").trim().match(/^([\d.]+)\s*(TB|GB|MB|KB|B)?$/i);
  if (!match) {
    return 0;
  }
  const value = parseFloat(match[1]);
  const unit = (match[2] || "B").toUpperCase();
  const factor = { B: 1, KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024, TB: 1024 * 1024 * 1024 * 1024 }[unit] || 1;
  return Math.round(value * factor);
}

function parseDramaPage(html, page) {
  const items = parseCards(html);
  const hasMore = nextPagePattern.test(html) && items.length > 0;
  return { items, hasMore, warning: "" };
}

function formatResolution(attrs, title) {
  const raw = clean((attrs.match(torrentResPattern) || ["", ""])[1]).toLowerCase();
  if (raw !== "") {
    if (raw === "4k" || raw === "2160" || raw === "2160p") {
      return "4K";
    }
    return /^\d+$/.test(raw) ? raw.toUpperCase() + "P" : raw.toUpperCase();
  }
  const match = String(title || "").match(/(?:^|[^a-z0-9])(2160p|1080p|720p|480p|360p|4k)(?:[^a-z0-9]|$)/i);
  if (!match) {
    return "";
  }
  const value = match[1].toLowerCase();
  return value === "4k" ? "4K" : value.toUpperCase();
}

function formatListedAt(rawDate) {
  const value = String(rawDate || "").trim();
  if (!/^\d{8}$/.test(value)) {
    return "";
  }
  return value.slice(0, 4) + "/" + value.slice(4, 6) + "/" + value.slice(6, 8);
}

const pcDetailTitlePattern = /<h1>([\s\S]*?)<\/h1>/i;
const pcDetailCoverPattern = /<div class="item-poster">\s*<img[^>]*src="([^"]+)"/i;
const pcInfoRowPattern = /<div class="item-info-row[^"]*">\s*<b class="label">([^<]*)<\/b>([\s\S]*?)<\/div>/gi;
const pcScorePattern = /<span class="score">([\s\S]*?)<\/span>/i;
const pcIntroPattern = /<h2>剧情简介<\/h2>\s*<div class="detail">([\s\S]*?)<\/div>/i;
const pcTorrentListPattern = /<ul class="torrent-list"[^>]*>([\s\S]*?)<\/ul>/i;
const pcTorrentPattern = /<li([^>]*)>([\s\S]*?)<\/li>/gi;
const pcTorrentNamePattern = /<a[^>]*href="[^"]*\/down\/[^"]*"[^>]*title="([^"]*)"/i;
const pcTorrentSizePattern = /<b>\s*([\d.]+\s*(?:TB|GB|MB|KB|B))\s*<\/b>/i;
const pcTorrentBtihPattern = /data-btih="([0-9a-fA-F]{40})"/i;
const pcTorrentRidPattern = /data-rid="([0-9a-fA-F]{40})"/i;
const pcTorrentDatePattern = /data-date="(\d{8})"/i;
const pcTorrentResPattern = /data-res="([^"]*)"/i;
const pcTorrentSubPattern = /data-sub="([^"]*)"/i;
const pcTorrentSeedPattern = /data-seed="(\d+)"/i;

function parsePcTorrents(html, sourceId) {
  const listMatch = html.match(pcTorrentListPattern);
  if (!listMatch) {
    return [];
  }
  const chapters = [];
  const seen = new Set();
  pcTorrentPattern.lastIndex = 0;
  let match;
  while ((match = pcTorrentPattern.exec(listMatch[1])) !== null) {
    const attrs = match[1] || "";
    const body = match[2] || "";
    const btihMatch = attrs.match(pcTorrentBtihPattern);
    const ridMatch = attrs.match(pcTorrentRidPattern);
    if (!btihMatch && !ridMatch) {
      continue;
    }
    const hash = (btihMatch ? btihMatch[1] : "rid_" + sourceId + "_" + ridMatch[1]).toLowerCase();
    if (seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    const nameMatch = body.match(pcTorrentNamePattern);
    const sizeMatch = body.match(pcTorrentSizePattern);
    const resMatch = attrs.match(pcTorrentResPattern);
    const name = clean(nameMatch ? nameMatch[1] : "");
    const size = clean(sizeMatch ? sizeMatch[1] : "");
    const res = clean(resMatch ? resMatch[1] : "");
    const title = name || (res ? res + " " : "") + size || "种子";
    const seedMatch = attrs.match(pcTorrentSeedPattern);
    const leechMatch = body.match(torrentLeechPattern);
    const dateMatch = attrs.match(pcTorrentDatePattern);
    const subMatch = attrs.match(pcTorrentSubPattern);
    const resolution = formatResolution(attrs, name);
    const listedAt = formatListedAt(dateMatch ? dateMatch[1] : "");
    const tags = subMatch && subMatch[1] === "1" ? ["中字"] : [];
    const chapter = {
      id: host.chapterId(sourceId, hash),
      source: host.source,
      title,
      videoUrl: hash,
      currentEpisode: chapters.length + 1,
      mediaSize: parseSize(size),
    };
    if (resolution !== "") {
      chapter.resolution = resolution;
    }
    if (seedMatch) {
      chapter.seeders = parseInt(seedMatch[1], 10);
    }
    if (leechMatch) {
      chapter.leechers = parseInt(leechMatch[1], 10);
    }
    if (listedAt !== "") {
      chapter.listedAt = listedAt;
    }
    if (tags.length > 0) {
      chapter.tags = tags;
    }
    chapters.push(chapter);
  }
  return chapters;
}

function parsePcDetail(html, sourceId) {
  const title = clean((html.match(pcDetailTitlePattern) || ["", ""])[1]) ||
    clean((html.match(titleTagPattern) || ["", ""])[1]).replace(/\s*-\s*BiT吧\s*$/, "");
  const cover = fixUrl((html.match(pcDetailCoverPattern) || ["", ""])[1]);
  const info = [];
  let infoMatch;
  pcInfoRowPattern.lastIndex = 0;
  while ((infoMatch = pcInfoRowPattern.exec(html)) !== null) {
    const label = clean(infoMatch[1]);
    const value = clean(infoMatch[2]);
    if (label !== "" && value !== "" && !label.includes("评分") && label !== "我的评分") {
      info.push(label + "：" + value);
    }
  }
  const score = clean((html.match(pcScorePattern) || ["", ""])[1]);
  const introRaw = (html.match(pcIntroPattern) || ["", ""])[1];
  const intro = clean(introRaw).replace(/^暂无简介。?$/, "");
  const desc = intro || info.join("；");
  const chapters = parsePcTorrents(html, sourceId);
  return {
    drama: {
      id: host.dramaId(sourceId),
      source: host.source,
      sourceId,
      title: title || "未命名",
      name: title || "未命名",
      cover,
      desc,
      intro: desc,
      score,
      totalEpisode: chapters.length,
    },
    chapters,
  };
}

function parseTorrents(html, sourceId) {
  const listMatch = html.match(torrentListPattern);
  if (!listMatch) {
    return [];
  }
  const chapters = [];
  const seen = new Set();
  torrentPattern.lastIndex = 0;
  let match;
  let index = 0;
  while ((match = torrentPattern.exec(listMatch[1])) !== null) {
    const position = index++;
    const attrs = match[1] || "";
    const body = match[2] || "";
    const btihMatch = attrs.match(torrentBtihPattern);
    const ridMatch = attrs.match(torrentRidPattern);
    if (!btihMatch && !ridMatch) {
      continue;
    }
    // 移动站 /down/magnet 用列表序号 n（从 0 开始）定位种子
    const hash = (btihMatch ? btihMatch[1] : "rid_" + sourceId + "_" + ridMatch[1] + "_" + position).toLowerCase();
    if (seen.has(hash)) {
      continue;
    }
    seen.add(hash);
    const nameMatch = body.match(torrentNamePattern);
    const sizeMatch = body.match(torrentSizePattern);
    const resMatch = attrs.match(torrentResPattern);
    const name = clean(nameMatch ? nameMatch[1] : "");
    const size = clean(sizeMatch ? sizeMatch[1] : "");
    const res = clean(resMatch ? resMatch[1] : "");
    const title = name || (res ? res + " " : "") + size || "种子";
    const seedMatch = attrs.match(torrentSeedPattern);
    const leechMatch = body.match(torrentLeechPattern);
    const dateMatch = attrs.match(torrentDatePattern);
    const subMatch = attrs.match(torrentSubPattern);
    const resolution = formatResolution(attrs, name);
    const listedAt = formatListedAt(dateMatch ? dateMatch[1] : "");
    const tags = subMatch && subMatch[1] === "1" ? ["中字"] : [];
    const chapter = {
      id: host.chapterId(sourceId, hash),
      source: host.source,
      title,
      videoUrl: hash,
      currentEpisode: chapters.length + 1,
      mediaSize: parseSize(size),
    };
    if (resolution !== "") {
      chapter.resolution = resolution;
    }
    if (seedMatch) {
      chapter.seeders = parseInt(seedMatch[1], 10);
    }
    if (leechMatch) {
      chapter.leechers = parseInt(leechMatch[1], 10);
    }
    if (listedAt !== "") {
      chapter.listedAt = listedAt;
    }
    if (tags.length > 0) {
      chapter.tags = tags;
    }
    chapters.push(chapter);
  }
  return chapters;
}

// ---------- 账号与磁力获取（BiT吧新流程：登录后 /down/res 换磁力） ----------

const accountStateKey = "account";

function loadAccount() {
  try {
    const raw = host.loadState(accountStateKey);
    if (raw) {
      const value = JSON.parse(raw);
      if (value && typeof value.cookie === "string" && value.cookie !== "") {
        return { cookie: value.cookie, name: typeof value.name === "string" ? value.name : "" };
      }
    }
  } catch (failure) {}
  return { cookie: "", name: "" };
}

function saveAccount(account) {
  host.saveState(accountStateKey, JSON.stringify(account));
}

function loginRequiredError(message) {
  const failure = new Error(message);
  failure.loginRequired = true;
  return failure;
}

function responseCookie(headers, name) {
  const target = name.toLowerCase();
  const values = headerValues(headers, "set-cookie");
  for (const value of values) {
    const first = String(value).split(";")[0];
    const index = first.indexOf("=");
    if (index <= 0) {
      continue;
    }
    if (first.slice(0, index).trim().toLowerCase() === target) {
      return first.slice(index + 1).trim();
    }
  }
  return "";
}

function normalizeCookieInput(raw) {
  const value = String(raw || "").trim();
  if (value === "") {
    return "";
  }
  const match = value.match(/bt_user_id=([^;\s]+)/i);
  if (match) {
    return match[1];
  }
  return value.replace(/^["']|["']$/g, "");
}

function accountCookieHeader(userCookie) {
  return (pcCookie ? pcCookie + "; " : "") + "bt_user_id=" + userCookie;
}

function checkAccountCookie(userCookie) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (pcCookie === "") {
      try {
        refreshPcCookie();
      } catch (refreshFailure) {}
    }
    try {
      const response = host.fetch({
        url: pcBaseUrl + "/down/res",
        method: "POST",
        headers: apiFetchHeaders(pcUserAgent, pcBaseUrl + "/", pcBaseUrl, {
          "Content-Type": "application/x-www-form-urlencoded",
          Cookie: accountCookieHeader(userCookie),
        }),
        body: "did=1&hash=" + "0".repeat(40),
        timeoutMs: 12000,
        limit: 16 * 1024,
        anyStatus: true,
      });
      const text = typeof response.body === "string" ? response.body : "";
      if (isChallenge(text)) {
        if (attempt === 0) {
          try {
            refreshPcCookie();
          } catch (refreshFailure) {}
          continue;
        }
        return false;
      }
      let data = null;
      try {
        data = JSON.parse(text);
      } catch (parseFailure) {}
      if (!data) {
        if (attempt === 0 && (response.status === 403 || response.status === 429)) {
          try {
            refreshPcCookie();
          } catch (refreshFailure) {}
          continue;
        }
        return false;
      }
      if (data.need_login || data.state === "login") {
        return false;
      }
      return true;
    } catch (failure) {
      if (attempt === 0) {
        try {
          refreshPcCookie();
        } catch (refreshFailure) {}
        continue;
      }
      return false;
    }
  }
  return false;
}

function accountStatus() {
  const account = loadAccount();
  if (account.cookie !== "") {
    return { loggedIn: true, name: account.name || "BiT吧用户" };
  }
  return {
    loggedIn: false,
    name: "",
    hint: "BiT吧已改为登录后才能获取磁力。可填写 BiT吧账号密码登录，或在浏览器登录后粘贴 bt_user_id Cookie。",
    registerUrl: pcBaseUrl + "/user/register",
    fields: [
      { key: "identifier", label: "邮箱或手机号", hint: "使用账号密码登录时填写", type: "text", required: false, maxLength: 128 },
      { key: "password", label: "密码", hint: "使用账号密码登录时填写", type: "password", required: false, maxLength: 128 },
      { key: "cookie", label: "bt_user_id Cookie（可选）", hint: "浏览器登录后复制 bt_user_id 的值", type: "password", required: false, maxLength: 512 },
    ],
  };
}

function accountLogin(input) {
  const cookieValue = normalizeCookieInput(input.cookie);
  if (cookieValue !== "") {
    if (cookieValue.length > 512) {
      throw new Error("Cookie 内容过长");
    }
    if (!checkAccountCookie(cookieValue)) {
      throw new Error("bt_user_id Cookie 无效或已过期，请重新复制");
    }
    const name = String(input.identifier || "").trim() || "BiT吧用户";
    host.exclusive(() => saveAccount({ cookie: cookieValue, name }));
    return { loggedIn: true, name };
  }
  const identifier = String(input.identifier || "").trim();
  const password = String(input.password || "");
  if (identifier === "") {
    throw new Error("请输入 BiT吧邮箱或手机号");
  }
  if (password === "") {
    throw new Error("请输入 BiT吧密码");
  }
  const response = host.fetch({
    url: pcBaseUrl + "/user/login_do",
    method: "POST",
    headers: apiFetchHeaders(pcUserAgent, pcBaseUrl + "/user/login", pcBaseUrl, {
      "Content-Type": "application/json",
    }),
    body: JSON.stringify({ email_mobile: identifier, password, remember: true, cid: "", captcha: "" }),
    timeoutMs: 15000,
    limit: 64 * 1024,
    anyStatus: true,
  });
  const text = typeof response.body === "string" ? response.body : "";
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (parseFailure) {}
  if (!data) {
    throw new Error("BiT吧登录返回异常（HTTP " + (response.status || 0) + "）");
  }
  const userCookie = responseCookie(response.headers, "bt_user_id");
  if (!data.success || userCookie === "") {
    if (data.captcha) {
      throw new Error("BiT吧登录需要图形验证码：请在浏览器登录后，把 bt_user_id Cookie 填到模块登录框");
    }
    throw new Error(data.message || "BiT吧登录失败");
  }
  host.exclusive(() => saveAccount({ cookie: userCookie, name: identifier }));
  return { loggedIn: true, name: identifier };
}

// 移动站 POST /down/magnet（did + 列表序号 n）换磁力；桌面 /down/res 仅作兜底
function parseMagnetPayload(parsed) {
  const data = parsed && typeof parsed.data === "object" && parsed.data !== null ? parsed.data : {};
  const state = String(data.state || parsed.state || "").toLowerCase();
  if (data.need_login || parsed.need_login || state === "login") {
    return { login: true };
  }
  if (state === "vip" || state === "pay") {
    return { error: String(data.msg || parsed.msg || "该资源需要 BiT吧会员或 BT 币") };
  }
  const magnet = String(data.magnet || parsed.magnet || "").trim();
  if (magnet.indexOf("magnet:") === 0) {
    return { magnet };
  }
  const hash = String(data.hash || data.infoHash || data.infohash || "").trim();
  if (/^[0-9a-fA-F]{40}$/.test(hash)) {
    return { magnet: "magnet:?xt=urn:btih:" + hash.toLowerCase() };
  }
  const url = String(data.url || parsed.url || "").trim();
  if (/^https?:\/\//i.test(url)) {
    return { torrentUrl: url };
  }
  return { error: String(data.msg || parsed.msg || "未返回可用磁力") };
}

function parseJsonResponse(response) {
  const text = typeof response.body === "string" ? response.body : "";
  try {
    return JSON.parse(text);
  } catch (parseFailure) {
    return null;
  }
}

function requestMobileMagnet(did, n, userCookie) {
  let lastChallenge = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (cookie === "") {
      refreshCookie();
    }
    const response = host.fetch({
      url: baseUrl + "/down/magnet",
      method: "POST",
      headers: apiFetchHeaders(userAgent, baseUrl + "/down/" + did + "/" + n + ".html", baseUrl, {
        "X-Requested-With": "XMLHttpRequest",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Cookie: (cookie ? cookie + "; " : "") + "bt_user_id=" + userCookie,
      }),
      body: "did=" + encodeURIComponent(did) + "&n=" + encodeURIComponent(String(n)) + "&buyable=1",
      timeoutMs: 15000,
      limit: 64 * 1024,
      anyStatus: true,
    });
    const text = typeof response.body === "string" ? response.body : "";
    if (isChallenge(text)) {
      lastChallenge = true;
      if (attempt === 0) {
        refreshCookie();
        continue;
      }
      return { challenge: true };
    }
    const data = parseJsonResponse(response);
    if (!data) {
      if (attempt === 0 && (response.status === 403 || response.status === 429)) {
        refreshCookie();
        continue;
      }
      return { error: "BiT吧移动接口返回异常（HTTP " + (response.status || 0) + "）" };
    }
    return parseMagnetPayload(data);
  }
  return lastChallenge ? { challenge: true } : { error: "BiT吧获取磁力失败，请稍后重试" };
}

function requestPcMagnet(did, rid, userCookie) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (pcCookie === "") {
      refreshPcCookie();
    }
    const response = host.fetch({
      url: pcBaseUrl + "/down/res",
      method: "POST",
      headers: apiFetchHeaders(pcUserAgent, pcBaseUrl + "/down/" + did + "/" + rid + ".html", pcBaseUrl, {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: accountCookieHeader(userCookie),
      }),
      body: "did=" + encodeURIComponent(did) + "&hash=" + encodeURIComponent(rid),
      timeoutMs: 15000,
      limit: 64 * 1024,
      anyStatus: true,
    });
    const text = typeof response.body === "string" ? response.body : "";
    if (isChallenge(text)) {
      if (attempt === 0) {
        refreshPcCookie();
        continue;
      }
      return { error: "BiT吧要求验证，请稍后重试" };
    }
    const data = parseJsonResponse(response);
    if (!data) {
      if (attempt === 0 && (response.status === 403 || response.status === 429)) {
        refreshPcCookie();
        continue;
      }
      return { error: "BiT吧返回资源异常（HTTP " + (response.status || 0) + "）" };
    }
    return parseMagnetPayload(data);
  }
  return { error: "BiT吧要求验证，请稍后重试" };
}

function fetchTorrentResource(did, rid, n) {
  const account = loadAccount();
  if (account.cookie === "") {
    throw loginRequiredError("BiT吧已改为登录后才能获取磁力，请在模块页登录 BiT吧账号");
  }
  let failure = null;
  try {
    const result = requestMobileMagnet(did, n, account.cookie);
    if (result.magnet) return { magnet: result.magnet };
    if (result.torrentUrl) return { torrentUrl: result.torrentUrl };
    if (result.login) failure = loginRequiredError("BiT吧登录已失效，请在模块页重新登录 BiT吧账号");
    else if (result.error) failure = new Error(result.error);
  } catch (mobileFailure) {
    failure = mobileFailure;
  }
  // 移动站未返回磁力时改用桌面接口兜底
  try {
    const result = requestPcMagnet(did, rid, account.cookie);
    if (result.magnet) return { magnet: result.magnet };
    if (result.torrentUrl) return { torrentUrl: result.torrentUrl };
    if (result.login) {
      throw loginRequiredError("BiT吧登录已失效，请在模块页重新登录 BiT吧账号");
    }
    if (result.error) failure = new Error(result.error);
  } catch (pcFailure) {
    if (pcFailure && pcFailure.loginRequired) {
      throw pcFailure;
    }
    failure = pcFailure;
  }
  if (failure && failure.loginRequired) throw failure;
  throw new Error("BiT吧获取磁力失败：" + ((failure && failure.message) || "请稍后重试"));
}

function parseMobileDetail(html, id) {
  const title = clean((html.match(detailTitlePattern) || ["", ""])[1]) ||
    clean((html.match(titleTagPattern) || ["", ""])[1]).replace(/\s*-\s*BiT吧\s*$/, "");
  const cover = fixUrl((html.match(detailCoverPattern) || ["", ""])[1]);
  const info = [];
  let infoMatch;
  detailInfoPattern.lastIndex = 0;
  while ((infoMatch = detailInfoPattern.exec(html)) !== null) {
    const label = clean(infoMatch[1]);
    const value = clean(infoMatch[2]);
    if (label !== "" && value !== "" && label !== "评分" && label !== "我的评分" && label !== "网友评分") {
      info.push(label + "：" + value);
    }
  }
  const score = clean((html.match(detailScorePattern) || ["", ""])[1]);
  const introRaw = (html.match(introPattern) || ["", ""])[1];
  const intro = clean(introRaw).replace(/^暂无简介。?$/, "");
  const desc = intro || info.join("；");
  const chapters = parseTorrents(html, id);
  return {
    drama: {
      id: host.dramaId(id),
      source: host.source,
      sourceId: id,
      title: title || "未命名",
      name: title || "未命名",
      cover,
      desc,
      intro: desc,
      score,
      totalEpisode: chapters.length,
    },
    chapters,
  };
}

module.exports = {
  validCategory,

  categories() {
    return categories;
  },

  catalogPage(page, category) {
    if (!validCategory(category)) {
      throw new Error("BiT吧没有分类 " + category);
    }
    const html = openPage(categoryUrl(category, page));
    if (page === 1 && (category === "" || category === "1")) {
      const home = parseCards(html);
      if (home.length > 0) {
        return parseDramaPage(html, page);
      }
    }
    return parseDramaPage(html, page);
  },

  search(page, query) {
    const keyword = String(query || "").trim();
    if (keyword === "") {
      return { items: [], hasMore: false };
    }
    const suffix = page > 1 ? "&page=" + page : "";
    const html = openPage(baseUrl + "/search?q=" + encodeURIComponent(keyword) + suffix);
    return parseDramaPage(html, page);
  },

  detail(sourceId) {
    const id = String(sourceId || "").trim();
    if (!/^\d{1,16}$/.test(id)) {
      throw new Error("BiT吧剧集 ID 无效");
    }
    const cacheKey = "pcDetail_" + id;
    let cached = null;
    try {
      const rawCache = host.loadState(cacheKey);
      if (rawCache) {
        const parsedCache = JSON.parse(rawCache);
        if (parsedCache && parsedCache.v === 2 && parsedCache.at && parsedCache.drama && Array.isArray(parsedCache.chapters) && parsedCache.chapters.length > 0) {
          cached = parsedCache;
          if (Date.now() - parsedCache.at < pcDetailCacheMs) {
            return { drama: parsedCache.drama, chapters: parsedCache.chapters };
          }
        }
      }
    } catch (cacheFailure) {
      cached = null;
    }
    let mobileFailure = null;
    try {
      const html = openPage(baseUrl + "/bt/" + id + ".html");
      const parsed = parseMobileDetail(html, id);
      if (parsed.chapters.length > 0) {
        try {
          host.saveState(cacheKey, JSON.stringify({ v: 2, at: Date.now(), drama: parsed.drama, chapters: parsed.chapters }));
        } catch (saveFailure) {}
        return parsed;
      }
      mobileFailure = new Error("BiT吧没有解析到种子列表");
    } catch (failure) {
      mobileFailure = failure;
    }
    if (cached) {
      return { drama: cached.drama, chapters: cached.chapters };
    }
    try {
      const pcHtml = openPcPage(pcBaseUrl + "/bt/" + id + ".html");
      const parsed = parsePcDetail(pcHtml, id);
      if (parsed.chapters.length > 0) {
        try {
          host.saveState(cacheKey, JSON.stringify({ v: 2, at: Date.now(), drama: parsed.drama, chapters: parsed.chapters }));
        } catch (saveFailure) {}
        return parsed;
      }
    } catch (failure) {
      throw mobileFailure || failure;
    }
    throw mobileFailure || new Error("BiT吧没有解析到种子列表");
  },

  resolveMedia(task) {
    const chapter = task && task.chapter ? task.chapter : {};
    const raw = String(chapter.videoUrl || "").trim();
    const ridMatch = raw.match(/^rid_(\d+)_([0-9a-fA-F]{40})(?:_(\d+))?$/i);
    if (ridMatch) {
      let n = ridMatch[3];
      if (n === undefined) {
        // 旧缓存没有序号时用集数推算（列表从 0 开始）
        const episode = parseInt(chapter.currentEpisode, 10);
        n = episode > 0 ? episode - 1 : 0;
      }
      return fetchTorrentResource(ridMatch[1], ridMatch[2].toLowerCase(), parseInt(n, 10));
    }
    let hash = raw.toLowerCase();
    if (!/^[0-9a-f]{40}$/.test(hash)) {
      const id = String(chapter.id || "");
      const match = id.match(/([0-9a-fA-F]{40})$/);
      hash = match ? match[1].toLowerCase() : "";
    }
    if (!/^[0-9a-f]{40}$/.test(hash)) {
      throw new Error("BiT吧种子信息无效");
    }
    return {
      magnet: "magnet:?xt=urn:btih:" + hash,
    };
  },

  account(command, input) {
    const value = input && typeof input === "object" ? input : {};
    switch (command) {
      case "":
        return accountStatus();
      case "login":
        return accountLogin(value);
      case "logout":
        host.exclusive(() => saveAccount({ cookie: "", name: "" }));
        return { loggedIn: false, name: "" };
      default:
        throw new Error("不支持的账号操作");
    }
  },
};

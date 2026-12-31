const baseUrl = "https://www.seedhub.cc";
const defaultUserAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const pageLimit = 4 * 1024 * 1024;
const timeoutMs = 20000;
const maxDetailLinks = 120;
const categoryNames = ["电影", "动漫", "剧集"];
const defaultPaths = {
  home: "/",
  movie: "/categories/1/movies/",
  anime: "/categories/2/movies/",
  series: "/categories/3/movies/",
};
const namedEntities = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&nbsp;": " ",
};

function unescapeHtml(text) {
  return String(text || "")
    .replace(/&(?:amp|lt|gt|quot|apos|#39|nbsp);/g, (entity) => namedEntities[entity])
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function stripTags(text) {
  return unescapeHtml(String(text || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function attr(tag, name) {
  const match = String(tag || "").match(
    new RegExp("\\b" + name + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i")
  );
  return match ? unescapeHtml(match[2]).trim() : "";
}

// 将站点链接（绝对/协议相对/根相对/相对路径）归一为可请求的 http(s) 绝对地址。
// 站点的下一页链接可能是 "page/2/"、"?page=2" 等相对形式，
// 直接交给 host.fetch 会触发宿主“请求地址无效”，此处统一解析并过滤非法协议。
// 归一化任意 http(s) 链接（绝对/协议相对/根相对/相对路径），不限制站点。
function resolveHttpUrl(value, base) {
  let text = unescapeHtml(String(value || "")).trim();
  if (!text || text === "#" || /^(javascript|data|mailto|tel|blob):/i.test(text)) return "";
  if (text.indexOf("//") === 0) {
    text = "https:" + text;
  } else if (!/^https?:\/\//i.test(text)) {
    const baseText = String(base || (baseUrl + "/")).trim();
    if (!/^https?:\/\//i.test(baseText)) return "";
    const cleanBase = baseText.replace(/[?#].*$/, "");
    if (text.charAt(0) === "/") {
      text = cleanBase.replace(/^(https?:\/\/[^/]+).*$/i, "$1") + text;
    } else {
      const slash = cleanBase.lastIndexOf("/");
      text = (slash >= 0 ? cleanBase.slice(0, slash + 1) : cleanBase + "/") + text;
    }
  }
  try {
    text = encodeURI(text);
  } catch (_) {
    return "";
  }
  if (!/^https?:\/\/[^\s"'<>\\]+$/i.test(text)) return "";
  return text;
}

// 将站点链接（绝对/协议相对/根相对/相对路径）归一为可请求的 http(s) 绝对地址。
// 站点的下一页链接可能是 "page/2/"、"?page=2" 等相对形式，
// 直接交给 host.fetch 会触发宿主“请求地址无效”，此处统一解析并过滤非法协议。
function absoluteUrl(value, base) {
  const text = resolveHttpUrl(value, base);
  if (!text) return "";
  const hostMatch = text.match(/^https?:\/\/([^/?#]+)/i);
  if (!hostMatch) return "";
  const host = hostMatch[1].toLowerCase().replace(/:\d+$/, "");
  if (host !== "www.seedhub.cc" && host !== "seedhub.cc" && !host.endsWith(".seedhub.cc")) return "";
  return text;
}

// 封面图地址与页面链接不同：
// 1) 可以来自任意 https 图床（如 TMDB/CDN），不能按站点域名过滤；
// 2) 懒加载插件会把真实地址放在 data-* / srcset / <noscript> 中，src 只是占位图；
// 3) 封面主机若为 seedhub.cc 裸域，统一到 www.seedhub.cc，保证与浏览器会话页面同源。
function isPlaceholderImage(url) {
  if (!url) return true;
  if (/^data:/i.test(url)) return true;
  if (/\b(?:loading|lazyload|lazy-load|placeholder|spacer|blank|pixel|transparent|grey)(?:[-_.][\w-]+)?\.(?:gif|png|svg|jpe?g|webp)(?:[?#]|$)/i.test(url)) {
    return true;
  }
  return /\/(?:lazyload|lazy-load|placeholder)(?:\/|$)/i.test(url);
}

function imageUrl(value, base) {
  let text = String(value || "").trim();
  if (!text) return "";
  if (/^(javascript|data|mailto|tel|blob):/i.test(text)) return "";
  // srcset：取第一个候选地址
  if (text.indexOf(",") >= 0 && /\s+\d+(?:\.\d+)?[wx]\s*(?:,|$)/i.test(text)) {
    text = text.split(",")[0].trim();
  }
  const space = text.search(/\s/);
  if (space > 0) text = text.slice(0, space);
  const resolved = resolveHttpUrl(text, base);
  if (!resolved || isPlaceholderImage(resolved)) return "";
  return resolved.replace(/^https?:\/\/(?:www\.)?seedhub\.cc(?=[/?#]|$)/i, "https://www.seedhub.cc");
}

function imgCandidates(tag) {
  const attrs = String(tag || "").replace(/^<img\b/i, "").replace(/\/?>$/i, "");
  const values = [];
  // 优先常见的懒加载属性
  for (const key of [
    "data-original",
    "data-original-src",
    "data-lazy-src",
    "data-lazy",
    "data-src",
    "data-echo",
    "data-url",
    "data-img",
    "data-image",
    "data-srcset",
    "srcset",
    "src",
  ]) {
    const value = attr(attrs, key);
    if (value) values.push(value);
  }
  // 兜底：其它 data-* 属性里也可能藏着真实图片地址（懒加载插件众多）
  const dataPattern = /\bdata-[\w-]+\s*=\s*(["'])([\s\S]*?)\1/gi;
  let match;
  while ((match = dataPattern.exec(attrs)) !== null) {
    values.push(match[2]);
  }
  return values;
}

// 从一段 HTML（列表卡片、详情页、<noscript>）里选出第一张有效的图片地址，
// 自动跳过 data: 占位与 loading/placeholder 等懒加载占位图。
function pickImageFromHtml(html, base) {
  const tags = String(html || "").match(/<img\b[^>]*>/gi) || [];
  for (const tag of tags) {
    for (const candidate of imgCandidates(tag)) {
      const resolved = imageUrl(candidate, base);
      if (resolved) return resolved;
    }
  }
  return "";
}

function detailCoverUrl(html, base) {
  const tags = String(html || "").match(/<img\b[^>]*>/gi) || [];
  // 1) 明确标注为封面/海报的图片
  for (const tag of tags) {
    if (!/\b(?:class|id)\s*=\s*["'][^"']*(?:cover|poster|thumb)[^"']*["']/i.test(tag)) continue;
    for (const candidate of imgCandidates(tag)) {
      const resolved = imageUrl(candidate, base);
      if (resolved) return resolved;
    }
  }
  // 2) og:image / twitter:image（属性顺序不固定）
  const metas = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const meta of metas) {
    if (!/\b(?:property|name)\s*=\s*["'](?:og:image(?::url|:secure_url)?|twitter:image)["']/i.test(meta)) continue;
    const content = attr(meta, "content") || attr(meta, "value");
    const resolved = imageUrl(content, base);
    if (resolved) return resolved;
  }
  // 3) 兜底：页面中第一张有效图片（跳过站点 logo/favicon）
  for (const tag of tags) {
    if (/\b(?:class|id|alt)\s*=\s*["'][^"']*(?:logo|favicon)[^"']*["']/i.test(tag)) continue;
    for (const candidate of imgCandidates(tag)) {
      const resolved = imageUrl(candidate, base);
      if (resolved) return resolved;
    }
  }
  return "";
}

function loadAccess() {
  try {
    const raw = host.loadState("access");
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (value && typeof value === "object") {
      return {
        cookie: String(value.cookie || "").trim(),
        userAgent: String(value.userAgent || "").trim(),
      };
    }
  } catch (_) {}
  return { cookie: "", userAgent: "" };
}

function saveAccess(value) {
  host.saveState("access", JSON.stringify(value));
}

function loadJsonState(key, fallback) {
  try {
    const raw = host.loadState(key);
    const value = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (value && typeof value === "object") return value;
  } catch (_) {}
  return fallback;
}

function saveJsonState(key, value) {
  try {
    host.saveState(key, JSON.stringify(value));
  } catch (_) {}
}

function pageHeaders() {
  const access = loadAccess();
  const headers = {
    "User-Agent": access.userAgent || defaultUserAgent,
    Referer: baseUrl + "/",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
  };
  if (access.cookie) headers.Cookie = access.cookie;
  return headers;
}

function cloudflareError(status, body) {
  const text = String(body || "");
  if (
    status === 403 ||
    /Just a moment|cf-browser-verification|challenges\.cloudflare\.com|正在进行安全验证/i.test(text)
  ) {
    return new Error(
      "SeedHub 启用了 Cloudflare 浏览器验证。请在「模块」中打开 SeedHub 的浏览器验证，" +
        "完成一次人机验证后返回即可正常使用。"
    );
  }
  return null;
}

function openPage(url) {
  let response;
  try {
    response = host.fetch({
      url,
      headers: pageHeaders(),
      timeoutMs,
      limit: pageLimit,
    });
  } catch (error) {
    const blocked = cloudflareError(error && error.status, error && error.body);
    if (blocked) throw blocked;
    throw error;
  }
  const body = typeof response.body === "string" ? response.body : host.utf8Decode(response.body);
  const blocked = cloudflareError(response.status, body);
  if (blocked) throw blocked;
  return body;
}

function tryOpenPage(url) {
  try {
    return openPage(url);
  } catch (error) {
    if (/Cloudflare/.test(String((error && error.message) || ""))) throw error;
    return "";
  }
}

// ---------- 列表解析（首页 / 分类 / 搜索共用） ----------

function parseMovieList(html, pageUrl) {
  const items = [];
  const seen = {};
  const anchorPattern = /<a\b([^>]*href=["'](?:https?:\/\/(?:www\.)?seedhub\.cc)?\/movies\/(\d+)\/?["'][^>]*)>([\s\S]*?)<\/a>/gi;
  const anchors = [];
  let match;
  while ((match = anchorPattern.exec(html)) !== null) {
    anchors.push({
      index: match.index,
      attrs: match[1],
      id: match[2],
      body: match[3],
    });
  }
  for (let index = 0; index < anchors.length; index++) {
    const current = anchors[index];
    if (seen[current.id]) continue;
    seen[current.id] = true;
    let segmentEnd = html.length;
    for (let next = index + 1; next < anchors.length; next++) {
      if (anchors[next].id !== current.id) {
        segmentEnd = anchors[next].index;
        break;
      }
    }
    const segment = html.slice(current.index, segmentEnd);
    let title = attr(current.attrs, "title");
    if (!title) {
      for (let next = index + 1; next < anchors.length && anchors[next].id === current.id; next++) {
        const candidate = attr(anchors[next].attrs, "title") || stripTags(anchors[next].body);
        if (candidate) {
          title = candidate;
          break;
        }
      }
    }
    if (!title) title = stripTags(current.body);
    title = unescapeHtml(title).trim();
    if (!title) continue;
    const cover = pickImageFromHtml(segment, pageUrl);
    const infoMatch = segment.match(/<li>\s*(\d{4}\s*\/[^<]+)<\/li>/i);
    const info = infoMatch ? stripTags(infoMatch[1]) : "";
    const ratingMatch = segment.match(/豆瓣评分\s*[:：]?\s*(?:<[^>]+>)?\s*([\d.]+)/i);
    const rating = ratingMatch ? ratingMatch[1] : "";
    const kindMatch = info.match(/\/\s*(电影|剧集|动漫)\s*\//);
    items.push({
      id: "seedhub:" + current.id,
      title,
      cover,
      desc: [info, rating && rating !== "0" ? "豆瓣 " + rating : ""].filter(Boolean).join(" · "),
      categoryName: kindMatch ? kindMatch[1] : "影视",
      remark: info,
      score: rating && rating !== "0" ? rating : "",
    });
  }
  return items;
}

function findNextPage(html, pageUrl) {
  const linkNext =
    String(html || "").match(/<link\b[^>]*rel=["']next["'][^>]*href=["']([^"']+)["']/i) ||
    String(html || "").match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']next["']/i);
  if (linkNext) {
    const resolved = absoluteUrl(linkNext[1], pageUrl);
    if (resolved && resolved !== pageUrl) return resolved;
  }
  const anchorPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorPattern.exec(html)) !== null) {
    const attrs = match[1];
    const rel = attr(attrs, "rel");
    const text = stripTags(match[2]);
    if (rel === "next" || /下一页|下页|next/i.test(text)) {
      const resolved = absoluteUrl(attr(attrs, "href"), pageUrl);
      if (resolved && resolved !== pageUrl) return resolved;
    }
  }
  return "";
}

function readNavPaths(html) {
  const paths = {};
  const anchorPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorPattern.exec(html)) !== null) {
    const text = stripTags(match[2]);
    if (categoryNames.indexOf(text) < 0) continue;
    const href = attr(match[1], "href");
    const navMatch = href.match(/(?:https?:\/\/(?:www\.)?seedhub\.cc)?(\/categories\/\d+\/movies\/?)/i);
    if (!navMatch) continue;
    const id = text === "电影" ? "movie" : text === "动漫" ? "anime" : "series";
    const path = navMatch[1];
    paths[id] = path.charAt(path.length - 1) === "/" ? path : path + "/";
  }
  if (Object.keys(paths).length) {
    const saved = loadJsonState("links", {});
    for (const key of Object.keys(paths)) saved[key] = paths[key];
    saveJsonState("links", saved);
  }
  return paths;
}

function categoryPath(category) {
  if (!category || category === "home") return "/";
  const saved = loadJsonState("links", {});
  if (saved[category]) return saved[category];
  return defaultPaths[category] || "/";
}

function fetchPage(key, basePath, page, category) {
  const paging = loadJsonState("paging", {});
  const firstUrl = baseUrl + basePath;
  let url = "";
  if (page <= 1) {
    url = firstUrl;
  } else {
    // 历史版本可能保存了相对分页地址，读取时重新归一，避免把无效 URL 交给 host.fetch。
    url = absoluteUrl(paging[key + ":" + (page - 1)], firstUrl);
    if (!url) {
      const candidates = [
        absoluteUrl(basePath + "page/" + page + "/", firstUrl),
        absoluteUrl(firstUrl + "?page=" + page, firstUrl),
      ].filter(Boolean);
      for (const candidate of candidates) {
        const html = tryOpenPage(candidate);
        if (html && parseMovieList(html, candidate).length) {
          url = candidate;
          break;
        }
      }
      if (!url) url = candidates[0];
    }
  }
  const html = openPage(absoluteUrl(url, firstUrl));
  if (page === 1) readNavPaths(html);
  const next = findNextPage(html, url);
  delete paging[key + ":" + page];
  if (next) paging[key + ":" + page] = next;
  saveJsonState("paging", paging);
  const items = parseMovieList(html, url);
  return { items, hasMore: !!next };
}

// ---------- 详情解析 ----------

function parseSize(text) {
  const match = String(text || "").match(/(\d+(?:\.\d+)?)\s*([KMGTPE]?I?B?|BYTES?)\b/i);
  if (!match) return 0;
  let unit = match[2].toUpperCase().replace("IB", "B");
  let power = 0;
  if (unit === "BYTE" || unit === "BYTES") power = 0;
  else if (unit && unit !== "B") power = "KMGTPE".indexOf(unit.charAt(0)) + 1;
  return Math.round(parseFloat(match[1]) * Math.pow(1024, Math.max(power, 0)));
}

function detailCategory(html) {
  const infoMatch = String(html || "").match(/<li>\s*(\d{4}\s*\/[^<]+)<\/li>/i);
  const kind = infoMatch ? infoMatch[1].match(/\/\s*(电影|剧集|动漫)\s*\//) : null;
  return kind ? kind[1] : "";
}

function parseDetail(html, id) {
  const titleMatch = html.match(/<h1[^>]*>[\s\S]*?#<\/a>\s*([^<]+)/i);
  const fallbackTitle = html.match(/<title>([\s\S]*?)<\/title>/i);
  const title = stripTags(titleMatch ? titleMatch[1] : fallbackTitle ? fallbackTitle[1] : "")
    .replace(/\s*-\s*SeedHub.*$/i, "") || "SeedHub 资源";
  const introMatch =
    html.match(/<div[^>]*class="[^"]*intro[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ||
    html.match(/<div[^>]*id="intro"[^>]*>([\s\S]*?)<\/div>/i);
  let description = introMatch ? stripTags(introMatch[1]) : "";
  if (!description) {
    const metaDesc = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i);
    description = metaDesc ? unescapeHtml(metaDesc[1]).trim() : "";
  }
  const cover = detailCoverUrl(html, baseUrl + "/movies/" + id + "/");

  const chapters = [];
  const seen = {};
  const itemPattern = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let item;
  while ((item = itemPattern.exec(html)) !== null) {
    const fragment = item[1];
    const anchorMatch = fragment.match(/<a\b([^>]*href=["'][^"']*\/link_start\/[^"']*["'][^>]*)>([\s\S]*?)<\/a>/i);
    const directMagnet = fragment.match(/magnet:\?xt=[^\s"'<>\\]+/i);
    let href = "";
    let linkTitle = "";
    let dataLink = "";
    let sizeText = "";
    const labels = [];
    if (anchorMatch) {
      href = attr(anchorMatch[1], "href");
      linkTitle = attr(anchorMatch[1], "title") || stripTags(anchorMatch[2]);
      dataLink = attr(anchorMatch[1], "data-link") || attr(item[0], "data-link");
      const sizeMatch = fragment.match(/<code\b[^>]*class=["'][^"']*\bsize\b[^"']*["'][^>]*>([\s\S]*?)<\/code>/i);
      sizeText = sizeMatch ? stripTags(sizeMatch[1]) : "";
      const featurePattern = /<code\b[^>]*class=["'][^"']*\bseed-feature\b[^"']*["'][^>]*>([\s\S]*?)<\/code>/gi;
      let feature;
      while ((feature = featurePattern.exec(fragment)) !== null) {
        const label = stripTags(feature[1]);
        if (label && labels.indexOf(label) < 0) labels.push(label);
      }
    } else if (!directMagnet) {
      continue;
    }
    const createMatch = fragment.match(/<span\b[^>]*class=["'][^"']*\bcreate-time\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const rawTime = createMatch ? stripTags(createMatch[1]) : "";
    const videoUrl = href || dataLink || (directMagnet ? directMagnet[0] : "");
    const key = videoUrl;
    if (!key || seen[key]) continue;
    if (chapters.length >= maxDetailLinks) break;
    seen[key] = true;

    const label = linkTitle || (directMagnet ? "磁力资源" : "资源");
    const size = parseSize(sizeText);
    const resolutionMatch = (label + " " + labels.join(" ")).match(/\b(4K|2160P|1080P|720P|480P)\b/i);
    let dateMatch = rawTime.match(/(20\d{2})-(\d{1,2})-(\d{1,2})/);
    if (!dateMatch) {
      const timePos = fragment.search(/class=["'][^"']*create-time/);
      if (timePos > 0) {
        const before = fragment.slice(Math.max(0, timePos - 400), timePos + 120);
        dateMatch = before.match(/(20\d{2})-(\d{1,2})-(\d{1,2})/);
      }
    }
    const listedAt = dateMatch
      ? dateMatch[1] + "-" + ("0" + dateMatch[2]).slice(-2) + "-" + ("0" + dateMatch[3]).slice(-2)
      : "";
    chapters.push({
      id: "seedhub:" + id + ":" + chapters.length,
      title: [label, sizeText, labels.join(" / "), rawTime].filter(Boolean).join(" · "),
      videoUrl,
      currentEpisode: chapters.length + 1,
      mediaSize: size,
      listedAt,
      resolution: resolutionMatch ? resolutionMatch[1].toUpperCase() : "",
      tags: labels,
    });
  }
  return {
    drama: {
      id: "seedhub:" + id,
      title,
      cover,
      desc: description,
      intro: description,
      categoryName: detailCategory(html),
      remark: chapters.length ? "共 " + chapters.length + " 条资源" : "",
    },
    chapters,
  };
}

function decodeMagnet(html) {
  const dataMatch = html.match(/const\s+data\s*=\s*["']([A-Za-z0-9+/=]+)["']/i);
  if (dataMatch) {
    try {
      const text = host.utf8Decode(host.base64Decode(dataMatch[1]));
      if (text.indexOf("magnet:?") === 0) return text.trim();
    } catch (_) {}
  }
  const magnet = html.match(/magnet:\?xt=[^\s"'<>\\]+/i);
  if (magnet) return magnet[0];
  const quark = html.match(/https?:\/\/pan\.quark\.cn[^\s"'<>\\]+/i);
  if (quark) return { netdisk: quark[0] };
  return null;
}

// ---------- 账号 ----------

function accountStatus() {
  const access = loadAccess();
  if (access.cookie) {
    return { loggedIn: true, name: "SeedHub 已验证" };
  }
  return {
    loggedIn: false,
    name: "",
    hint:
      "SeedHub 使用 Cloudflare 浏览器验证。推荐在「模块」中打开 SeedHub 的浏览器验证，" +
      "完成一次人机验证后即可直接使用。下方 Cookie 仅作为高级备用方式，需与同一浏览器的 User-Agent 及出口 IP 匹配。",
    registerUrl: baseUrl + "/",
    fields: [
      {
        key: "cookie",
        label: "cf_clearance Cookie",
        type: "multiline",
        required: false,
        maxLength: 2048,
        hint: "整段 Cookie 或单独的 cf_clearance 值均可",
      },
      {
        key: "userAgent",
        label: "浏览器 User-Agent",
        type: "text",
        required: false,
        maxLength: 512,
      },
    ],
  };
}

function accountLogin(input) {
  const value = input && typeof input === "object" ? input : {};
  const cookie = String(value.cookie || "").trim();
  const userAgent = String(value.userAgent || "").trim();
  if (!cookie) {
    host.exclusive(() => saveAccess({ cookie: "", userAgent }));
    return { loggedIn: false, name: "" };
  }
  const normalized = cookie.indexOf("cf_clearance=") >= 0 ? cookie : "cf_clearance=" + cookie;
  host.exclusive(() => saveAccess({ cookie: normalized, userAgent }));
  return { loggedIn: true, name: "SeedHub 已验证" };
}

module.exports = {
  categories() {
    return [
      { id: "home", name: "首页" },
      { id: "movie", name: "电影" },
      { id: "anime", name: "动漫" },
      { id: "series", name: "剧集" },
    ];
  },

  validCategory(category) {
    return category === "home" || category === "movie" || category === "anime" || category === "series";
  },

  catalogPage(page, category) {
    const current = category && (category === "home" || category === "movie" || category === "anime" || category === "series")
      ? category
      : "home";
    return fetchPage("catalog:" + current, categoryPath(current), page, current);
  },

  search(page, query) {
    const keyword = String(query || "").trim();
    if (!keyword) return { items: [], hasMore: false };
    const path = "/s/" + encodeURIComponent(keyword) + "/";
    return fetchPage("search:" + keyword, path, page, "search");
  },

  detail(sourceId) {
    const id = String(sourceId || "").replace(/^seedhub:/, "").trim();
    if (!/^\d+$/.test(id)) throw new Error("SeedHub 资源 ID 无效");
    const html = openPage(baseUrl + "/movies/" + id + "/");
    const parsed = parseDetail(html, id);
    if (!parsed.chapters.length) {
      const hint = cloudflareError(403, html);
      throw hint || new Error("SeedHub 该资源暂无可解析的磁力或种子链接");
    }
    return parsed;
  },

  resolveMedia(task) {
    const chapter = task && task.chapter ? task.chapter : {};
    const raw = String(chapter.videoUrl || "").trim();
    if (!raw) throw new Error("SeedHub 资源链接无效");
    if (raw.indexOf("magnet:?") === 0) return { magnet: raw };
    const url = absoluteUrl(raw, baseUrl + "/");
    if (!url) throw new Error("SeedHub 资源链接无效");
    const html = openPage(url);
    const decoded = decodeMagnet(html);
    if (decoded && typeof decoded === "string") return { magnet: decoded };
    if (decoded && decoded.netdisk) {
      throw new Error("该资源为夸克网盘链接，本站模块仅支持 BT/磁力直接播放");
    }
    throw new Error("未能从 SeedHub 跳转页解析出磁力链接，请稍后重试或检查验证 Cookie");
  },

  account(command, input) {
    switch (command) {
      case "":
        return accountStatus();
      case "login":
        return accountLogin(input);
      case "logout":
        host.exclusive(() => saveAccess({ cookie: "", userAgent: "" }));
        return { loggedIn: false, name: "" };
      default:
        throw new Error("不支持的账号操作");
    }
  },
};

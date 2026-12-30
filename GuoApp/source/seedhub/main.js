const baseUrl = "https://www.seedhub.cc";
const defaultUserAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const pageLimit = 4 * 1024 * 1024;
const timeoutMs = 20000;
const maxDetailLinks = 80;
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
  return unescapeHtml(String(text || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function attr(tag, name) {
  const match = String(tag || "").match(
    new RegExp("\\b" + name + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i")
  );
  return match ? unescapeHtml(match[2]).trim() : "";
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
      "SeedHub 启用了 Cloudflare 浏览器验证。请在浏览器打开 www.seedhub.cc 完成验证后，" +
        "从开发者工具复制 cf_clearance Cookie，填入本模块的「账号」设置（建议同时粘贴同一浏览器的 User-Agent）。"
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

function parseSearch(html) {
  const items = [];
  const seen = {};
  const anchorPattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;
  let index = 0;
  while ((match = anchorPattern.exec(html)) !== null) {
    const attrs = match[1];
    const href = attr(attrs, "href");
    if (!/^\/movies\/\d+\/?$/i.test(href)) continue;
    const id = href.replace(/[^0-9]/g, "");
    if (!id || seen[id]) continue;
    const title = attr(attrs, "title") || stripTags(match[2]);
    if (!title) continue;
    seen[id] = true;
    const img = match[2].match(/<img\b([^>]*)>/i);
    const cover = img ? attr(img[1], "src") || attr(img[1], "data-src") : "";
    const infoList = html.match(/<li>\s*(\d{4}\s*\/\s*(?:电影|剧集|动漫)[^<]*)\s*<\/li>/gi) || [];
    const ratingList = html.match(/豆瓣评分\s*[:：]?\s*<a[^>]*>([^<]+)<\/a>/gi) || [];
    const info = infoList[index] ? stripTags(infoList[index].replace(/^<li>|<\/li>$/gi, "")) : "";
    const rating = ratingList[index]
      ? stripTags(ratingList[index].replace(/^.*?<a[^>]*>|<\/a>$/gi, ""))
      : "";
    index++;
    items.push({
      id: "seedhub:" + id,
      title,
      cover: cover || "",
      desc: [info, rating ? "豆瓣 " + rating : ""].filter(Boolean).join(" · "),
      categoryName: "资源",
      remark: info,
    });
  }
  return items;
}

function parseSize(text) {
  const match = String(text || "").match(/(\d+(?:\.\d+)?)\s*([KMGTPE]?I?B?)/i);
  if (!match) return 0;
  const unit = match[2].toUpperCase().replace("IB", "B");
  const power = unit === "" || unit === "B" ? 0 : "KMGTPE".indexOf(unit[0]) + 1;
  return Math.round(parseFloat(match[1]) * Math.pow(1024, power));
}

function parseDetail(html, id) {
  const titleMatch = html.match(/<h1[^>]*>[\s\S]*?#<\/a>\s*([^<]+)/i);
  const fallbackTitle = html.match(/<title>([\s\S]*?)<\/title>/i);
  const title = stripTags(titleMatch ? titleMatch[1] : fallbackTitle ? fallbackTitle[1] : "")
    .replace(/\s*-\s*SeedHub\s*$/i, "") || "SeedHub 资源";
  const introMatch = html.match(/<div[^>]*class="[^"]*intro[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  const description = introMatch ? stripTags(introMatch[1]) : "";
  const coverMatch = html.match(/<img[^>]*class="[^"]*cover[^"]*"[^>]*src="([^"]+)"/i);
  const cover = coverMatch ? unescapeHtml(coverMatch[1]) : "";

  const chapters = [];
  const seen = {};
  const itemPattern = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let item;
  while ((item = itemPattern.exec(html)) !== null) {
    const fragment = item[1];
    const anchorMatch = fragment.match(/<a\b([^>]*href="[^"]*\/link_start\/[^"]*"[^>]*)>([\s\S]*?)<\/a>/i);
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
      const sizeMatch = fragment.match(/<code\b[^>]*class="[^"]*\bsize\b[^"]*"[^>]*>([\s\S]*?)<\/code>/i);
      sizeText = sizeMatch ? stripTags(sizeMatch[1]) : "";
      const featurePattern = /<code\b[^>]*class="[^"]*\bseed-feature\b[^"]*"[^>]*>([\s\S]*?)<\/code>/gi;
      let feature;
      while ((feature = featurePattern.exec(fragment)) !== null) {
        const label = stripTags(feature[1]);
        if (label) labels.push(label);
      }
    } else if (!directMagnet) {
      continue;
    }
    const createMatch = fragment.match(/<span\b[^>]*class="[^"]*\bcreate-time\b[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const listedAt = createMatch ? stripTags(createMatch[1]) : "";
    const key = href || directMagnet[0];
    if (!key || seen[key]) continue;
    if (chapters.length >= maxDetailLinks) break;
    seen[key] = true;

    const label = linkTitle || (directMagnet ? "磁力资源" : "网盘资源");
    const size = parseSize(sizeText);
    const resolution = (label + " " + labels.join(" ")).match(/\b(4K|2160P|1080P|720P|480P)\b/i);
    chapters.push({
      id: "seedhub:" + id + ":" + chapters.length,
      title: [label, sizeText, labels.join(" / "), listedAt].filter(Boolean).join(" · "),
      videoUrl: directMagnet ? directMagnet[0] : href,
      size,
      listedAt: listedAt.replace(/[^\d/-]/g, "").slice(0, 10),
      resolution: resolution ? resolution[1].toUpperCase() : "",
      tags: labels.filter(Boolean),
      seeders: 0,
    });
  }
  return {
    drama: {
      id: "seedhub:" + id,
      title,
      cover,
      desc: description,
      intro: description,
      categoryName: "资源",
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

function accountStatus() {
  const access = loadAccess();
  if (access.cookie) {
    return { loggedIn: true, name: "SeedHub 已验证" };
  }
  return {
    loggedIn: false,
    name: "",
    hint:
      "SeedHub 使用 Cloudflare 浏览器验证。请在浏览器打开 https://www.seedhub.cc 完成验证，" +
      "按 F12 → 网络 → 复制任意页面请求的 Cookie 中的 cf_clearance 值，粘贴到下方；" +
      "若仍被拦截，请同时填入该浏览器的 User-Agent。Cookie 与 IP 绑定，失效后重新获取即可。",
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
    return [];
  },

  catalogPage() {
    return { items: [], hasMore: false };
  },

  search(page, query) {
    const keyword = String(query || "").trim();
    if (!keyword || page > 1) return { items: [], hasMore: false };
    const html = openPage(baseUrl + "/s/" + encodeURIComponent(keyword) + "/");
    const items = parseSearch(html);
    return { items, hasMore: false };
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
    const url = raw.charAt(0) === "/" ? baseUrl + raw : raw;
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

const appBase = "https://api5-normal-sinfonlineb.fqnovel.com";
const webBase = "https://hongguoduanju.com";
const appUserAgent =
  "com.phoenix.read/73532 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3; Cronet/TTNetVersion:04657795 2026-01-23 QuicVersion:c67e9834 2025-09-08)";
const webUserAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const signKey = [
  0x44, 0xb9, 0xb9, 0xd9, 0xa4, 0xae, 0xf9, 0xfc, 0xa4, 0x93,
  0xaa, 0x75, 0x7c, 0xa3, 0xc2, 0xc4, 0xa4, 0x96, 0x93, 0x8f,
];
const timeoutMs = 18000;
const pageLimit = 4 * 1024 * 1024;
const genres = [
  { id: "short_play", scene: "default", name: "真人剧", route: "real-drama" },
  { id: "comic_series", scene: "comic_series", name: "漫剧", route: "comic-drama" },
  { id: "ai_series", scene: "ai_series", name: "AI剧", route: "ai-drama" },
  { id: "comic", scene: "", name: "动漫", route: "comic" },
];

function parseJson(text) {
  return JSON.parse(host.preserveIntegers(String(text || "")));
}

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function asList(value) {
  if (Array.isArray(value)) return value;
  const map = asObject(value);
  if (!map) return [];
  for (const key of ["list", "items", "data"]) {
    const nested = asList(map[key]);
    if (nested.length) return nested;
  }
  return [];
}

function firstText(map, keys) {
  for (const key of keys) {
    const value = map && map[key];
    if (value !== undefined && value !== null && String(value) !== "") return String(value);
  }
  return "";
}

function decodeBase64Text(value) {
  try {
    return host.utf8Decode(host.base64Decode(String(value || "").trim()));
  } catch (_) {
    return "";
  }
}

function isMediaUrl(value) {
  return /^https?:\/\/[^\s"'<>]+/i.test(String(value || "").trim());
}

function ensureDevice() {
  let state = null;
  try {
    const raw = host.loadState("device");
    state = typeof raw === "string" ? parseJson(raw) : raw;
  } catch (_) {}
  if (!asObject(state) || !/^\d{10,32}$/.test(state.deviceId || "") || !/^\d{10,32}$/.test(state.installId || "")) {
    const makeId = () => {
      const rand = host.hexEncode(host.randomBytes(8));
      return (BigInt("1000000000000000000") + (BigInt("0x" + rand) % BigInt("8000000000000000000"))).toString();
    };
    state = { deviceId: makeId(), installId: makeId() };
    try {
      host.saveState("device", JSON.stringify(state));
    } catch (_) {}
  }
  return state;
}

function rol8(value, shift) {
  return ((value << shift) | (value >> (8 - shift))) & 0xff;
}

function rev8(value) {
  let result = 0;
  for (let index = 0; index < 8; index++) {
    result = (result << 1) | (value & 1);
    value >>= 1;
  }
  return result & 0xff;
}

function signHongguo(query, body, timestamp) {
  const queryHash = host.md5(host.utf8Encode(query));
  const bodyHash = body ? host.md5(host.utf8Encode(body)) : null;
  const payload = new Uint8Array(20);
  for (let index = 0; index < 4; index++) payload[index] = queryHash[index];
  if (bodyHash) {
    for (let index = 0; index < 4; index++) payload[4 + index] = bodyHash[index];
  }
  payload[12] = 0;
  payload[13] = 6;
  payload[14] = 11;
  payload[15] = 28;
  payload[16] = (timestamp >>> 24) & 0xff;
  payload[17] = (timestamp >>> 16) & 0xff;
  payload[18] = (timestamp >>> 8) & 0xff;
  payload[19] = timestamp & 0xff;
  for (let index = 0; index < 20; index++) payload[index] ^= signKey[index];
  for (let index = 0; index < 20; index++) {
    const mixed = rol8(payload[index], 4) ^ payload[(index + 1) % 20];
    payload[index] = rev8(mixed) ^ 0xff ^ 20;
  }
  return {
    gorgon: "8404401c0000" + host.hexEncode(payload),
    stub: bodyHash ? host.hexEncode(bodyHash).toUpperCase() : "",
  };
}

function appRequest(path, payload, extra) {
  const device = ensureDevice();
  const now = Date.now();
  const timestamp = Math.floor(now / 1000);
  const params = [
    ["aid", "8662"],
    ["app_name", "novelread"],
    ["version_code", "73532"],
    ["version_name", "7.3.5.32"],
    ["manifest_version_code", "73532"],
    ["update_version_code", "73532"],
    ["channel", "update_64"],
    ["device_platform", "android"],
    ["os", "android"],
    ["ssmix", "a"],
    ["device_type", "25053RT47C"],
    ["device_brand", "Redmi"],
    ["language", "zh"],
    ["os_api", "36"],
    ["os_version", "16"],
    ["resolution", "1280*2772"],
    ["dpi", "520"],
    ["ac", "wifi"],
    ["device_id", device.deviceId],
    ["iid", device.installId],
  ];
  if (extra) {
    for (const key of Object.keys(extra)) {
      if (extra[key] !== undefined && extra[key] !== null) params.push([key, String(extra[key])]);
    }
  }
  params.push(["_rticket", String(now)]);
  const query = params.map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&");
  const body = payload !== undefined && payload !== null ? JSON.stringify(payload) : "";
  const signature = signHongguo(query, body, timestamp);
  const headers = {
    "User-Agent": appUserAgent,
    Accept: "application/json",
    "X-XS-From-Web": "0",
    "Sdk-Version": "2",
    "X-Khronos": String(timestamp),
    "X-Gorgon": signature.gorgon,
    "X-SS-Req-Ticket": String(now),
  };
  if (body) {
    headers["Content-Type"] = "application/json; charset=utf-8";
    headers["X-SS-STUB"] = signature.stub;
  }
  const response = host.fetch({
    url: appBase + path + "?" + query,
    method: body ? "POST" : "GET",
    headers,
    body: body || undefined,
    timeoutMs,
    limit: pageLimit,
  });
  const text = typeof response.body === "string" ? response.body : host.utf8Decode(response.body);
  if (!text.trim()) throw new Error("红果 App 接口未返回数据");
  const result = parseJson(text);
  const code = firstText(result, ["code", "Code", "status_code"]) ||
    firstText(asObject(result.BaseResp), ["StatusCode"]);
  if (code && code !== "0") throw new Error("红果 App 接口返回错误：" + code.slice(0, 20));
  return result;
}

function webGet(path) {
  const response = host.fetch({
    url: webBase + path,
    headers: {
      "User-Agent": webUserAgent,
      Referer: webBase + "/",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9",
    },
    timeoutMs,
    limit: pageLimit,
  });
  return typeof response.body === "string" ? response.body : host.utf8Decode(response.body);
}

function routerLoader(html) {
  const match = String(html || "").match(/(?:window\.)?_ROUTER_DATA\s*=\s*/);
  if (!match) return null;
  const start = match.index + match[0].length;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < html.length; index++) {
    const char = html.charAt(index);
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        const data = parseJson(html.slice(start, index + 1));
        return asObject(data && data.loaderData);
      }
    }
  }
  return null;
}

function routerPage(loader, names) {
  if (!loader) return null;
  for (const name of names) {
    const page = asObject(loader[name]);
    if (page && Object.keys(page).length) return page;
  }
  return null;
}

function dramaFrom(row, category) {
  const map = asObject(row);
  if (!map) return null;
  let video = asObject(map.video_data);
  if (!video || !Object.keys(video).length) video = map;
  const id = firstText(video, ["series_id_str", "series_id"]) ||
    firstText(map, ["series_id_str", "series_id", "keyword"]);
  if (!/^\d{1,32}$/.test(id)) return null;
  const title = firstText(video, ["series_title", "series_name", "title"]) ||
    firstText(map, ["series_name", "name"]) || id;
  const cover = firstText(video, ["series_cover", "cover"]) || firstText(map, ["series_cover"]);
  const intro = firstText(video, ["series_intro", "video_desc"]) || firstText(map, ["series_intro"]);
  const episodeInfo = asObject(video.series_episode_info) || asObject(map.series_episode_info);
  const count = firstText(video, ["episode_cnt"]) || firstText(map, ["episode_cnt"]) ||
    firstText(episodeInfo, ["episode_total_cnt", "episode_cnt"]);
  let remark = firstText(video, ["episode_right_text"]) || firstText(map, ["episode_right_text"]);
  const tags = [];
  const addTag = (tag) => {
    if (tag && tags.indexOf(tag) < 0) tags.push(tag);
  };
  if (Array.isArray(video.tags)) video.tags.forEach((tag) => addTag(String(tag)));
  for (const item of asList(video.category_list)) addTag(firstText(asObject(item), ["name"]));
  try {
    const schema = JSON.parse(String(video.category_schema || ""));
    if (Array.isArray(schema)) schema.forEach((item) => addTag(firstText(asObject(item), ["name"])));
  } catch (_) {}
  if (!remark && count) remark = "共" + count + "集";
  return {
    id: "hongguo:" + id,
    title,
    cover,
    desc: intro,
    intro,
    categoryName: firstText(video, ["category_name", "categoryName", "category"]) || tags[0] || category,
    remark,
    totalEpisode: count,
    tags,
    releaseStatus: String(video.series_status) === "1" ? "finished" : undefined,
    score: firstText(video, ["score"]),
    views: firstText(video, ["series_play_cnt", "play_cnt"]),
    heat: asObject(video.hot_score_data) ? firstText(video.hot_score_data, ["text"]) : "",
  };
}

function catalogState() {
  try {
    return host.loadState("catalog") || {};
  } catch (_) {
    return {};
  }
}

function restoreCatalogState(state) {
  if (!asObject(state)) return;
  try {
    host.saveState("catalog", JSON.stringify(state));
  } catch (_) {}
}

function validCategory(category) {
  return genres.some((genre) => genre.id === category);
}

function categories() {
  return genres.map((genre) => ({ id: genre.id, name: genre.name }));
}

function webCatalog(page, genre, category) {
  const path = "/category/" + genre.route + "?page=" + page;
  const loader = routerLoader(webGet(path));
  const data = routerPage(loader, ["category_$", "category_page"]);
  if (!data || data.isSuccess === false) throw new Error("红果分类数据不可用");
  const items = [];
  const seen = {};
  for (const row of asList(data.recommendList)) {
    const drama = dramaFrom(row, category);
    if (drama && !seen[drama.id]) {
      seen[drama.id] = true;
      items.push(drama);
    }
  }
  const pagination = asObject(data.pagination);
  const totalPages = parseInt(firstText(pagination, ["totalPages"]), 10) || page;
  return { items, hasMore: page < totalPages };
}

function appCatalog(page, genre) {
  const payload = {
    req_scene: genre.scene,
    offset: (page - 1) * 18,
    limit: 18,
    req_type: "only_content",
    need_selector_panel: false,
    client_req_type: page > 1 ? 2 : 3,
    session_id: "",
    filter_ids: "",
    select_items: {
      genre: [genre.id],
      sort: ["online_time"],
      gender: [],
      category_dim_theme: [],
      category_dim_role: [],
      category_dim_epoch: [],
      online_time: [],
      creation_status: [],
    },
  };
  const result = appRequest("/reading/distribution/category/landpage/v/", payload);
  const data = asObject(result.data);
  const rows = data && Array.isArray(data.video_data) ? data.video_data : [];
  const items = [];
  const seen = {};
  for (const row of rows) {
    const drama = dramaFrom(row, genre.name);
    if (drama && !seen[drama.id]) {
      seen[drama.id] = true;
      items.push(drama);
    }
  }
  if (!items.length) throw new Error("红果 App 分类未返回剧集");
  return { items, hasMore: data.has_more === true };
}

function catalogPage(page, category) {
  const genre = genres.find((item) => item.id === category) || genres[0];
  if (genre.scene) {
    try {
      return appCatalog(page, genre);
    } catch (_) {}
  }
  return webCatalog(page, genre, genre.name);
}

function suggestionRecords(keyword, count) {
  const query = "app_id=8662&query=" + encodeURIComponent(keyword) + "&count=" + count;
  const response = host.fetch({
    url: webBase + "/incent_resource/suggestion?" + query,
    headers: {
      "User-Agent": webUserAgent,
      Referer: webBase + "/",
      Accept: "application/json",
      "Accept-Language": "zh-CN,zh;q=0.9",
    },
    timeoutMs,
    limit: pageLimit,
  });
  const text = typeof response.body === "string" ? response.body : host.utf8Decode(response.body);
  const result = parseJson(text);
  const rows = Array.isArray(result.suggest_list)
    ? result.suggest_list
    : asList(asObject(result.data) && result.data.suggest_list);
  return rows.map((row) => asObject(row)).filter(Boolean);
}

function search(page, query) {
  const keyword = String(query || "").trim();
  if (!keyword || page > 1) return { items: [], hasMore: false };
  const items = [];
  const seen = {};
  for (const record of suggestionRecords(keyword, 50)) {
    if (record.word_type !== "short_play_name") continue;
    const drama = dramaFrom({ video_data: record.video_data, name: record.name, keyword: record.keyword }, "短剧");
    if (drama && !seen[drama.id]) {
      seen[drama.id] = true;
      items.push(drama);
    }
  }
  if (!items.length) {
    try {
      const loader = routerLoader(webGet("/search/" + encodeURIComponent(keyword)));
      const data = routerPage(loader, ["search_(keyword)/page", "search_"]);
      for (const row of asList(data && data.searchList)) {
        const drama = dramaFrom(row, "短剧");
        if (drama && !seen[drama.id]) {
          seen[drama.id] = true;
          items.push(drama);
        }
      }
    } catch (_) {}
  }
  return { items, hasMore: false };
}

function suggestions(query) {
  const keyword = String(query || "").trim();
  if (!keyword) return [];
  const seen = {};
  const names = [];
  for (const record of suggestionRecords(keyword, 20)) {
    const name = String(record.name || "").trim();
    if (name && !seen[name]) {
      seen[name] = true;
      names.push(name);
    }
  }
  return names;
}

function chaptersFrom(videoList, seriesId) {
  const chapters = [];
  const seenVid = {};
  const seenIndex = {};
  for (const row of asList(videoList)) {
    const video = asObject(row);
    if (!video) continue;
    const vid = String(video.vid || "").trim();
    const index = parseInt(video.vid_index, 10);
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(vid) || !index || index < 1 || seenVid[vid] || seenIndex[index]) continue;
    if (video.series_id && String(video.series_id) !== seriesId) continue;
    seenVid[vid] = true;
    seenIndex[index] = true;
    chapters.push({
      id: "hongguo:" + seriesId + ":" + vid,
      title: "第" + index + "集",
      videoUrl: "hongguo-cenc://" + vid,
      currentEpisode: index,
    });
  }
  chapters.sort((a, b) => a.currentEpisode - b.currentEpisode);
  return chapters;
}

function appDetail(seriesId) {
  const result = appRequest("/novel/player/video_detail/v1/", { series_id: seriesId });
  const detail = asObject(asObject(result.data) && result.data.video_data);
  if (!detail || firstText(detail, ["series_id_str", "series_id"]) !== seriesId) {
    throw new Error("红果 App 未返回所请求的剧集");
  }
  const drama = dramaFrom(detail, "短剧");
  const chapters = chaptersFrom(detail.video_list, seriesId);
  if (!chapters.length) throw new Error("红果 App 未返回分集");
  return { drama, chapters };
}

function webDetail(seriesId) {
  const loader = routerLoader(webGet("/detail?series_id=" + encodeURIComponent(seriesId)));
  const page = routerPage(loader, ["detail_page", "detail_"]);
  const detail = asObject(page && page.seriesDetail);
  if (!detail) throw new Error("红果网页详情不可用");
  const drama = dramaFrom(detail, "短剧");
  const chapters = [];
  const vids = asList(detail.vid_list);
  for (let index = 0; index < vids.length; index++) {
    const vid = String(vids[index] || "").trim();
    if (!vid) continue;
    chapters.push({
      id: "hongguo:" + seriesId + ":" + vid,
      title: "第" + (chapters.length + 1) + "集",
      videoUrl: "hongguo-cenc://" + vid,
      currentEpisode: chapters.length + 1,
    });
  }
  if (!chapters.length) throw new Error("红果详情没有返回剧集 ID");
  return { drama, chapters };
}

function detail(sourceId) {
  const seriesId = String(sourceId || "").replace(/^hongguo:/, "").trim();
  if (!/^\d{1,32}$/.test(seriesId)) throw new Error("红果剧集 ID 无效");
  try {
    return appDetail(seriesId);
  } catch (_) {
    return webDetail(seriesId);
  }
}

function hongguoContentKey(value) {
  const raw = host.base64Decode(String(value || "").trim());
  if (raw.length < 3) throw new Error("红果媒体密钥编码无效");
  const tagLength = (raw[0] ^ raw[1] ^ raw[2]) - 48;
  const contentLength = raw.length - tagLength - 1;
  if (tagLength < 1 || contentLength < 33 || contentLength >= raw.length) {
    throw new Error("红果媒体密钥结构无效");
  }
  const seed = raw[raw.length - tagLength - 2] ^ raw[raw.length - tagLength - 1];
  const tagBytes = [];
  for (let index = 0; index < tagLength; index++) {
    tagBytes.push(raw[raw.length - tagLength + index] ^ seed);
  }
  const tag = host.utf8Decode(new Uint8Array(tagBytes));
  if (tag === "app_v2" || tag === "web_v2") throw new Error("红果媒体密钥版本暂不支持");
  const decoded = new Uint8Array(contentLength);
  let previousEven = 250;
  let previousOdd = 85;
  for (let index = 0; index < contentLength; index++) {
    const current = raw[1 + index];
    let previous = previousEven;
    if (index % 2 === 0) previousEven = current;
    else {
      previous = previousOdd;
      previousOdd = current;
    }
    let ones = 0;
    let number = index;
    while (number) {
      ones += number & 1;
      number >>= 1;
    }
    decoded[index] = (previous ^ current) - 21 - ones;
  }
  const padding = parseInt(host.utf8Decode(decoded.slice(0, 1)), 36);
  if (isNaN(padding) || contentLength - padding - 1 !== 32) {
    throw new Error("红果媒体密钥内容无效");
  }
  const key = host.hexDecode(host.utf8Decode(decoded.slice(1, 33)));
  if (key.length !== 16) throw new Error("红果媒体密钥不是有效的 AES-128 密钥");
  return key;
}

function mediaAddresses(info) {
  const addresses = [];
  const seen = {};
  const add = (value) => {
    if (Array.isArray(value)) {
      value.forEach(add);
      return;
    }
    if (typeof value !== "string") return;
    let address = value.trim();
    if (address.length > 8192) return;
    if (!isMediaUrl(address)) address = decodeBase64Text(address).trim();
    if (isMediaUrl(address) && !seen[address]) {
      seen[address] = true;
      addresses.push(address);
    }
  };
  ["main_url", "backup_url", "backup_url_1", "backup_url_2", "backup_urls", "url_list"].forEach(
    (key) => add(info && info[key])
  );
  return addresses;
}

function selectAppMedia(model) {
  const variants = asObject(model && model.video_list) || model && model.video_list;
  let rows = [];
  if (Array.isArray(variants)) rows = variants;
  else if (asObject(variants)) {
    rows = Object.keys(variants).sort().map((key) => variants[key]);
  }
  const choices = [];
  let keyError = null;
  for (const row of rows) {
    const variant = asObject(row);
    if (!variant) continue;
    const meta = asObject(variant.video_meta) || {};
    const codec = String(meta.codec_type || "").toLowerCase();
    if (codec === "bytevc2" || String(variant.gear_des_key || "").toLowerCase().indexOf("bytevc2") >= 0) continue;
    const addresses = mediaAddresses(variant);
    if (!addresses.length) continue;
    const encryption = asObject(variant.encrypt_info) || {};
    let cencKey = "";
    if (encryption.spade_a || encryption.encrypt === true || encryption.encryption_method === "cenc-aes-ctr") {
      try {
        cencKey = host.base64Encode(hongguoContentKey(encryption.spade_a));
      } catch (error) {
        keyError = error;
        continue;
      }
    }
    let height = parseInt(meta.vheight, 10) || 0;
    const definition = parseInt(String(meta.definition || "").replace(/[^0-9]/g, ""), 10);
    if (definition > 0) height = definition;
    const width = parseInt(meta.vwidth, 10) || 0;
    if (width > 0 && (!height || width < height)) height = width;
    const score = height * 10 + (codec === "h264" || codec === "avc1" ? 1 : 0);
    for (const address of addresses) {
      choices.push({
        score,
        media: {
          url: address,
          referer: "https://novel.snssdk.com/",
          cencKey,
          quality: height,
        },
      });
    }
  }
  if (!choices.length) {
    throw keyError || new Error("红果 App 未返回兼容的媒体，已跳过不支持的编码");
  }
  choices.sort((a, b) => b.score - a.score);
  const selected = choices[0].media;
  selected.variants = choices.map((choice) => ({
    url: choice.media.url,
    referer: choice.media.referer,
    cencKey: choice.media.cencKey,
    quality: choice.media.quality,
  }));
  return selected;
}

function appMedia(videoId) {
  const result = appRequest("/novel/player/video_model/v1/", {
    video_id: videoId,
    content_type: 1,
    biz_param: { need_all_video_definition: true, video_platform: 3 },
  });
  const data = asObject(result.data);
  let model = asObject(data && data.video_model);
  if (!model && data && typeof data.video_model === "string") model = parseJson(data.video_model);
  if (!model) throw new Error("红果 App 播放信息格式异常");
  return selectAppMedia(model);
}

function webMedia(seriesId, videoId) {
  const loader = routerLoader(webGet("/player/" + encodeURIComponent(seriesId) + "/" + encodeURIComponent(videoId)));
  const page = routerPage(loader, ["player_(series_id)/(vid)/page", "player_"]);
  if (!page || String(page.vid) !== videoId || String(page.series_id) !== seriesId) {
    throw new Error("红果未返回所请求的剧集");
  }
  const info = asObject(page.video_player_info);
  const addresses = mediaAddresses(info);
  if (!addresses.length) {
    throw new Error("红果该集需要 App 播放授权，请在国内网络环境重试");
  }
  return {
    url: addresses[0],
    referer: webBase + "/",
    variants: addresses.map((url) => ({ url, referer: webBase + "/" })),
  };
}

function numericVideoId(seriesId, videoId) {
  try {
    const loader = routerLoader(
      webGet("/player/" + encodeURIComponent(seriesId) + "/" + encodeURIComponent(videoId))
    );
    const page = routerPage(loader, ["player_(series_id)/(vid)/page", "player_"]);
    const targets = asObject(page && page.accessibleEpisodeTargets);
    const mapped = targets && targets[videoId];
    if (mapped && /^\d{1,32}$/.test(String(mapped))) return String(mapped);
  } catch (_) {}
  return "";
}

function resolveMedia(task) {
  const seriesId = String(task && (task.dramaId || (task.drama && task.drama.id)) || "")
    .replace(/^hongguo:/, "")
    .trim();
  const raw = String(task && task.chapter && task.chapter.videoUrl || "").trim();
  const videoId = raw.replace(/^hongguo-cenc:\/\//, "").trim();
  if (!/^\d{1,32}$/.test(seriesId) || !/^[A-Za-z0-9_-]{1,64}$/.test(videoId)) {
    throw new Error("红果章节 ID 无效，请重新获取剧集详情");
  }
  let appError = null;
  try {
    return appMedia(videoId);
  } catch (error) {
    appError = error;
  }
  const numericId = numericVideoId(seriesId, videoId);
  if (numericId && numericId !== videoId) {
    try {
      return appMedia(numericId);
    } catch (error) {
      appError = error;
    }
  }
  try {
    return webMedia(seriesId, videoId);
  } catch (webError) {
    throw new Error("红果播放地址获取失败：" + (appError ? appError.message : webError.message));
  }
}

module.exports = {
  categories,
  validCategory,
  catalogState,
  restoreCatalogState,
  catalogPage,
  search,
  suggestions,
  detail,
  resolveMedia,
};

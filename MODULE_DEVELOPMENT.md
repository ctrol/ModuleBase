# 站源模块开发规则

本文件是 `ctrol/MegaGuo`（应用）与 `ctrol/ModuleBase`（在线站源库）共用的**站源模块开发引导参考文件**，两个仓库内容保持一致。

站源模块源码存放在 `ctrol/ModuleBase` 的 `GuoApp/source/<id>/`（每模块一个 `manifest.json` + `main.js`），索引由 `GuoApp/build_index.py` 生成；应用本地调试目录为数据目录下的 `modules/<模块标识>/`，内置与示例模块见 `ctrol/MegaGuo/modules/source/` 与 `native/module_example/jsexample`。

## 快速上手

1. 对照 `native/module_example/jsexample` 了解最小实现；按下面「清单」「入口」「能力」「宿主」各节编写 `manifest.json` 与 `main.js`。
2. 模块标识 `id` 须与文件夹同名；剧 / 分集 ID 发布后不能改格式。
3. 在 `ctrol/ModuleBase` 下运行 `python3 GuoApp/build_index.py` 校验并更新 `GuoApp/index.json`（按 sha256 校验）。
4. 在 `ctrol/MegaGuo/native` 下用 `go run ./cmd/moduletool [选项] <模块目录> <命令>` 真实访问站点调试。
5. 分发时可把 `manifest.json` 与 `main.js` 打成 zip（放根目录或唯一一层文件夹，≤ 8 MB），或推送到 `ctrol/ModuleBase` 由模块商店分发。

---

## 模块规范

站源是运行时加载的 JS 模块，当前支持模块接口第 `1`、`2`、`3` 版（清单里的 `api` 填 `1`、`2` 或 `3`；`dynamicHosts` 等第 2 版能力须填 `2`，`torrent` 等第 3 版能力须填 `3`）。

- 位置：数据目录下的 `modules/<模块标识>/`，应用启动时加载。Windows 的数据目录是 `%APPDATA%\<包名>`，便携版是程序旁的 `userdata`。
- 文件：`manifest.json` 与 `main.js`，写法参照 `native/module_example/jsexample`。
- 安装包：zip，`manifest.json` 和 `main.js` 放在根目录或唯一的一层文件夹里，其余文件忽略，整包不超过 8 MB。在「模块」页里从文件或地址安装，同一标识覆盖旧版本，标识或别名与其他站源重复时拒绝安装；安装和卸载不用重启。
- 模块商店：读取 `ctrol/ModuleBase` 仓库的 `GuoApp/index.json`（先 raw.githubusercontent.com/ctrol/ModuleBase，失败依次切换 jsDelivr 与 GitHub 代理镜像，再退回编进核心的 `native/core/module_data/index.json`），按索引里的 `repo`、`tag`、`path` 下载 `manifest.json` 与 `main.js` 并核对 sha256，再走同样的安装确认。索引支持同模块并存不同 `api` 条目，客户端按自身支持的最高 `api` 槽位择优读取。本仓库的内置模块源码放到 `modules/source/<id>/` 后运行 `python3 modules/build_index.py` 生成内置索引与 `modules/packages/` 下的 zip；加 `--publish` 可用 `MODULE_UPDATE_URL`、`MODULE_PUBLISH_TOKEN` 与 `MODULE_SIGNING_KEY` 发布 Ed25519 签名的内置模块云更新包（公钥由 `MODULE_UPDATE_PUBLIC_KEY` 注入客户端），`python3 modules/build_index.py --keygen` 生成密钥对。
- 内置模块：`build_native.py` / `build_ios.py` 把 `--bundle <模块目录>`（可多次指定）和环境变量 `BUNDLED_MODULES`（逗号分隔）里的模块复制到 `native/core/bundled/`（相对路径以仓库根目录为准），由 Go 以 `go:embed` 打进核心；该目录除 `.gitkeep` 外不入库，每次出包前清空重建。应用启动时，未安装或内置版本更高的内置模块写入数据目录的 `modules/`，用户卸载过的不再自动安装（记在 `modules/.bundled-removed.json`），模块商店在「内置」里照常列出，从安装包内的副本安装，索引读不到时也能装；索引里也有同一模块时，「在线仓库」另列一项，从索引下载，已安装模块按两者中较高的版本提示更新。未显式指定 `--bundle` 与 `BUNDLED_MODULES` 时，`scripts/app_build.py` 自动把 `modules/source/` 下的全部模块内置进核心。
- 内置模块云更新：应用启动后在后台静默检查内置模块的云更新（`native/core/module_cloud_update.go`，不受「启动时检查更新」开关影响，用户主动卸载的不装回）。检查或下载失败后分别等待 30 秒、2 分钟、10 分钟重试，校验失败不连续重试。距离上次检查满 6 小时后回到前台会复查，重新安装内置站源时立即复查。管理员可通过模块「已安装」页的刷新按钮同时检查内置云更新与在线仓库，在线模块仍需确认安装。地址在编译期由环境变量 `MODULE_UPDATE_URL`（逗号分隔，未设时回退 `UPDATE_SERVER_URL`，即先走日本 VPS 反代再切 Cloudflare Worker）和签名公钥 `MODULE_UPDATE_PUBLIC_KEY`（Base64 编码的 32 字节 Ed25519 公钥）经 `scripts/app_build.py` 注入 Go。客户端请求 `GET /v1/modules/<id>/latest.json`（带请求头 `X-App-Client: megaguo`）按支持的 `api` 槽位从高到低匹配，远端版本更高时下载 zip 并核对 SHA-256、Ed25519 签名与包内 `api` 槽位一致性，校验通过后原子热替换并保留模块状态。Worker（`worker/`）提供同构的 `GET` 分发与带 `Authorization: Bearer <MODULE_PUBLISH_TOKEN>` 的 `PUT` 上传接口，包体存于 D1 表 `module_packages`。
- 清单：`id`（小写字母、数字、`_`、`-`，最长 32 个字符，须与文件夹同名）、`name`、`version`、`description`、`runtime`（只支持 `js`）、`api`（支持 `1`、`2` 或 `3`）、`adult`（必填，是否限制级内容，`true` 或 `false`）、`hosts`（允许请求的静态域名，`*.example.com` 匹配子域名）、`dynamicHosts`（可选，需 `api: 2`，支持 `discovered` 导航页背书模式与 `script` 脚本注册模式：`mode`、`sources`（`discovered` 必填，支持域名、`*.suffix` 或精确 `https://` URL 前缀，且须已被 `hosts` 覆盖）、`max`（默认 `4`，上限 `8`）、`httpsOnly`（默认 `true`）、`includeSubdomains`（默认 `false`））、`capabilities`（可选能力，见下表）、`rankings`（榜单列表，每项 `id`、`name`、`description`）、`searchCategories`（可选搜索分类列表，需声明 `search` 能力，每项 `id`、`name`）。`mediaAuthPaths`（声明 `mediaAuth` 时必填，见下表）。其余可选字段对应站源描述：`allowEmptyCatalog`、`group`、`groupName`、`entryName`、`skipVipPrompt`、`aliases`、`hostSuffixes`、`baseUrl`、`noHostRotation`、`keepDetailEpisodes`、`continuousFeed`、`browserFingerprint`、`browserSession`（见下文“浏览器会话”）。
- 浏览器会话：需要真实浏览器环境才能通过的站点（例如 Cloudflare 人机校验，Cookie 与出口 IP、User-Agent、TLS 指纹绑定）可在清单中声明 `"browserSession": true`。用户在该模块的卡片或详情弹窗点「站点验证」完成一次校验后，应用把该模块 `hosts` 白名单内的请求交由内置 WebView 同源发出，再把响应交给宿主解析；模块照常调用 `host.fetch` 即可，不需要读写 Cookie，也不需要在 `main.js` 里写验证逻辑。这里获取的是站点访问凭证（Cookie / 指纹），不是账号登录，所以不要同时声明 `account` 能力，否则模块卡片会多出无关的「登录」按钮。会话未启用或访问凭证失效时，宿主返回含「站点访问凭证已失效」的错误；收到 403 / 429 的人机校验响应会先尝试重新加载首页自动续期，只有确实需要人工交互时才提示用户重新完成站点验证。错误提示建议直接引导用户到模块页打开该模块的「站点验证」。未声明该字段的模块不受影响，仍走普通 HTTP 客户端；仅 `hosts` 中的静态域名（含 `*.` 子域名）会走浏览器会话。
- 入口：`main.js` 是 CommonJS，用 `module.exports` 导出 `categories(force)`、`catalogPage(page, category)`、`detail(sourceId)`、`resolveMedia(task)`，以及可选的 `validCategory(category)`。`categories` 只取到部分分类时返回 `{ items, incomplete: true }`，应用稍后会重取；`catalogPage` 和 `search` 返回 `{ items, hasMore, warning }`，有剧集又有 `warning` 时作为提示显示。函数必须同步返回，不能是异步函数。需要用户登录时抛出带 `loginRequired = true` 属性的 `Error`。
- 内容分类：`categories(force)` 返回 `[{ id, name, children? }]`，也可用前述 `items` 包装。`children` 是可选的二级分类数组，每项为 `{ id, name }`，不再往下嵌套。接口 `1` 和 `2` 都可用；旧客户端忽略 `children`，所以父分类也要能独立列出内容。搜索用的 `searchCategories` 仍为单级。
  - 顶层「全部」传空字符串，二级「全部」传父分类 `id`，点子分类直接传子分类 `id`。`validCategory(category)` 及 `catalogPage(page, category)` 应同时支持父、子标识。不要手动添加「全部」。
  - 父子 `id` 在同一站源内须唯一，最长 128 字节，不含首尾空白、`|`、`/`、反斜杠、NUL、回车或换行，避开 `app:`、`local:` 前缀。不同父分类下可使用同名子分类。分类结构变更时更新模块 `version`，使旧分类缓存失效。
  - 示例：`[{ id: "movie", name: "电影", children: [{ id: "movie_action", name: "动作" }] }, { id: "tv", name: "电视剧" }]`。可运行版本见 `native/module_example/jsexample/main.js`。
- 分集：`detail` 返回的分集可带 `mediaType: "audio"` 标明是音频，播放时显示封面并隐藏画面比例；未声明时，文件只有音轨也按音频处理。多数分集的 `title` 不是「第 N 集」这类序号时，选集改为单列显示标题。
- 能力：声明后才会调用对应的函数。

  | 能力 | 导出函数 |
  | --- | --- |
  | `search` | `search(page, query, category?)`，选择搜索分类时传入对应 `searchCategories` 的 `id`，默认「全部」不传第 3 参数 |
  | `account` | `account(command, payload)`：`command` 为空返回 `{ loggedIn, name, hint?, registerUrl?, captcha?, guest?, fields? }`（省略 `fields` 时默认 `identifier` + `password`；`fields` 每项含 `key`、`label`、`type`（`text`/`password`/`url`/`multiline`）、`required`、`hint`、`maxLength`；`captcha` 为 `slider` 时走滑块验证并调用 `command: "captcha"`；`guest: true` 时在安装或更新模块后自动以本机 `installId` 调用 `command: "register"`（已存在或未登录时再调 `"login"`），仅当 `captcha: "slider"` 时附带滑块验证）；`command: "login"` / `"register"` 接收表单字段（滑块模式附带 `captchaId` 与 `track`）并返回 `{ loggedIn, name }`；`command: "logout"` 退出登录并返回 `{ loggedIn: false, name: "" }` |
  | `suggestions` | `suggestions(query)`，返回字符串数组 |
  | `recommendations` | `validRecommendation(genre, cursor)`（参数无效时抛错）、`recommendations(genre, cursor, seen)`，返回 `{ items, cursor, hasMore }` |
  | `danmaku` | `danmakuIds(task)`，返回 `{ series, video }` 或 `null`；`danmaku(series, video, startMs, durationMs)` |
  | `devices` | `devices(register)`，返回是否就绪 |
  | `rankings` | `rankingPage(boardId, page)`，返回 `{ items: [{ rank, drama, metric }], hasMore, totalPages, updatedText }` |
  | `seasons` | `seasons(sourceId)`，返回 `[{ number, drama }]` |
  | `cover` | `coverAddress(drama, sourceId)`，返回封面地址 |
  | `coverDecrypt` | 需 `api: 2`；`coverDecrypt(address)`，封面不是明文图片时调用，返回单条解密规则、最多 4 条规则数组或 `null`：`type` 支持 `aes-cbc`（十六进制 `key`/`iv`，`padding` 为 `pkcs7` 默认或 `none`，自动跳过可选 `Salted__` 头）、`aes-ecb`（十六进制 `key`，`padding` 为 `none` 默认或 `pkcs7`）、`xor`（十六进制 `key`，可选 `limit` 指定只异或前 N 字节，0 为整图）与 `text-xor`（1 字节十六进制 `key`，可选 `limit` 默认 `4096`，异或后按 `data:image/...;base64,` 解码）；未命中时回退首字节单字节 XOR 通用解码 |
  | `metadata` | `needsExtraMetadata(drama)`、`extraMetadata(drama, sourceId)`，返回要合并的剧集字段（`id` 须与原剧相同）或 `null` |
  | `catalogState` | `catalogState()`、`restoreCatalogState(state)`，状态由应用随目录缓存保存 |
  | `mediaAuth` | `mediaAuthorization(address, referer)`，返回 `{ header, value }`，附加到清单域名下、路径以 `mediaAuthPaths` 某项开头的媒体请求上；`rejectMediaAuthorization(address, value)` 在该凭证被站点拒绝时调用，随后重取一次 |
  | `torrent`（需 `api: 3`） | `resolveMedia` 可返回 `magnet`（或 `infoHash`）与 `fileIndex`；宿主按 BT 任务接管并返回本机 HTTP Range 播放地址，不把磁力当成普通网络请求。宿主 `host.torrentStatus(hash)` 返回只读进度与文件信息，不开放创建或删除种子的写权限 |

- 宿主：全局对象 `host` 提供：
  - 标识：`source`、`dramaId(sourceId)`、`chapterId(sourceId, key)`。
  - 网络：`fetch(request)`、`fetchText(request)`、`fetchPlaylist(request)`、`resolveRedirects(urls)`（并发 `HEAD` 解析短命跳转地址，跳过限流器，跨域名重定向只校验并返回 `Location` 不追打外部目标，单次上限 512 条，失败项保留原地址）、`reserve({ url, lane, background })`（先占限流名额，返回的 `ticket` 传给 `fetch`，用于签名里带时间戳的请求）、`retries()`、`maxPages()`、`sleep(ms)`。`fetch` 响应带 `url`（最终响应地址），`acceptStatus` 列出按正常响应返回的错误状态码（响应体须是 JSON），`noRedirect: true`（仅 `api >= 2`）禁用重定向并将 3xx 原样返回。`fetch` 和 `reserve` 抛出的错误带 `backoff`（站点要求暂缓）和 `oversized`（响应过大）属性，`fetch` 的错误还带 `status`、`body`、`blocked`（站点返回的状态码、响应体和是否被拦截）；报错信息里的站源名取清单的 `name`。`fetch` 的 `body` 可以是字符串或字节，`binary: true` 时响应的 `body` 为 `Uint8Array`（错误上的 `body` 仍是文本）；`fetch` 的 `direct` 改用不带浏览器指纹的普通连接；`fetchText` 的 `mirrors` 列出主地址失败后依次尝试的候选地址；`preferredSite()` 返回最近一次请求成功的域名（`scheme://host`）。所有请求及 `followRedirects: true` / `fetchText` 的每一跳重定向都须命中白名单（静态或已激活的动态域名），跨站重定向自动剥离敏感头；动态域名直连强制校验目标解析为公网 IP。
  - 动态域名（仅 `api >= 2`）：`setDynamicHosts(hosts)`（覆盖式注册动态公网域名，落盘保存在 `modules/.dynamic-hosts/<id>.json`，`discovered` 模式仅允许注册由 `sources` 响应或重定向发现的域名）、`dynamicHosts()`（返回当前生效的动态域名列表）、`discoveredHosts()`（返回当前候选发现池中的域名列表）。
  - 媒体：`prepareWebMedia(media, sourceName)`、`finishMedia(media)`。`resolveMedia` 返回的 `cencKey`、`hlsKey` 用 Base64 字符串。
  - HLS 包装规则（2.0.7+119 起）：`resolveMedia` 返回值及各 `variants` 可分别提供 `mediaTransform`，仅用于 HLS，不与 `cencKey` 混用。省略时沿用原路径。`host.prepareWebMedia`、`host.finishMedia` 接受同一字段，`host.fetchPlaylist` 可传 `mediaTransform.playlist`。直接提供的 `playlist` 字符串必须已是明文 M3U8，规则仍应用于后续子清单和分片。
    - 图片后直接跟 MPEG-TS：`return { url, referer, mediaTransform: { segment: 'pngPrefix' } };`。以 PNG 的 `IEND` 为界，不要再插入虚构的 `EXT-X-BYTERANGE`。
    - PNG 私有块：`return { url, referer, mediaTransform: { playlist: 'pngChunk:roUd', segment: 'pngChunk:roUd' } };`。冒号后为四字母私有块名，首个数据字节为 `0`（原文）或 `1`（zlib）；清单与分片可单独声明。普通 M3U8 与 TS 也可混用。
    - 仅处理完整的 TS 分片，跳过按字节范围切分、加密、带初始化映射的分片及独立密钥。清单上限 4 MiB，分片上限 16 MiB，解包前后均检查；预热另受预加载预算限制。播放端的 `Range` 针对解包后内容。不要向旧版客户端下发依赖新规则的清单。
  - 目录：`catalogContext()` 返回 `{ more, background }`，`isKnown(id)` 判断剧集是否已在列表里，`reportProgress(items)` 边取边上报。
  - 数据：`loadState(name)`、`saveState(name, value)`（按模块隔离、存到磁盘），`cacheGet(key)`、`cacheSet(key, value, ttlMs)`（同一模块各实例共享的内存缓存，`ttlMs` 为 0 表示不过期，`value` 为 `null` 删除），`exclusive(fn)`，`log(message)`。
  - 解析：`parseUrl(raw)`、`resolveUrl(base, ref)`（按 `base` 解析相对地址）、`parseHtml(text)`（返回 `{ tag, attrs, text, children }` 节点树）、`preserveIntegers(text)`（把 JSON 里超出安全范围的整数改成字符串，再交给 `JSON.parse`）。
  - 字节与加密：`utf8Encode`、`utf8Decode`、`hexEncode`、`hexDecode`、`base64Encode`、`base64Decode`、`md5`、`sha256`、`sha512`、`randomBytes(n)`、`aesCbcEncrypt(key, iv, data)`、`aesCbcDecrypt(key, iv, data)`（都不处理填充）、`aesGcmSeal(key, nonce, plain, aad)`、`aesGcmOpen(key, nonce, sealed, aad)`（校验失败抛错）、`ecdhP256KeyPair()`（返回 `{ privateKey, publicKey }`）、`ecdhP256(privateKey, publicKey)`、`hkdfSha256(secret, salt, info, length)`、`gzip(data)`、`gunzip(data)`（解压后上限 20MB）。字节用 `Uint8Array` 表示，输入也接受字符串（按 UTF-8）和数字数组。站点私有的签名算法写在模块里，JS 的 `BigInt` 足够快。
- 并发：同一个模块会有多个互不共享变量的实例同时执行，跨调用的数据放进状态或缓存；读改写的过程用 `host.exclusive` 包起来，它不可重入，嵌套调用会抛错。
- 调试：在 `native` 下执行 `go run ./cmd/moduletool [选项] <模块目录> <命令>`，真实访问站点。
  - 命令：`search <关键词> [分类]`、`catalog [分类]`、`detail <剧 ID>`、`play <剧 ID> [集数]`（解析播放并试读开头，CENC 走解密地址），剧 ID 可省略站源前缀；也可以直接传一个或多个请求 JSON，例如 `{"action":"seasons","drama":{"id":"jsexample:1"}}`。
  - 数据目录默认在用户缓存目录的 `megaguo-moduletool/<模块标识>`，跨次保留状态和缓存，避免每次重新注册设备；`-fresh` 清空后再跑，`-data <目录>` 指定位置。
  - `-trace <目录>` 把模块的每个请求和响应（含请求头、请求体，嵌套 JSON 字符串会展开）各写成一个文件，`-raw` 输出完整 JSON，`-page` 指定页码。运行后会打印本次新增的诊断日志，失败时退出码为 1。
- 运行环境不是浏览器也不是 Node：没有 `fetch`、`URL`、`Buffer`、`atob`、`TextEncoder` 这些全局对象。
- 剧和分集的 ID 会写进用户的追剧、记录和下载，发布后不能改格式。

## BT 与磁力链接

站源模块声明 `api: 3` 与 `capabilities: ["torrent"]` 后可在 `resolveMedia` 返回 `magnet` / `infoHash` 与 `fileIndex`，传输与播放由宿主接管，站源体系与播放器均不改动。

- 全平台（含 iOS）：`native/core/app_bt_go.go` 用 `github.com/anacrolix/torrent`（MPL 2.0）做 BT 传输，iOS 构建需带 `-tags purego_utp`（见 `scripts/build_ios.py`）以绕开 cgo 版 go-libutp；`native/core/app_stream_bt.go` 把种子文件映射为本机 HTTP Range 流地址，复用现有 `nativeStreamServer` 会话与投屏 LAN 地址；FFI 新增 `btResolve`、`btStatus`、`btCancel`。iOS 需在 Info.plist 声明 `NSLocalNetworkUsageDescription`，用于 BT 节点与本机流访问。
- 分集（`chapters`）还可携带可选的种子信息字段：`seeders`（做种数）、`leechers`（下载数）、`resolution`（清晰度，如 `4K`、`1080P`）、`listedAt`（收录时间，`YYYY/MM/DD`）、`tags`（标签数组，如 `["中字"]`）。任一处分集带这些字段时，详情页会在每条种子下展示大小、清晰度、做种/下载与收录时间，并提供清晰度、中字筛选和做种最多、下载最多、最新收录、文件最大排序；筛选排序只在本地展示层生效，分集 ID、播放和续播逻辑不变。
- `resolveMedia` 还可返回 `torrentUrl`（须命中模块 `hosts` 白名单，由宿主下载 `.torrent`，上限 16 MiB），或仅给 `magnet` / `infoHash`（hex 40 位或 base32 32 位）。未指定 `fileIndex` 时宿主自动选取体积最大的视频文件。
- BT 暂存数据放在 `cacheDir/bt`，不进备份与 WebDAV 同步。`anacrolix/torrent` 为 MPL 2.0，发行包需保留其许可声明与源码获取方式。
- 模块侧只需在 `resolveMedia` 返回 BT 字段，例如磁力搜索站按关键词返回结果后：
  ```js
  resolveMedia(task) {
    // task.chapter.videoUrl / task.chapter.id 由站点决定，这里假设分集里存的是 info hash
    return {
      magnet: "magnet:?xt=urn:btih:" + task.chapter.videoUrl,
      fileIndex: 0, // 可省略，省略时自动选择最大的视频文件
    };
  }
  ```
  自备种子库可把种子清单放在模块状态里（`host.saveState`），`search` 返回条目、`resolveMedia` 返回对应 `magnet`，或把 `.torrent` 放在 `hosts` 白名单域名下返回 `torrentUrl`。
- 两类源的选型：磁力搜索站（如 BTDigg、TorrentGalaxy 等有搜索接口或列表页的站点）做成普通 HTTP 站源，搜索、详情、分集结构照旧，仅 `resolveMedia` 输出磁力；自备种子库做成 `allowEmptyCatalog` 的离线站源，条目直接来自模块内置清单或用户导入的文本。播放、缓存、投屏、后台音频等沿用现有链路。

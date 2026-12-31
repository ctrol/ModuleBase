const appBase = "https://api5-normal-sinfonlineb.fqnovel.com";
const webBase = "https://hongguoduanju.com";
const appUserAgent =
  "com.phoenix.read/73532 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3; Cronet/TTNetVersion:04657795 2026-01-23 QuicVersion:c67e9834 2025-09-08)";
const webUserAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const playbackUserAgent =
  "com.phoenix.read/74732 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3)";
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
const rankBoards = [
  { id: "rank_all", slug: "drama", name: "热播榜·总榜" },
  { id: "rank_real", slug: "real-drama", name: "热播榜·真人剧" },
  { id: "rank_comic", slug: "comic-drama", name: "热播榜·漫剧" },
  { id: "rank_ai", slug: "ai-drama", name: "热播榜·AI剧" },
];

// ---------- V5 播放协议常量（v04.10.03，74732 客户端） ----------

const v5PreloadPath = "/novel/player/multi_video_detail/preload/v1";
const v5PlayerPath = "/novel/player/multi_video_model/player/v1";
const v5QueryBase = {
  aid: "8662",
  app_name: "novelread",
  version_code: "74332",
  version_name: "7.4.3.32",
  update_version_code: "74332",
  manifest_version_code: "74332",
  os: "android",
  ssmix: "a",
  channel: "update_64",
  device_platform: "android",
  device_type: "25053RT47C",
  device_brand: "Redmi",
  os_version: "16",
  os_api: "36",
  ac: "wifi",
  language: "zh",
  host_abi: "arm64-v8a",
  resolution: "1280*2772",
  dpi: "520",
};
const preloadBizParam = {
  detail_page_version: 0,
  device_level: 2,
  disable_digg_stat: false,
  disable_video_relate_book: false,
  need_all_video_definition: true,
  need_mp4_align: false,
  use_os_player: false,
  use_server_dns: false,
  video_platform: 1024,
};
const playerBizParam = {
  detail_page_version: 0,
  device_level: 1,
  disable_digg_stat: false,
  disable_video_relate_book: false,
  need_all_video_definition: true,
  need_mp4_align: false,
  use_os_player: false,
  use_server_dns: false,
  video_platform: 1024,
};
const registerUrl =
  "https://log5-applog-lf.fqnovel.com/service/2/device_register/?tt_data=a&cronet_version=8d40f833_2026-03-03&ttnet_version=4.2.243.31-douyin&use_store_region_cookie=1";
const kdfSaltHex =
  "4dd4c2e6b83162090e52b3c7a6733ba41cb2462b829ab58a196b39db57177524f49baf7f08e8d68d26a72e37c1a95a2f1f05a51892aef2949732b62a38aadd58";
const deviceProfile = {
  display_name: "红果免费短剧",
  update_version_code: 73932,
  manifest_version_code: 73932,
  app_version_minor: "7.3.9.32",
  aid: 8662,
  channel: "update_64",
  package: "com.phoenix.read",
  app_version: "7.3.9.32",
  version_code: 73932,
  sdk_version: "3.7.0-rc.34-fanqie-xiaoshuo",
  sdk_target_version: 29,
  git_hash: "3a88f4e",
  os: "Android",
  os_version: "16",
  os_api: 36,
  device_model: "25053RT47C",
  device_brand: "Redmi",
  device_manufacturer: "Redmi",
  cpu_abi: "arm64-v8a",
  release_build: "b5e187f",
  density_dpi: 520,
  display_density: "mdpi",
  resolution: "1280x2772",
  language: "zh",
  timezone: 8,
  access: "wifi",
  not_request_sender: 0,
  carrier: "CHINA MOBILE",
  mcc_mnc: "46000",
  rom: "eng.root.20231116.160340",
  rom_version: "W528JS release-keys",
  sig_hash: "56a962410c494bbaf0b58dba20cae56f",
  ipv6_list: [],
  region: "CN",
  tz_name: "Asia/Shanghai",
  tz_offset: 28800,
  sim_region: "cn",
  sim_serial_number: [],
  oaid_may_support: false,
  device_platform: "android",
  custom: { account_region_src: "fallback", account_region: "cn", host_bit: 64, dragon_device_type: "phone" },
  pre_installed_channel: "",
  is_system_app: 0,
  sdk_flavor: "china",
  guest_mode: 0,
};

// ---------- 字节与哈希工具 ----------

function bytesOf(value) {
  if (value instanceof Uint8Array) return value;
  if (value && value.buffer instanceof ArrayBuffer) return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
  if (typeof value === "string") return host.utf8Encode(value);
  return new Uint8Array(value || 0);
}

function concatBytes() {
  let total = 0;
  for (let index = 0; index < arguments.length; index++) total += arguments[index].length;
  const output = new Uint8Array(total);
  let offset = 0;
  for (let index = 0; index < arguments.length; index++) {
    output.set(arguments[index], offset);
    offset += arguments[index].length;
  }
  return output;
}

function xorBytes(left, right) {
  const output = new Uint8Array(left.length);
  for (let index = 0; index < left.length; index++) output[index] = left[index] ^ right[index % right.length];
  return output;
}

function md5Bytes(data) {
  return bytesOf(host.md5(data));
}

function randomBytes(size) {
  return bytesOf(host.randomBytes(size));
}

function writeU32LE(out, offset, value) {
  const word = value >>> 0;
  out[offset] = word & 255;
  out[offset + 1] = (word >>> 8) & 255;
  out[offset + 2] = (word >>> 16) & 255;
  out[offset + 3] = (word >>> 24) & 255;
}

function writeU32BE(out, offset, value) {
  const word = value >>> 0;
  out[offset] = (word >>> 24) & 255;
  out[offset + 1] = (word >>> 16) & 255;
  out[offset + 2] = (word >>> 8) & 255;
  out[offset + 3] = word & 255;
}

function readU32BE(data, offset) {
  return ((data[offset] << 24) | (data[offset + 1] << 16) | (data[offset + 2] << 8) | data[offset + 3]) >>> 0;
}

function readU32LE(data, offset) {
  return (data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16) | (data[offset + 3] << 24)) >>> 0;
}

function le32(value) {
  const output = new Uint8Array(4);
  writeU32LE(output, 0, value);
  return output;
}

function readBigU64LE(data, offset) {
  let value = BigInt(0);
  for (let index = 7; index >= 0; index--) value = (value << BigInt(8)) | BigInt(data[offset + index]);
  return value;
}

function writeBigU64LE(out, offset, value) {
  let rest = BigInt.asUintN(64, BigInt(value));
  for (let index = 0; index < 8; index++) {
    out[offset + index] = Number(rest & BigInt(255));
    rest >>= BigInt(8);
  }
}

function u32(value) {
  return Number(value) >>> 0;
}

function rol32(value, count) {
  const shift = count & 31;
  const word = u32(value);
  if (shift === 0) return word;
  return u32((word << shift) | (word >>> (32 - shift)));
}

function ror32(value, count) {
  const shift = count & 31;
  const word = u32(value);
  if (shift === 0) return word;
  return u32((word >>> shift) | (word << (32 - shift)));
}

function ror64(value, count) {
  const shift = BigInt(count) & BigInt(63);
  const word = BigInt.asUintN(64, BigInt(value));
  if (shift === BigInt(0)) return word;
  return BigInt.asUintN(64, (word >> shift) | (word << (BigInt(64) - shift)));
}

function sm3(input) {
  const source = bytesOf(input);
  const bitLength = BigInt(source.length) * BigInt(8);
  const padded = new Uint8Array(Math.ceil((source.length + 9) / 64) * 64);
  padded.set(source, 0);
  padded[source.length] = 0x80;
  for (let index = 0; index < 8; index++) {
    padded[padded.length - 8 + index] = Number((bitLength >> BigInt(56 - index * 8)) & BigInt(255));
  }
  const state = new Uint32Array([
    0x7380166f, 0x4914b2b9, 0x172442d7, 0xda8a0600,
    0xa96f30bc, 0x163138aa, 0xe38dee4d, 0xb0fb0e4e,
  ]);
  const words = new Uint32Array(68);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let index = 0; index < 16; index++) words[index] = readU32BE(padded, offset + index * 4);
    for (let index = 16; index < 68; index++) {
      const x = (words[index - 16] ^ words[index - 9] ^ rol32(words[index - 3], 15)) >>> 0;
      words[index] = (x ^ rol32(x, 15) ^ rol32(x, 23) ^ rol32(words[index - 13], 7) ^ words[index - 6]) >>> 0;
    }
    let a = state[0], b = state[1], c = state[2], d = state[3];
    let e = state[4], f = state[5], g = state[6], h = state[7];
    for (let index = 0; index < 64; index++) {
      const a12 = rol32(a, 12);
      const s1 = rol32((a12 + e + rol32(index < 16 ? 0x79cc4519 : 0x7a879d8a, index)) >>> 0, 7);
      const s2 = s1 ^ a12;
      const ff = index < 16 ? a ^ b ^ c : (a & b) | (a & c) | (b & c);
      const gg = index < 16 ? e ^ f ^ g : (e & f) | (~e & g);
      const t1 = (ff + d + s2 + (words[index] ^ words[index + 4])) >>> 0;
      const t2 = (gg + h + s1 + words[index]) >>> 0;
      d = c;
      c = rol32(b, 9);
      b = a;
      a = t1;
      h = g;
      g = rol32(f, 19);
      f = e;
      e = (t2 ^ rol32(t2, 9) ^ rol32(t2, 17)) >>> 0;
    }
    state[0] ^= a;
    state[1] ^= b;
    state[2] ^= c;
    state[3] ^= d;
    state[4] ^= e;
    state[5] ^= f;
    state[6] ^= g;
    state[7] ^= h;
  }
  const digest = new Uint8Array(32);
  for (let index = 0; index < 8; index++) writeU32BE(digest, index * 4, state[index]);
  return digest;
}

function sumMd5(data) {
  let check = 0x20220420;
  for (let index = 0; index < 12; index++) {
    let temp;
    if (index & 1) {
      temp = (check >>> 5) ^ check;
      check = data[index] | (check << 11);
      check = ~check;
    } else {
      temp = (check >>> 3) ^ check;
      check = data[index] ^ (check << 7);
    }
    check = (check ^ temp) >>> 0;
  }
  return ((check | 4) ^ 0x01000000) >>> 0;
}

// ---------- V5 签名（helios / medusa / CarrierV5） ----------

const playbackSbox = host.hexDecode(
  "53290fe9e51f316f90f74a7e034d367784ab49237cd0135cdc632c322fd3be0e2624a417ecd9151a7ff64f60730a87f9445ec6ada2f865d22b696c4188f24c0d" +
    "f37b75510b939f6bc2fe6883e68bc8c722181ba0bdb08c9871b50c9a16b46eea8eed20ba4b8a14e0fcf1468dbbef05a93e5a9d7dcf06898635c1fd99f5de287a" +
    "80c594daaab19b6279fbd75070cb52eb2555c456e39e7839853874e2f0013ac0b64742d8ca10e4b79c955de8b843ce4ed464a6a72ed508091c92e7b3eedd1e1d" +
    "d12afac321618fa3d65f9167c982f43d66a53c6a1997585b346dbf9672ff37cdbc073b2dae11453304df00815476b2a13fccdb30b957a8acafe1274002485912" +
    "38922563e36406d37a24100b7902a028044e218453c2a399199c9d13dc40c55ba67e502273850ebdc1a2e2188b8f2d9e3cb909b8c46a2a9f4a6dd93007eafa65" +
    "b7b3a881aa908cc74f0ad76bbbb58617c37012ca05a469fd44e62eecf1e4272ce860c0ae5eadf99b20d8f0234174006f3f110d7657d01645d4eff8f71471cbfe" +
    "1cb2f52648727bf3c9de55153e031b4d61757db63dbf7782eeafe9018a8891362fb14759ac32bab03b349aeb5a377c5156be4c8dfbe13a684bda39cf836697c8" +
    "94545fe0f2491acea9fc6252f4ff1e0fe72bd2df6e67a7f635e5bcc6d1a5dd951d89960887a18eb40c785cdb1f80ed42299333ab98cdd67f316cd54346585dcc" +
    "d759fb722789b08807cc0fda293f7e5e1819bb0353517020b31d3d00374952bea2c421e862040a9ec892a05b266b7a0d0cc316f483b81af39715657ffe32ad8d" +
    "e0c13077646035236ee5363e5f900e9a7cf850a81cd9960b6df73317226f99eaa6fff15cec34acb98246639b918ab2851466a7cdfc4ad1b52c2ae95a58d3734e" +
    "47ddd5b7560193f644ef9c408b7dee39b4d6aabf4de761e3252d4c7ba3843187745d55e6a5db05d42b45caed43c0c5d0b64bfa9d94a4a9d8f2f0e1a108dcfd28" +
    "8fd2bc1fc7bd675412138169cb09249875ba3b68cfb11180afae104fc9789571c6dfce02413886796ae21e3c488cc21b9f423a066c2eabf98e2fdeeb5776e4f5" +
    "d09a515ba58cbbab3e37b09fd4f6d9244df80512e84cd7956be301cf64f1429d58577cc241f3a2c655144f81aaf95a4e108da894b38970561ae9002619fbbac9" +
    "1fa922ed202bfc62cb08e0de2a7f3631435f8b47c8a3c563b4db4071ce74c46da6fa696a9e282d1e825d663b93bfd56c48dce1884bb10fccea063929f746443f" +
    "d830a4232e53da21a1f2d1bdfebc3a02c10a1b8ad31d04fd616590d272ac737e98eb33af60528716bee78ec0ee8699031177277d9cff32542c67caf5f4459168" +
    "1335ae0e178f3409a7803db83892dde5b9b7f0c750e24aef077badd678a09b850b84ec1597e4963cb5e675df1c0d6fb618496ecd76c35c798325590c2fb27a5e"
);
const playbackMagic = host.hexDecode("2d4b4fca49750d433fb5ae2c226dcc56");
const playbackSignKey = host.hexDecode("b23c2a470a20d105dc3f8c4438f8272ed46d6c89ffdcdedd5108698d26e9489d");
const hashTable = [
  0xebb64faf, 0x7aadcc2, 0xcf3187bf, 0xe01138ff, 0x6d0bfcff, 0x5a30a3be, 0xb41ad638, 0x34180eb8,
  0xf233eb6f, 0xb1a584cc, 0xccc30dc7, 0x47d1db51, 0xd55653de, 0x70a84fa1, 0x57473c12, 0xf76f0288,
  0x2c077f0a, 0xda0dcad0, 0xfbb86f6c, 0xfdc4cf00, 0x688a020d, 0xe676c6a6, 0x8cd6338b, 0x1a3c8d0e,
  0xcce8b06b, 0x6ad0ed0b, 0xa0522717, 0xdc71ac83, 0x2285db71, 0xd5b4dda6, 0x736f8650, 0x6560306c,
  0x617ce2a6, 0xe423417e, 0xa40e143, 0x544e4032, 0x88dffb2a, 0x716c1ae0, 0x4c467a88, 0x5b23bb3,
  0xe1d0b866, 0xbaa3dcb8, 0xae3374d3, 0xc3381a50, 0x1702f75b, 0xfe6da368, 0xf0b4cf48, 0x4e0ffbb8,
  0x72aad10d, 0x26c53a3d, 0xf2bce0f6, 0xb4557581, 0x4a257fdd, 0x8c3182a2, 0xab0b3b86, 0x3d5dfb14,
  0x4f103634, 0xd37b52d7, 0x444eff16, 0xeb0a33d1, 0x6ca86f6e, 0x284ba7, 0x8387cfa, 0x5fb37586,
];

function base64UrlToken(size) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const raw = randomBytes(size);
  let text = "";
  for (let index = 0; index < raw.length; index++) text += alphabet.charAt(raw[index] & 63);
  return text;
}

const processStarted = Date.now();
const deviceToken = "A" + base64UrlToken(24);

function random32() {
  return readU32LE(randomBytes(4), 0);
}

function randomRange(min, max) {
  const span = max - min + 1;
  const limit = 0x100000000 - (0x100000000 % span);
  let value = random32();
  while (value >= limit) value = random32();
  return min + (value % span);
}

function varint(value) {
  let rest = BigInt(value);
  const output = [];
  while (rest > BigInt(127)) {
    output.push(Number(rest & BigInt(127)) | 128);
    rest >>= BigInt(7);
  }
  output.push(Number(rest));
  return new Uint8Array(output);
}

function protoField(tag, value, type) {
  if (type === "sint") {
    const number = BigInt(value);
    const zigzag = number < BigInt(0) ? -number * BigInt(2) - BigInt(1) : number * BigInt(2);
    return concatBytes(varint(tag * 8), varint(zigzag));
  }
  if (type === "float") {
    const body = new Uint8Array(4);
    new DataView(body.buffer).setFloat32(0, Number(value), true);
    return concatBytes(varint(tag * 8 + 5), body);
  }
  const body = value instanceof Uint8Array ? value : host.utf8Encode(String(value));
  if (!body.length) return new Uint8Array(0);
  return concatBytes(varint(tag * 8 + 2), varint(body.length), body);
}

function proto(fields) {
  const parts = [];
  for (const field of fields) parts.push(protoField(field[0], field[1], field[2]));
  return concatBytes.apply(null, parts);
}

function getIv(initial, data) {
  let value = initial >>> 0;
  for (let index = 0; index < data.length; index++) {
    if ((index & 1) === 0) value = ((value >>> 4) ^ value ^ (value << 6) ^ data[index]) >>> 0;
    else value = ~((value >>> 7) ^ value ^ (data[index] | (value << 12))) >>> 0;
  }
  return value >>> 0;
}

function branchOf(queryHash, bodyHash, ts) {
  const iv = getIv(getIv(getIv(0x20230928, queryHash), bodyHash), le32(ts));
  return iv & 15;
}

function hashF13(queryHash, bodyHash, ts) {
  if (branchOf(queryHash, bodyHash, ts) !== 12) throw new Error("红果签名分支不支持");
  const seed = 0x9d4a97c2;
  const count = (seed + ts) >>> 0;
  const table = [];
  for (const value of hashTable) table.push(ror32(value, count + 1));
  const shift = (count + 2) & 7;
  const padSource = [0xfa, 0x45, 0x61, 0xd7];
  const pad = new Uint8Array(4);
  for (let index = 0; index < 4; index++) pad[index] = ((padSource[index] | (padSource[index] << 8)) >>> shift) & 255;
  const data = concatBytes(queryHash, bodyHash, le32(ts), pad, host.hexDecode("00000000000001a0"));
  const schedule = [];
  for (let index = 0; index < data.length; index += 4) schedule.push(readU32BE(data, index));
  for (let index = 0; index < 112; index++) {
    const x = schedule[index + 1];
    const y = schedule[index + 14];
    const round1 = rol32(x, 14) ^ rol32(x, 25) ^ (x >>> 3);
    const round2 = rol32(y, 13) ^ rol32(y, 15) ^ (y >>> 10);
    schedule.push((schedule[index] + schedule[index + 9] + round1 + round2) >>> 0);
  }
  const initialValues = [0x7aba4fc8, 0x67166507, 0x6403fa00, 0x340f512f, 984304912, 3005047866, 2874125293, 2152413264];
  const initial = [];
  for (const value of initialValues) initial.push(ror32(value, count));
  const state = initial.slice();
  for (let index = 0; index < 96; index++) {
    const base = seed + index;
    const n1 = ((state[4] ^ state[0]) & state[1]) ^ state[4];
    const n2 = rol32(state[1], 26) ^ rol32(state[1], 21) ^ rol32(state[1], 7);
    const n4 = (schedule[base & 127] + n1 + n2 + table[base & 63] + state[6]) >>> 0;
    const n5 = rol32(state[3], 30) ^ rol32(state[3], 19) ^ rol32(state[3], 10);
    const n6 = (state[3] & state[5]) | ((state[3] | state[5]) & state[2]);
    const old = state[7];
    state.unshift(state.pop());
    state[7] = (n5 + n6 + n4) >>> 0;
    state[0] = (old + n4) >>> 0;
  }
  const output = new Uint8Array(32);
  for (let index = 0; index < 8; index++) writeU32BE(output, index * 4, state[index] + initial[index]);
  const folded = xorBytes(output.subarray(0, 16), output.subarray(16));
  return concatBytes(folded, le32(sumMd5(folded) | 0x20));
}

class CarrierV5 {
  constructor(key, ts) {
    const word = ts & 3;
    this.box = playbackSbox.subarray(word * 256, (word + 1) * 256);
    this.con = [[2, 0, 3, 1], [1, 3, 2, 0], [3, 2, 1, 0], [2, 3, 1, 0]][word];
    this.order = [
      [0, 9, 14, 15, 4, 13, 2, 7, 8, 1, 6, 3, 12, 5, 10, 11],
      [0, 9, 14, 11, 4, 13, 2, 3, 8, 1, 6, 15, 12, 5, 10, 7],
      [0, 9, 14, 3, 4, 13, 2, 15, 8, 1, 6, 11, 12, 5, 10, 7],
      [0, 9, 14, 15, 4, 13, 2, 3, 8, 1, 6, 11, 12, 5, 10, 7],
    ][word];
    const initial = [0xbbb5de72, 0xd4638d5b, 0x92a5f73b, 0x89f8a1c9][word];
    const initialBytes = new Uint8Array(16);
    for (let index = 0; index < 4; index++) writeU32LE(initialBytes, index * 4, initial);
    const expanded = concatBytes(xorBytes(initialBytes, key), new Uint8Array(32));
    let rounds = 8;
    for (let index = 4; index < 12; index++) {
      const at = 4 * (index - 1);
      let a = expanded[at], b = expanded[at + 1], c = expanded[at + 2], d = expanded[at + 3];
      if ((index & 3) === 0) {
        const temp = ((initial >>> (rounds & 24)) ^ this.box[b]) & 255;
        b = this.box[c];
        c = this.box[d];
        d = this.box[a];
        a = temp;
      }
      rounds += 2;
      expanded[at + 4] = a ^ expanded[at - 12];
      expanded[at + 5] = b ^ expanded[at - 11];
      expanded[at + 6] = c ^ expanded[at - 10];
      expanded[at + 7] = d ^ expanded[at - 9];
    }
    this.keys = [];
    for (let index = 0; index < 12; index++) this.keys.push(expanded.subarray(index * 4, index * 4 + 4));
  }

  block(value) {
    let rows = [];
    for (let index = 0; index < 4; index++) rows.push(Array.from(value.subarray(index * 4, index * 4 + 4)));
    const add = (offset) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rows[i][j] ^= this.keys[offset + i][this.con[j]];
    };
    add(0);
    for (let round = 1; round <= 2; round++) {
      const before = [];
      for (let i = 0; i < 4; i++) before.push(rows[i].map((value) => this.box[value]));
      const flat = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) flat.push(before[this.con[i]][j]);
      rows = [];
      for (let i = 0; i < 4; i++) {
        const row = [];
        for (let j = 0; j < 4; j++) row.push(flat[this.order[i * 4 + j]]);
        rows.push(row);
      }
      if (round === 1) {
        rows = rows.map((row) => this.con.map((at) => row[at]));
        const xt = (x) => ((x << 1) ^ ((x & 128) ? 0x1b : 0)) & 255;
        for (let i = 0; i < 4; i++) {
          const t = rows[0][i] ^ rows[1][i] ^ rows[2][i] ^ rows[3][i];
          const u = rows[0][i];
          rows[0][i] ^= t ^ xt(rows[0][i] ^ rows[1][i]);
          rows[1][i] ^= t ^ xt(rows[1][i] ^ rows[2][i]);
          rows[2][i] ^= t ^ xt(rows[2][i] ^ rows[3][i]);
          rows[3][i] ^= t ^ xt(rows[3][i] ^ u);
        }
      }
      add(round * 4);
    }
    const output = new Uint8Array(16);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) output[i * 4 + j] = rows[i][j] ^ this.keys[4 + i][j];
    }
    return output;
  }

  encrypt(source, iv) {
    if (source.length < 248) throw new Error("红果播放签名载荷过短");
    const wire = [6, 5, 3, 4, 2, 7, 1, 0];
    const compact = [1, 7, 3, 6, 2, 0, 4, 5];
    const plaintext = new Uint8Array(32);
    for (let i = 0; i < 31; i++) {
      for (let j = 0; j < 8; j++) {
        plaintext[i] |= ((source[i * 8 + j] >>> wire[j]) & 1) << compact[j];
      }
    }
    plaintext[31] = 1;
    const first = this.block(xorBytes(plaintext.subarray(0, 16), iv));
    const key = concatBytes(first, this.block(xorBytes(plaintext.subarray(16, 32), first)));
    const output = new Uint8Array(source);
    for (let i = 0; i < 31; i++) {
      for (let j = 0; j < 8; j++) {
        const at = i * 8 + j;
        output[at] = (output[at] & ~(1 << wire[j])) | (((key[i] >>> compact[j]) & 1) << wire[j]);
      }
    }
    return concatBytes(key.subarray(31), output);
  }
}

function xmxor(data, key) {
  const encoded = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const at = (i * 4) & 28;
    const d0 = key[at];
    const d1 = key[at + 1];
    let value = ~((((data[i] << 4) | (data[i] >>> 4)) & 255) + d0) ^ d1;
    value = (((value & 255) << 3) | ((value & 255) >>> 5)) & 255;
    encoded[data.length - i - 1] = ~(((value + d1) & 255) ^ d0) & 255;
  }
  const last = encoded[encoded.length - 1] ^ encoded[encoded.length - 2];
  const first = encoded[0];
  encoded[0] = (~last + first) & 255;
  encoded[1] = ((encoded[0] ^ encoded[encoded.length - 1] ^ 254) + encoded[1]) & 255;
  encoded[2] =
    (encoded[2] + ((last - first) ^ (((encoded[1] << 3) | (encoded[1] >>> 5)) & 255) ^ 2)) & 255;
  for (let i = 0; i < encoded.length - 4; i++) {
    const temp = (((encoded[i + 2] << 3) | (encoded[i + 2] >>> 5)) & 255) ^ encoded[i + 1] ^ (i + 3);
    encoded[i + 3] = (~temp + encoded[i + 3]) & 255;
  }
  encoded[encoded.length - 1] ^= encoded[encoded.length - 2];
  let sum = 0;
  for (let i = 1; i < encoded.length; i++) sum += encoded[i];
  encoded[0] = ((encoded[0] ^ encoded[1]) + sum) & 255;
  return encoded;
}

function buildMedusa(queryHash, f13, ts, who, field21) {
  const flags = new Uint8Array(8);
  const brand = who.device_brand || "HONOR";
  const envLaunch = randomRange(100, 120);
  const envPid = randomRange(10001, 12000);
  const device = proto([
    [1, 1, "sint"], [2, 2, "sint"], [3, "8662"], [4, who.device_id],
    [5, deviceToken], [6, "!noperm!"], [7, -888888, "sint"], [8, -888888, "sint"], [9, 3, "sint"],
    [10, -888888, "sint"], [11, "!notset!"], [12, "Asia/Shanghai,8"], [13, "zh_CN"], [14, 4, "sint"],
    [16, 0, "float"], [17, 0, "float"], [18, 0, "float"], [19, 0, "float"], [20, 0, "float"], [21, 0, "float"],
    [22, who.os_version], [23, 41, "sint"], [24, 36, "sint"], [25, processStarted, "sint"],
    [26, processStarted, "sint"], [27, processStarted, "sint"], [28, Date.now(), "sint"],
    [29, -1, "sint"], [30, who.device_type], [31, brand], [32, who.device_type], [33, who.device_type],
    [34, brand], [35, brand], [36, brand], [38, 31, "sint"],
  ]);
  const env = proto([
    [1, envLaunch, "sint"], [2, 247235599, "sint"], [3, 247235596, "sint"], [5, 7, "sint"],
    [6, "v04.10.03.04-bugfix"], [7, envPid, "sint"], [8, who.channel], [12, device, "message"],
    [13, proto([[1, ts, "sint"], [2, -2, "sint"], [4, 200, "sint"]]), "message"],
    [14, who.version_name],
  ]);
  const message = proto([
    [1, playbackMagic], [2, 5, "sint"], [3, random32(), "sint"], [4, "8662"], [5, who.device_id],
    [6, "646637794"], [7, who.version_name], [8, "v04.10.03-ml-android"], [9, 0x040a0300, "sint"],
    [10, flags], [12, ts, "sint"], [13, f13], [14, queryHash.subarray(0, 6)],
    [15, proto([[1, 305, "sint"], [2, 4, "sint"], [3, 694367, "sint"], [5, 1621072674, "sint"]])],
    [16, deviceToken], [17, ts, "sint"], [20, "none"], [21, field21, "sint"], [23, env],
    [24, '{"cmr":16777216,"cmr2":16777216,"un_h":11,"vpn":0,"kd":0,"dyn":"","do":1,"tk":true}'],
  ]);
  const nonce = random32();
  const high = (nonce >>> 16) & 255;
  const hash = sm3(concatBytes(playbackSignKey, le32(nonce), playbackSignKey));
  const seed = le32(~((((high << 11) | (nonce >>> 24)) ^ (high >>> 5)) ^ high));
  const combined = concatBytes(flags, xmxor(message, hash));
  const transformed = new Uint8Array(combined.length);
  for (let index = 0; index < combined.length; index++) transformed[index] = combined[combined.length - 1 - index];
  for (let index = 0; index < transformed.length; index++) transformed[index] ^= seed[(~index) & 3];
  const check =
    (0x18000001 | ((queryHash[0] & 63) << 14) | ((f13[0] & 63) << 8)) >>> 0;
  const packed = concatBytes(
    new Uint8Array([0xca]),
    le32(random32()),
    le32(check),
    transformed,
    new Uint8Array([(nonce >>> 16) & 255, (nonce >>> 24) & 255])
  );
  const encrypted = new CarrierV5(md5Bytes(playbackSignKey.subarray(0, 16)), ts).encrypt(
    packed,
    md5Bytes(playbackSignKey.subarray(16))
  );
  const prefix = concatBytes(le32(5), playbackMagic);
  const timeBytes = le32(ts);
  for (let index = 0; index < prefix.length; index++) prefix[index] ^= timeBytes[index & 3];
  return host.base64Encode(
    concatBytes(prefix, new Uint8Array([nonce & 255, (nonce >>> 8) & 255, 0, 1]), encrypted)
  );
}

function buildHelios(ts) {
  const nonce = le32(random32());
  const digest = md5Bytes(concatBytes(nonce, host.utf8Encode("8662")));
  const ascii = host.utf8Encode(host.hexEncode(digest));
  const words = [];
  for (let index = 0; index < 4; index++) words.push(readBigU64LE(ascii, index * 8));
  const table = [words[0]];
  let b0 = words.shift();
  let b8 = words.shift();
  for (let index = 0; index < 34; index++) {
    let value = BigInt.asUintN(64, ror64(b8, 8) + b0) ^ BigInt(index);
    words.push(value);
    value = BigInt.asUintN(64, value ^ ror64(b0, 61));
    table.push(value);
    b0 = value;
    b8 = words.shift();
  }
  const text = host.utf8Encode(ts + "-646637794-8662");
  const padding = 16 - (text.length % 16);
  const data = new Uint8Array(text.length + padding);
  data.set(text, 0);
  for (let index = text.length; index < data.length; index++) data[index] = padding;
  const output = new Uint8Array(data.length);
  for (let at = 0; at < data.length; at += 16) {
    let a = readBigU64LE(data, at);
    let b = readBigU64LE(data, at + 8);
    for (let index = 0; index < 34; index++) {
      b = BigInt.asUintN(64, table[index] ^ (a + ror64(b, 8)));
      a = BigInt.asUintN(64, b ^ ror64(a, 61));
    }
    writeBigU64LE(output, at, a);
    writeBigU64LE(output, at + 8, b);
  }
  return host.base64Encode(concatBytes(nonce, output));
}

function encodeComponent(value) {
  return encodeURIComponent(String(value)).replace(/[!'()]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
}

function signPlaybackV5(base, values, body, now) {
  const ts = Math.floor(now / 1000);
  const bodyHash = md5Bytes(body);
  const keys = Object.keys(values);
  for (let offset = 0; offset < 1024; offset++) {
    const ticket = String(now + offset);
    const pairs = [];
    for (const key of keys) pairs.push(encodeComponent(key) + "=" + encodeComponent(values[key]));
    pairs.push("_rticket=" + encodeComponent(ticket));
    const query = pairs.join("&");
    const queryHash = sm3(host.utf8Encode(query));
    if (branchOf(queryHash, bodyHash, ts) !== 12) continue;
    const f13 = hashF13(queryHash, bodyHash, ts);
    return {
      url: base + "?" + query,
      headers: {
        "x-khronos": String(ts),
        "x-helios": buildHelios(ts),
        "x-medusa": buildMedusa(queryHash, f13, ts, values, 369),
        "x-ss-stub": host.hexEncode(bodyHash).toUpperCase(),
        "x-ss-req-ticket": ticket,
      },
    };
  }
  throw new Error("红果播放签名生成失败");
}

// ---------- 通用工具 ----------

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

function uuidv4() {
  const raw = randomBytes(16);
  raw[6] = (raw[6] & 15) | 64;
  raw[8] = (raw[8] & 63) | 128;
  const text = host.hexEncode(raw);
  return text.slice(0, 8) + "-" + text.slice(8, 12) + "-" + text.slice(12, 16) + "-" + text.slice(16, 20) + "-" + text.slice(20);
}

// ---------- 匿名播放设备注册 ----------

function loadMediaDevice() {
  let state = null;
  try {
    const raw = host.loadState("device");
    state = typeof raw === "string" ? parseJson(raw) : raw;
  } catch (_) {}
  if (
    asObject(state) &&
    /^\d{10,32}$/.test(state.deviceId || "") &&
    /^\d{10,32}$/.test(state.installId || "") &&
    /^[a-f0-9-]{36}$/i.test(state.cdid || "")
  ) {
    return state;
  }
  return null;
}

function registerMediaDevice() {
  const now = Date.now();
  const cdid = uuidv4();
  const header = {};
  for (const key of Object.keys(deviceProfile)) header[key] = deviceProfile[key];
  header.cdid = cdid;
  header.openudid = host.hexEncode(randomBytes(8));
  header.clientudid = uuidv4();
  header.req_id = uuidv4();
  header.device_platform = "android";
  header.apk_first_install_time = now;
  const compressed = bytesOf(host.gzip(host.utf8Encode(JSON.stringify({ magic_tag: "ss_app_log", header, _gen_time: now }))));
  const random = randomBytes(32);
  const derived = bytesOf(host.sha512(concatBytes(bytesOf(host.sha512(random)), host.hexDecode(kdfSaltHex))));
  const key = derived.subarray(0, 16);
  const iv = derived.subarray(16, 32);
  const plaintext = concatBytes(bytesOf(host.sha512(compressed)), compressed);
  const padLength = 16 - (plaintext.length % 16);
  const pad = new Uint8Array(padLength);
  for (let index = 0; index < padLength; index++) pad[index] = padLength;
  const encrypted = bytesOf(host.aesCbcEncrypt(key, iv, concatBytes(plaintext, pad)));
  const data = concatBytes(host.hexDecode("746305100000"), random, encrypted);
  const headers = {
    "User-Agent": "com.phoenix.read/72232 (Linux; U; Android 16; zh_CN; 25053RT47C; Build/BP2A.250605.031.A3)",
    Accept: "application/json",
    "Content-Type": "application/octet-stream;tt-data=a",
    "log-encode-type": "gzip",
    "x-ss-dp": "8662",
    "x-vc-bdturing-sdk-version": "4.0.3.cn",
    lc: "101",
    "sdk-version": "2",
    "passport-sdk-version": "5051452",
    "x-neptune": "-8|50:51:59:30:40:47:49:39",
    "x-ss-req-ticket": String(now),
    "x-ss-stub": host.hexEncode(md5Bytes(data)).toUpperCase(),
  };
  const response = host.fetch({
    url: registerUrl,
    method: "POST",
    headers,
    body: data,
    timeoutMs: 20000,
    limit: pageLimit,
  });
  const text = typeof response.body === "string" ? response.body : host.utf8Decode(response.body);
  if (!text.trim()) throw new Error("红果设备注册未返回数据");
  const result = parseJson(text);
  const deviceId = firstText(result, ["device_id_str", "device_id"]);
  const installId = firstText(result, ["install_id_str", "install_id"]);
  if (!/^\d{10,32}$/.test(deviceId) || !/^\d{10,32}$/.test(installId)) {
    throw new Error("红果设备注册响应无效");
  }
  const state = { deviceId, installId, cdid };
  try {
    host.saveState("device", JSON.stringify(state));
  } catch (_) {}
  return state;
}

function mediaDevice() {
  return loadMediaDevice() || registerMediaDevice();
}

function v5Values(device) {
  const values = {};
  for (const key of Object.keys(v5QueryBase)) values[key] = v5QueryBase[key];
  values.iid = device.installId;
  values.cdid = device.cdid;
  values.device_id = device.deviceId;
  values.dragon_device_type = "phone";
  values.pv_player = "74332";
  values.compliance_status = "0";
  values.need_personal_recommend = "1";
  values.player_so_load = "1";
  values.is_android_pad_screen = "0";
  return values;
}

function v5Post(path, payload, device) {
  const body = bytesOf(host.gzip(host.utf8Encode(JSON.stringify(payload))));
  const signed = signPlaybackV5(appBase + path, v5Values(device), body, Date.now());
  const headers = {
    "User-Agent": playbackUserAgent,
    Accept: "application/json; charset=utf-8",
    "Content-Type": "application/json; charset=utf-8",
    "Content-Encoding": "gzip",
  };
  for (const key of Object.keys(signed.headers)) headers[key] = signed.headers[key];
  const response = host.fetch({
    url: signed.url,
    method: "POST",
    headers,
    body,
    timeoutMs: 25000,
    limit: pageLimit,
  });
  const text = typeof response.body === "string" ? response.body : host.utf8Decode(response.body);
  if (!text.trim()) throw new Error("红果 App 接口未返回数据");
  const result = parseJson(text);
  const code = firstText(result, ["code", "Code"]) || firstText(asObject(result.BaseResp), ["StatusCode"]);
  if (code && code !== "0") throw new Error("红果 App 接口返回错误：" + code.slice(0, 20));
  return result;
}

// ---------- 网页接口 ----------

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

function dramaFromRank(row, category) {
  const map = asObject(row);
  if (!map) return null;
  const id = firstText(map, ["seriesId", "series_id", "id"]);
  if (!/^\d{1,32}$/.test(id)) return null;
  const tags = [];
  if (Array.isArray(map.tags)) {
    map.tags.forEach((tag) => {
      const text = String(tag || "").trim();
      if (text && tags.indexOf(text) < 0) tags.push(text);
    });
  }
  const intro = firstText(map, ["description", "series_intro", "intro"]);
  const count = firstText(map, ["episodeCount", "episode_cnt"]);
  const scoreMatch = firstText(map, ["scoreText"]).match(/\d+(?:\.\d+)?/);
  return {
    id: "hongguo:" + id,
    title: firstText(map, ["title", "series_name", "name"]) || id,
    cover: firstText(map, ["cover", "series_cover"]),
    desc: intro,
    intro,
    categoryName: category,
    remark: count ? "共" + count + "集" : "",
    totalEpisode: count,
    tags,
    score: scoreMatch ? scoreMatch[0] : "",
    heat: firstText(map, ["heatText", "primaryMetricText"]),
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
  return genres.some((genre) => genre.id === category) || rankBoards.some((board) => board.id === category);
}

function categories() {
  const result = [];
  for (const board of rankBoards) result.push({ id: board.id, name: board.name });
  for (const genre of genres) result.push({ id: genre.id, name: genre.name });
  return result;
}

function webCatalog(page, genre, category) {
  const path = "/category/" + genre.route + (page > 1 ? "?page=" + page : "");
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

function webRank(page, board) {
  const path = "/rank/hot-" + board.slug + (page > 1 ? "?page=" + page : "");
  const loader = routerLoader(webGet(path));
  const data = routerPage(loader, ["rank_hot-" + board.slug + "/page"]);
  const content = asObject(data && data.content);
  if (!content || content.isSuccess === false) throw new Error("红果排行榜数据不可用");
  const items = [];
  const seen = {};
  for (const row of asList(content.rankList)) {
    const drama = dramaFromRank(row, board.name);
    if (drama && !seen[drama.id]) {
      seen[drama.id] = true;
      items.push(drama);
    }
  }
  const pagination = asObject(content.pagination);
  const totalPages = parseInt(firstText(pagination, ["totalPages"]), 10) || page;
  return { items, hasMore: page < totalPages };
}

function catalogPage(page, category) {
  const board = rankBoards.find((item) => item.id === category);
  if (board) return webRank(page, board);
  const genre = genres.find((item) => item.id === category) || genres[0];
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

// ---------- 分集与详情 ----------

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
  const device = mediaDevice();
  const result = v5Post(
    v5PreloadPath,
    { biz_param: preloadBizParam, dr_scene: "preload", series_id: seriesId },
    device
  );
  const data = asObject(result.data);
  const entry = asObject(data && data[seriesId]);
  const detail = asObject(entry && entry.video_data);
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
  let appError = null;
  try {
    return appDetail(seriesId);
  } catch (error) {
    appError = error;
  }
  try {
    return webDetail(seriesId);
  } catch (webError) {
    throw appError || webError;
  }
}

// ---------- 播放地址 ----------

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
  if (tag === "app_v2" || tag === "web_v2") return deriveSpadeKey(raw);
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

function deriveSpadeKey(raw) {
  let length = raw.length - (raw[0] ^ raw[1] ^ raw[2]) + 47;
  length = Math.min(length, raw.length - 1);
  if (length < 33) throw new Error("红果媒体密钥长度无效");
  const work = new Uint8Array(raw.subarray(1, 1 + length));
  let a = 85;
  let b = 246;
  for (let index = 0; index < length; index++) {
    const old = work[index];
    const previous = index & 1 ? a : b;
    if (index & 1) a = old;
    else b = old;
    let pop = 0;
    let number = index;
    while (number) {
      pop += number & 1;
      number >>= 1;
    }
    work[index] = (-21 - pop + (previous ^ old)) & 255;
  }
  const hex = host.utf8Decode(work.subarray(1, 33));
  if (!/^[0-9a-fA-F]{32}$/.test(hex)) throw new Error("红果媒体密钥格式无效");
  return host.hexDecode(hex);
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
  const device = mediaDevice();
  const result = v5Post(
    v5PlayerPath,
    {
      biz_param: playerBizParam,
      mixed_video_id_map: { "1004": [videoId] },
      dr_scene: "player",
    },
    device
  );
  const data = asObject(result.data);
  let entry = asObject(data && data[videoId]);
  if (!entry && data) {
    for (const key of Object.keys(data)) {
      const candidate = asObject(data[key]);
      if (candidate && candidate.video_model) {
        entry = candidate;
        break;
      }
    }
  }
  let model = entry && entry.video_model;
  if (typeof model === "string") model = parseJson(model);
  model = asObject(model);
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

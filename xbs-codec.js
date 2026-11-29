// XBS 编解码 —— 纯 JS（浏览器 / Node 通用）
// 与 tools/scripts/decode_xbs.py 逐字节等价：
//   payload = UTF-8 JSON + 零填充到 4 字节边界 + uint32le(jsonLength)
//   用 BTEA/XXTEA 加密，delta=0x9E3779B9，rounds=6+52/n，key = "香色闺阁金涛" 的 16 个 UTF-8 字节

// 必须与 tools/scripts/decode_xbs.py 的 KEY 常量逐字节一致。
// 注意：**不能**写成 TextEncoder('香色闺阁金涛') —— 那是 18 字节，
// 且实际字节与 Python 侧常量并不相同（Python 用的是这 16 个固定字节）。
// 这里的字节序列是从已验证可用的 decode_xbs.py 直接抄过来的。
const XBS_KEY = new Uint8Array([
  0xE5, 0x87, 0xBC, 0xE8, 0xA4, 0x86, 0xE6, 0xBB,
  0xBF, 0xE9, 0x87, 0x91, 0xE6, 0xBA, 0xA1, 0xE5,
]);
const DELTA = 0x9E3779B9;

function bytesToUint32s(data) {
  const out = new Uint32Array(data.length >> 2);
  for (let i = 0; i < data.length; i++) {
    out[i >> 2] |= data[i] << ((i & 3) << 3);
  }
  return out;
}

function uint32sToBytes(words, length) {
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = (words[i >> 2] >>> ((i & 3) << 3)) & 0xff;
  }
  return out;
}

function mx(y, z, p, e, sum, key) {
  return (
    (((z >>> 5) ^ (y << 2)) + ((y >>> 3) ^ (z << 4))) ^
    ((sum ^ y) + (key[(p & 3) ^ e] ^ z))
  ) >>> 0;
}

function bteaEncrypt(v, key, rounds = 0) {
  const n = v.length;
  if (rounds === 0) rounds = 6 + ((52 / n) | 0);
  let sum = 0;
  let z = v[n - 1];
  for (let r = 0; r < rounds; r++) {
    sum = (sum + DELTA) >>> 0;
    const e = (sum >>> 2) & 3;
    for (let p = 0; p < n - 1; p++) {
      const y = v[p + 1];
      v[p] = (v[p] + mx(y, z, p, e, sum, key)) >>> 0;
      z = v[p];
    }
    const y = v[0];
    v[n - 1] = (v[n - 1] + mx(y, z, n - 1, e, sum, key)) >>> 0;
    z = v[n - 1];
  }
}

function bteaDecrypt(v, key, rounds = 0) {
  const n = v.length;
  if (rounds === 0) rounds = 6 + ((52 / n) | 0);
  let sum = (rounds * DELTA) >>> 0;
  let y = v[0];
  for (let r = 0; r < rounds; r++) {
    const e = (sum >>> 2) & 3;
    for (let p = n - 1; p > 0; p--) {
      const z = v[p - 1];
      v[p] = (v[p] - mx(y, z, p, e, sum, key)) >>> 0;
      y = v[p];
    }
    const z = v[n - 1];
    v[0] = (v[0] - mx(y, z, 0, e, sum, key)) >>> 0;
    y = v[0];
    sum = (sum - DELTA) >>> 0;
  }
}

/** 结构化 JSON 对象 → .xbs 字节 */
export function jsonToXbs(obj) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(obj));
  const pad = (4 - (jsonBytes.length % 4)) % 4;
  const total = jsonBytes.length + pad + 4;
  const buf = new Uint8Array(total);
  buf.set(jsonBytes, 0);
  // 末尾 4 字节 = 原始 json 长度（小端）
  const len = jsonBytes.length;
  buf[total - 4] = len & 0xff;
  buf[total - 3] = (len >>> 8) & 0xff;
  buf[total - 2] = (len >>> 16) & 0xff;
  buf[total - 1] = (len >>> 24) & 0xff;

  const words = bytesToUint32s(buf);
  const key = bytesToUint32s(XBS_KEY);
  bteaEncrypt(words, key, 0);
  return uint32sToBytes(words, total);
}

/** .xbs 字节 → 结构化 JSON 对象 */
export function xbsToJson(bytes) {
  if (bytes.length < 8 || bytes.length % 4 !== 0) {
    throw new Error('invalid xbs length');
  }
  const words = bytesToUint32s(bytes);
  const key = bytesToUint32s(XBS_KEY);
  bteaDecrypt(words, key, 0);
  const out = uint32sToBytes(words, bytes.length);
  const payloadLen = bytes.length - 4;
  const m = out[payloadLen] | (out[payloadLen + 1] << 8) |
            (out[payloadLen + 2] << 16) | (out[payloadLen + 3] << 24);
  if (m < payloadLen - 3 || m > payloadLen) {
    throw new Error('decode error: m=' + m + ', payload_len=' + payloadLen);
  }
  return JSON.parse(new TextDecoder().decode(out.slice(0, m)));
}
"use strict";
const SECRET = "j9T$SZjt7NXXYrnQ81RSw$#fIaiI0@LAZlVlQ3En$NjWZQXKpy8QXU31VV8q";
const BASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

// FNV-1a hash, turning key + salt into 32-bit seed
function seedFrom(str, bytes) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// mulberry32 pseudo-random number generator, returns bytes from 0 to 255
function prng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 24) & 255;
  };
}

// Deterministically scramble Base64 alphabet with key
const ALPHABET = (() => {
  const arr = BASE.split("");
  const rnd = prng(seedFrom(SECRET + "#alphabet", []));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = ((rnd() << 8) | rnd()) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.join("");
})();
const REV = {};
for (let i = 0; i < ALPHABET.length; i++) REV[ALPHABET[i]] = i;

function b64enc(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n =
      (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += ALPHABET[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += ALPHABET[n & 63];
  }
  return out;
}

function encrypt(plaintext) {
  const rotl = (x, r) => ((x << r) | (x >>> (8 - r))) & 255;

  const data = Array.from(new TextEncoder().encode(plaintext));
  const salt = [
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
  ];
  const rnd = prng(seedFrom(SECRET, salt));

  let prev = rnd(); // initial vector
  let sum = 0;
  const out = [...salt];
  for (const p of data) {
    const k = rnd();
    const r = (k % 7) + 1;
    const c = (rotl(p ^ k, r) + prev) & 255; // XOR → Rotation → Chain Addition
    out.push(c);
    prev = c;
    sum = (sum + p) & 255;
  }
  out.push(sum ^ rnd()); // Check byte
  return b64enc(out);
}

/* Decrypt */

function b64dec(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i += 4) {
    const chunk = str.slice(i, i + 4);
    let n = 0;
    for (let j = 0; j < 4; j++) {
      let v = 0;
      if (j < chunk.length) {
        v = REV[chunk[j]];
        if (v === undefined) throw new Error("bad char");
      }
      n = (n << 6) | v;
    }
    bytes.push((n >> 16) & 255);
    if (chunk.length > 2) bytes.push((n >> 8) & 255);
    if (chunk.length > 3) bytes.push(n & 255);
  }
  return bytes;
}

// Returns null on failure (tampered/malformed)
function decrypt(cipher) {
  const rotr = (x, r) => ((x >>> r) | (x << (8 - r))) & 255;
  try {
    const bytes = b64dec(cipher);
    if (bytes.length < 3) return null;
    const rnd = prng(seedFrom(SECRET, bytes.slice(0, 2)));

    let prev = rnd();
    let sum = 0;
    const plain = [];
    for (const c of bytes.slice(2, -1)) {
      const k = rnd();
      const r = (k % 7) + 1;
      const t = (c - prev + 256) & 255;
      const p = rotr(t, r) ^ k;
      plain.push(p);
      prev = c;
      sum = (sum + p) & 255;
    }
    if ((sum ^ rnd()) !== bytes[bytes.length - 1]) return null;
    return new TextDecoder("utf-8", { fatal: true }).decode(
      new Uint8Array(plain),
    );
  } catch (e) {
    return null;
  }
}

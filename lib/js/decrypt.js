"use strict";
(() => {
  const SECRET = "j9T$SZjt7NXXYrnQ81RSw$#fIaiI0@LAZlVlQ3En$NjWZQXKpy8QXU31VV8q";
  const BASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const MARK = "/pages/Email/#@!";

  function prng(str, bytes) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    let a = (h >>> 0) | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 24) & 255;
    };
  }
  const REV = (() => {
    const arr = BASE.split("");
    const rnd = prng(SECRET + "#alphabet", []);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = ((rnd() << 8) | rnd()) % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    const map = {};
    arr.forEach((ch, i) => (map[ch] = i));
    return map;
  })();
  function decrypt(cipher) {
    try {
      const bytes = [];
      for (let i = 0; i < cipher.length; i += 4) {
        const chunk = cipher.slice(i, i + 4);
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
      if (bytes.length < 3) return null;
      const rnd = prng(SECRET, bytes.slice(0, 2));
      let prev = rnd();
      let sum = 0;
      const plain = [];
      for (const c of bytes.slice(2, -1)) {
        const k = rnd();
        const r = (k % 7) + 1;
        const t = (c - prev + 256) & 255;
        const p = (((t >>> r) | (t << (8 - r))) & 255) ^ k;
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

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("a[href]").forEach((tag) => {
      try {
        const href = tag.getAttribute("href");
        const idx = href.indexOf(MARK);
        if (idx > -1) {
          const result = decrypt(href.slice(idx + MARK.length));
          if (result) tag.href = result;
        }
      } catch (e) {}
    });
  });
})();

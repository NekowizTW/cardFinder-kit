// Fandom icon URL, same scheme as V1 (../cardFinder/src/components/WikiImage/utils.js) on the
// current CDN host. static.wikia.nocookie.net answers with Access-Control-Allow-Origin: * (checked
// 2026-12-24), so the page could also read these images into a canvas; the demo only displays them
// next to the screenshot crop.

// Compact MD5 (RFC 1321) of a UTF-8 string, hex output.
export function md5(str) {
  const bytes = new TextEncoder().encode(str);
  const n = bytes.length;
  const words = new Uint32Array((((n + 8) >> 6) + 1) * 16);
  for (let i = 0; i < n; i++) words[i >> 2] |= bytes[i] << ((i % 4) * 8);
  words[n >> 2] |= 0x80 << ((n % 4) * 8);
  words[words.length - 2] = n * 8;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = Array.from(
    { length: 64 },
    (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0,
  );
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  for (let o = 0; o < words.length; o += 16) {
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f;
      let g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      const t = d;
      d = c;
      c = b;
      const x = (a + f + K[i] + words[o + g]) >>> 0;
      const s = S[(i >> 4) * 4 + (i % 4)];
      b = (b + ((x << s) | (x >>> (32 - s)))) >>> 0;
      a = t;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }
  const byteHex = (v, i) => ((v >>> (8 * i)) & 255).toString(16).padStart(2, '0');
  const wordHex = (v) => [0, 1, 2, 3].map((i) => byteHex(v, i)).join('');
  return [a0, b0, c0, d0].map(wordHex).join('');
}

export function wikiIconUrl(filename) {
  const f = filename ? filename[0].toUpperCase() + filename.slice(1) : '';
  const h = md5(f);
  const base = 'https://static.wikia.nocookie.net/nekowiz/images';
  return `${base}/${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(f)}/revision/latest?path-prefix=zh`;
}

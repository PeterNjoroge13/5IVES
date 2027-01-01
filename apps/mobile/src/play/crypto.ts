/** The few parts of node:crypto that the server code uses, for the play version only. Nothing here guards anything real. */
const K = new Uint32Array(64);
const START = new Uint32Array(8);
for (let n = 2, found = 0; found < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  if (!prime) continue;
  const bits = (x: number) => ((x - Math.floor(x)) * 2 ** 32) >>> 0;
  if (found < 8) START[found] = bits(Math.sqrt(n));
  K[found++] = bits(Math.cbrt(n));
}

const sha256 = (input: Uint8Array): Uint8Array => {
  const size = Math.ceil((input.length + 9) / 64) * 64;
  const all = new Uint8Array(size);
  all.set(input);
  all[input.length] = 0x80;
  const view = new DataView(all.buffer);
  view.setUint32(size - 4, input.length * 8);
  const h = START.slice();
  const w = new Uint32Array(64);
  const turn = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = view.getUint32(at + i * 4);
      else {
        const [x, y] = [w[i - 15] as number, w[i - 2] as number];
        w[i] = (w[i - 16] as number) + (turn(x, 7) ^ turn(x, 18) ^ (x >>> 3)) + (w[i - 7] as number) + (turn(y, 17) ^ turn(y, 19) ^ (y >>> 10));
      }
    }
    let [a, b, c, d, e, f, g, last] = [...h] as [number, number, number, number, number, number, number, number];
    for (let i = 0; i < 64; i++) {
      const one = (last + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + (K[i] as number) + (w[i] as number)) | 0;
      const two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [last, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
    }
    [a, b, c, d, e, f, g, last].forEach((x, i) => (h[i] = (h[i] as number) + x));
  }
  const out = new Uint8Array(32);
  h.forEach((x, i) => new DataView(out.buffer).setUint32(i * 4, x));
  return out;
};

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (s: string) => new TextEncoder().encode(s);
const join = (a: Uint8Array, b: Uint8Array) => {
  const all = new Uint8Array(a.length + b.length);
  all.set(a);
  all.set(b, a.length);
  return all;
};
const hasher = (finish: (text: Uint8Array) => Uint8Array) => {
  let text = '';
  const self = {
    update(more: string) {
      text += more;
      return self;
    },
    digest: (_: 'hex') => hex(finish(bytes(text))),
  };
  return self;
};

export const createHash = (_: 'sha256') => hasher(sha256);
export const createHmac = (_: 'sha256', key: string) => {
  const block = new Uint8Array(64);
  const k = bytes(key);
  block.set(k.length > 64 ? sha256(k) : k);
  return hasher((text) => sha256(join(block.map((b) => b ^ 0x5c), sha256(join(block.map((b) => b ^ 0x36), text)))));
};
export const randomBytes = (n: number) => {
  const b = crypto.getRandomValues(new Uint8Array(n));
  // Node's version can be written out as hex.
  return Object.assign(b, { toString: () => hex(b) });
};
export const randomUUID = () => hex(crypto.getRandomValues(new Uint8Array(16))).replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
export const randomInt = (a: number, b?: number) => {
  const [low, high] = b === undefined ? [0, a] : [a, b];
  return low + Math.floor(((crypto.getRandomValues(new Uint32Array(1))[0] as number) / 2 ** 32) * (high - low));
};

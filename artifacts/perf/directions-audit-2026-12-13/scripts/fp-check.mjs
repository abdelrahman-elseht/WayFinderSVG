// Copies the fingerprint hash primitives from packages/routing/src/index.ts to test collisions (audit only).
const hashBits = new Uint32Array(new Float64Array(1).buffer);
const hashNumber = new Float64Array(hashBits.buffer);
function hashNum(hash, value) {
  hashNumber[0] = value;
  hash = Math.imul(hash ^ 1, 16777619);
  hash = Math.imul(hash ^ hashBits[0], 16777619);
  return Math.imul(hash ^ hashBits[1], 16777619) >>> 0;
}
const fp = (vals) => { let h = 2166136261; for (const v of vals) h = hashNum(h, v); return h.toString(16); };
console.log('10 vs -10 node c x:', fp([10, 10]), fp([10, -10]));
console.log('hashBits for 10:', hashBits[0].toString(16), hashBits[1].toString(16));
hashNumber[0] = -10; console.log('hashBits for -10:', hashBits[0].toString(16), hashBits[1].toString(16));

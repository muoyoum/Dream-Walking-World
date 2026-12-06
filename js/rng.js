// 确定性随机：整个世界由种子生成，每次打开完全一致
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash2(x, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const rrange = (r, a, b) => a + (b - a) * r();
export const rpick = (r, arr) => arr[Math.floor(r() * arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// 环形世界包裹：所有坐标在 [-B, B) 内循环
export const WORLD_B = 960;
export function wrap(v) {
  const B = WORLD_B, s = 2 * B;
  return ((v + B) % s + s) % s - B;
}
// 环形世界中两点的最短差（用于距离/网格邻接）
export function wrapDelta(a, b) {
  let d = a - b;
  if (d > WORLD_B) d -= 2 * WORLD_B;
  else if (d < -WORLD_B) d += 2 * WORLD_B;
  return d;
}
export function wrapDist2(ax, az, bx, bz) {
  const dx = wrapDelta(ax, bx), dz = wrapDelta(az, bz);
  return dx * dx + dz * dz;
}

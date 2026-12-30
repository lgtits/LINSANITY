// 金額四捨五入到小數第 2 位（避免 JS IEEE-754 浮點誤差，並將 -0 歸零）
export function roundMoney(n) {
  const v = Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100
  return Object.is(v, -0) ? 0 : v
}

// 安全非負數值解析（空字串 / null / undefined / NaN 一律回傳 fallback）
export function toNonNegNum(v, fallback = 0) {
  if (v === '' || v === null || v === undefined) return fallback
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(0, n) : fallback
}

// 安全正整數解析（用於份數、人數等）
export function toPosInt(v, fallback = 1) {
  const n = Number(v)
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : fallback
}

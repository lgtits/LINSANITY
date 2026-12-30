import { roundMoney } from './money'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00')
  return `${dateStr.replace(/-/g, '/')} (${WEEKDAYS[d.getDay()]})`
}

/**
 * @param {object} opts
 * @param {string} opts.parentName
 * @param {string} opts.date        - YYYY-MM-DD
 * @param {{ name: string, total: number, orders: { restaurantName: string, items: { menuItemName: string, qty: number }[] }[] }[]} opts.kids
 * @param {{ amount: number, note: string, studentName?: string }[]} [opts.extraDeducts]
 * @param {number} opts.balance
 * @param {{ amount: number, note: string }[]} [opts.topups]
 * @param {{ amount: number, note: string }[]} [opts.refunds]
 * @param {{ date: string, kids?: any[], extraDeducts?: { amount: number, note: string, studentName?: string }[], topups?: { amount: number, note: string }[], refunds?: { amount: number, note: string }[] }[]} [opts.previousDays]
 */
export function buildExpenseMessage({
  parentName,
  date,
  kids,
  extraDeducts = [],
  balance,
  topups = [],
  refunds = [],
  previousDays = [],
  isToday = true
}) {
  const dayLabel = isToday ? '今日' : formatDate(date)
  const lines = [`您好，${parentName} 家長：`, formatDate(date)]

  if (!kids.length) {
    if (!extraDeducts.length && !previousDays.length) {
      lines.push(`${dayLabel}無用餐記錄`)
    }
  } else {
    let familyTotal = 0
    for (const kid of kids) {
      const kidTotal = roundMoney(kid.total)
      familyTotal = roundMoney(familyTotal + kidTotal)
      lines.push(`${kid.name} ${dayLabel}餐費 $${kidTotal}`)
      for (const order of kid.orders) {
        const items = order.items
          .map(i => i.qty > 1 ? `${i.menuItemName}×${i.qty}` : i.menuItemName)
          .join('、')
        lines.push(`  • ${order.restaurantName}：${items}`)
      }
    }
    if (kids.length > 1) lines.push(`當日共 $${familyTotal}`)
  }

  for (const d of extraDeducts) {
    const note = d.note ? `（${d.note}）` : ''
    const who = d.studentName ? `${d.studentName} ` : ''
    const prefix = isToday ? `${who}今日扣款` : `${who}${dayLabel} 扣款`
    lines.push(`${prefix} -$${roundMoney(Math.abs(d.amount))}${note}`)
  }

  for (const t of topups) {
    const note = t.note ? `（${t.note}）` : ''
    lines.push(`${dayLabel}儲值 +$${roundMoney(t.amount)}${note}`)
  }

  for (const r of refunds) {
    const note = r.note ? `（${r.note}）` : ''
    lines.push(`${dayLabel}退費 -$${roundMoney(Math.abs(r.amount))}${note}`)
  }

  for (const prev of previousDays) {
    const prevLabel = formatDate(prev.date)
    if (prev.kids?.length) {
      let prevTotal = 0
      for (const kid of prev.kids) {
        const kidTotal = roundMoney(kid.total)
        prevTotal = roundMoney(prevTotal + kidTotal)
        lines.push(`${kid.name} ${prevLabel} 餐費 $${kidTotal}`)
        for (const order of kid.orders) {
          const items = order.items
            .map(i => i.qty > 1 ? `${i.menuItemName}×${i.qty}` : i.menuItemName)
            .join('、')
          lines.push(`  • ${order.restaurantName}：${items}`)
        }
      }
      if (prev.kids.length > 1) lines.push(`${prevLabel} 共 $${prevTotal}`)
    }
    for (const d of prev.extraDeducts || []) {
      const note = d.note ? `（${d.note}）` : ''
      const who = d.studentName ? `${d.studentName} ` : ''
      lines.push(`${who}${prevLabel} 扣款 -$${roundMoney(Math.abs(d.amount))}${note}`)
    }
    for (const t of prev.topups || []) {
      const note = t.note ? `（${t.note}）` : ''
      lines.push(`${prevLabel} 儲值 +$${roundMoney(t.amount)}${note}`)
    }
    for (const r of prev.refunds || []) {
      const note = r.note ? `（${r.note}）` : ''
      lines.push(`${prevLabel} 退費 -$${roundMoney(Math.abs(r.amount))}${note}`)
    }
  }

  const balanceLabel = isToday ? '目前帳戶餘額' : `截至 ${formatDate(date)} 帳戶餘額`
  lines.push(`${balanceLabel} $${roundMoney(balance)}。`)
  return lines.join('\n')
}

/**
 * 組裝傳送給店家的 LINE 訂餐訊息（依品項彙總順序，不含學生個資）
 * @param {object} opts
 * @param {string} opts.date - YYYY-MM-DD
 * @param {{ name: string, qty: number, count: number, amount: number }[]} opts.itemSummary
 * @param {number} opts.portions
 * @param {number} opts.total
 * @param {boolean} [opts.isToday=true]
 */
export function buildRestaurantOrderMessage({ date, itemSummary, portions, total, isToday = true }) {
  const dateText = formatDate(date)
  const header = isToday
    ? `您好，我們是普拉斯補習班，以下是今日（${dateText}）訂餐內容：`
    : `您好，我們是普拉斯補習班，以下是 ${dateText} 訂餐內容：`

  const lines = [header]
  for (const item of itemSummary) {
    const itemLabel = item.qty > 1 ? `${item.name}（×${item.qty}）` : item.name
    lines.push(`・${itemLabel} × ${item.count} 份`)
  }
  lines.push(`共 ${portions} 份，總金額 $${roundMoney(total)}`)
  lines.push('再麻煩您了，謝謝！')
  return lines.join('\n')
}

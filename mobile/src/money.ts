export function units(input: string, kind: 'fixed' | 'percentage' = 'fixed') {
  const value = input.trim()
  if (!/^(?:\d{1,14}|\d{1,3}(?:,\d{3}){1,4})(?:\.\d{1,2})?$/.test(value))
    throw Error('Enter a positive amount with up to two decimal places.')
  const [whole, fraction = ''] = value.replaceAll(',', '').split('.')
  const result = Number(whole + fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(result) || result < 1 || (kind === 'percentage' && result > 10000))
    throw Error(kind === 'percentage' ? 'Enter 0.01 to 100 percent.' : 'Check the amount.')
  return result
}
export function decimal(n: number) {
  if (!Number.isSafeInteger(n)) throw Error('Invalid amount.')
  const digits = String(Math.abs(n)).padStart(3, '0')
  return (n < 0 ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2)
}
export function naira(n?: number) {
  if (n === undefined || !Number.isSafeInteger(n)) return 'Unavailable'
  const [whole, cents] = decimal(Math.abs(n)).split('.')
  return (n < 0 ? '-₦' : '₦') + whole.replace(/\B(?=(\d{3})+$)/g, ',') + '.' + cents
}
export function instruction(input: string, method: 'fixed' | 'percentage') {
  const value = units(input, method)
  return method === 'fixed' ? value : Number(decimal(value))
}
export function lagosDay(now: Date) {
  return new Date(now.getTime() + 3600000).toISOString().slice(0, 10)
}
export function payday(day: number, now = new Date()) {
  if (!Number.isInteger(day) || day < 1 || day > 31) throw Error('Choose a day from 1 to 31.')
  const today = lagosDay(now)
  const [year, month] = today.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const date = today.slice(0, 8) + String(Math.min(last, day)).padStart(2, '0')
  return { date, overdue: date < today }
}
export function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const date = new Date(s + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(s)
}
export function activityDate(raw: string) {
  if (!validDate(raw) && !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)) return
  const date = new Date(raw)
  if (!Number.isFinite(date.getTime()) || !validDate(raw.slice(0, 10))) return
  const day = lagosDay(date)
  const [year, month, number] = day.split('-')
  const name = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ][Number(month) - 1]
  return { group: name + ' ' + year, label: name.slice(0, 3) + ' ' + Number(number) + ', ' + year }
}

export function groupMoney(value: string) {
  if (!/^\d*(?:\.\d*)?$/.test(value)) return value
  const [whole, part] = value.split('.')
  return whole.replace(/\B(?=(\d{3})+$)/g, ',') + (part === undefined ? '' : '.' + part)
}
export function editMoney(previous: string, next: string) {
  if (
    !next.includes(',') &&
    next.length > previous.replaceAll(',', '').length &&
    next.startsWith(previous.replaceAll(',', ''))
  )
    return { value: next, caret: groupMoney(next).length }
  let start = 0
  while (start < next.length && previous[start] === next[start]) start++
  let end = next.length,
    oldEnd = previous.length
  while (end > start && oldEnd > start && next[end - 1] === previous[oldEnd - 1]) {
    end--
    oldEnd--
  }
  if (previous.slice(start, oldEnd) === ',' && end === start && start > 0) {
    next = next.slice(0, start - 1) + next.slice(start)
    end--
  }
  const inserted = next.slice(start, end)
  if (inserted.includes(',') && !/^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(next))
    return { value: next, caret: end }
  const value = next.replaceAll(',', '')
  const formatted = groupMoney(value)
  let count = next.slice(0, end).replaceAll(',', '').length,
    caret = 0
  while (count && caret < formatted.length) if (formatted[caret++] !== ',') count--
  return { value, caret }
}

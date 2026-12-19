import { Failure, int, object, rows, str } from './api'

export function cashFlow(data: unknown) {
  const { currency } = object(data)
  if (currency !== undefined && currency !== 'NGN') throw new Failure('format')
  const points = rows(data, 'buckets').map((row) => {
    const label =
      str(row.label).trim() || str(row.month).trim() || str(row.date).trim() || str(row.day).trim()
    const wallets = int(row.wallets)
    const beneficiaries = int(row.beneficiaries)
    if (
      !label ||
      (row.currency !== undefined && row.currency !== 'NGN') ||
      wallets === undefined ||
      beneficiaries === undefined
    )
      throw new Failure('format')
    return { label, wallets, beneficiaries }
  })
  const peak = points.reduce(
    (max, p) => Math.max(max, Math.abs(p.wallets), Math.abs(p.beneficiaries)),
    0,
  )
  return { points, peak }
}

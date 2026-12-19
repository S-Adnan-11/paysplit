import { cashFlow } from '../src/cashFlow'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))

test('cash flow preserves signed kobo and gives both series one scale', () => {
  const points = [
    { label: 'Jun', wallets: 405, beneficiaries: -608 },
    { label: 'Jul', wallets: 102, beneficiaries: 234 },
  ]
  expect(cashFlow({ buckets: points })).toEqual({ points, peak: 608 })
  expect(cashFlow([])).toEqual({ points: [], peak: 0 })
  expect(cashFlow([{ month: 'Aug', wallets: 0, beneficiaries: 0 }]).points[0].label).toBe('Aug')
  expect(cashFlow([{ date: '2026-12-18', wallets: 100, beneficiaries: 0 }]).points[0].label).toBe(
    '2026-12-18',
  )
  expect(cashFlow([{ day: 'Dec 18', wallets: 0, beneficiaries: -50 }]).points[0].label).toBe(
    'Dec 18',
  )
})
test('incomplete periods and unsupported currencies cannot appear as zero balances', () => {
  const base = { label: 'May', wallets: 0, beneficiaries: 0 }
  for (const value of [
    null,
    {},
    { currency: 'USD', buckets: [base] },
    [{ ...base, wallets: 0.2 }],
    [{ ...base, beneficiaries: null }],
    [{ ...base, label: ' ' }],
    [{ ...base, currency: 'EUR' }],
  ]) {
    expect(() => cashFlow(value)).toThrow()
  }
})

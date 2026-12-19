import { bankLookup } from '../src/lookup'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
beforeEach(() => {
  jest.useFakeTimers()
})
afterEach(() => {
  jest.useRealTimers()
})
const digits = '0'.repeat(10)
test('a late reply for a previous bank is ignored even if abort is unsupported', async () => {
  const report = jest.fn(),
    lookup = bankLookup(report)
  let finish!: (x: unknown) => void
  lookup.check(
    'a',
    digits,
    true,
    () =>
      new Promise((r) => {
        finish = r
      }),
  )
  await jest.advanceTimersByTimeAsync(350)
  lookup.check('b', digits, true, async () => ({
    bankCode: 'b',
    bankName: 'Example Bank',
    accountNumber: digits,
    accountName: 'Second',
  }))
  await jest.advanceTimersByTimeAsync(350)
  finish({ bankCode: 'a', accountNumber: digits, accountName: 'First' })
  await jest.advanceTimersByTimeAsync(1)
  expect(report).toHaveBeenLastCalledWith({ name: 'Second', bankName: 'Example Bank' })
  lookup.check('b', '', true, jest.fn())
  expect(report).toHaveBeenLastCalledWith({})
})
test('offline and disposed inputs never dispatch', async () => {
  const lookup = bankLookup(jest.fn()),
    send = jest.fn()
  lookup.check('a', digits, false, send)
  await jest.advanceTimersByTimeAsync(700)
  lookup.check('a', digits, true, send)
  lookup.cancel()
  await jest.advanceTimersByTimeAsync(700)
  expect(send).not.toHaveBeenCalled()
})

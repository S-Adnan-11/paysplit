import { fitsSalary } from '../src/ruleModel'
import { paymentGuard, reconcile, Marker } from '../src/guard'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
test('mixed instructions exclude the previous allocation when editing', () => {
  const rent = { method: 'fixed', value: 30000000, status: 'active', id: 'rent' }
  const percent = { method: 'percentage', value: 50, status: 'active' }
  expect(fitsSalary(60000000, [rent], percent)).toBe(true)
  expect(fitsSalary(60000000, [rent], { ...percent, value: 50.01 })).toBe(false)
  expect(fitsSalary(60000000, [rent], { ...percent, value: 100 }, 'rent')).toBe(true)
  expect(fitsSalary(60000000, [rent], { ...percent, status: 'paused', value: 100 })).toBe(true)
  expect(fitsSalary(Number.MAX_SAFE_INTEGER, [], { ...percent, value: 100 })).toBe(true)
})
test('a processing result stays locked until the matching detail settles', async () => {
  let marker: Marker | null = null
  const port = {
    ready: () => true,
    read: async () => marker,
    write: async (next: Marker | null) => {
      marker = next
    },
  }
  const send = jest.fn(async () => ({ id: 'r', status: 'processing' }))
  await paymentGuard(port)('run', send)
  const stored = await port.read()
  if (!stored) throw Error('missing marker')
  await expect(paymentGuard(port)('run', send)).rejects.toMatchObject({ kind: 'pending' })
  expect(send).toHaveBeenCalledTimes(1)
  expect(reconcile(stored, { id: 'other', status: 'success' })).toBe(false)
  expect(
    reconcile(stored, { id: 'r', status: 'success', transactions: [{ status: 'processing' }] }),
  ).toBe(false)
  expect(reconcile(stored, { id: 'r', status: 'unexpected' })).toBe(false)
  expect(reconcile(stored, { id: 'r', status: 'success' })).toBe(true)
})

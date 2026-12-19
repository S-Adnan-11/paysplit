import { fitsSalary, reviewableRules } from '../src/ruleModel'
import { priorRunsSettled, paymentGuard, reconcile, Marker } from '../src/guard'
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
test('a previous partial split requires settled child transfers or matching detail', async () => {
  const partial = { id: 'p1', status: 'partial' }
  const detail = jest.fn(async () => ({ ...partial, transactions: [{ status: 'failed' }] }))
  await expect(
    priorRunsSettled([{ ...partial, transactions: [{ status: 'pending' }] }], detail),
  ).resolves.toBe(false)
  expect(detail).not.toHaveBeenCalled()
  await expect(priorRunsSettled([partial], detail)).resolves.toBe(true)
  expect(detail).toHaveBeenCalledWith('p1')
  await expect(
    priorRunsSettled([partial], async () => ({ id: 'p2', status: 'success' })),
  ).resolves.toBe(false)
  await expect(
    priorRunsSettled([{ status: 'success', transactions: [{ status: 'processing' }] }], detail),
  ).resolves.toBe(false)
  await expect(priorRunsSettled([{ status: 'processing' }], detail)).resolves.toBe(false)
  await expect(
    priorRunsSettled([{ status: 'skipped' }, { status: 'reversed' }], detail),
  ).resolves.toBe(true)
})
test('review requires identifiable instructions with valid priorities and amounts', () => {
  const fixed = {
    id: 'r1',
    name: 'Rent',
    priority: 1,
    status: 'active',
    method: 'fixed',
    value: 123,
  }
  const percentage = { ...fixed, id: 'r2', method: 'percentage', value: 12.5, priority: 100 }
  expect(reviewableRules([fixed, percentage])).toBe(true)
  expect(reviewableRules([fixed, fixed])).toBe(false)
  for (const patch of [
    { id: '' },
    { priority: 0 },
    { priority: 101 },
    { value: 0 },
    { value: -9 },
    { value: 2.2 },
    { name: ' ' },
    { method: 'unknown' },
  ]) {
    expect(reviewableRules([{ ...fixed, ...patch }])).toBe(false)
  }
  for (const value of [0, 0.001, 100.01, Infinity])
    expect(reviewableRules([{ ...percentage, value }])).toBe(false)
})

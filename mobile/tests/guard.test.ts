import { paymentGuard, Marker } from '../src/guard'
import { Failure } from '../src/api'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
function setup() {
  let saved: Marker | null = null
  let online = true
  const port = {
    read: async () => saved,
    write: async (m: Marker | null) => {
      saved = m
    },
    ready: () => online,
  }
  return {
    port,
    setOnline: (next: boolean) => {
      online = next
    },
  }
}
test('offline tap cannot be replayed by reconnect', async () => {
  const { port, setOnline } = setup()
  const send = jest.fn()
  setOnline(false)
  await expect(paymentGuard(port)('move', send)).rejects.toMatchObject({ kind: 'offline' })
  setOnline(true)
  expect(send).not.toHaveBeenCalled()
})
test('a lost acknowledgement blocks double taps and survives restart', async () => {
  const { port } = setup(),
    submit = paymentGuard(port)
  const send = jest.fn(async () => {
    throw new Failure('timeout')
  })
  const results = await Promise.allSettled([submit('run', send), submit('run', send)])
  expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected'])
  await expect(paymentGuard(port)('run', send)).rejects.toMatchObject({ kind: 'pending' })
  expect(send).toHaveBeenCalledTimes(1)
})
test('storage failure blocks dispatch and a definitive rejection clears the marker', async () => {
  const { port } = setup()
  const send = jest.fn(async () => {
    throw new Failure('http', 422)
  })
  await expect(
    paymentGuard({
      ...port,
      write: async () => {
        throw new Failure('storage')
      },
    })('run', send),
  ).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
  await expect(paymentGuard(port)('run', send)).rejects.toMatchObject({ status: 422 })
  expect(await port.read()).toBeNull()
})
test.each([
  { status: 'partial' },
  { status: 'partial', transactions: [] },
  { status: 'success', transactions: {} },
  { status: 'partial', transactions: [{ status: 'pending' }] },
])('an incomplete run stays blocked after restart for %j', async (result) => {
  const { port } = setup()
  const send = jest.fn(async () => ({ ...result, id: 'run1' }))
  await paymentGuard(port)('run', send)
  expect(await port.read()).toMatchObject({ reference: 'run1' })
  await expect(paymentGuard(port)('run', send)).rejects.toMatchObject({ kind: 'pending' })
  expect(send).toHaveBeenCalledTimes(1)
})

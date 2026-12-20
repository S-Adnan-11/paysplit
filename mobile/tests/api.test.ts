import { fetch } from 'expo/fetch'
import { readModel, walletColors, Failure, request, retryRead, retryDelay, rows } from '../src/api'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
const mock = jest.mocked(fetch)
function reply(status: number, body: string) {
  mock.mockResolvedValueOnce({
    ok: status < 400,
    status,
    text: async () => body,
    headers: { get: () => (status === 429 ? '8' : null) },
  } as unknown as Awaited<ReturnType<typeof fetch>>)
}
test.each([400, 401, 403, 409, 422, 429, 500, 503])(
  'sanitizes HTTP %i and bounds read retries',
  async (status) => {
    reply(status, '{"message":"sensitive detail"}')
    const error = await request('/health').catch((e) => e)
    if (!(error instanceof Failure)) throw Error('Expected failure')
    expect(error.message).not.toContain('sensitive detail')
    expect(error.status).toBe(status)
    expect(retryRead(0, error)).toBe(status >= 500 || status === 429)
    expect(retryRead(2, error)).toBe(false)
    if (status === 429) expect(retryDelay(0, error)).toBeGreaterThanOrEqual(8000)
  },
)
test('rejects malformed results and blocks redirects', async () => {
  reply(200, '<html>')
  await expect(request('/auth/me')).rejects.toMatchObject({ kind: 'format' })
  expect(mock).toHaveBeenCalledWith(
    expect.stringMatching(/^https:.*\/api\/v1\/auth\/me$/),
    expect.objectContaining({ redirect: 'error', credentials: 'omit' }),
  )
  expect(() => rows({})).toThrow()
  await expect(request('//example.org')).rejects.toMatchObject({ kind: 'stale' })
})
test('stale work never starts', async () => {
  const c = new AbortController()
  c.abort()
  await expect(request('/health', { signal: c.signal })).rejects.toMatchObject({ kind: 'stale' })
  expect(mock).not.toHaveBeenCalled()
})
test('aborts a slow read', async () => {
  mock.mockImplementationOnce(
    (_url, init) =>
      new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(Error()))),
  )
  await expect(request('/health', { timeout: 5 })).rejects.toMatchObject({ kind: 'timeout' })
})
test.each([
  [409, 'SALARY_ACCOUNT_IDENTITY_NOT_NEEDED', 'already active'],
  [422, 'INVALID_PHONE', 'phone number'],
  [422, 'INVALID_CATEGORY', 'category'],
  [404, 'SPLIT_RUN_NOT_FOUND', 'split run'],
])('maps documented HTTP %i error code %s', async (status, code, snippet) => {
  reply(status, JSON.stringify({ code }))
  const error = await request('/health').catch((e) => e)
  expect(error).toBeInstanceOf(Failure)
  expect((error as Failure).code).toBe(code)
  expect((error as Failure).message).toContain(snippet)
})

test('decodes wallet keys and distinguishes empty from invalid lists', () => {
  expect(
    walletColors([{ key: 'green', hex: '#22A447' }, { key: 'blue' }, { key: 'green' }]),
  ).toEqual(['green', 'blue'])
  expect(walletColors({ colors: ['pink', { value: 'red' }] })).toEqual(['pink', 'red'])
  expect(walletColors([])).toEqual([])
  expect(walletColors([{ key: 'constructor' }])).toBeUndefined()
  expect(walletColors({})).toBeUndefined()
})
test('reads the current identity step and saved income', () => {
  expect(
    readModel('/kyc/status', {
      kycStatus: 'pending',
      currentStep: 'identity',
      steps: { profile: { countryCode: 'NG' }, identity: { attemptsRemaining: 2 } },
    }),
  ).toMatchObject({ status: 'pending', countryCode: 'NG', attemptsRemaining: 2 })
  expect(readModel('/setup/income', { income: { monthlyAmount: 50000 } })).toEqual({
    monthlyAmount: 50000,
  })
  expect(readModel('/setup/income', { income: null })).toEqual({})
})

test('setup progress follows the onboarding envelope', () => {
  const onboarding = { progress: { percent: 40 }, setupChecklist: { salaryDateSet: true } }
  expect(readModel('/setup/progress', { onboarding })).toEqual(onboarding)
})

test('notification preferences preserve false and separate channels', () => {
  const preferences = { email: { salaryReceived: true }, sms: { salaryReceived: false } }
  expect(readModel('/users/me/notification-preferences', { preferences, topics: {} })).toEqual(
    preferences,
  )
})

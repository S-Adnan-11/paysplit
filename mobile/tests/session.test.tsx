import { renderHook, waitFor, act } from '@testing-library/react-native'
import { SessionProvider, useSession, credentials, load, save } from '../src/session'
import { request, Failure } from '../src/api'
import * as secure from 'expo-secure-store'
import { AppState } from 'react-native'

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), request: jest.fn() }))
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}))
let mockOnline = true
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: (cb: (s: unknown) => void) => {
    cb({ isConnected: mockOnline })
    return jest.fn()
  },
}))
const access = jest.mocked(request)
const stored = jest.mocked(secure.getItemAsync)
const session = () => ({ id: 'first', token: 'fixture', expires: Date.now() + 60000 })
beforeEach(() => {
  mockOnline = true
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' })
  stored.mockResolvedValue(null)
  access.mockResolvedValue({})
})
test('a remembered session can open offline and clears personal state on logout', async () => {
  mockOnline = false
  stored.mockResolvedValue(JSON.stringify(session()))
  const hook = await renderHook(useSession, { wrapper: SessionProvider })
  await waitFor(() => expect(hook.result.current.ready).toBe(true))
  expect(hook.result.current.id).toBe('first')
  expect(access).not.toHaveBeenCalled()
  await act(async () => hook.result.current.leave(true))
  expect(hook.result.current.id).toBeUndefined()
  for (const key of ['current.v1', 'draft.v1.first', 'screen.first', 'summary.first'])
    expect(secure.deleteItemAsync).toHaveBeenCalledWith(key)
  expect(hook.result.current.notice).toContain('Could not confirm')
})
test('expired local sessions do not expose stored data', async () => {
  stored.mockResolvedValue(JSON.stringify({ ...session(), expires: 1 }))
  const hook = await renderHook(useSession, { wrapper: SessionProvider })
  await waitFor(() => expect(hook.result.current.ready).toBe(true))
  expect(hook.result.current.id).toBeUndefined()
  expect(access).not.toHaveBeenCalled()
})
test('a response from the previous account is discarded even if transport ignores abort', async () => {
  stored.mockResolvedValue(JSON.stringify(session()))
  const hook = await renderHook(useSession, { wrapper: SessionProvider })
  await waitFor(() => expect(hook.result.current.id).toBe('first'))
  let resolve!: (v: unknown) => void
  access.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r
      }),
  )
  const pending = hook.result.current.call('/wallets')
  await act(async () => hook.result.current.leave())
  await act(async () =>
    hook.result.current.enter({ token: 'fixture', user: { id: 'second' } }, false),
  )
  resolve([])
  await expect(pending).rejects.toMatchObject({ kind: 'stale' })
  expect(hook.result.current.id).toBe('second')
  expect(secure.setItemAsync).not.toHaveBeenCalled()
})
test('confirmed access rejection signs out once', async () => {
  stored.mockResolvedValue(JSON.stringify(session()))
  access.mockRejectedValueOnce(new Failure('http', 401))
  const hook = await renderHook(useSession, { wrapper: SessionProvider })
  await waitFor(() => expect(hook.result.current.notice).toContain('expired'))
  expect(secure.deleteItemAsync).toHaveBeenCalledTimes(4)
})
test('secure storage failures are explicit and sanitized', async () => {
  stored.mockRejectedValueOnce(Error('device'))
  jest.mocked(secure.setItemAsync).mockRejectedValueOnce(Error('device'))
  await expect(load('screen.first')).rejects.toMatchObject({ kind: 'storage' })
  await expect(save('screen.first', 1)).rejects.toMatchObject({ kind: 'storage' })
})
test('conflicting user and token identities cannot share local state', () => {
  const payload = Buffer.from(JSON.stringify({ sub: 'other' })).toString('base64')
  expect(() => credentials({ token: 'a.' + payload + '.b', user: { id: 'first' } }, true)).toThrow()
})
test('logout deletion waits for a delayed write to the same secure key', async () => {
  let finish!: () => void
  jest.mocked(secure.setItemAsync).mockImplementationOnce(
    () =>
      new Promise<void>((r) => {
        finish = r
      }),
  )
  const slow = save('screen.first', 1)
  const clearing = save('screen.first', null)
  expect(secure.deleteItemAsync).not.toHaveBeenCalled()
  finish()
  await Promise.all([slow, clearing])
  expect(secure.deleteItemAsync).toHaveBeenCalledWith('screen.first')
})

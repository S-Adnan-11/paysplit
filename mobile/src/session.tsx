import NetInfo from '@react-native-community/netinfo'
import {
  QueryClient,
  QueryClientProvider,
  focusManager,
  onlineManager,
  useQuery,
} from '@tanstack/react-query'
import * as secure from 'expo-secure-store'
import { jwtDecode } from 'jwt-decode'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from 'react'
import { AppState } from 'react-native'
import { z } from 'zod'
import {
  Failure,
  Options,
  Path,
  readModel,
  request,
  retryDelay,
  retryRead,
  str,
  object,
  unwrap,
} from './api'
import { Marker, paymentGuard } from './guard'

const stored = z.object({
  id: z.string().regex(/^[\w-]{1,96}$/),
  token: z.string().min(1),
  expires: z.number().positive(),
})
type Session = z.infer<typeof stored> & { remember: boolean }
const sessionKey = 'current.v1'
// Serialize each key so a slow write cannot undo logout or replace a newer draft.
const writes = new Map<string, Promise<void>>()
export async function save(key: string, value: unknown) {
  const previous = writes.get(key)
  const current = previous
    ? previous.catch(() => {}).then(() => persist(key, value))
    : persist(key, value)
  writes.set(key, current)
  try {
    await current
  } finally {
    if (writes.get(key) === current) writes.delete(key)
  }
}
async function persist(key: string, value: unknown) {
  try {
    if (value === null) return await secure.deleteItemAsync(key)
    const json = JSON.stringify(value)
    if (json.length > 1900) throw new Failure('storage')
    await secure.setItemAsync(key, json)
  } catch {
    throw new Failure('storage')
  }
}
export async function load(key: string): Promise<unknown> {
  try {
    await writes.get(key)
    const value = await secure.getItemAsync(key)
    return value ? JSON.parse(value) : null
  } catch {
    throw new Failure('storage')
  }
}
export function credentials(raw: unknown, remember: boolean, previous?: string): Session {
  const data = object(unwrap(raw))
  const token = str(data.accessToken) || str(data.token)
  let claims: { sub?: string; exp?: number } = {}
  try {
    claims = jwtDecode(token)
  } catch {}
  const supplied = str(object(data.user).id),
    subject = str(claims.sub)
  if (supplied && subject && supplied !== subject) throw new Failure('format')
  const id = supplied || subject || previous
  const expires =
    typeof claims.exp === 'number' ? claims.exp * 1000 : Date.parse(str(data.expiresAt))
  if (!token || !id || !/^[\w-]{1,96}$/.test(id) || (previous && previous !== id))
    throw new Failure('format')
  if (expires <= Date.now()) throw new Failure('http', 401)
  return {
    id,
    token,
    remember: remember && Number.isFinite(expires),
    expires: Number.isFinite(expires) ? expires : Infinity,
  }
}
type Client = {
  id?: string
  ready: boolean
  online: boolean
  active: boolean
  notice: string
  welcome: boolean
  enter: (data: unknown, remember: boolean, welcome?: boolean) => Promise<void>
  dismiss: () => void
  leave: (remote?: boolean) => Promise<void>
  call: (path: Path, options?: Omit<Options, 'token'>) => Promise<unknown>
  pay: (action: Marker['action'], send: () => Promise<unknown>) => Promise<unknown>
  refresh: () => void
}
const Context = createContext<Client | null>(null)
export const useSession = () => useContext(Context)!
export function SessionProvider({ children }: { children: ReactNode }) {
  const [cache] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: retryRead, retryDelay, staleTime: 20000 },
          mutations: { retry: false, networkMode: 'always' },
        },
      }),
  )
  const [ready, setReady] = useState(false),
    [online, setOnline] = useState(false),
    [active, setActive] = useState(true)
  const [session, setSession] = useState<Session>(),
    [notice, setNotice] = useState(''),
    [welcome, setWelcome] = useState(false)
  const current = useRef<Session | undefined>(undefined),
    generation = useRef(new AbortController())
  const available = useRef(false)
  const leave = useCallback(
    async (remote = false) => {
      const previous = current.current
      if (!previous) return
      current.current = undefined
      generation.current.abort()
      generation.current = new AbortController()
      setSession(undefined)
      setWelcome(false)
      cache.clear()
      setNotice(remote ? 'Signing out…' : 'Session expired. Sign in again.')
      const cleanup = Promise.all(
        [sessionKey, 'summary.', 'draft.v1.', 'screen.'].map((k) =>
          save(k === sessionKey ? k : k + previous.id, null),
        ),
      ).catch(() => false)
      let revoked = false
      if (remote && available.current) {
        try {
          await request('/auth/logout', { method: 'POST', token: previous.token, timeout: 6000 })
          revoked = true
        } catch {}
      }
      const cleared = await cleanup
      if (current.current) return
      if (!cleared)
        setNotice('Could not clear secure storage. Clear app data before sharing this phone.')
      else if (remote)
        setNotice(
          revoked ? 'Signed out.' : 'Signed out here. Could not confirm sign-out on other devices.',
        )
    },
    [cache],
  )
  const entering = useRef(false)
  const enter = useCallback(
    async (raw: unknown, remember: boolean, show = false) => {
      const user = credentials(raw, remember, current.current?.id)
      if (current.current) user.remember = current.current.remember && Number.isFinite(user.expires)
      const before = generation.current
      if (entering.current) throw new Failure('stale')
      entering.current = true
      try {
        await save(sessionKey, user.remember ? user : null)
      } finally {
        entering.current = false
      }
      if (before.signal.aborted) throw new Failure('stale')
      generation.current.abort()
      generation.current = new AbortController()
      cache.clear()
      current.current = user
      setSession(user)
      setWelcome(show)
      setNotice('')
    },
    [cache],
  )
  const call = useCallback<Client['call']>(
    async (path, options = {}) => {
      const user = current.current
      if (!user || user !== session) throw new Failure('stale')
      if (user.expires <= Date.now()) {
        void leave()
        throw new Failure('stale')
      }
      if (!available.current) throw new Failure('offline')
      const controller = new AbortController(),
        signal = generation.current.signal
      const abort = () => controller.abort()
      if (options.signal?.aborted) throw new Failure('stale')
      signal.addEventListener('abort', abort)
      options.signal?.addEventListener('abort', abort)
      try {
        const result = await request(path, {
          ...options,
          token: user.token,
          signal: controller.signal,
        })
        if (signal.aborted || current.current !== user) throw new Failure('stale')
        return unwrap(result)
      } catch (e) {
        if (
          !signal.aborted &&
          e instanceof Failure &&
          e.status === 401 &&
          path !== '/auth/password/change'
        )
          void leave()
        throw e
      } finally {
        signal.removeEventListener('abort', abort)
        options.signal?.removeEventListener('abort', abort)
      }
    },
    [session, leave],
  )
  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const raw = await load(sessionKey)
        if (raw && live) {
          const saved = stored.parse(raw)
          if (saved.expires > Date.now()) {
            current.current = { ...saved, remember: true }
            setSession(current.current)
          } else {
            current.current = { ...saved, remember: true }
            await leave()
          }
        }
      } catch {
        await save(sessionKey, null).catch(() => {})
        setNotice('Sign in again to restore your session.')
      } finally {
        if (live) setReady(true)
      }
    })()
    const unsubscribe = NetInfo.addEventListener((state) => {
      const connected = state.isConnected === true && state.isInternetReachable !== false
      available.current = connected && AppState.currentState === 'active'
      onlineManager.setOnline(connected)
      setOnline(connected)
    })
    const listener = AppState.addEventListener('change', (state) => {
      const visible = state === 'active'
      available.current = visible && onlineManager.isOnline()
      if (visible && current.current && current.current.expires <= Date.now()) void leave()
      focusManager.setFocused(visible)
      setActive(visible)
    })
    return () => {
      live = false
      unsubscribe()
      listener.remove()
      cache.clear()
    }
  }, [leave, cache])
  useEffect(() => {
    if (!session || !active) return
    const timer = setInterval(() => {
      if (session.expires <= Date.now()) void leave()
    }, 10000)
    if (online)
      void cache
        .fetchQuery({
          queryKey: [session.id, '/auth/me'],
          queryFn: ({ signal }) => call('/auth/me', { signal }),
          staleTime: 0,
          retry: false,
        })
        .catch(() => {})
    return () => clearInterval(timer)
  }, [call, leave, session, online, active, cache])
  const guards = useRef(new WeakMap<Session, Client['pay']>())
  const pay = useCallback<Client['pay']>(
    async (action, send) => {
      if (!session || current.current !== session) throw new Failure('stale')
      let guard = guards.current.get(session)
      if (!guard) {
        const key = 'unresolved.' + session.id
        guard = paymentGuard({
          read: async () => (await load(key)) as Marker | null,
          write: (m) => save(key, m),
          ready: () =>
            current.current === session && session.expires > Date.now() && available.current,
        })
        guards.current.set(session, guard)
      }
      return guard(action, send)
    },
    [session],
  )
  const refresh = useCallback(() => {
    void cache.invalidateQueries()
  }, [cache])
  return (
    <QueryClientProvider client={cache}>
      <Context.Provider
        value={{
          id: session?.id,
          ready,
          active,
          online,
          notice,
          welcome,
          dismiss: () => setWelcome(false),
          enter,
          leave,
          call,
          pay,
          refresh,
        }}
      >
        {children}
      </Context.Provider>
    </QueryClientProvider>
  )
}
export function useRead(path: Path, enabled = true) {
  const { call, id, active, online } = useSession()
  return useQuery({
    queryKey: [id, path],
    queryFn: async ({ signal }) => readModel(path, await call(path, { signal })),
    enabled: enabled && !!id && active && online,
  })
}

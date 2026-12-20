import { fetch as nativeFetch } from 'expo/fetch'
import { z } from 'zod'

const root = 'https://paysplit-be-dev-14573850302.europe-west1.run.app/api/v1'
export type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
export type Path = `/${string}`
export type Data = Record<string, unknown>
export const record = z.record(z.string(), z.unknown())
export const object = (x: unknown): Data => record.safeParse(x).data ?? {}
export const str = (x: unknown) => (typeof x === 'string' ? x : '')
export const int = (x: unknown) =>
  typeof x === 'number' && Number.isSafeInteger(x) ? x : undefined
export function rows(x: unknown, key = 'items'): Data[] {
  const arr = Array.isArray(x) ? x : (object(x)[key] ?? object(x).items ?? object(x).data)
  if (!Array.isArray(arr) || !arr.every((v) => record.safeParse(v).success))
    throw new Failure('format')
  return arr
}
const hints: Record<string, string> = {
  ACCOUNT_SETUP_INCOMPLETE: 'Check your email to finish setting up your account.',
  NAME_MISMATCH: 'The names do not match. Check your registered details before trying again.',
  DOB_MISMATCH: 'Date of birth did not match. Contact support.',
  IDENTITY_NOT_FOUND: 'Check the selected identity type and number.',
  ID_ALREADY_USED: 'This identity is already linked. Contact support.',
  ATTEMPTS_EXCEEDED: 'Daily limit reached. Try another day.',
  PROVIDER_UNAVAILABLE: 'Verification is unavailable. Try later.',
  INSUFFICIENT_BALANCE: 'Refresh your balance and choose a smaller amount.',
  WALLET_NAME_TAKEN: 'Choose another wallet name.',
  WALLET_NOT_EMPTY: 'Move the remaining funds before deleting.',
  BENEFICIARY_EXISTS: 'This beneficiary is already saved.',
  ACCOUNT_NOT_FOUND: 'Check the bank and account number.',
  UNKNOWN_BANK: 'Choose a listed bank.',
  BANK_LOOKUP_UNAVAILABLE: 'Bank lookup is unavailable. Try later.',
  DESTINATION_HAS_RULE: 'This destination already has a rule. Open it to make changes.',
  ALLOCATION_EXCEEDS_SALARY: 'Reduce your allocation to fit your salary.',
  DESTINATION_NOT_FOUND: 'Refresh and select an available destination.',
  INVALID_RULE_VALUE: 'Check the amount or percentage.',
  SALARY_ACCOUNT_NOT_ACTIVE: 'Wait for an active salary account.',
  SALARY_ACCOUNT_IDENTITY_NOT_NEEDED: 'Your salary account is already active or being set up.',
  NO_ACTIVE_RULES: 'Activate a rule first.',
  NOTHING_TO_SPLIT: 'No balance available to split.',
  INVALID_CURRENT_PASSWORD: 'Check your current password.',
  INVALID_PHONE: 'Check the phone number format for your selected country.',
  INVALID_CATEGORY: 'Choose a listed category and try again.',
  SPLIT_RUN_NOT_FOUND: 'This split run could not be found.',
  PASSWORD_UNCHANGED: 'Choose a different password.',
  NAME_LOCKED: 'Verified names cannot be changed.',
  KYC_REQUIRED: 'Complete identity verification first.',
}
export class Failure extends Error {
  constructor(
    public kind:
      'network' | 'timeout' | 'offline' | 'stale' | 'format' | 'http' | 'storage' | 'pending',
    public status = 0,
    public code = '',
    public wait = 0,
  ) {
    super(
      hints[code] ??
        {
          network: 'Connection interrupted. Check your network.',
          timeout: 'The server took too long to reply.',
          offline: 'You’re offline. Reconnect before continuing.',
          stale: 'This request is no longer current.',
          format: 'We couldn’t verify the server response. Refresh to check your details.',
          storage: 'Secure storage is unavailable. Check device storage and try again.',
          pending: 'We couldn’t confirm this yet. Check activity before trying again.',
          http:
            (
              {
                400: 'Check the details and try again.',
                401: 'Check your sign-in details or request a new code.',
                403: 'This action isn’t available for your account.',
                404: 'This item is unavailable.',
                409: 'These details conflict with an existing record. Refresh before continuing.',
                422: 'Review your details and try again.',
                429: 'Too many attempts. Please wait.',
              } as Record<number, string>
            )[status] ?? 'Service unavailable. Check activity before retrying.',
        }[kind],
    )
  }
}
export function message(e: unknown) {
  return e instanceof Failure ? e.message : 'Unable to complete this action.'
}
export type Options = {
  method?: Method
  body?: Data | FormData
  signal?: AbortSignal
  token?: string
  timeout?: number
  csv?: boolean
}
export async function request(
  path: Path,
  { method = 'GET', body, signal, token, timeout = 15000, csv = false }: Options = {},
): Promise<unknown> {
  const route = path.split('?')[0]
  if (!/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(route) || signal?.aborted)
    throw new Failure('stale')
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(abort, timeout)
  try {
    const multipart = body instanceof FormData
    const res = await nativeFetch(root + path, {
      method,
      redirect: 'error',
      credentials: 'omit',
      signal: controller.signal,
      headers: {
        Accept: csv ? 'text/csv' : 'application/json',
        ...(body && !multipart ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: multipart ? body : body ? JSON.stringify(body) : undefined,
    })
    const raw = await res.text()
    if (controller.signal.aborted) throw new Failure('timeout')
    if (!res.ok) {
      let info: Data = {}
      try {
        info = object(JSON.parse(raw))
      } catch {}
      const retry = res.headers.get('retry-after') || ''
      const wait =
        Number(retry) ||
        Math.ceil((Date.parse(retry) - Date.now()) / 1000) ||
        int(info.resendAvailableInSeconds) ||
        0
      const code = str(info.code)
      throw new Failure(
        'http',
        res.status,
        Object.hasOwn(hints, code) ? code : '',
        Math.max(0, wait),
      )
    }
    if (csv) {
      if (!/^text\/csv\b/i.test(res.headers.get('content-type') ?? '')) throw new Failure('format')
      return raw
    }
    if (!raw && method !== 'GET') return null
    try {
      return JSON.parse(raw)
    } catch {
      throw new Failure('format')
    }
  } catch (e) {
    if (signal?.aborted) throw new Failure('stale')
    if (e instanceof Failure) throw e
    throw new Failure(controller.signal.aborted ? 'timeout' : 'network')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
export function retryRead(count: number, e: unknown) {
  return (
    count < 2 &&
    e instanceof Failure &&
    ['network', 'timeout', 'http'].includes(e.kind) &&
    (e.status === 0 || e.status >= 500 || e.status === 429) &&
    e.wait <= 30
  )
}
export function retryDelay(count: number, e: unknown) {
  return (
    (e instanceof Failure ? e.wait * 1000 : 0) + Math.round(500 * 2 ** count + Math.random() * 400)
  )
}
export function unwrap(x: unknown) {
  return Object.hasOwn(object(x), 'data') ? object(x).data : x
}
export function query(path: Path, options: Record<string, string | number> = {}): Path {
  const params = Object.entries(options)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v))
    .join('&')
  return params ? `${path}?${params}` : path
}
export function idOf(x: unknown) {
  const value = str(object(x).id)
  if (!/^[a-zA-Z0-9_-]{1,96}$/.test(value)) throw new Failure('format')
  return value
}

export function readModel(path: Path, value: unknown) {
  const data = object(value)
  if (path === '/setup/income' && Object.hasOwn(data, 'income')) return object(data.income)
  if (path === '/users/me/notification-preferences') return data.preferences ?? data
  if (path === '/setup/progress') return data.onboarding ?? data
  if (path === '/kyc/status') {
    const steps = object(data.steps)
    return {
      ...data,
      status: data.kycStatus ?? data.status,
      countryCode: object(steps.profile).countryCode ?? data.countryCode,
      attemptsRemaining:
        object(steps[str(data.currentStep)]).attemptsRemaining ?? data.attemptsRemaining,
    }
  }
  return value
}

export const walletPalette: Record<string, string> = {
  green: '#22A447',
  orange: '#F5582A',
  purple: '#8B3DF5',
  blue: '#4BA3F2',
  red: '#E5484D',
  yellow: '#F5B82A',
  teal: '#14B8A6',
  pink: '#EC4899',
}
export function walletColors(value: unknown) {
  const data = object(value)
  const items = Array.isArray(value) ? value : (data.colors ?? data.accentColors ?? data.items)
  if (!Array.isArray(items)) return undefined
  const colors = new Set<string>()
  for (const item of items) {
    const entry = object(item)
    const key = str(item) || str(entry.key) || str(entry.value) || str(entry.name)
    if (Object.hasOwn(walletPalette, key)) colors.add(key)
  }
  return items.length && !colors.size ? undefined : Array.from(colors)
}

import { z } from 'zod'
import { Data, object, int, str, rows, idOf } from './api'
import { instruction, decimal, naira, units } from './money'
export const draft = z
  .object({
    name: z.string().max(80),
    destinationType: z.enum(['wallet', 'beneficiary']),
    destination: z.string().max(96),
    method: z.enum(['fixed', 'percentage']),
    text: z.string().max(24),
    priority: z.string().max(3),
    status: z.enum(['active', 'paused']),
    editing: z.string().max(96).optional(),
  })
  .strict()
export type Draft = z.infer<typeof draft>
export function asDraft(item: Data): Draft {
  const method = item.method
  const value = item.value
  if (typeof value !== 'number' || value <= 0) throw Error('Missing value')
  return draft.parse({
    name: item.name,
    destinationType: item.destinationType,
    destination: item.destinationType === 'wallet' ? item.walletId : item.beneficiaryId,
    method,
    text: method === 'fixed' ? decimal(value) : String(value),
    priority: String(item.priority),
    status: item.status,
    editing: idOf(item),
  })
}
export function buildRule(form: Draft, previous?: Data) {
  const input = draft.parse(form)
  const { method, destinationType, status } = input
  const priority = Number(input.priority)
  if (
    !input.name.trim() ||
    !input.destination ||
    !/^\d+$/.test(input.priority) ||
    priority < 1 ||
    priority > 100 ||
    (priority > 10 && priority !== previous?.priority)
  )
    throw Error('Check name, destination and priority.')
  const value = instruction(input.text, method)
  return {
    method,
    name: input.name.trim(),
    priority,
    value,
    status,
    destinationType,
    ...(destinationType === 'wallet'
      ? { walletId: input.destination }
      : { beneficiaryId: input.destination }),
  }
}
export function allocation(r: Data) {
  if (typeof r.value !== 'number') return 'Unavailable'
  if (r.method === 'percentage') return String(r.value) + '%'
  return r.method === 'fixed' ? naira(int(r.value)) : 'Unavailable'
}
export function reviewableRules(rules: Data[]) {
  if (!rules.length || rules.length >= 100) return false
  const seen = new Set<string>()
  try {
    for (const rule of rules) {
      const id = idOf(rule)
      const priority = int(rule.priority)
      if (
        seen.has(id) ||
        !str(rule.name).trim() ||
        rule.status !== 'active' ||
        !priority ||
        priority < 1 ||
        priority > 100 ||
        typeof rule.value !== 'number' ||
        rule.value <= 0
      )
        return false
      if (rule.method === 'percentage') units(String(rule.value), 'percentage')
      else if (rule.method !== 'fixed' || !Number.isSafeInteger(rule.value)) return false
      seen.add(id)
    }
    return true
  } catch {
    return false
  }
}

export function list(data: unknown, key: string) {
  try {
    return rows(data, key)
  } catch {
    return []
  }
}
export function matchingRule(rules: Data[], type: string, id: string) {
  return rules.find(
    (r) => r.destinationType === type && (type === 'wallet' ? r.walletId : r.beneficiaryId) === id,
  )
}
// Compare monthly instructions without rounding any rule to a settled amount.
export function fitsSalary(monthly: number, rules: Data[], next: Data, editing?: string) {
  const base = BigInt(monthly)
  let requested = 0n
  for (const r of [...rules.filter((r) => !editing || r.id !== editing), next]) {
    if (r.status === 'paused') continue
    if (r.status !== 'active' || typeof r.value !== 'number' || r.value <= 0) return false
    if (r.method === 'fixed' && Number.isSafeInteger(r.value)) requested += BigInt(r.value) * 10000n
    else if (r.method === 'percentage')
      requested += BigInt(units(String(r.value), 'percentage')) * base
    else return false
  }
  return requested <= base * 10000n
}
export function eligible(kyc: unknown, salary: unknown) {
  return object(kyc).status === 'approved' && object(salary).status === 'active'
}
export function label(item: Data) {
  return str(item.name) || str(item.accountName) || 'Name unavailable'
}

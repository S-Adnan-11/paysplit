import { Data, Failure, idOf, object, str } from './api'

export function settled(value: unknown) {
  const row = object(value)
  if (row.transactions !== undefined && !Array.isArray(row.transactions)) return false
  if (row.status === 'partial' && (!Array.isArray(row.transactions) || !row.transactions.length))
    return false
  return (
    ['success', 'failed', 'reversed', 'partial'].includes(str(row.status)) &&
    (!Array.isArray(row.transactions) ||
      row.transactions.every((t) =>
        ['success', 'failed', 'reversed'].includes(str(object(t).status)),
      ))
  )
}

export async function priorRunsSettled(runs: Data[], detail: (id: string) => Promise<unknown>) {
  for (const run of runs) {
    if (run.status === 'skipped' && run.transactions === undefined) continue
    if (run.status === 'partial' && run.transactions === undefined) {
      // List responses may omit individual transfers. Only matching detail can resolve them.
      const id = idOf(run)
      const result = await detail(id)
      if (idOf(result) !== id || !settled(result)) return false
    } else if (!settled(run)) return false
  }
  return true
}

export function reconcile(marker: Marker, response: unknown) {
  if (!marker.reference || !str(object(response).id)) return false
  return marker.reference === idOf(response) && settled(response)
}

export type Marker = { action: 'move' | 'run'; at: number; reference?: string }
type Port = {
  read: () => Promise<Marker | null>
  write: (m: Marker | null) => Promise<void>
  ready: () => boolean
}
export function paymentGuard(port: Port) {
  let locked = false
  return async function submit(action: Marker['action'], send: () => Promise<unknown>) {
    if (locked) throw new Failure('pending')
    if (!port.ready()) throw new Failure('offline')
    locked = true
    try {
      if (await port.read()) throw new Failure('pending')
      const marker = { action, at: Date.now() }
      await port.write(marker)
      if (!port.ready()) {
        await port.write(null)
        throw new Failure('offline')
      }
      try {
        const result = await send()
        if (settled(result)) await port.write(null)
        else await port.write({ ...marker, reference: idOf(result) })
        return result
      } catch (e) {
        if (e instanceof Failure && e.status >= 400 && e.status < 500 && e.status !== 408) {
          await port.write(null)
          throw e
        }
        throw new Failure('pending')
      }
    } finally {
      locked = false
    }
  }
}

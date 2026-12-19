import { Failure } from './api'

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
        await port.write(null)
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

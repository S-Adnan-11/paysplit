import { message, object, str } from './api'
export type Resolution = { name?: string; bankName?: string; error?: string; loading?: boolean }
export function bankLookup(report: (value: Resolution) => void) {
  let last: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  function cancel() {
    clearTimeout(timer)
    last?.abort()
  }
  function check(
    bankCode: string,
    accountNumber: string,
    online: boolean,
    send: (signal: AbortSignal) => Promise<unknown>,
  ) {
    cancel()
    if (!bankCode || !/^\d{10}$/.test(accountNumber)) {
      report({})
      return
    }
    if (!online) {
      report({ error: 'Reconnect and retry the lookup.' })
      return
    }
    const controller = new AbortController()
    last = controller
    report({ loading: true })
    timer = setTimeout(async () => {
      try {
        const result = object(await send(controller.signal))
        if (controller.signal.aborted) return
        if (
          result.bankCode !== bankCode ||
          result.accountNumber !== accountNumber ||
          !str(result.accountName).trim()
        )
          report({ error: 'Check the returned account details.' })
        else
          report({
            name: str(result.accountName),
            ...(str(result.bankName).trim() ? { bankName: str(result.bankName).trim() } : {}),
          })
      } catch (e) {
        if (!controller.signal.aborted) report({ error: message(e) })
      }
    }, 350)
  }
  return { check, cancel }
}

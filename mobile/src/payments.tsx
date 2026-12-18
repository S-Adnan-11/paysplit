import { useState, useEffect } from 'react'
import { View } from 'react-native'
import { object, Data, Failure, str, int, Path, rows, idOf } from './api'
import { reconcile } from './guard'
import { load, save, useRead, useSession } from './session'
import { Btn, Field, T, Sheet, useAction, ErrorText, InputError, styles } from './ui'
import { amount } from './salary'
import { naira } from './money'
import { allocation, eligible, label, list } from './ruleModel'
import { Breakdown } from './results'

type Review = { balance: number; wallet?: Data; rules: Data[]; amount?: number }
export function RunNow() {
  const [open, set] = useState(false)
  return (
    <>
      <Btn kind="soft" title="Run now" onPress={() => set(true)} />
      {open && <Move close={() => set(false)} />}
    </>
  )
}
export function Move({ walletId, close }: { walletId?: string; close: () => void }) {
  const { id, call, pay, refresh, online } = useSession(),
    work = useAction()
  const [text, set] = useState(''),
    [review, check] = useState<Review>(),
    [outcome, show] = useState<Data>()
  const [blocked, block] = useState<boolean>()
  const runs = useRead('/split-runs?limit=10')
  const action = walletId ? 'move' : 'run'
  useEffect(() => {
    void load('unresolved.' + id)
      .then((x) => block(!!x))
      .catch(() => block(true))
  }, [id])
  async function reconcileStatus() {
    const key = 'unresolved.' + id
    const marker = object(await load(key))
    refresh()
    await Promise.all([
      call('/transactions?limit=5'),
      call('/salary-account'),
      call('/split-runs?limit=10'),
      call('/wallets'),
    ])
    const ref = str(marker.reference)
    if (!/^[a-zA-Z0-9_-]{1,96}$/.test(ref) || (marker.action !== 'move' && marker.action !== 'run'))
      throw new Failure('pending')
    const result = object(
      await call(marker.action === 'move' ? `/transactions/${ref}` : `/split-runs/${ref}`),
    )
    if (reconcile({ action: marker.action, at: Number(marker.at), reference: ref }, result)) {
      const latest = object(await load(key))
      if (latest.at !== marker.at || latest.reference !== ref) throw new Failure('pending')
      await save(key, null)
      show(result)
      block(false)
    } else throw new Failure('pending')
  }
  async function inspect() {
    const [kyc, salary, latest, source] = await Promise.all([
      call('/kyc/status'),
      call('/salary-account'),
      call('/split-runs?limit=100'),
      call(walletId ? `/wallets/${walletId}` : '/split-rules?status=active&limit=100'),
    ])
    if (str(object(salary).currency) && object(salary).currency !== 'NGN')
      throw new InputError('Review is available for NGN only.')
    if (!eligible(kyc, salary))
      throw new InputError('Confirm your identity and active salary account first.')
    if (
      rows(latest, 'runs').some(
        (r) => !['success', 'partial', 'failed', 'reversed', 'skipped'].includes(str(r.status)),
      )
    )
      throw new InputError('Check the pending run in History before continuing.')
    const wallet = walletId ? object(source) : undefined
    if (wallet?.currency !== undefined && wallet.currency !== 'NGN')
      throw new InputError('Review is available for NGN wallets only.')
    if (wallet && idOf(wallet) !== walletId) throw new Failure('format')
    const balance = wallet ? int(wallet.availableBalance) : int(object(salary).balance)
    if (!balance || balance < 0) throw new InputError('No confirmed available balance.')
    const value = wallet ? amount(text) : undefined
    if (value && value > balance)
      throw new InputError('Enter an amount within the available balance.')
    const rules = wallet ? [] : rows(source, 'rules')
    if (
      !wallet &&
      (!rules.length ||
        rules.length >= 100 ||
        rules.some((r) => r.status !== 'active' || allocation(r) === 'Unavailable'))
    )
      throw new InputError('Unable to verify a complete set of active rules.')
    return { balance, wallet, rules, amount: value }
  }
  async function submit() {
    const next = await inspect()
    if (!review || JSON.stringify(review) !== JSON.stringify(next)) {
      check(next)
      if (review) throw new InputError('Details changed. Check the updated review.')
      return
    }
    const path: Path = walletId ? `/wallets/${walletId}/move` : '/split-runs'
    try {
      const result = await pay(action, async () => {
        const r = object(
          await call(path, {
            method: 'POST',
            body: walletId ? { amount: next.amount } : undefined,
            timeout: 30000,
          }),
        )
        const details = object(r.run ?? r.transaction ?? r)
        idOf(details)
        return details
      })
      show(object(result))
      block(!!(await load('unresolved.' + id).catch(() => true)))
      refresh()
    } catch (e) {
      check(undefined)
      if (e instanceof Failure && e.kind === 'pending') block(true)
      throw e
    }
  }
  return (
    <Sheet
      visible
      title={walletId ? 'Move to salary' : 'Run split now'}
      close={() => {
        if (!work.busy) close()
      }}
    >
      {blocked ? (
        <>
          {outcome && <Breakdown item={outcome} />}
          <T>{new Failure('pending').message}</T>
          <T>
            Review transactions and contact support if the result is unclear. Further transfers are
            blocked on this device.
          </T>
          <Btn
            kind="soft"
            disabled={!online}
            busy={work.busy}
            title="Refresh activity"
            onPress={() => work.run(reconcileStatus)}
          />
          {runs.data !== undefined && (
            <T>Latest run · {str(list(runs.data, 'runs')[0]?.status) || 'See History'}</T>
          )}
        </>
      ) : outcome ? (
        <>
          <T bold>Request received</T>
          <Breakdown item={outcome} />
          <T>Check History for final settlement.</T>
        </>
      ) : (
        <>
          {walletId && !review && (
            <Field label="Amount (₦)" keyboardType="decimal-pad" value={text} onChangeText={set} />
          )}
          {review && (
            <View style={styles.box}>
              <T bold>Available · {naira(review.balance)}</T>
              {review.wallet ? (
                <T>
                  {label(review.wallet)} → Salary · {naira(review.amount)}
                </T>
              ) : (
                review.rules.map((r) => (
                  <T key={idOf(r)}>
                    {int(r.priority)} · {label(r)} · {allocation(r)}
                  </T>
                ))
              )}
              <T>
                {walletId
                  ? 'This moves funds back into your salary account.'
                  : 'The server calculates percentages and skips rules that cannot be funded. Recipient transfers may remain pending.'}
              </T>
              <T>Fees are not quoted in advance.</T>
              <Btn
                kind="link"
                title="Edit review"
                disabled={work.busy}
                onPress={() => check(undefined)}
              />
            </View>
          )}
          <Btn
            disabled={!online || blocked !== false}
            busy={work.busy}
            title={
              review ? (walletId ? 'Confirm move' : 'Confirm split') : 'Review current details'
            }
            onPress={() => work.run(submit)}
          />
        </>
      )}
      <ErrorText value={work.error} />
    </Sheet>
  )
}

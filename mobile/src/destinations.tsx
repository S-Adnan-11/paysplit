import { useEffect, useState } from 'react'
import { View, Pressable } from 'react-native'
import { Data, idOf, int, message, object, Path, rows, str } from './api'
import { decimal, naira } from './money'
import { useRead, useSession } from './session'
import {
  Btn,
  Choices,
  ErrorText,
  Field,
  InputError,
  Page,
  Pick,
  Read,
  Sheet,
  styles,
  T,
  useAction,
  muted,
} from './ui'
import { RuleEditor, Target } from './rules'
import { label, list } from './ruleModel'
import { amount } from './salary'
import { Entries } from './activity'
import { Move } from './payments'

export function Destinations() {
  const [group, set] = useState('wallets'),
    [search, searchFor] = useState(''),
    [page, paginate] = useState(1),
    [filter, filterBy] = useState('all')
  const wallet = group === 'wallets'
  const data = useRead(
    wallet
      ? '/wallets'
      : `/beneficiaries?page=${page}&limit=20&status=${filter}&search=${encodeURIComponent(search)}`,
  )
  const [active, open] = useState<string>(),
    [rule, edit] = useState<Target>()
  const [activity, show] = useState(false)
  const all = useRead('/wallets/activity', activity)
  return (
    <Page title="Destination" back={false}>
      <Choices
        value={group}
        items={['wallets', 'beneficiaries']}
        onChange={(v) => {
          set(v)
          searchFor('')
          paginate(1)
        }}
      />
      <Field
        label="Search"
        value={search}
        onChangeText={(s) => {
          searchFor(s)
          paginate(1)
        }}
      />
      {!wallet && (
        <Choices
          value={filter}
          items={['all', 'active', 'paused']}
          onChange={(f) => {
            filterBy(f)
            paginate(1)
          }}
        />
      )}
      <Btn title={wallet ? 'Create new wallet' : 'Add beneficiary'} onPress={() => open('')} />
      <Read state={data}>
        {(x) => {
          const items = rows(x, group).filter(
            (i) => !wallet || label(i).toLowerCase().includes(search.toLowerCase()),
          )
          return (
            <View style={styles.box}>
              {!items.length && <T>No matches here yet.</T>}
              {items.map((i) => (
                <Pressable
                  key={idOf(i)}
                  accessibilityRole="button"
                  onPress={() => open(idOf(i))}
                  style={styles.line}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <T bold>{label(i)}</T>
                    <T color={muted}>
                      {wallet
                        ? int(i.targetAmount)
                          ? 'Goal ' + naira(int(i.targetAmount))
                          : 'No target'
                        : str(i.bankName) + ' · ••••' + str(i.accountNumber).slice(-4)}
                    </T>
                  </View>
                  <T bold>{wallet ? naira(int(i.balance)) : str(i.status)}</T>
                </Pressable>
              ))}
              {!wallet && (
                <View style={styles.spread}>
                  <Btn
                    kind="link"
                    title="Previous"
                    disabled={page <= 1}
                    onPress={() => paginate(page - 1)}
                  />
                  <Btn
                    kind="link"
                    title="Next"
                    disabled={items.length < 20}
                    onPress={() => paginate(page + 1)}
                  />
                </View>
              )}
            </View>
          )
        }}
      </Read>
      {wallet && <Btn kind="link" title="All wallet activity" onPress={() => show(true)} />}
      {activity && (
        <Sheet visible title="Wallet activity" close={() => show(false)}>
          <Read state={all}>{(x) => <Entries data={x} />}</Read>
        </Sheet>
      )}
      {active !== undefined && !rule && (
        <Destination
          wallet={wallet}
          id={active}
          close={() => open(undefined)}
          createRule={(id) => {
            open(id)
            edit({ type: wallet ? 'wallet' : 'beneficiary', id })
          }}
        />
      )}
      {rule && <RuleEditor target={rule} close={() => edit(undefined)} />}
    </Page>
  )
}
function Destination({
  wallet,
  id,
  close,
  createRule,
}: {
  wallet: boolean
  id: string
  close: () => void
  createRule: (id: string) => void
}) {
  const base = wallet ? '/wallets' : '/beneficiaries'
  const path: Path = `${base}/${id}`
  const item = useRead(path, !!id),
    history = useRead(`${path}/transactions`, !!id)
  const [editing, edit] = useState(!id),
    [confirm, set] = useState(''),
    [move, show] = useState(false)
  const { call, refresh, online } = useSession(),
    work = useAction()
  const noun = wallet ? 'wallet' : 'beneficiary'
  const data = object(item.data)
  if (move) return <Move walletId={id} close={() => show(false)} />
  return (
    <Sheet
      visible
      title={editing ? (id ? 'Edit ' : 'New ') + noun : label(data)}
      close={() => {
        if (!work.busy) close()
      }}
    >
      {editing ? (
        <Form wallet={wallet} id={id} data={data} close={close} createRule={createRule} />
      ) : (
        <Read state={item}>
          {(x) => {
            const r = object(x)
            if (confirm)
              return (
                <>
                  <T>
                    {confirm === 'delete'
                      ? 'Deleting this destination also removes its linked split rule. Past transactions remain in history.'
                      : 'Set beneficiary to ' +
                        confirm +
                        '? Review linked rules before the next split.'}
                  </T>
                  <Btn
                    kind={confirm === 'delete' ? 'danger' : 'primary'}
                    title={'Confirm ' + confirm}
                    disabled={!online}
                    busy={work.busy}
                    onPress={() =>
                      work.run(async () => {
                        if (confirm === 'delete') await call(path, { method: 'DELETE' })
                        else await call(path, { method: 'PATCH', body: { status: confirm } })
                        refresh()
                        close()
                      })
                    }
                  />
                  <Btn title="Cancel" kind="link" disabled={work.busy} onPress={() => set('')} />
                </>
              )
            return (
              <>
                {wallet ? (
                  <>
                    <T size={22} bold>
                      {naira(int(r.balance))}
                    </T>
                    <T>
                      Available {naira(int(r.availableBalance))} · Pending{' '}
                      {naira(int(r.pendingBalance))}
                    </T>
                    {int(r.targetAmount) !== undefined && (
                      <T>
                        Goal {naira(int(r.targetAmount))} ·{' '}
                        {Number(r.balance) > Number(r.targetAmount)
                          ? 'Above target'
                          : 'Funds remain accessible'}
                      </T>
                    )}
                    <Btn title="Move back to salary" onPress={() => show(true)} />
                  </>
                ) : (
                  <>
                    <T>
                      {str(r.bankName)} · •••• {str(r.accountNumber).slice(-4)}
                    </T>
                    <T>Status · {str(r.status)}</T>
                    {['active', 'paused'].includes(str(r.status)) && (
                      <Btn
                        title={r.status === 'active' ? 'Pause' : 'Resume'}
                        kind="soft"
                        onPress={() => set(r.status === 'active' ? 'paused' : 'active')}
                      />
                    )}
                  </>
                )}
                <Btn title="View or create split rule" onPress={() => createRule(id)} />
                <Btn title={'Edit ' + noun} kind="soft" onPress={() => edit(true)} />
                <T bold>Activity</T>
                <Read state={history}>{(d) => <Entries data={d} />}</Read>
                <Btn
                  title={'Delete ' + noun}
                  kind="danger"
                  disabled={!online || (wallet && int(r.balance) !== 0)}
                  onPress={() => set('delete')}
                />
                {wallet && int(r.balance) !== 0 && <T>Empty the wallet before deleting it.</T>}
              </>
            )
          }}
        </Read>
      )}
      <ErrorText value={work.error} />
    </Sheet>
  )
}
function Form({
  wallet,
  id,
  data,
  createRule,
  close,
}: {
  wallet: boolean
  id: string
  data: Data
  createRule: (id: string) => void
  close: () => void
}) {
  const { call, online, refresh } = useSession(),
    work = useAction()
  const categories = useRead('/categories'),
    accents = useRead('/wallets/accent-colors', wallet),
    banks = useRead('/banks', !wallet && !id)
  const [name, rename] = useState(str(data.name)),
    [categoryId, choose] = useState(str(data.categoryId) || str(object(data.category).id)),
    [accentColor, tint] = useState(str(data.accentColor))
  const [target, goal] = useState(int(data.targetAmount) ? decimal(Number(data.targetAmount)) : ''),
    [bankCode, bank] = useState(''),
    [accountNumber, number] = useState(''),
    [narration, note] = useState(str(data.narration))
  const [lookup, resolve] = useState<{ key: string; name?: string; error?: string }>(),
    [again, retry] = useState(0),
    [done, finish] = useState(false)
  const key = bankCode + '-' + accountNumber
  const valid = online && bankCode !== '' && /^\d{10}$/.test(accountNumber)
  useEffect(() => {
    if (!valid) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      void call('/beneficiaries/resolve', {
        method: 'POST',
        body: { bankCode, accountNumber },
        signal: abort.signal,
      })
        .then((x) => {
          if (abort.signal.aborted) return
          const result = object(x)
          if (
            result.bankCode !== bankCode ||
            result.accountNumber !== accountNumber ||
            !str(result.accountName)
          )
            resolve({ key, error: 'Check the returned account details.' })
          else resolve({ key, name: str(result.accountName) })
        })
        .catch((e) => {
          if (!abort.signal.aborted) resolve({ key, error: message(e) })
        })
    }, 350)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [call, key, valid, bankCode, accountNumber, again])
  const matching = valid && lookup?.key === key ? lookup : undefined
  function submit(rule: boolean) {
    return work.run(async () => {
      if (
        !categoryId ||
        (wallet && (!name.trim() || !accentColor)) ||
        (!wallet && !id && !matching?.name)
      )
        throw new InputError('Complete each required field and check the destination.')
      const base = wallet ? '/wallets' : '/beneficiaries'
      const body = wallet
        ? {
            name: name.trim(),
            categoryId,
            accentColor,
            targetAmount: target ? amount(target) : null,
          }
        : {
            categoryId,
            ...(id ? {} : { accountNumber, bankCode }),
            narration: narration.trim() || (id ? null : undefined),
          }
      const result = await call(id ? `${base}/${id}` : base, {
        method: id ? 'PATCH' : 'POST',
        body,
      })
      finish(true)
      refresh()
      if (rule) createRule(id || idOf(object(result)[wallet ? 'wallet' : 'beneficiary'] ?? result))
      else close()
    })
  }
  const colors = Array.isArray(accents.data)
    ? accents.data.map((c) => str(c) || str(object(c).value)).filter(Boolean)
    : []
  if (done) return <T>Saved. Close and select the destination to continue.</T>
  return (
    <>
      {wallet ? (
        <>
          <Field label="Wallet name" maxLength={60} value={name} onChangeText={rename} />
          <Field
            label="Target amount (₦, optional)"
            keyboardType="decimal-pad"
            value={target}
            onChangeText={goal}
          />
          <Read state={accents}>
            {() => (
              <Pick
                label="Accent colour"
                items={colors.map((c) => ({ id: c, name: c }))}
                value={accentColor}
                onChange={tint}
              />
            )}
          </Read>
        </>
      ) : (
        <>
          {!id && (
            <>
              <Read state={banks}>
                {() => (
                  <Pick
                    label="Bank"
                    value={bankCode}
                    items={list(banks.data, 'banks').map((b) => ({
                      id: str(b.code),
                      name: str(b.name),
                    }))}
                    onChange={(v) => {
                      resolve(undefined)
                      bank(v)
                    }}
                  />
                )}
              </Read>
              <Field
                label="Account number"
                keyboardType="number-pad"
                maxLength={10}
                value={accountNumber}
                onChangeText={(v) => {
                  resolve(undefined)
                  number(v)
                }}
                secret
              />
              {valid && <T>{matching?.name || matching?.error || 'Checking account…'}</T>}
              {matching?.error && (
                <Btn
                  kind="link"
                  title="Retry lookup"
                  onPress={() => {
                    resolve(undefined)
                    retry(again + 1)
                  }}
                />
              )}
            </>
          )}
          <Field
            label="Narration (optional)"
            maxLength={100}
            value={narration}
            onChangeText={note}
          />
        </>
      )}
      <Read state={categories}>
        {(x) => (
          <Pick
            label="Category"
            items={rows(x).map((c) => ({ id: idOf(c), name: str(c.name) }))}
            value={categoryId}
            onChange={choose}
          />
        )}
      </Read>
      <ErrorText value={work.error} />
      <Btn title="Save" busy={work.busy} disabled={!online} onPress={() => submit(false)} />
      {!id && (
        <Btn
          kind="soft"
          title="Save & Create Rule"
          disabled={!online || work.busy}
          onPress={() => submit(true)}
        />
      )}
    </>
  )
}

import { useEffect, useState } from 'react'
import { View, Pressable } from 'react-native'
import { Data, Failure, int, object, query, rows, str, idOf } from './api'
import { useRead, useSession, load, save } from './session'
import {
  allocation,
  asDraft,
  buildRule,
  draft,
  Draft,
  eligible,
  label,
  list,
  matchingRule,
} from './ruleModel'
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
import { naira } from './money'
import { RunNow } from './payments'

export type Target = { type: 'wallet' | 'beneficiary'; id: string }
export function Rules() {
  const { id } = useSession()
  const [filter, setFilter] = useState('all'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1)
  const rules = useRead(query('/split-rules', { status: filter, page, limit: 20, search }))
  const summary = useRead('/split-rules/summary')
  const [editor, edit] = useState<{ item?: Data; local?: Draft }>(),
    [saved, setSaved] = useState<Draft>()
  const key = 'draft.' + id
  const work = useAction()
  useEffect(() => {
    let live = true
    void load(key)
      .then((v) => {
        if (live) setSaved(draft.safeParse(v).data)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key, editor])
  return (
    <Page title="Split Rules" back={false}>
      <View style={styles.box}>
        <T>Monthly projection</T>
        <Read state={summary}>
          {(x) => (
            <>
              <T size={22} bold>
                {naira(int(object(x).totalAllocated))} allocated
              </T>
              <T>Remaining · {naira(int(object(x).remainder))}</T>
            </>
          )}
        </Read>
      </View>
      <Btn title="Create split rule" onPress={() => edit({})} />
      {saved && (
        <View style={styles.box}>
          <T bold>Draft on this device · {saved.name}</T>
          <Btn kind="soft" title="Resume draft" onPress={() => edit({ local: saved })} />
          <Btn
            kind="link"
            title="Discard draft"
            onPress={() =>
              work.run(async () => {
                await save(key, null)
                setSaved(undefined)
              })
            }
          />
          <ErrorText value={work.error} />
        </View>
      )}
      <RunNow />
      <Field
        label="Search rules"
        value={search}
        onChangeText={(v) => {
          setSearch(v)
          setPage(1)
        }}
      />
      <Choices
        items={['all', 'active', 'paused']}
        value={filter}
        onChange={(v) => {
          setFilter(v)
          setPage(1)
        }}
      />
      <Read state={rules}>
        {(x) => {
          const items = rows(x, 'rules')
          return (
            <View style={styles.box}>
              {!items.length && <T>No matching rules.</T>}
              {items.map((r) => (
                <Pressable
                  accessibilityRole="button"
                  key={idOf(r)}
                  style={styles.line}
                  onPress={() => edit({ item: r })}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <T bold>{str(r.name)}</T>
                    <T color={muted}>
                      Priority {int(r.priority)} · {str(r.destinationType)} · {str(r.status)}
                    </T>
                  </View>
                  <T>{allocation(r)}</T>
                </Pressable>
              ))}
              <View style={styles.spread}>
                <Btn
                  kind="link"
                  title="Previous"
                  disabled={page === 1}
                  onPress={() => setPage(page - 1)}
                />
                <T>{page}</T>
                <Btn
                  kind="link"
                  title="Next"
                  disabled={items.length < 20}
                  onPress={() => setPage(page + 1)}
                />
              </View>
            </View>
          )
        }}
      </Read>
      {editor && (
        <RuleEditor item={editor.item} local={editor.local} close={() => edit(undefined)} />
      )}
    </Page>
  )
}
export function RuleEditor({
  target,
  item,
  local,
  close,
}: {
  target?: Target
  item?: Data
  local?: Draft
  close: () => void
}) {
  const { call, online, id, refresh } = useSession()
  const wallets = useRead('/wallets'),
    beneficiaries = useRead('/beneficiaries?limit=100'),
    rules = useRead('/split-rules?limit=100')
  const salary = useRead('/salary-account'),
    kyc = useRead('/kyc/status'),
    income = useRead('/setup/income')
  const work = useAction()
  const [form, set] = useState<Draft>(() => {
    if (local) return local
    if (item)
      try {
        return asDraft(item)
      } catch {}
    return {
      destinationType: target?.type ?? 'wallet',
      destination: target?.id ?? '',
      method: 'fixed',
      text: '',
      priority: '1',
      name: '',
      status: 'paused',
    }
  })
  const [review, show] = useState<'save' | 'delete'>(),
    [saved, setSaved] = useState(false)
  const existing = list(rules.data, 'rules')
  const previous = existing.find((r) => r.id === form.editing) ?? item
  const linked = matchingRule(existing, form.destinationType, form.destination)
  const update = (changes: Partial<Draft>) => {
    set((f) => ({ ...f, ...changes }))
    setSaved(false)
    work.setError('')
  }
  const options =
    form.destinationType === 'wallet'
      ? list(wallets.data, 'wallets')
      : list(beneficiaries.data, 'beneficiaries')
  const selected = options.find((r) => r.id === form.destination)
  const key = 'draft.' + id
  const canActivate = eligible(kyc.data, salary.data)
  function validate() {
    if (!selected || !rules.data || (item && !form.editing) || (form.editing && !previous))
      throw new InputError('Refresh your destinations and rules before continuing.')
    if (linked && linked.id !== form.editing)
      throw new InputError('Edit the existing rule for this destination.')
    if (form.status === 'active' && (!canActivate || selected.status === 'paused'))
      throw new InputError(
        'Activation needs an approved identity, active salary account and available destination.',
      )
    let payload
    try {
      payload = buildRule(form, previous)
    } catch {
      throw new InputError(
        'Check the rule name, destination, priority and amount. Percentages must be between 0.01 and 100.',
      )
    }
    const monthly = int(object(income.data).monthlyAmount)
    if (form.status === 'active' && monthly !== undefined) {
      const other = existing.filter((r) => r.status === 'active' && r.id !== form.editing)
      const fixed = other
        .filter((r) => r.method === 'fixed')
        .reduce((n, r) => n + BigInt(int(r.value) ?? 0), 0n)
      if (fixed + BigInt(payload.method === 'fixed' ? payload.value : 0) > BigInt(monthly))
        throw new InputError('Fixed allocations exceed your expected salary.')
    }
    return payload
  }
  async function confirm() {
    const path = form.editing ? (`/split-rules/${form.editing}` as const) : '/split-rules'
    const body = review === 'delete' ? undefined : validate()
    const checks = await Promise.all([
      rules.refetch(),
      salary.refetch(),
      kyc.refetch(),
      income.refetch(),
      (form.destinationType === 'wallet' ? wallets : beneficiaries).refetch(),
    ])
    const before = [
      rules,
      salary,
      kyc,
      income,
      form.destinationType === 'wallet' ? wallets : beneficiaries,
    ]
    if (
      checks.some((v, i) => v.error || JSON.stringify(v.data) !== JSON.stringify(before[i].data))
    ) {
      show(undefined)
      throw new InputError('Details changed or could not be verified. Review again.')
    }
    try {
      await call(path, {
        method: review === 'delete' ? 'DELETE' : form.editing ? 'PATCH' : 'POST',
        body,
      })
    } catch (e) {
      show(undefined)
      if (e instanceof Failure && e.status === 409) refresh()
      throw e
    }
    refresh()
    if (local || saved) await save(key, null).catch(() => {})
    close()
  }
  return (
    <Sheet
      visible
      title={review ? 'Review rule' : form.editing ? 'Edit split rule' : 'Create split rule'}
      close={() => {
        if (!work.busy) close()
      }}
    >
      {review ? (
        <>
          <T bold>{form.name}</T>
          <T>
            {selected ? label(selected) : form.destinationType} · {form.text}
            {form.method === 'percentage' ? '%' : ' NGN'} · priority {form.priority}
          </T>
          <T>
            {review === 'delete'
              ? 'Deleting stops future allocations. Your transaction history stays.'
              : form.status === 'active'
                ? 'This rule can allocate future salary credits automatically. The server determines the final amounts.'
                : 'Paused rules are saved and do not allocate funds.'}
          </T>
          <Btn
            busy={work.busy}
            disabled={!online}
            kind={review === 'delete' ? 'danger' : 'primary'}
            title={
              review === 'delete'
                ? 'Delete permanently'
                : form.status === 'active'
                  ? 'Confirm activation'
                  : 'Confirm paused rule'
            }
            onPress={() => work.run(confirm)}
          />
          <Btn
            kind="link"
            title="Back to editing"
            disabled={work.busy}
            onPress={() => show(undefined)}
          />
        </>
      ) : (
        <>
          <Field
            label="Rule name"
            maxLength={80}
            value={form.name}
            onChangeText={(name) => update({ name })}
          />
          <Choices
            items={['wallet', 'beneficiary']}
            value={form.destinationType}
            onChange={(v) =>
              update({ destinationType: v as Draft['destinationType'], destination: '' })
            }
          />
          <Pick
            label="Destination"
            items={options.map((r) => ({ id: str(r.id), name: label(r) })).filter((v) => !!v.id)}
            value={form.destination}
            onChange={(destination) => update({ destination })}
          />
          {linked && linked.id !== form.editing && (
            <Btn
              kind="soft"
              title={'Edit ' + str(linked.status) + ' rule'}
              onPress={() => work.run(async () => update(asDraft(linked)))}
            />
          )}
          <Choices
            items={['fixed', 'percentage']}
            value={form.method}
            onChange={(v) => update({ method: v as Draft['method'], text: '' })}
          />
          <Field
            label={form.method === 'fixed' ? 'Amount (₦)' : 'Percentage (%)'}
            value={form.text}
            keyboardType="decimal-pad"
            maxLength={24}
            onChangeText={(text) => update({ text })}
          />
          <Field
            label="Priority (1–10, lower first)"
            keyboardType="number-pad"
            value={form.priority}
            maxLength={3}
            onChangeText={(priority) => update({ priority })}
          />
          <Choices
            items={['paused', 'active']}
            value={form.status}
            onChange={(v) => update({ status: v as Draft['status'] })}
          />
          {!canActivate && <T>Activation requires verification and an active salary account.</T>}
          <Btn
            title="Review rule"
            disabled={!online || work.busy}
            onPress={() =>
              work.run(async () => {
                validate()
                show('save')
              })
            }
          />
          <Btn
            kind="soft"
            title={saved ? 'Saved on this device' : 'Save draft on this device'}
            disabled={work.busy}
            onPress={() =>
              work.run(async () => {
                await save(key, draft.parse(form))
                setSaved(true)
              })
            }
          />
          {form.editing && (
            <Btn
              kind="danger"
              title="Delete rule"
              disabled={!online || work.busy}
              onPress={() => show('delete')}
            />
          )}
        </>
      )}
      <ErrorText value={work.error} />
    </Sheet>
  )
}

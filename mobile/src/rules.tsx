import { groupMoney } from './money'
import { Progress } from './progress'
import { useEffect, useState } from 'react'
import { LinearGradient } from 'expo-linear-gradient'
import { ChevronRight, Plus, Search, Wallet, Users } from 'lucide-react-native'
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
  fitsSalary,
} from './ruleModel'
import {
  Btn,
  blue,
  tone,
  Icon,
  Empty,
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
function Projection({ data, income }: { data: Data; income: unknown }) {
  const monthly =
      int(object(income).monthlyAmount) ?? int(data.baselineSalary) ?? int(data.monthlySalary),
    allocated = int(data.totalAllocated),
    remaining = int(data.remainder)
  const pct =
    monthly !== undefined && monthly > 0 && allocated !== undefined && allocated >= 0
      ? Math.floor((allocated / monthly) * 100)
      : undefined
  const metrics: [string, number | undefined][] = [
    ['Monthly Salary Baseline', monthly],
    ['Spend Account Remainder', remaining],
    ['Total Allocated', allocated],
    [
      'Total Unallocated',
      monthly !== undefined && allocated !== undefined && monthly >= allocated
        ? monthly - allocated
        : undefined,
    ],
  ]
  return (
    <LinearGradient
      colors={[tone.ice, 'white']}
      style={[styles.box, { padding: 10, borderColor: '#D6EDFD', borderWidth: 1 }]}
    >
      <View style={styles.spread}>
        <T color={muted}>Allocation Progress</T>
        <T bold>{pct === undefined ? 'Unavailable' : pct + '% of Salary'}</T>
      </View>
      {pct !== undefined && (
        <View
          style={{ height: 26, backgroundColor: '#EBEEF1', borderRadius: 8, overflow: 'hidden' }}
        >
          <View style={{ width: `${Math.min(100, pct)}%`, height: 26, backgroundColor: blue }} />
        </View>
      )}
      <View style={styles.row}>
        <View style={{ backgroundColor: blue, height: 10, width: 10, borderRadius: 5 }} />
        <T size={12}>Allocated</T>
        <View style={{ backgroundColor: '#D7D7D7', height: 10, width: 10, borderRadius: 5 }} />
        <T size={12}>Unallocated</T>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          backgroundColor: tone.ice,
          gap: 6,
          padding: 6,
          borderRadius: 16,
        }}
      >
        {metrics.map(([name, val], i) => (
          <View
            key={name}
            style={{
              width: '48%',
              flexGrow: 1,
              borderRadius: 12,
              backgroundColor: 'white',
              padding: 9,
              gap: 14,
            }}
          >
            <T size={11} color={muted}>
              {name}
            </T>
            <T size={17} bold color={i === 1 ? tone.success : undefined}>
              {naira(val)}
            </T>
          </View>
        ))}
      </View>
    </LinearGradient>
  )
}
export function Rules({ create = false }: { create?: boolean }) {
  const { id } = useSession()
  const [filter, setFilter] = useState('all'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1)
  const rules = useRead(query('/split-rules', { status: filter, page, limit: 20, search }))
  const [searching, toggle] = useState(false),
    income = useRead('/setup/income')
  const summary = useRead('/split-rules/summary')
  const [editor, edit] = useState<{ item?: Data; local?: Draft } | undefined>(
      create ? {} : undefined,
    ),
    [saved, setSaved] = useState<Draft>()
  const key = 'draft.v1.' + id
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
      <Read state={summary}>{(x) => <Projection data={object(x)} income={income.data} />}</Read>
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
      <View style={styles.spread}>
        <T bold>Salary Rules</T>
        <Icon
          label="Search rules"
          onPress={() => {
            toggle(!searching)
            setSearch('')
            setPage(1)
          }}
        >
          <Search color={muted} size={18} />
        </Icon>
      </View>
      {searching && (
        <Field
          label="Search rules"
          value={search}
          onChangeText={(v) => {
            setSearch(v)
            setPage(1)
          }}
        />
      )}
      <View style={[styles.spread, { flexWrap: 'wrap' }]}>
        <Choices
          items={['all', 'active', 'paused']}
          value={filter}
          onChange={(v) => {
            setFilter(v)
            setPage(1)
          }}
        />
        <Btn
          title="Add New Rule"
          compact
          icon={<Plus color="white" size={16} />}
          onPress={() => edit({})}
        />
      </View>
      <Read state={rules}>
        {(x) => {
          const items = rows(x, 'rules')
          return (
            <View style={{ gap: 12 }}>
              {!items.length && (
                <Empty title="No matching rules" detail="Add a rule or try another filter." />
              )}
              {items.map((r) => (
                <Pressable
                  accessibilityRole="button"
                  key={idOf(r)}
                  style={[styles.row, styles.box, { padding: 11 }]}
                  onPress={() => edit({ item: r })}
                >
                  <View style={{ flex: 1, gap: 4 }}>
                    <T bold>{str(r.name)}</T>
                    <T size={12} color={muted}>
                      Priority {int(r.priority)} · {str(r.destinationType)} · {str(r.status)}
                    </T>
                  </View>
                  <View
                    style={{
                      backgroundColor: tone.successFill,
                      padding: 5,
                      borderRadius: 12,
                      maxWidth: '45%',
                    }}
                  >
                    <T color={tone.success} size={12}>
                      {allocation(r)}
                    </T>
                  </View>
                  <ChevronRight size={16} color={muted} />
                </Pressable>
              ))}
              {(page > 1 || items.length >= 20) && (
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
              )}
            </View>
          )
        }}
      </Read>
      <RunNow />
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
  const previous = existing.find((r) => r.id === form.editing)
  const linked = matchingRule(existing, form.destinationType, form.destination)
  const [resolveTarget, setResolveTarget] = useState(!!target && !local && !item)
  if (resolveTarget && rules.data !== undefined && !rules.isFetching && !rules.error) {
    setResolveTarget(false)
    if (linked) {
      try {
        set(asDraft(linked))
      } catch {
        work.setError('Unable to open this rule. Refresh the rule list.')
      }
    }
  }
  const update = (changes: Partial<Draft>) => {
    setResolveTarget(false)
    set((f) => ({ ...f, ...changes }))
    setSaved(false)
    work.setError('')
  }
  const options =
    form.destinationType === 'wallet'
      ? list(wallets.data, 'wallets')
      : list(beneficiaries.data, 'beneficiaries')
  const destinations = form.destinationType === 'wallet' ? wallets : beneficiaries
  const selected = options.find((r) => r.id === form.destination)
  const key = 'draft.v1.' + id
  const canActivate = eligible(kyc.data, salary.data)
  function validate() {
    if (destinations.isFetching || rules.isFetching)
      throw new InputError('Wait for destinations and rules to load.')
    if (destinations.error || rules.error || !rules.data)
      throw new InputError('Retry the failed request before reviewing.')
    if (!form.destination) throw new InputError('Choose a destination.')
    if (!selected) throw new InputError('This destination is unavailable. Choose another.')
    if ((item && !form.editing) || (form.editing && !previous))
      throw new InputError('Reopen the rule from the updated list.')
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
    if (rows(rules.data, 'rules').length >= 100)
      throw new InputError('The complete rule list is unavailable. Refresh before saving.')
    const monthly = int(object(income.data).monthlyAmount)
    if (form.status === 'active' && (monthly === undefined || monthly <= 0))
      throw new InputError('Confirm your monthly salary before activation.')
    if (form.status === 'active' && monthly !== undefined) {
      if (!fitsSalary(monthly, existing, payload, form.editing))
        throw new InputError(
          'Check your monthly allocations. The total must fit your expected salary.',
        )
    }
    return payload
  }
  const saveDraft = async () => {
    await save(key, draft.parse(form))
    setSaved(true)
  }
  async function confirm() {
    const path = form.editing ? (`/split-rules/${form.editing}` as const) : '/split-rules'
    const body = review === 'delete' ? undefined : validate()
    const before =
      review === 'delete'
        ? [rules]
        : [rules, destinations, ...(form.status === 'active' ? [salary, kyc, income] : [])]
    const checks = await Promise.all(before.map((query) => query.refetch()))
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
      if (review === 'save' && e instanceof Failure && e.code === 'KYC_REQUIRED') {
        throw new InputError(
          'PaySplit requires identity verification to save this rule. Save a draft on this device to continue later.',
        )
      }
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
            {selected ? label(selected) : form.destinationType} ·{' '}
            {form.method === 'fixed' ? groupMoney(form.text) : form.text}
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
          {review === 'save' && (!!work.error || saved) && (
            <Btn
              kind="soft"
              disabled={work.busy || saved}
              title={saved ? 'Saved on this device' : 'Save draft on this device'}
              onPress={() => work.run(saveDraft)}
            />
          )}
          <Btn
            kind="link"
            title="Back to editing"
            disabled={work.busy}
            onPress={() => {
              work.setError('')
              show(undefined)
            }}
          />
        </>
      ) : (
        <>
          {!form.editing && <Progress setup index={3} />}
          <Field
            label="Rule name"
            maxLength={80}
            value={form.name}
            onChangeText={(name) => update({ name })}
          />
          <T>Destination Type</T>
          {(['wallet', 'beneficiary'] as const).map((type) => {
            const selected = type === form.destinationType,
              Glyph = type === 'wallet' ? Wallet : Users
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                key={type}
                style={[
                  styles.row,
                  {
                    padding: 12,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: selected ? blue : tone.faint,
                  },
                ]}
                onPress={() => {
                  if (!selected) update({ destinationType: type, destination: '' })
                }}
              >
                <Glyph size={21} color={selected ? 'black' : muted} />
                <View style={{ flex: 1 }}>
                  <T bold>{type === 'wallet' ? 'Move to Wallet' : 'Send to Beneficiary'}</T>
                  <T size={12} color={muted}>
                    {type === 'wallet' ? 'Internal budget or savings' : 'External bank payout'}
                  </T>
                </View>
                <View
                  style={{
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 4,
                    borderColor: selected ? blue : muted,
                  }}
                >
                  <View
                    style={{
                      backgroundColor: selected ? blue : 'transparent',
                      borderRadius: 7,
                      width: 12,
                      height: 12,
                    }}
                  />
                </View>
              </Pressable>
            )
          })}
          <Read state={rules}>{() => null}</Read>
          <Read state={destinations}>
            {() =>
              options.length ? (
                <Pick
                  label="Destination"
                  items={options
                    .map((r) => ({ id: str(r.id), name: label(r) }))
                    .filter((v) => !!v.id)}
                  value={form.destination}
                  onChange={(destination) => {
                    const found = matchingRule(existing, form.destinationType, destination)
                    if (found && !form.editing) {
                      try {
                        update(asDraft(found))
                      } catch {
                        work.setError('Unable to open this rule. Refresh the rule list.')
                      }
                    } else update({ destination })
                  }}
                />
              ) : (
                <T>No destinations found. Add a {form.destinationType} first.</T>
              )
            }
          </Read>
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
            money={form.method === 'fixed'}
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
            onPress={() => work.run(saveDraft)}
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

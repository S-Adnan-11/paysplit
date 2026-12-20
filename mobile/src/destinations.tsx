import { Progress } from './progress'
import { useEffect, useState } from 'react'
import { LinearGradient } from 'expo-linear-gradient'
import { ChevronRight, Wallet, Plus, Search } from 'lucide-react-native'
import { View, Pressable, ScrollView, useWindowDimensions } from 'react-native'
import {
  walletPalette as accentsByName,
  walletColors,
  Data,
  idOf,
  int,
  object,
  Path,
  query,
  rows,
  str,
} from './api'
import { bankLookup, Resolution } from './lookup'
import { decimal, naira, activityDate } from './money'
import { useRead, useSession } from './session'
import {
  Btn,
  blue,
  tone,
  Dots,
  Empty,
  Icon,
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

function Ledger({ path, kind }: { path: Path; kind: 'all' | 'wallet' | 'beneficiary' }) {
  const [filter, setFilter] = useState('all'),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(1)
  const data = useRead(
    query(path, {
      page,
      limit: 20,
      search,
      ...(kind === 'all' ? { direction: filter } : kind === 'wallet' ? { filter } : {}),
    }),
  )
  return (
    <>
      <Field
        label="Search activity"
        value={search}
        onChangeText={(v) => {
          setSearch(v)
          setPage(1)
        }}
      />
      {kind !== 'beneficiary' && (
        <Choices
          labels={{ in: 'Money In', out: 'Money Out' }}
          items={kind === 'all' ? ['all', 'in', 'out'] : ['all', 'allocated', 'moved']}
          value={filter}
          onChange={(v) => {
            setFilter(v)
            setPage(1)
          }}
        />
      )}
      <Read state={data}>
        {(x) => {
          const entries = rows(x, 'transactions')
          return (
            <>
              <Entries grouped data={entries} />
              {(page > 1 || entries.length === 20) && (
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
                    disabled={entries.length !== 20}
                    onPress={() => setPage(page + 1)}
                  />
                </View>
              )}
            </>
          )
        }}
      </Read>
    </>
  )
}
function WalletCards({ items, open }: { items: Data[]; open: (id: string) => void }) {
  const width = useWindowDimensions().width - 54,
    [index, setIndex] = useState(0)
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={width + 16}
        decelerationRate="fast"
        style={{ marginRight: -16, flexGrow: 0 }}
        contentContainerStyle={{ gap: 16, paddingRight: 38 }}
        onMomentumScrollEnd={(e) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width + 16))
          setIndex(Math.max(0, Math.min(items.length - 1, next)))
        }}
      >
        {items.map((r) => {
          const balance = int(r.balance),
            goal = int(r.targetAmount),
            pct =
              goal !== undefined && goal > 0 && balance !== undefined && balance >= 0
                ? Math.floor((balance / goal) * 100)
                : undefined
          const color = Object.hasOwn(accentsByName, str(r.accentColor))
            ? accentsByName[str(r.accentColor)]
            : blue
          const created = activityDate(str(r.createdAt))
          return (
            <Pressable
              key={idOf(r)}
              accessibilityRole="button"
              style={({ pressed }) => ({ width, opacity: pressed ? 0.75 : 1 })}
              onPress={() => open(idOf(r))}
            >
              <LinearGradient
                colors={[color + '25', '#FFFFFF']}
                style={{
                  flex: 1,
                  borderRadius: 20,
                  padding: 13,
                  gap: 16,
                  borderWidth: 1,
                  borderColor: 'white',
                }}
              >
                <View style={styles.row}>
                  <View style={{ padding: 7, backgroundColor: color, borderRadius: 6 }}>
                    <Wallet color="white" size={18} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T bold>{label(r)}</T>
                    <T size={12} color={muted}>
                      {str(object(r.category).name) || 'Wallet'}
                    </T>
                  </View>
                  <T size={17} bold>
                    {naira(balance)}
                  </T>
                </View>
                <View style={{ gap: 6 }}>
                  <View style={styles.spread}>
                    <T size={12} color={muted}>
                      {goal ? 'Target · ' + naira(goal) : 'No target set'}
                    </T>
                    {pct !== undefined && (
                      <T size={12} bold>
                        {pct}%
                      </T>
                    )}
                  </View>
                  {pct !== undefined && (
                    <View
                      accessibilityRole="progressbar"
                      accessibilityValue={{ min: 0, max: 100, now: Math.min(100, pct) }}
                      style={{
                        backgroundColor: '#EDF1EE',
                        height: 16,
                        borderRadius: 6,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          height: 16,
                          width: `${Math.min(100, pct)}%`,
                          backgroundColor: '#171918',
                          borderRadius: 6,
                        }}
                      />
                    </View>
                  )}
                </View>
                <View
                  style={[
                    styles.spread,
                    { borderTopWidth: 1, borderColor: '#E7EBEF', paddingTop: 10 },
                  ]}
                >
                  <T size={12} color={muted}>
                    {created ? 'Created · ' + created.label : ''}
                  </T>
                  <T size={12}>View wallet →</T>
                </View>
              </LinearGradient>
            </Pressable>
          )
        })}
      </ScrollView>
      <Dots count={items.length} index={Math.min(items.length - 1, index)} />
    </>
  )
}
export function Destinations({ start }: { start?: string }) {
  const [group, set] = useState(start === 'beneficiary' ? 'beneficiaries' : 'wallets'),
    [search, searchFor] = useState(''),
    [page, paginate] = useState(1),
    [filter, filterBy] = useState('all')
  const wallet = group === 'wallets'
  const data = useRead(
    wallet
      ? '/wallets'
      : `/beneficiaries?page=${page}&limit=20&status=${filter}&search=${encodeURIComponent(search)}`,
  )
  const [active, open] = useState<string | undefined>(start ? '' : undefined),
    [rule, edit] = useState<Target>()
  const [activity, show] = useState(false)
  const [searching, toggle] = useState(false)
  const all = useRead('/wallets/activity', wallet)
  return (
    <Page title="Destination" back={false}>
      <View style={[styles.row, { justifyContent: 'center', gap: 0 }]}>
        <Choices
          accent
          labels={{ wallets: 'Wallet', beneficiaries: 'Beneficiary' }}
          value={group}
          items={['wallets', 'beneficiaries']}
          onChange={(v) => {
            set(v)
            searchFor('')
            paginate(1)
          }}
        />
        <Icon
          label="Search destinations"
          onPress={() => {
            toggle(!searching)
            searchFor('')
            filterBy('all')
            paginate(1)
          }}
        >
          <Search size={18} color={muted} />
        </Icon>
      </View>
      {searching && (
        <Field
          label="Search"
          value={search}
          onChangeText={(s) => {
            searchFor(s)
            paginate(1)
          }}
        />
      )}
      {searching && !wallet && (
        <Choices
          value={filter}
          items={['all', 'active', 'paused']}
          onChange={(f) => {
            filterBy(f)
            paginate(1)
          }}
        />
      )}

      <Read state={data}>
        {(x) => {
          const items = rows(x, group).filter(
            (i) => !wallet || label(i).toLowerCase().includes(search.toLowerCase()),
          )
          items.forEach(idOf)
          if (wallet)
            return items.length ? (
              <WalletCards key={search} items={items} open={open} />
            ) : (
              <Empty
                title={search ? 'No matching wallets' : 'No wallets yet'}
                detail="Create a wallet to set money aside."
              />
            )
          return (
            <View style={{ gap: 12 }}>
              {!items.length && (
                <Empty
                  title="No beneficiaries here"
                  detail="Check your filters or add a bank account."
                />
              )}
              {items.map((i) => (
                <Pressable
                  key={idOf(i)}
                  accessibilityRole="button"
                  onPress={() => open(idOf(i))}
                  style={[styles.box, styles.row, { padding: 12 }]}
                >
                  <View style={{ flex: 1, gap: 5 }}>
                    <T bold>{label(i)}</T>
                    <T size={12} color={muted}>
                      {str(i.bankName)} · ••••{str(i.accountNumber).slice(-4)}
                    </T>
                  </View>
                  <T size={12} color={i.status === 'active' ? tone.success : muted}>
                    {str(i.status)}
                  </T>
                  <ChevronRight size={18} color={muted} />
                </Pressable>
              ))}
              {(items.length >= 20 || page > 1) && (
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
      <View style={{ alignSelf: 'center' }}>
        <Btn
          compact
          icon={<Plus size={18} color="white" />}
          title={wallet ? 'Create Wallet' : 'Add Beneficiary'}
          onPress={() => open('')}
        />
      </View>
      {wallet && (
        <>
          <View style={styles.spread}>
            <T bold>Recent Activity</T>
            <Btn kind="link" title="See all" onPress={() => show(true)} />
          </View>
          <View style={[styles.box, { padding: 10, gap: 2 }]}>
            <Read state={all}>
              {(x) => <Entries grouped data={rows(x, 'transactions').slice(0, 5)} />}
            </Read>
          </View>
        </>
      )}
      {activity && (
        <Sheet visible title="Wallet activity" close={() => show(false)}>
          <Ledger path="/wallets/activity" kind="all" />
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
  const item = useRead(path, !!id)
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
                    <LinearGradient colors={['#1F6493', '#0F324A']} style={styles.box}>
                      <T color="white">Wallet balance</T>
                      <T color="white" size={26} bold>
                        {naira(int(r.balance))}
                      </T>
                    </LinearGradient>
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
                <Ledger path={`${path}/transactions`} kind={wallet ? 'wallet' : 'beneficiary'} />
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
  const [matching, resolve] = useState<Resolution>({}),
    [done, finish] = useState(false)
  const [lookup] = useState(() => bankLookup(resolve))
  useEffect(() => lookup.cancel, [lookup])
  function verify(bankCode: string, accountNumber: string) {
    lookup.check(bankCode, accountNumber, online, (signal) =>
      call('/beneficiaries/resolve', { method: 'POST', body: { bankCode, accountNumber }, signal }),
    )
  }
  function submit(rule: boolean) {
    return work.run(async () => {
      if (wallet && !name.trim()) throw new InputError('Enter a wallet name.')
      if (wallet && !colors?.includes(accentColor))
        throw new InputError('Choose an available accent colour.')
      if (!wallet && !id && !bankCode) throw new InputError('Choose a bank.')
      if (!wallet && !id && !matching.name)
        throw new InputError('Check the account number and wait for the bank to confirm the name.')
      if (!categoryId) throw new InputError('Choose a category.')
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
  const colors = walletColors(accents.data)
  if (done) return <T>Saved. Close and select the destination to continue.</T>
  return (
    <>
      {!id && <Progress setup index={wallet ? 1 : 2} />}
      {wallet ? (
        <>
          <Field label="Wallet name" maxLength={60} value={name} onChangeText={rename} />
          <Field
            label="Target amount (₦, optional)"
            money
            keyboardType="decimal-pad"
            value={target}
            onChangeText={goal}
          />
          <Read state={accents}>
            {() => (
              <View style={{ gap: 10 }}>
                <T>Accent colour {accentColor}</T>
                <View style={[styles.row, { flexWrap: 'wrap', gap: 0 }]}>
                  {colors?.map((c) => (
                    <Pressable
                      key={c}
                      accessibilityRole="radio"
                      accessibilityLabel={c}
                      accessibilityState={{ checked: accentColor === c }}
                      onPress={() => tint(c)}
                      style={[styles.icon, { width: '25%' }]}
                    >
                      <View
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: accentsByName[c],
                          borderColor: accentColor === c ? tone.navy : 'white',
                          borderWidth: 3,
                        }}
                      />
                    </Pressable>
                  ))}
                </View>
                {!colors?.length && !accents.error && (
                  <>
                    <ErrorText
                      value={
                        colors
                          ? 'The server returned no wallet colours.'
                          : 'The wallet colour list could not be read.'
                      }
                    />
                    <Btn
                      title="Retry colours"
                      kind="link"
                      disabled={!online || accents.isFetching}
                      onPress={() => void accents.refetch()}
                    />
                  </>
                )}
              </View>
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
                      verify(v, accountNumber)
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
                  const digits = v.replace(/\D/g, '').slice(0, 10)
                  verify(bankCode, digits)
                  number(digits)
                }}
                secret
              />
              {(matching.loading || matching.name || matching.error) && (
                <T color={matching.error ? tone.danger : matching.name ? tone.success : muted}>
                  {matching.name
                    ? [matching.name, matching.bankName].filter(Boolean).join(' · ')
                    : matching.error || 'Checking account…'}
                </T>
              )}
              {matching?.error && (
                <Btn
                  kind="link"
                  title="Retry lookup"
                  onPress={() => {
                    verify(bankCode, accountNumber)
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

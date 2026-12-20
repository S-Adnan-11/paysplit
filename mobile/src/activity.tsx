import { useState, Fragment } from 'react'
import { Search, SlidersHorizontal, Share, ArrowDownLeft, Send, Split } from 'lucide-react-native'
import { Pressable, View, TextInput } from 'react-native'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Data, idOf, int, message, object, Path, query, rows, str } from './api'
import { useSession, useRead } from './session'
import {
  Btn,
  Empty,
  Icon,
  ink,
  tone,
  Choices,
  ErrorText,
  Field,
  InputError,
  Page,
  Read,
  Sheet,
  styles,
  T,
  useAction,
  muted,
} from './ui'
import { naira, validDate, activityDate } from './money'
import { Breakdown, Status } from './results'
import { csvFile, documentHtml, uniqueRows, matchesExport } from './statement'
import { shareCopy } from './files'

export function Entries({
  data,
  runs = false,
  grouped = false,
}: {
  data: unknown
  runs?: boolean
  grouped?: boolean
}) {
  const [picked, select] = useState('')
  const [related, open] = useState('')
  const detail = useRead(runs ? `/split-runs/${picked}` : `/transactions/${picked}`, !!picked)
  const run = useRead(`/split-runs/${related}`, !!related)
  const work = useAction()
  let items: Data[]
  try {
    items = rows(data, runs ? 'runs' : 'transactions')
    items.forEach(idOf)
  } catch {
    return <T>Activity unavailable.</T>
  }
  return (
    <>
      {!items.length && (
        <Empty
          title="No activity to show"
          detail={grouped ? 'Try another filter or date range.' : undefined}
        />
      )}
      {items.map((r, i) => {
        const when = activityDate(str(r.createdAt)),
          showMonth =
            grouped &&
            when &&
            (!i || when.group !== activityDate(str(items[i - 1].createdAt))?.group)
        const amount =
          r.currency !== undefined && r.currency !== 'NGN'
            ? undefined
            : (int(r.signedAmount) ?? int(r.amount) ?? int(r.totalAllocated))
        const outgoing = (int(r.signedAmount) ?? 0) < 0
        const Glyph = runs ? Split : outgoing ? Send : ArrowDownLeft
        return (
          <Fragment key={idOf(r)}>
            {showMonth && (
              <View style={[styles.row, { marginVertical: 8 }]}>
                <T bold>{when.group}</T>
                <View style={{ flex: 1, height: 1, backgroundColor: '#E1E1E1' }} />
              </View>
            )}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.row,
                { gap: 6, minHeight: 56, paddingVertical: 6, opacity: pressed ? 0.6 : 1 },
              ]}
              onPress={() => {
                work.setError('')
                select(idOf(r))
              }}
            >
              <View
                style={{
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 5,
                  width: 32,
                  height: 32,
                  backgroundColor: outgoing ? tone.dangerFill : tone.ice,
                }}
              >
                <Glyph color={outgoing ? tone.danger : tone.navy} size={16} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T>
                  {str(r.title) ||
                    str(r.type) ||
                    str(r.trigger) ||
                    str(r.reference) ||
                    (runs ? 'Split' : 'Transaction')}
                </T>
                <T color={muted} size={12}>
                  {when?.label || str(r.createdAt)}
                </T>
              </View>
              <View style={{ alignItems: 'flex-end', maxWidth: '49%', gap: 2 }}>
                <T color={outgoing ? tone.danger : ink} bold>
                  {naira(amount)}
                </T>
                <Status value={str(r.status)} />
              </View>
            </Pressable>
          </Fragment>
        )
      })}
      {!!picked && (
        <Sheet
          visible
          title={runs ? 'Split details' : 'Transaction details'}
          close={() => {
            select('')
            open('')
          }}
        >
          <Read state={detail}>
            {(x) => {
              const item = object(x)
              if (idOf(item) !== picked)
                return (
                  <ErrorText value="This record does not match the selection. Refresh activity." />
                )
              return (
                <>
                  <Breakdown item={item} />
                  {str(item.accountNumber) && (
                    <T>Account ••••{str(item.accountNumber).slice(-4)}</T>
                  )}
                  {str(item.splitRunId) && !runs && (
                    <Btn
                      title="Related split"
                      kind="soft"
                      onPress={() => open(str(item.splitRunId))}
                    />
                  )}
                  {related && (
                    <Read state={run}>
                      {(r) =>
                        idOf(r) === related ? (
                          <Breakdown item={object(r)} />
                        ) : (
                          <ErrorText value="The related split could not be verified." />
                        )
                      }
                    </Read>
                  )}
                  {!runs && item.status === 'success' && (
                    <Btn
                      title="Share receipt PDF"
                      busy={work.busy}
                      onPress={() =>
                        work.run(() =>
                          shareCopy(documentHtml([item], str(item.createdAt), true), true),
                        )
                      }
                    />
                  )}
                  <ErrorText value={work.error} />
                </>
              )
            }}
          </Read>
        </Sheet>
      )}
    </>
  )
}
const initial = { type: 'all', direction: 'all', status: '', search: '', from: '', to: '' }
export function Activity() {
  const [tab, set] = useState('transactions'),
    [open, show] = useState(false)
  const [filters, apply] = useState(initial),
    [draft, change] = useState(initial)
  const { call, id, online, active } = useSession()
  const [exporting, setExporting] = useState(false)
  const [term, setTerm] = useState('')
  const runs = tab === 'splits',
    work = useAction()
  const path: Path = runs ? '/split-runs' : '/transactions',
    key = runs ? 'runs' : 'transactions'
  const result = useInfiniteQuery({
    queryKey: [id, path, runs ? {} : filters],
    initialPageParam: 1,
    enabled: online && active,
    queryFn: async ({ signal, pageParam }) =>
      rows(
        await call(query(path, { ...(runs ? {} : filters), page: pageParam, limit: 20 }), {
          signal,
        }),
        key,
      ),
    getNextPageParam: (last, pages) => (last.length === 20 ? pages.length + 1 : undefined),
  })
  const search = () => apply({ ...filters, search: term.trim() })
  const records = result.data?.pages.flat() ?? []
  async function download(pdf: boolean) {
    const raw = await call(query('/transactions/export', filters), { csv: true, timeout: 45000 })
    const data = csvFile(str(raw))
    if (data.count >= 5000)
      throw new InputError('Choose a narrower period. The export reached 5,000 rows.')
    if (!pdf && data.count) return shareCopy(data.csv, false)
    const all: Data[] = []
    for (let page = 1; page <= 50; page++) {
      const batch = rows(await call(query(path, { ...filters, page, limit: 100 })), key)
      all.push(...batch)
      if (batch.length < 100) break
    }
    if (!matchesExport(all, data))
      throw new InputError(
        'The records could not be matched to the export. Refresh or use CSV instead.',
      )
    if (!pdf) return shareCopy(data.csv, false)
    await shareCopy(
      documentHtml(
        all,
        [
          filters.from || 'Start',
          filters.to || 'Today',
          filters.type,
          filters.direction,
          filters.status,
          filters.search,
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      true,
    )
  }
  return (
    <Page
      back={false}
      header={
        <View
          style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 12, backgroundColor: 'white' }}
        >
          {runs ? (
            <Btn kind="soft" title="Back to transactions" onPress={() => set('transactions')} />
          ) : (
            <>
              <View style={[styles.field, { minHeight: 42, gap: 8 }]}>
                <Search size={19} color={muted} />
                <TextInput
                  accessibilityLabel="Search transactions"
                  maxLength={100}
                  placeholder="Search"
                  placeholderTextColor={muted}
                  style={{
                    flex: 1,
                    fontSize: 14,
                    color: ink,
                    fontFamily: 'Inter_400Regular',
                    minHeight: 42,
                  }}
                  returnKeyType="search"
                  onSubmitEditing={search}
                  value={term}
                  onChangeText={(v) => {
                    setTerm(v)
                    if (!v) apply({ ...filters, search: '' })
                  }}
                />
                <Icon
                  label="Search and filter"
                  onPress={() => {
                    work.setError('')
                    change({ ...filters, search: term.trim() })
                    show(true)
                  }}
                >
                  <SlidersHorizontal size={18} color={ink} />
                </Icon>
              </View>
              <View style={[styles.spread, { flexWrap: 'wrap' }]}>
                <Choices
                  items={['all', 'wallet', 'beneficiary']}
                  labels={{ wallet: 'Wallets', beneficiary: 'Transfer' }}
                  value={filters.type}
                  onChange={(type) => apply({ ...filters, type, search: term.trim() })}
                />
                <Btn
                  title="Export"
                  icon={<Share color="white" size={16} />}
                  compact
                  onPress={() => {
                    work.setError('')
                    setExporting(true)
                  }}
                />
              </View>
              {(!!filters.status ||
                filters.direction !== 'all' ||
                !!filters.from ||
                !!filters.to ||
                filters.type === 'salary' ||
                !!filters.search ||
                term.trim() !== filters.search) && (
                <T color={muted} size={12}>
                  {term.trim() !== filters.search
                    ? 'Press Search on the keyboard to apply your text.'
                    : 'Filtered · ' +
                      [
                        filters.type,
                        filters.direction,
                        filters.status,
                        filters.search,
                        filters.from,
                        filters.to,
                      ]
                        .filter((v) => v && v !== 'all')
                        .join(' · ')}
                </T>
              )}
            </>
          )}
        </View>
      }
    >
      <Sheet title="Filter activity" visible={open} close={() => show(false)}>
        <Field
          label="Search"
          value={draft.search}
          onChangeText={(search) => change({ ...draft, search })}
        />
        <Choices
          items={['all', 'wallet', 'beneficiary', 'salary']}
          value={draft.type}
          onChange={(type) => change({ ...draft, type })}
        />
        <Choices
          items={['all', 'in', 'out']}
          value={draft.direction}
          onChange={(direction) => change({ ...draft, direction })}
        />
        <Choices
          items={['all', 'pending', 'success', 'failed', 'reversed']}
          value={draft.status || 'all'}
          onChange={(s) => change({ ...draft, status: s === 'all' ? '' : s })}
        />
        <Field
          label="From (Lagos, YYYY-MM-DD)"
          value={draft.from}
          onChangeText={(from) => change({ ...draft, from })}
        />
        <Field
          label="Through (Lagos, YYYY-MM-DD)"
          value={draft.to}
          onChangeText={(to) => change({ ...draft, to })}
        />
        <ErrorText value={work.error} />
        <Btn
          title="Apply"
          onPress={() =>
            work.run(async () => {
              if (
                [draft.from, draft.to].some((v) => v && !validDate(v)) ||
                (draft.to && draft.from > draft.to)
              )
                throw new InputError('Check the date range.')
              setTerm(draft.search)
              apply(draft)
              show(false)
            })
          }
        />
        <Btn
          title="View split runs"
          kind="soft"
          onPress={() => {
            show(false)
            set('splits')
          }}
        />
        <Btn title="Clear filters" kind="link" onPress={() => change(initial)} />
      </Sheet>
      <View style={{ gap: 4 }}>
        {result.isLoading ? (
          <T>Loading activity…</T>
        ) : result.data ? (
          <Entries
            data={records.every((r) => str(r.id)) ? uniqueRows(records) : null}
            key={tab}
            grouped
            runs={runs}
          />
        ) : null}
        {result.error && <ErrorText value={message(result.error)} />}
        {result.hasNextPage && (
          <Btn
            title="Load more"
            kind="link"
            busy={result.isFetchingNextPage}
            disabled={!online}
            onPress={() => void result.fetchNextPage()}
          />
        )}
        <Btn title="Refresh" kind="link" disabled={!online} onPress={() => void result.refetch()} />
      </View>
      {!runs && (
        <Sheet
          title="Export statement"
          visible={exporting}
          close={() => {
            if (!work.busy) setExporting(false)
          }}
        >
          <T>Exports use the current filters. Limit 5,000 rows. Only share with a trusted app.</T>
          <Btn
            title="Share statement CSV"
            disabled={!online || work.busy}
            kind="soft"
            onPress={() => work.run(() => download(false))}
          />
          <Btn
            title="Share statement PDF"
            busy={work.busy}
            disabled={!online}
            onPress={() => work.run(() => download(true))}
          />
          <ErrorText value={work.error} />
        </Sheet>
      )}
    </Page>
  )
}

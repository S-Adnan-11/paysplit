import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Data, idOf, int, message, object, Path, query, rows, str } from './api'
import { useSession, useRead } from './session'
import {
  Btn,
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
import { naira, validDate } from './money'
import { Breakdown } from './results'
import { csvFile, documentHtml, uniqueRows } from './statement'
import { shareCopy } from './files'

export function Entries({ data, runs = false }: { data: unknown; runs?: boolean }) {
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
      {!items.length && <T>No activity to show.</T>}
      {items.map((r) => (
        <Pressable
          key={idOf(r)}
          accessibilityRole="button"
          style={styles.line}
          onPress={() => {
            work.setError('')
            select(idOf(r))
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <T bold>
              {str(r.title) || str(r.type) || str(r.trigger) || str(r.reference) || 'Split'}
            </T>
            <T color={muted} size={12}>
              {str(r.createdAt)}
            </T>
          </View>
          <View style={{ maxWidth: '50%' }}>
            <T bold>{naira(int(r.signedAmount) ?? int(r.amount) ?? int(r.totalAllocated))}</T>
            <T size={12}>{str(r.status) || 'Status unavailable'}</T>
          </View>
        </Pressable>
      ))}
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
                  {related && <Read state={run}>{(r) => <Breakdown item={object(r)} />}</Read>}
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
  const records = result.data?.pages.flat() ?? []
  async function download(pdf: boolean) {
    const raw = await call(query('/transactions/export', filters), { csv: true, timeout: 45000 })
    const data = csvFile(str(raw))
    if (data.count >= 5000)
      throw new InputError('Choose a narrower period. The export reached 5,000 rows.')
    if (!pdf) return shareCopy(data.csv, false)
    const all: Data[] = []
    for (let page = 1; page <= 50; page++) {
      const batch = rows(await call(query(path, { ...filters, page, limit: 100 })), key)
      all.push(...batch)
      if (batch.length < 100) break
    }
    const refs = all.map((r) => str(r.reference)).sort()
    if (
      uniqueRows(all).length !== data.count ||
      all.length !== data.count ||
      data.references?.some((ref, i) => ref !== refs[i])
    )
      throw new InputError('Activity changed. Refresh before exporting.')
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
    <Page title="History" back={false}>
      <Choices items={['transactions', 'splits']} value={tab} onChange={set} />
      {!runs && (
        <Btn
          kind="soft"
          title="Search and filter"
          onPress={() => {
            change(filters)
            show(true)
          }}
        />
      )}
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
              apply(draft)
              show(false)
            })
          }
        />
        <Btn title="Clear filters" kind="link" onPress={() => change(initial)} />
      </Sheet>
      <View style={styles.box}>
        {result.isLoading ? (
          <T>Loading activity…</T>
        ) : result.data ? (
          <Entries
            data={records.every((r) => str(r.id)) ? uniqueRows(records) : null}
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
        <>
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
        </>
      )}
    </Page>
  )
}

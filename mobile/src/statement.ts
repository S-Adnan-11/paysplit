import Papa from 'papaparse'
import { Data, Failure, int, str } from './api'
import { naira } from './money'
export function csvFile(raw: string) {
  if (raw.length > 12000000) throw new Failure('format')
  const parsed = Papa.parse<string[]>(raw.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimiter: ',',
  })
  const [headers, ...items] = parsed.data
  if (
    parsed.errors.length ||
    !headers ||
    headers.length < 2 ||
    headers.some((h) => !h.trim()) ||
    new Set(headers.map((h) => h.trim().toLowerCase())).size !== headers.length ||
    (!items.length && !headers.some((h) => h.trim().toLowerCase() === 'reference')) ||
    items.length > 5000 ||
    items.some((r) => r.length !== headers.length) ||
    !headers.some((h) => /amount/i.test(h)) ||
    !headers.some((h) => /date|created/i.test(h))
  )
    throw new Failure('format')
  return {
    count: items.length,
    references: headers.some((h) => h.trim().toLowerCase() === 'reference')
      ? items
          .map((row) => row[headers.findIndex((h) => h.trim().toLowerCase() === 'reference')])
          .sort()
      : undefined,
    csv:
      '\uFEFF' +
      Papa.unparse(parsed.data, {
        escapeFormulae: /^(?:[\t\r\n]|\s*[=@+]|\s*-(?!\d+(?:\.\d+)?$))/,
      }),
  }
}
export function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
export function documentHtml(records: Data[], period: string, receipt = false) {
  if (!records.length && !receipt)
    return (
      '<!doctype html><html><head><meta charset="utf-8"></head><body><h1>PaySplit &middot; Statement</h1><p>Locally formatted copy &middot; ' +
      escapeHtml(period) +
      '</p><p>No transactions matched these filters.</p></body></html>'
    )
  if (!records.length || records.length >= 5000) throw new Failure('format')
  let incoming = 0,
    outgoing = 0
  const lines = records.map((r) => {
    const signed = int(r.signedAmount),
      ref = str(r.reference),
      status = str(r.status),
      date = str(r.createdAt)
    if (
      signed === undefined ||
      !ref ||
      !status ||
      !date ||
      r.currency !== 'NGN' ||
      (receipt && status !== 'success')
    )
      throw new Failure('format')
    if (status === 'success') {
      if (signed >= 0) incoming += signed
      else outgoing -= signed
    }
    if (!Number.isSafeInteger(incoming) || !Number.isSafeInteger(outgoing))
      throw new Failure('format')
    return (
      '<tr><td>' +
      escapeHtml(date) +
      '</td><td>' +
      escapeHtml(ref) +
      '</td><td>' +
      escapeHtml(status) +
      '</td><td>' +
      naira(signed) +
      '</td></tr>'
    )
  })
  return (
    '<!doctype html><html><head><meta charset="utf-8"><style>@page{margin:32px}body{font:13px sans-serif;color:#171918}table{border-collapse:collapse;width:100%}th,td{padding:8px;text-align:left;border-bottom:1px solid #ddd;overflow-wrap:anywhere}tr{break-inside:avoid}thead{display:table-header-group}</style></head><body><h1>PaySplit · ' +
    (receipt ? 'Receipt' : 'Statement') +
    '</h1><p>Locally formatted copy · ' +
    escapeHtml(period) +
    '</p><p>Successful credits ' +
    naira(incoming) +
    ' · debits ' +
    naira(outgoing) +
    '</p><table><thead><tr><th>Date</th><th>Reference</th><th>Status</th><th>NGN</th></tr></thead><tbody>' +
    lines.join('') +
    '</tbody></table></body></html>'
  )
}
export function uniqueRows(items: Data[]) {
  const seen = new Map<string, Data>()
  for (const row of items) {
    if (!str(row.id)) throw new Failure('format')
    seen.set(str(row.id), row)
  }
  return [...seen.values()]
}
// A count alone cannot detect an insertion replacing a deleted transaction.
export function matchesExport(records: Data[], exported: { count: number; references?: string[] }) {
  const refs = exported.references
  if (!records.length) return exported.count === 0 && refs?.length === 0
  if (!refs?.length || records.length !== exported.count || refs.length !== records.length)
    return false
  if (new Set(refs).size !== refs.length || refs.some((r) => !r.trim())) return false
  if (records.some((r) => !str(r.id)) || uniqueRows(records).length !== records.length) return false
  const ordered = records.map((r) => str(r.reference)).sort()
  return [...refs].sort().every((r, i) => r === ordered[i])
}

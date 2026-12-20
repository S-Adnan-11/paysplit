import { csvFile, documentHtml, uniqueRows, matchesExport } from '../src/statement'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
test('reads quoted CSV, BOM, commas and embedded newlines', () => {
  expect(csvFile('\uFEFFDate,Amount,Note\r\n2026-01-01,1,"hello,\nworld"').count).toBe(1)
  for (const raw of ['<html>', 'Date,Amount\n1', 'Date,Amount\n"broken,1', 'Date,Amount\n'])
    expect(() => csvFile(raw)).toThrow()
})
const row = {
  id: 'one',
  signedAmount: -50,
  reference: '<script>',
  currency: 'NGN',
  createdAt: '2026-01-01',
  status: 'success',
}
test('escapes references, accounts for successful movements and keeps reversals visible', () => {
  const html = documentHtml(
    [row, { ...row, status: 'reversed' }, { ...row, status: 'pending' }],
    'Period',
  )
  expect(html).not.toContain('<script>')
  expect(html).toContain('debits ₦0.50')
  expect(html).toContain('reversed')
  expect(html).toContain('pending')
  expect(() => documentHtml(Array(5000).fill(row), 'Period')).toThrow()
  expect(() => documentHtml([{ ...row, currency: undefined }], 'Period')).toThrow()
  expect(uniqueRows([row, row])).toHaveLength(1)
})
test('escapes formula prefixes even when a spreadsheet would evaluate a number', () => {
  const { csv } = csvFile('Date,Amount,Note\n2026-01-01,-12.50,=42\n2026-01-01,1,  @SUM(A1)')
  expect(csv).toContain("'=42")
  expect(csv).toContain("'  @SUM(A1)")
  expect(csv).not.toContain("'-12.50")
})
test('PDF needs the same unambiguous transaction references as the CSV', () => {
  const second = { ...row, id: 'two', reference: 'B' }
  const records = [row, second],
    proof = { count: 2, references: ['B', row.reference] }
  expect(matchesExport(records, proof)).toBe(true)
  expect(matchesExport(records, { count: 2 })).toBe(false)
  expect(matchesExport(records, { count: 2, references: ['B', 'different'] })).toBe(false)
  expect(matchesExport([row, { ...second, id: row.id }], proof)).toBe(false)
  expect(
    matchesExport([row, { ...second, reference: row.reference }], {
      count: 2,
      references: [row.reference, row.reference],
    }),
  ).toBe(false)
  expect(() => csvFile('Date,Amount,reference,Reference\n2026-01-01,100,a,b')).toThrow()
})

test('a header-only statement requires an empty filtered ledger and cannot become a receipt', () => {
  const parsed = csvFile(
    'Reference,Date (WAT),Type,Description,Destination,Category,Status,Direction,Amount (NGN),Fee (NGN),Narration',
  )
  expect(parsed.count).toBe(0)
  expect(matchesExport([], parsed)).toBe(true)
  expect(matchesExport([row], parsed)).toBe(false)
  expect(matchesExport([], { count: 0 })).toBe(false)
  expect(documentHtml([], 'All')).toContain('No transactions matched')
  expect(() => documentHtml([], 'All', true)).toThrow()
})

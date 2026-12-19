import { csvFile, documentHtml, uniqueRows } from '../src/statement'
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

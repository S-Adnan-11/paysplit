import { units, naira, instruction, payday, validDate } from '../src/money'
test('decimal input keeps kobo and basis points exact', () => {
  expect(units('0.01')).toBe(1)
  expect(units('30,000')).toBe(3000000)
  expect(units('12.50', 'percentage')).toBe(1250)
  expect(instruction('12.50', 'percentage')).toBe(12.5)
  expect(naira(-3000000)).toBe('₦-30,000.00')
  expect(() => units('100.01', 'percentage')).toThrow()
})
test.each([
  '1.235',
  '1,2',
  '0',
  '-9',
  '+1',
  '₦3',
  '1e3',
  'Infinity',
  'NaN',
  '90071992547409.92',
  '1.',
  '1 000',
])('rejects %s', (input) => expect(() => units(input)).toThrow())
test.each(['2026-01-31', '2026-02-28', '2028-02-29', '2028-03-31'])(
  'clamps without changing the preference for %s',
  (date) => {
    expect(payday(31, new Date(date))).toEqual({ date, overdue: false })
  },
)
test('Lagos crosses midnight at 23 UTC', () => {
  expect(payday(1, new Date('2026-01-31T23:00:00Z'))).toEqual({
    date: '2026-02-01',
    overdue: false,
  })
  expect(payday(4, new Date('2026-03-05')).overdue).toBe(true)
  expect(validDate('2026-02-29')).toBe(false)
})

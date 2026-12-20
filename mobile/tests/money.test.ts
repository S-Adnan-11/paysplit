import {
  editMoney,
  groupMoney,
  activityDate,
  units,
  naira,
  instruction,
  payday,
  validDate,
} from '../src/money'
test('decimal input keeps kobo and basis points exact', () => {
  expect(units('0.01')).toBe(1)
  expect(units('30,000')).toBe(3000000)
  expect(units('12.50', 'percentage')).toBe(1250)
  expect(instruction('12.50', 'percentage')).toBe(12.5)
  expect(naira(-3000000)).toBe('-₦30,000.00')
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
test('formats signed NGN at every thousands boundary without losing kobo', () => {
  expect(naira(100000001)).toBe('₦1,000,000.01')
  expect(naira(-1)).toBe('-₦0.01')
  expect(naira(Number.MAX_SAFE_INTEGER)).toBe('₦90,071,992,547,409.91')
})
test('history groups by Lagos date and never silently guesses a timezone', () => {
  expect(activityDate('2026-12-31T23:05:00Z')).toEqual({
    group: 'January 2027',
    label: 'Jan 1, 2027',
  })
  expect(activityDate('2025-02-29')).toBeUndefined()
  expect(activityDate('2026-02-21T11:10:10')).toBeUndefined()
})

test('money editing preserves precision, grouping and insertion position', () => {
  expect(groupMoney('1250000.50')).toBe('1,250,000.50')
  expect(editMoney('', '1,250,000.50')).toEqual({ value: '1250000.50', caret: 12 })
  expect(editMoney('500', '5000')).toEqual({ value: '5000', caret: 5 })
  expect(editMoney('50,000', '50000')).toEqual({ value: '5000', caret: 1 })
  expect(editMoney('1,234', '1,9234')).toEqual({ value: '19234', caret: 2 })
  expect(groupMoney('1234.')).toBe('1,234.')
})

test('rapid edits can arrive before the native field has drawn its separator', () => {
  expect(editMoney('2,500', '25000')).toEqual({ value: '25000', caret: 6 })
  expect(editMoney('25,000', '250000')).toEqual({ value: '250000', caret: 7 })
})

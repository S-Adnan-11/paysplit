import { asDraft, buildRule, eligible, matchingRule, Draft } from '../src/ruleModel'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
const form: Draft = {
  destinationType: 'wallet',
  destination: 'test',
  priority: '2',
  method: 'fixed',
  text: '30,000',
  name: 'Rent',
  status: 'paused',
}
test('only the selected destination travels on the wire', () => {
  const wallet = buildRule(form)
  expect(wallet).toMatchObject({ walletId: 'test', value: 3000000, status: 'paused' })
  expect(wallet).not.toHaveProperty('beneficiaryId')
  const beneficiary = buildRule({
    ...form,
    method: 'percentage',
    text: '12.50',
    destinationType: 'beneficiary',
  })
  expect(beneficiary).not.toHaveProperty('walletId')
  expect(beneficiary).toMatchObject({ beneficiaryId: 'test', value: 12.5 })
  expect(matchingRule([wallet], 'wallet', 'test')).toBe(wallet)
})
test('preserves server priority and prevents new out-of-range priorities', () => {
  const known = { ...buildRule(form), priority: 42, id: 'r' }
  expect(buildRule(asDraft(known), known).priority).toBe(42)
  expect(() => buildRule({ ...form, priority: '11' })).toThrow()
})
test('verification and salary activation are distinct', () => {
  expect(eligible({ status: 'approved' }, { status: 'pending' })).toBe(false)
  expect(eligible({ status: 'pending' }, { status: 'active' })).toBe(false)
  expect(eligible({ status: 'approved' }, { status: 'active' })).toBe(true)
})

test.each(['wallet', 'beneficiary'] as const)(
  'linked %s restores the saved rule identity and amount',
  (destinationType) => {
    const row = { ...buildRule({ ...form, destinationType }), id: 'saved' }
    const existing = matchingRule([row], destinationType, form.destination)
    expect(existing && asDraft(existing)).toMatchObject({
      editing: 'saved',
      destinationType,
      destination: form.destination,
      text: '30000.00',
    })
    expect(matchingRule([row], destinationType, 'other')).toBeUndefined()
  },
)

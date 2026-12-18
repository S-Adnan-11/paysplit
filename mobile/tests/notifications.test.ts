import { notificationState, dateHeading } from '../src/notifications'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
test('read status is explicit and ambiguous updates are left alone', () => {
  expect(notificationState({})).toBeUndefined()
  expect(notificationState({ readAt: 'bad data' })).toBeUndefined()
  expect(notificationState({ isRead: true, readAt: null })).toBeUndefined()
  expect(notificationState({ readAt: null })).toBe(false)
  expect(notificationState({ isRead: false })).toBe(false)
  expect(notificationState({ readAt: '2026-12-01T12:34:56.000Z' })).toBe(true)
})
test('uses Lagos calendar boundaries for the notification feed', () => {
  const now = Date.parse('2026-12-31T23:10:00Z')
  expect(dateHeading('2026-12-31T23:01:00Z', now)).toBe('Today')
  expect(dateHeading('2026-12-31T22:59:59Z', now)).toBe('Yesterday')
  expect(dateHeading('2026-11-01T01:00:00Z', now)).toBe('Nov 1, 2026')
  expect(dateHeading(null, now)).toBe('Date unavailable')
})

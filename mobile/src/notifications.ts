import { Data, str } from './api'
import { activityDate, lagosDay } from './money'

export function notificationState(item: Data) {
  const timestamp = item.readAt === null ? false : activityDate(str(item.readAt)) ? true : undefined
  if (typeof item.isRead === 'boolean') {
    if (timestamp !== undefined && item.isRead !== timestamp) return
    return item.isRead
  }
  return timestamp
}
export function dateHeading(created: unknown, now: number) {
  const value = activityDate(str(created))?.label
  if (!value) return 'Date unavailable'
  if (value === activityDate(lagosDay(new Date(now)))?.label) return 'Today'
  if (value === activityDate(lagosDay(new Date(now - 86400000)))?.label) return 'Yesterday'
  return value
}

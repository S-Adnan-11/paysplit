import { View } from 'react-native'
import { Data, str, int } from './api'
import { T, styles, muted } from './ui'
import { naira } from './money'
import { list } from './ruleModel'
export function Breakdown({ item }: { item: Data }) {
  return (
    <View style={styles.box}>
      <T bold>{str(item.status) || 'Status unavailable'}</T>
      {['reference', 'trigger', 'createdAt', 'reason', 'failureReason'].map((k) =>
        str(item[k]) ? <T key={k}>{str(item[k])}</T> : null,
      )}
      {Object.entries({
        requestedAmount: 'Requested',
        amount: 'Amount',
        signedAmount: 'Signed amount',
        fee: 'Fees',
        totalAllocated: 'Allocated',
        remainder: 'Remaining',
      }).map(([k, v]) =>
        int(item[k]) !== undefined ? (
          <T key={k}>
            {v} · {naira(int(item[k]))}
          </T>
        ) : null,
      )}
      {list(item, 'transactions').map((t, i) => (
        <T key={i}>
          {str(t.reference)} · {str(t.status) || 'Status unavailable'} ·{' '}
          {naira(int(t.signedAmount) ?? int(t.amount))}
        </T>
      ))}
      {Array.isArray(item.skipped) &&
        list(item.skipped, 'skipped').map((t, i) => (
          <T key={i} color={muted}>
            Skipped · {str(t.name)} {str(t.reason)} {naira(int(t.requestedAmount))}
          </T>
        ))}
    </View>
  )
}

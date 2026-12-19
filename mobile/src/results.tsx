import { View } from 'react-native'
import { Data, str, int } from './api'
import { T, styles, muted, tone } from './ui'
import { naira } from './money'
import { list } from './ruleModel'
export function Status({ value }: { value: string }) {
  const ok = value === 'success',
    bad = ['failed', 'reversed'].includes(value)
  return (
    <View
      style={{
        alignSelf: 'flex-end',
        backgroundColor: ok ? tone.successFill : bad ? tone.dangerFill : '#FFF3DE',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 14,
      }}
    >
      <T size={12} color={ok ? tone.success : bad ? tone.danger : tone.pending}>
        {value
          ? value[0].toUpperCase() + value.slice(1).replaceAll('_', ' ')
          : 'Status unavailable'}
      </T>
    </View>
  )
}
export function Breakdown({ item }: { item: Data }) {
  return (
    <View style={styles.box}>
      <View style={styles.spread}>
        <T bold>Status</T>
        <Status value={str(item.status)} />
      </View>
      {['reference', 'trigger', 'createdAt', 'reason', 'failureReason'].map((k) =>
        str(item[k]) ? (
          <View style={styles.spread} key={k}>
            <T color={muted}>
              {
                {
                  reference: 'Reference',
                  trigger: 'Trigger',
                  createdAt: 'Date',
                  reason: 'Reason',
                  failureReason: 'Failure reason',
                }[k]
              }
            </T>
            <T>{str(item[k])}</T>
          </View>
        ) : null,
      )}
      {item.currency !== undefined && item.currency !== 'NGN' ? (
        <T>Currency unavailable for naira amounts.</T>
      ) : (
        Object.entries({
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
        )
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

import { useEffect, useState, useCallback } from 'react'
import { ScrollView, View, RefreshControl, Pressable, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import { Bell, Eye, EyeOff, UserRound } from 'lucide-react-native'
import { router, useFocusEffect } from 'expo-router'
import Svg, { Circle, Rect } from 'react-native-svg'
import { z } from 'zod'
import { useSession, useRead, load, save } from './session'
import { object, int, str, rows } from './api'
import { Btn, T, Read, styles, ink, blue, Icon, muted, paper } from './ui'
import { naira } from './money'
import { list } from './ruleModel'
import { Entries } from './activity'
const snapshot = z.object({
  balance: z.number().int().optional(),
  wallets: z.number().int().optional(),
  at: z.number().int(),
})
function Ring({
  wallet,
  beneficiary,
  remainder,
  hidden,
}: {
  wallet?: number
  beneficiary?: number
  remainder?: number
  hidden: boolean
}) {
  const total = (wallet ?? 0) + (beneficiary ?? 0) + (remainder ?? 0)
  const known =
    !hidden &&
    wallet !== undefined &&
    beneficiary !== undefined &&
    remainder !== undefined &&
    total > 0 &&
    Math.min(wallet, beneficiary, remainder) >= 0
  const c = Math.PI * 164
  return (
    <View style={[styles.box, { borderWidth: 1, borderColor: '#eee' }]}>
      <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 210 }}>
        <Svg width={210} height={210} viewBox="0 0 210 210">
          <Circle cx={105} cy={105} r={82} fill="none" stroke="#EDF0F2" strokeWidth={10} />
          {known &&
            [wallet, beneficiary].map((v, i) =>
              v ? (
                <Circle
                  key={i}
                  cx={105}
                  cy={105}
                  r={82}
                  fill="none"
                  stroke={i ? ink : blue}
                  strokeWidth={10}
                  strokeLinecap="round"
                  rotation={i ? -90 : -90 - (360 * wallet) / total}
                  origin="105,105"
                  strokeDasharray={[Math.max(0, (c * v) / total - 10), c]}
                  strokeDashoffset={-5}
                />
              ) : null,
            )}
        </Svg>
        <View style={{ position: 'absolute', maxWidth: 140, gap: 6 }}>
          <T center size={12}>
            Salary remainder
          </T>
          <T bold center size={20}>
            {hidden ? '••••' : naira(remainder)}
          </T>
        </View>
      </View>
      <View style={styles.spread}>
        {[wallet, beneficiary].map((v, i) => (
          <View
            key={i}
            style={{ flex: 1, paddingLeft: 8, borderLeftColor: i ? ink : blue, borderLeftWidth: 4 }}
          >
            <T size={16} bold>
              {hidden ? '••••' : naira(v)}
            </T>
            <T color={muted}>{i ? 'Beneficiaries' : 'Wallets'}</T>
          </View>
        ))}
      </View>
    </View>
  )
}
function Flow({ data }: { data: unknown }) {
  const buckets = list(data, 'buckets')
  const scale = Math.max(
    1,
    ...buckets.flatMap((b) => [Math.abs(int(b.wallets) ?? 0), Math.abs(int(b.beneficiaries) ?? 0)]),
  )
  return (
    <ScrollView horizontal>
      {buckets.map((b, i) => {
        const a = int(b.wallets),
          c = int(b.beneficiaries)
        return (
          <View key={i} style={{ width: 108, alignItems: 'center', gap: 5 }}>
            <Svg width={64} height={140}>
              {[a, c].map((n, j) =>
                n === undefined ? null : (
                  <Rect
                    key={j}
                    x={j * 30 + 6}
                    y={70 - (Math.max(0, n) * 68) / scale}
                    height={(Math.abs(n) * 68) / scale}
                    width={23}
                    rx={5}
                    fill={j ? ink : blue}
                  />
                ),
              )}
            </Svg>
            <T bold>{str(b.label) || str(b.month)}</T>
            <T size={12} color={muted}>
              Wallets {naira(a)}
            </T>
            <T size={12}>Transfers {naira(c)}</T>
          </View>
        )
      })}
      {!buckets.length && <T>No cash flow yet.</T>}
    </ScrollView>
  )
}
export default function Dashboard({ go }: { go: (n: number) => void }) {
  const { id, online, refresh } = useSession(),
    safe = useSafeAreaInsets()
  const me = useRead('/auth/me'),
    summary = useRead('/dashboard/summary'),
    salary = useRead('/salary-account'),
    notices = useRead('/notifications?limit=5'),
    flow = useRead('/dashboard/cash-flow'),
    recent = useRead('/transactions?limit=5'),
    setup = useRead('/setup/progress')
  const [mask, setMask] = useState(!online),
    [cached, cache] = useState<z.infer<typeof snapshot>>(),
    [warning, warn] = useState(false)
  const [page, setPage] = useState(0)
  const width = useWindowDimensions().width - 52
  const stats = object(summary.data),
    account = object(salary.data),
    user = object(object(me.data).user)
  const balance = int(account.balance) ?? int(stats.balance),
    wallets = int(stats.walletsTotal)
  const key = 'summary.' + id,
    at = salary.dataUpdatedAt || summary.dataUpdatedAt
  useFocusEffect(
    useCallback(() => {
      if (online) refresh()
    }, [online, refresh]),
  )
  const [lastOnline, rememberOnline] = useState(online)
  if (lastOnline !== online) {
    rememberOnline(online)
    if (!online) setMask(true)
  }
  useEffect(() => {
    let live = true
    if (at && balance !== undefined) {
      const next = { at, balance, wallets }
      void save(key, next)
        .then(() => {
          if (live) cache(next)
        })
        .catch(() => warn(true))
    } else
      void load(key)
        .then((x) => {
          if (live) cache(snapshot.safeParse(x).data)
        })
        .catch(() => warn(true))
    return () => {
      live = false
    }
  }, [key, at, balance, wallets])
  const amounts = [balance ?? cached?.balance, wallets ?? cached?.wallets]
  const percent = int(object(object(setup.data).progress).percent)
  const partition = object(stats.partition)
  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <ScrollView
        refreshControl={<RefreshControl refreshing={summary.isRefetching} onRefresh={refresh} />}
        contentContainerStyle={{ paddingBottom: 130 + safe.bottom }}
      >
        <LinearGradient
          colors={['#050505', '#10181C', '#082738']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 1 }}
          style={{ paddingTop: safe.top + 12, paddingHorizontal: 16, paddingBottom: 110, gap: 28 }}
        >
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Profile"
              style={[styles.icon, { backgroundColor: blue, borderRadius: 28 }]}
              onPress={() => router.push('/profile')}
            >
              <UserRound color="white" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <T color="white" bold size={17}>
                Hello{str(user.firstName) ? ', ' + str(user.firstName) : ''}!
              </T>
              <T color="#C8CED2" size={12}>
                {new Date().toLocaleDateString('en-NG', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  timeZone: 'Africa/Lagos',
                })}
              </T>
            </View>
            <Icon label="Notifications" onPress={() => router.push('/notifications')}>
              <Bell color="white" />
              {!!int(object(notices.data).unreadCount) && (
                <T color="white">{int(object(notices.data).unreadCount)}</T>
              )}
            </Icon>
          </View>
          <View style={{ backgroundColor: '#0007', borderRadius: 12, padding: 14, gap: 6 }}>
            <View style={styles.spread}>
              <T color="white">Notification</T>
              <Btn kind="link" title="View" onPress={() => router.push('/notifications')} />
            </View>
            {!online ? (
              <T color="white">
                {balance !== undefined || cached?.balance !== undefined
                  ? 'Offline · Showing your last available balance'
                  : 'Offline · No saved balance available'}
              </T>
            ) : (
              <Read state={notices}>
                {(x) => {
                  const first = rows(x, 'notifications')[0]
                  return (
                    <T color="white">
                      {first ? str(first.message) || str(first.title) : 'No notifications yet'}
                    </T>
                  )
                }}
              </Read>
            )}
          </View>
        </LinearGradient>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={width + 12}
          decelerationRate="fast"
          onMomentumScrollEnd={(e) =>
            setPage(Math.round(e.nativeEvent.contentOffset.x / (width + 12)))
          }
          style={{ marginTop: -70 }}
          contentContainerStyle={{ paddingHorizontal: 26, gap: 12 }}
        >
          {amounts.map((n, i) => (
            <View key={i} style={[styles.box, { width, borderWidth: 1, borderColor: '#D6ECF8' }]}>
              <T>{i ? 'Total wallet balance' : 'Salary Account Balance'}</T>
              <View style={styles.row}>
                <T size={28} bold>
                  {mask ? '••••••' : naira(n)}
                </T>
                <Icon
                  label={mask ? 'Show balances' : 'Hide balances'}
                  onPress={() => setMask(!mask)}
                >
                  {mask ? <EyeOff size={19} color={ink} /> : <Eye color={ink} size={19} />}
                </Icon>
              </View>
              <View style={styles.spread}>
                <T color={muted}>{i ? '' : str(account.status).replaceAll('_', ' ')}</T>
                <Btn
                  kind="link"
                  title={i ? 'View wallets' : 'View Account Details'}
                  onPress={() => (i ? go(2) : router.push('/salary'))}
                />
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={{ padding: 14, gap: 16, backgroundColor: paper }}>
          <View style={[styles.row, { justifyContent: 'center' }]}>
            {amounts.map((_, i) => (
              <View
                key={i}
                style={{
                  width: i === page ? 28 : 10,
                  height: 4,
                  borderRadius: 3,
                  backgroundColor: i === page ? ink : '#ddd',
                }}
              />
            ))}
          </View>
          {!!(cached?.at || at) && (
            <T size={12} color={muted}>
              Updated {new Date(cached?.at || at).toLocaleString()}
            </T>
          )}
          {warning && <T>Couldn’t save the offline balance.</T>}
          {summary.error && (
            <Btn kind="soft" title="Retry dashboard" onPress={() => void summary.refetch()} />
          )}
          {percent !== 100 && (
            <View style={styles.box}>
              <T bold>Complete your account setup {percent !== undefined ? percent + '%' : ''}</T>
              <Btn kind="soft" title="Verification" onPress={() => router.push('/kyc')} />
              <Btn
                kind="link"
                title="Salary income source"
                onPress={() => router.push('/income')}
              />
            </View>
          )}
          <View style={styles.box}>
            <View style={styles.spread}>
              <T size={16}>Salary Partition</T>
              <Btn kind="link" title="See Rules ›" onPress={() => go(3)} />
            </View>
            <Ring
              wallet={int(partition.wallets)}
              beneficiary={int(partition.beneficiaries)}
              remainder={int(partition.remainder)}
              hidden={mask}
            />
            {!!str(stats.nextSplitRun) && <T>Next expected split · {str(stats.nextSplitRun)}</T>}
          </View>
          {!mask && (
            <>
              <View style={styles.box}>
                <T size={16}>Salary Allocation &amp; Split Cash Flow</T>
                <Read state={flow}>{(x) => <Flow data={x} />}</Read>
              </View>
              <View style={styles.box}>
                <T bold>Recent activity</T>
                <Read state={recent}>{(x) => <Entries data={x} />}</Read>
                <Btn kind="link" title="See all activity" onPress={() => go(1)} />
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </View>
  )
}

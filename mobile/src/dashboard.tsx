import { useEffect, useState, useCallback } from 'react'
import { ScrollView, View, RefreshControl, Pressable, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import { ClipboardList, ChevronRight, Bell, Eye, EyeOff, UserRound } from 'lucide-react-native'
import { router, useFocusEffect } from 'expo-router'
import Svg, { Circle, Rect } from 'react-native-svg'
import { z } from 'zod'
import { useSession, useRead, load, save } from './session'
import { object, int, str, rows, query } from './api'
import { Sheet, Dots, Empty, tone, Btn, T, Read, styles, ink, blue, Icon, muted, paper } from './ui'
import { naira, lagosDay } from './money'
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
  const c = Math.PI * 180
  return (
    <View style={[styles.box, { borderWidth: 1, borderColor: '#eee' }]}>
      <View style={{ alignItems: 'center', justifyContent: 'center', minHeight: 210 }}>
        <Svg width={210} height={210} viewBox="0 0 210 210">
          <Circle cx={105} cy={105} r={90} fill="none" stroke="#EDF0F2" strokeWidth={10} />
          <Circle cx={105} cy={105} r={74} fill="white" stroke="#CDD3DB" strokeDasharray={[8, 6]} />
          {known &&
            [wallet, beneficiary].map((v, i) =>
              v ? (
                <Circle
                  key={i}
                  cx={105}
                  cy={105}
                  r={90}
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
            Spend Account Remainder
          </T>
          <T bold center size={20}>
            {hidden ? '••••' : naira(remainder)}
          </T>
          {known && (
            <T center size={11} color={muted}>
              {Math.floor((100 * remainder) / total)}% left
            </T>
          )}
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
  const buckets = rows(data, 'buckets')
  const scale = Math.max(
    1,
    ...buckets.flatMap((b) => [Math.abs(int(b.wallets) ?? 0), Math.abs(int(b.beneficiaries) ?? 0)]),
  )
  if (!buckets.length) return <Empty title="No cash flow yet" />
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      {buckets.map((b, i) => {
        const a = int(b.wallets),
          c = int(b.beneficiaries)
        return (
          <View key={i} style={{ width: 92, alignItems: 'center', gap: 5 }}>
            <Svg width={80} height={190}>
              {[5, 50, 95, 140, 185].map((y) => (
                <Rect
                  key={y}
                  x={0}
                  y={y}
                  width={80}
                  height={1}
                  fill={y === 95 ? '#8C9398' : '#EDEEEF'}
                />
              ))}
              {[a, c].map((n, j) =>
                n === undefined ? null : (
                  <Rect
                    key={j}
                    x={j * 27 + 14}
                    y={95 - (Math.max(0, n) * 89) / scale}
                    height={(Math.abs(n) * 89) / scale}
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
    </ScrollView>
  )
}
export default function Dashboard({ go }: { go: (n: number, start?: string) => void }) {
  const { id, online, refresh } = useSession(),
    safe = useSafeAreaInsets()
  const [setupOpen, showSetup] = useState(false),
    [days, selectDays] = useState(0),
    [asOf, stamp] = useState(Date.now)
  const range = days
    ? { from: lagosDay(new Date(asOf - (days - 1) * 86400000)), to: lagosDay(new Date(asOf)) }
    : undefined
  const me = useRead('/auth/me'),
    summary = useRead('/dashboard/summary'),
    salary = useRead('/salary-account'),
    notices = useRead('/notifications?limit=5'),
    flow = useRead(query('/dashboard/cash-flow', range)),
    recent = useRead('/transactions?limit=5'),
    setup = useRead('/setup/progress')
  const [mask, setMask] = useState(!online),
    [cached, cache] = useState<z.infer<typeof snapshot>>(),
    [warning, warn] = useState(false)
  const [page, setPage] = useState(0)
  const width = useWindowDimensions().width - 52
  const stats = object(summary.data),
    account = object(salary.data),
    user = object(object(me.data).user ?? me.data)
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
  const amounts = [
    balance ?? (!online ? cached?.balance : undefined),
    wallets ?? (!online ? cached?.wallets : undefined),
  ]
  const percent = int(object(object(setup.data).progress).percent)
  const partition = object(stats.partition)
  const checklist = list(object(setup.data).setupChecklist, 'steps')
  const actions = [
    { label: 'Salary income source', next: () => router.push('/income') },
    { label: 'Create a wallet', next: () => go(2, 'wallet') },
    { label: 'Add a beneficiary', next: () => go(2, 'beneficiary') },
    { label: 'Set a split rule', next: () => go(3, 'rule') },
  ]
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
          style={{ paddingTop: safe.top + 12, paddingHorizontal: 16, paddingBottom: 122, gap: 42 }}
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
          <View
            style={{
              backgroundColor: '#000A',
              borderRadius: 12,
              paddingHorizontal: 10,
              paddingBottom: 12,
              gap: 2,
              marginHorizontal: 16,
              minHeight: 94,
            }}
          >
            <View style={styles.spread}>
              <T color="white">Notification</T>
              <Pressable
                accessibilityRole="button"
                style={styles.icon}
                onPress={() => router.push('/notifications')}
              >
                <T color={blue}>View ›</T>
              </Pressable>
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
            <View
              key={i}
              style={[
                styles.box,
                {
                  width,
                  gap: 2,
                  paddingHorizontal: 12,
                  paddingVertical: 12,
                  borderWidth: 1,
                  borderColor: '#D6ECF8',
                },
              ]}
            >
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
                <T size={12} color={muted}>
                  {i
                    ? ''
                    : !mask && account.status === 'active' && str(account.accountNumber)
                      ? '••••' + str(account.accountNumber).slice(-4)
                      : str(account.status).replaceAll('_', ' ')}
                </T>
                <Btn
                  kind="link"
                  compact
                  title={i ? 'View wallets' : 'View Account Details'}
                  onPress={() => (i ? go(2) : router.push('/salary'))}
                />
              </View>
            </View>
          ))}
        </ScrollView>
        <View style={{ padding: 14, gap: 16, backgroundColor: paper }}>
          <Dots index={page} count={amounts.length} />
          {!online && !!(cached?.at || at) && (
            <T size={12} color={muted}>
              Updated {new Date(cached?.at || at).toLocaleString()}
            </T>
          )}
          {warning && <T>Couldn’t save the offline balance.</T>}
          {summary.error && (
            <Btn kind="soft" title="Retry dashboard" onPress={() => void summary.refetch()} />
          )}
          {percent !== 100 && (
            <Pressable
              accessibilityRole="button"
              style={[
                styles.box,
                styles.row,
                { padding: 12, backgroundColor: '#F7FCFF', borderWidth: 1, borderColor: '#D6EDFD' },
              ]}
              onPress={() => showSetup(true)}
            >
              <ClipboardList size={22} color={blue} />
              <View style={{ flex: 1, gap: 4 }}>
                <T bold color={tone.navy}>
                  Complete Onboarding {percent !== undefined ? percent + '%' : ''}
                </T>
                <T size={12}>Verify your account and configure your salary split.</T>
              </View>
              <ChevronRight color={blue} size={18} />
            </Pressable>
          )}
          {setupOpen && (
            <Sheet visible title="Complete Account Setup" close={() => showSetup(false)}>
              {percent !== undefined && (
                <T bold center size={24}>
                  {percent}%
                </T>
              )}
              <T center color={muted}>
                Complete identity verification, then set up your income and destinations.
              </T>
              <Btn
                title="Profile & Identity Verification"
                onPress={() => {
                  showSetup(false)
                  router.push('/kyc')
                }}
              />
              {actions.map(({ label, next }, i) => (
                <Pressable
                  key={label}
                  style={[styles.box, styles.row, { borderWidth: 1, borderColor: '#D6EDFD' }]}
                  accessibilityRole="button"
                  onPress={() => {
                    showSetup(false)
                    next()
                  }}
                >
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 16,
                      backgroundColor: tone.ice,
                    }}
                  >
                    <T color={tone.navy} size={12}>
                      Step {i + 1}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T bold>{label}</T>
                    {!!str(checklist[i]?.title) &&
                      str(checklist[i]?.title) === label &&
                      checklist[i]?.completed === true && <T color={tone.success}>Done</T>}
                  </View>
                  <ChevronRight size={16} color={muted} />
                </Pressable>
              ))}
            </Sheet>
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
                <View style={[styles.row, { flexWrap: 'wrap' }]}>
                  {[0, 7, 30].map((n) => (
                    <Pressable
                      accessibilityState={{ selected: n === days }}
                      accessibilityRole="button"
                      key={n}
                      onPress={() => {
                        stamp(Date.now())
                        selectDays(n)
                      }}
                      style={[
                        styles.button,
                        {
                          backgroundColor: n === days ? tone.ice : paper,
                          minHeight: 42,
                          paddingHorizontal: 9,
                        },
                      ]}
                    >
                      <T size={12}>{n ? n + ' days' : 'Monthly'}</T>
                    </Pressable>
                  ))}
                </View>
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

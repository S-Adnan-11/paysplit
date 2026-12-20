import { useEffect, useState, useCallback } from 'react'
import { ScrollView, View, RefreshControl, Pressable, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { LinearGradient } from 'expo-linear-gradient'
import { ClipboardList, ChevronRight, Bell, Eye, EyeOff, UserRound } from 'lucide-react-native'
import { router, useFocusEffect } from 'expo-router'
import { cashFlow } from './cashFlow'
import Svg, { Circle } from 'react-native-svg'
import { z } from 'zod'
import { useSession, useRead, load, save } from './session'
import { object, int, str, rows, query } from './api'
import { Sheet, Dots, Empty, tone, Btn, T, Read, styles, ink, blue, Icon, muted, paper } from './ui'
import { naira, lagosDay, activityDate } from './money'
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
function Flow({ points, peak }: ReturnType<typeof cashFlow>) {
  const [selection, choose] = useState<number>()
  const current = selection !== undefined && points[selection] ? selection : 0
  const active = points[current]
  const { width } = useWindowDimensions()
  const column = Math.max(50, Math.floor((width - 60) / Math.min(6, points.length || 1)))
  if (!active)
    return (
      <Empty
        title="No cash flow yet"
        detail="Choose another date range or check again after your first split."
      />
    )
  return (
    <View style={{ gap: 12 }}>
      <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        <T bold size={17}>
          {active.label}
        </T>
        <View style={[styles.row, { flexWrap: 'wrap' }]}>
          {[active.wallets, active.beneficiaries].map((amount, i) => (
            <View key={i} style={{ flexGrow: 1, gap: 3 }}>
              <View style={[styles.row, { gap: 5 }]}>
                <View
                  style={{ height: 8, width: 8, borderRadius: 4, backgroundColor: i ? ink : blue }}
                />
                <T color={muted} size={12}>
                  {i ? 'Beneficiaries' : 'Wallets'}
                </T>
              </View>
              <T bold size={16}>
                {naira(amount)}
              </T>
            </View>
          ))}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {points.map(({ label, wallets, beneficiaries }, i) => {
          const selected = i === current
          const together = Math.sign(wallets) === Math.sign(beneficiaries)
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={
                label + ', wallets ' + naira(wallets) + ', beneficiaries ' + naira(beneficiaries)
              }
              onPress={() => choose(i)}
              style={{ width: column, gap: 10, alignItems: 'center' }}
            >
              <View
                style={{
                  height: 224,
                  width: '100%',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                {[8, 60, 112, 164, 216].map((y) => (
                  <View
                    key={y}
                    style={{
                      position: 'absolute',
                      top: y,
                      width: '100%',
                      height: 1,
                      backgroundColor: y === 112 ? '#7B8085' : tone.faint,
                    }}
                  />
                ))}
                {selected && (
                  <View
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      borderLeftWidth: 1,
                      borderStyle: 'dashed',
                      borderColor: muted,
                    }}
                  />
                )}
                {[wallets, beneficiaries].map((value, j) => {
                  if (!value) return null
                  const color = j ? ink : blue
                  const height = Math.max(1, 104 * (Math.abs(value) / peak))
                  const side = together ? (j ? 10 : -10) : 0
                  return (
                    <View
                      key={j}
                      style={{
                        position: 'absolute',
                        top: value > 0 ? 112 - height : 112,
                        height,
                        width: together ? 17 : 24,
                        transform: [{ translateX: side }],
                        backgroundColor: selected ? color : color + '21',
                        borderTopLeftRadius: value > 0 ? 9 : 0,
                        borderTopRightRadius: value > 0 ? 9 : 0,
                        borderBottomLeftRadius: value < 0 ? 9 : 0,
                        borderBottomRightRadius: value < 0 ? 9 : 0,
                        borderTopWidth: value > 0 ? 2 : 0,
                        borderBottomWidth: value < 0 ? 2 : 0,
                        borderColor: color,
                      }}
                    />
                  )
                })}
              </View>
              <T size={12} bold={selected} center color={selected ? ink : muted}>
                {label}
              </T>
            </Pressable>
          )
        })}
      </ScrollView>
    </View>
  )
}
function NoticePages({ messages }: { messages: string[] }) {
  const [index, setIndex] = useState(0)
  const width = Math.max(1, useWindowDimensions().width - 84)
  if (!messages.length) return <T color="white">No notifications yet</T>
  return (
    <View style={{ gap: 8 }}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / width)
          setIndex(Math.max(0, Math.min(messages.length - 1, next)))
        }}
      >
        {messages.map((message, i) => (
          <Pressable
            accessibilityRole="button"
            key={i}
            style={{ width }}
            onPress={() => router.push('/notifications')}
          >
            <T color="white">{message}</T>
          </Pressable>
        ))}
      </ScrollView>
      {messages.length > 1 && (
        <View style={[styles.row, { gap: 3 }]}>
          {messages.map((_, i) => (
            <View
              key={i}
              style={{
                height: 3,
                borderRadius: 3,
                width: i === index ? 16 : 6,
                backgroundColor: i === index ? blue : '#19597F',
              }}
            />
          ))}
        </View>
      )}
    </View>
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
  const ngn =
    (stats.currency === undefined || stats.currency === 'NGN') &&
    (account.currency === undefined || account.currency === 'NGN')
  const balance = ngn ? (int(account.balance) ?? int(stats.balance)) : undefined,
    wallets = ngn ? (int(object(stats.wallets).total) ?? int(stats.walletsTotal)) : undefined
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
  const nextRun = str(object(stats.nextSplitRun).date) || str(stats.nextSplitRun)
  const partition = object(ngn ? stats.partition : undefined)
  const setupBody = object(setup.data)
  const flags = object(setupBody.setupChecklist)
  const complete = [flags.salaryDateSet, flags.hasWallet, flags.hasBeneficiary, flags.hasSplitRule]
  const checklist = list(setupBody.setupChecklist ?? setupBody, 'steps')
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
            <Icon
              label={
                (int(object(notices.data).unreadCount) ?? 0) > 0
                  ? 'Notifications, unread updates'
                  : 'Notifications'
              }
              onPress={() => router.push('/notifications')}
            >
              <View
                style={{
                  backgroundColor: '#FFFFFF20',
                  width: 44,
                  height: 44,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 22,
                }}
              >
                <Bell color="white" fill="white" size={20} />
                {(int(object(notices.data).unreadCount) ?? 0) > 0 && (
                  <View
                    style={{
                      position: 'absolute',
                      top: 5,
                      right: 6,
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: blue,
                    }}
                  />
                )}
              </View>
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
              <View style={[styles.row, { gap: 5 }]}>
                <Bell color="white" size={15} />
                <T color="white">Notification</T>
              </View>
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
                  const messages = rows(x, 'notifications')
                    .slice(0, 5)
                    .map((n) => str(n.message) || str(n.title) || 'View notification')
                  return <NoticePages key={notices.dataUpdatedAt} messages={messages} />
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
          onMomentumScrollEnd={(e) => {
            const next = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width + 12))
            setPage(Math.max(0, Math.min(amounts.length - 1, next)))
          }}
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
                  {mask ? '••••••' : ngn ? naira(n) : 'Unavailable'}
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
                    {(complete[i] === true ||
                      (!!str(checklist[i]?.title) &&
                        str(checklist[i]?.title) === label &&
                        checklist[i]?.completed === true)) && <T color={tone.success}>Done</T>}
                  </View>
                  <ChevronRight size={16} color={muted} />
                </Pressable>
              ))}
            </Sheet>
          )}
          <View style={[styles.box, { padding: 12, gap: 4 }]}>
            <View style={styles.spread}>
              <T size={16}>Salary Partition</T>
              <Btn compact kind="link" title="See Rules ›" onPress={() => go(3)} />
            </View>
            <Ring
              wallet={int(partition.toWallets) ?? int(partition.wallets)}
              beneficiary={int(partition.toBeneficiaries) ?? int(partition.beneficiaries)}
              remainder={int(partition.remaining) ?? int(partition.remainder)}
              hidden={mask}
            />
            {!!nextRun && <T>Next expected split · {activityDate(nextRun)?.label ?? nextRun}</T>}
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
                <Read state={flow}>{(x) => <Flow key={days} {...cashFlow(x)} />}</Read>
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

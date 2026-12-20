import { dateHeading, notificationState } from './notifications'
import { Fragment, useState } from 'react'
import {
  ChevronRight,
  Copy,
  Landmark,
  Bell,
  KeyRound,
  LogOut,
  Camera,
  BadgeCheck,
  BriefcaseBusiness,
  UserRound,
} from 'lucide-react-native'
import { Image, View, Pressable, Switch } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { File } from 'expo-file-system'
import { router } from 'expo-router'
import { usePrivateScreen } from './capture'
import { Data, idOf, int, object, rows, str } from './api'
import { useRead, useSession } from './session'
import {
  Btn,
  Choices,
  ErrorText,
  Field,
  InputError,
  Page,
  Read,
  Sheet,
  styles,
  T,
  blue,
  muted,
  tone,
  Empty,
  useAction,
} from './ui'
import { password } from './auth'
import { Capture } from './media'
export function Notifications() {
  const [page, set] = useState(1),
    [filter, select] = useState('all'),
    [today] = useState(Date.now)
  const feed = useRead(
    `/notifications?page=${page}&limit=20${filter === 'unread' ? '&unreadOnly=true' : ''}`,
  )
  const { call, refresh, online } = useSession(),
    work = useAction()
  function read(id?: string) {
    return work.run(async () => {
      await call(id ? `/notifications/${id}/read` : '/notifications/read-all', { method: 'POST' })
      refresh()
    })
  }
  return (
    <Page
      title="Notifications"
      header={
        <View
          style={[
            styles.spread,
            {
              paddingHorizontal: 16,
              backgroundColor: 'white',
              paddingVertical: 10,
              flexWrap: 'wrap',
            },
          ]}
        >
          <Choices
            items={['all', 'unread', 'read']}
            value={filter}
            onChange={(v) => {
              select(v)
              set(1)
            }}
          />
          <Btn
            title="Mark all as read"
            compact
            kind="link"
            disabled={!online || work.busy || !feed.data || feed.isFetching}
            onPress={() => read()}
          />
        </View>
      }
    >
      <ErrorText value={work.error} />
      <Read state={feed}>
        {(x) => {
          const pageItems = rows(x, 'notifications')
          const items =
            filter === 'read' ? pageItems.filter((n) => notificationState(n) === true) : pageItems
          const count = int(object(x).unreadCount)
          return (
            <>
              {count !== undefined && <T color={muted}>Unread · {count}</T>}
              {!items.length && (
                <Empty
                  title={
                    filter === 'read'
                      ? 'No read updates on this page'
                      : filter === 'unread'
                        ? 'No unread notifications'
                        : 'No notifications yet'
                  }
                  detail={
                    pageItems.length === 20
                      ? 'Check the next page for older updates.'
                      : 'Your updates will appear here.'
                  }
                />
              )}
              {items.map((n, i) => {
                const day = dateHeading(n.createdAt, today),
                  unread = notificationState(n) === false
                return (
                  <Fragment key={idOf(n)}>
                    {(!i || day !== dateHeading(items[i - 1].createdAt, today)) && (
                      <T size={15} bold>
                        {day}
                      </T>
                    )}
                    <View
                      style={[styles.box, styles.row, { alignItems: 'flex-start', padding: 12 }]}
                    >
                      <View
                        style={{
                          backgroundColor: unread ? blue : tone.ice,
                          padding: 7,
                          borderRadius: 16,
                        }}
                      >
                        <Bell size={16} color={unread ? 'white' : blue} />
                      </View>
                      <View style={{ flex: 1, gap: 5 }}>
                        <T size={16} bold>
                          {str(n.title) || 'Account update'}
                        </T>
                        {!!str(n.message) && <T color={muted}>{str(n.message)}</T>}
                        {unread && (
                          <View style={{ alignSelf: 'flex-start' }}>
                            <Btn
                              title="Mark as read"
                              compact
                              kind="link"
                              disabled={!online || work.busy}
                              onPress={() => read(idOf(n))}
                            />
                          </View>
                        )}
                      </View>
                    </View>
                  </Fragment>
                )
              })}
              {(page > 1 || pageItems.length === 20) && (
                <View style={styles.spread}>
                  <Btn
                    title="Previous"
                    kind="link"
                    disabled={page === 1}
                    onPress={() => set(page - 1)}
                  />
                  <T>{page}</T>
                  <Btn
                    title="Next"
                    kind="link"
                    disabled={pageItems.length !== 20}
                    onPress={() => set(page + 1)}
                  />
                </View>
              )}
            </>
          )
        }}
      </Read>
    </Page>
  )
}
const preferenceLabels = {
  salaryReceived: 'Salary received',
  splitCompleted: 'Split completed',
  transferUpdates: 'Transfer updates',
  accountUpdates: 'Account updates',
}
function Preferences() {
  const settings = useRead('/users/me/notification-preferences'),
    [channel, select] = useState('email'),
    work = useAction()
  const { call, online, refresh } = useSession()
  return (
    <>
      <Choices items={['email', 'push', 'sms']} value={channel} onChange={select} />
      <T>Email delivery is supported. Push and SMS preferences are stored for later.</T>
      <Read state={settings}>
        {(x) => {
          const prefs = object(object(x)[channel])
          const available = Object.entries(preferenceLabels).filter(
            ([key]) => typeof prefs[key] === 'boolean',
          )
          return available.length ? (
            available.map(([key, label]) => (
              <View key={key} style={[styles.spread, { minHeight: 48 }]}>
                <T>{label}</T>
                <Switch
                  accessibilityLabel={label}
                  trackColor={{ true: blue, false: '#DDD' }}
                  thumbColor="white"
                  disabled={!online || work.busy || settings.isFetching}
                  value={!!prefs[key]}
                  onValueChange={(v) =>
                    work.run(async () => {
                      if (!online) throw new InputError('Reconnect before changing preferences.')
                      await call('/users/me/notification-preferences', {
                        method: 'PUT',
                        body: { [channel]: { [key]: v } },
                      })
                      refresh()
                    })
                  }
                />
              </View>
            ))
          ) : (
            <T>Preferences unavailable.</T>
          )
        }}
      </Read>
      <ErrorText value={work.error} />
    </>
  )
}
function Personal({ user, close }: { user: Data; close: () => void }) {
  const { call, refresh, online } = useSession(),
    work = useAction()
  const kyc = useRead('/kyc/status'),
    locked = user.namesLocked === true || object(kyc.data).status === 'approved'
  const [firstName, first] = useState(str(user.firstName)),
    [lastName, last] = useState(str(user.lastName)),
    [phoneNumber, phone] = useState(str(user.phoneNumber))
  return (
    <>
      <Field editable={!locked} label="First name" value={firstName} onChangeText={first} />
      <Field editable={!locked} label="Last name" value={lastName} onChangeText={last} />
      <Field
        label="Phone number"
        value={phoneNumber}
        onChangeText={phone}
        keyboardType="phone-pad"
      />
      <T>Verified names are locked after approval.</T>
      <Btn
        title="Save details"
        busy={work.busy}
        disabled={!online}
        onPress={() =>
          work.run(async () => {
            const body = Object.fromEntries(
              Object.entries({ firstName, lastName, phoneNumber }).filter(
                ([k, v]) => v.trim() && v !== user[k] && (!locked || k === 'phoneNumber'),
              ),
            )
            if (!Object.keys(body).length) throw new InputError('Enter a change first.')
            await call('/users/me', { method: 'PATCH', body })
            refresh()
            close()
          })
        }
      />
      <ErrorText value={work.error} />
    </>
  )
}
function Security({ close }: { close: () => void }) {
  const { call, enter, online, leave } = useSession(),
    work = useAction()
  const [currentPassword, current] = useState(''),
    [newPassword, next] = useState(''),
    [confirmPassword, confirm] = useState('')
  return (
    <>
      <T>Changing your password signs out other devices.</T>
      <Field label="Current password" secret value={currentPassword} onChangeText={current} />
      <Field label="New password" value={newPassword} onChangeText={next} secret />
      <Field label="Confirm password" value={confirmPassword} onChangeText={confirm} secret />
      <Btn
        title="Change password"
        disabled={!online}
        busy={work.busy}
        onPress={() =>
          work.run(async () => {
            if (
              !currentPassword ||
              !password.safeParse(newPassword).success ||
              newPassword !== confirmPassword
            )
              throw new InputError(
                'Match the confirmation and use 8 characters or more with upper and lower case, a digit and a symbol.',
              )
            const response = await call('/auth/password/change', {
              method: 'POST',
              body: { currentPassword, newPassword, confirmPassword },
            })
            try {
              await enter(response, false)
              close()
            } catch {
              await leave()
            }
          })
        }
      />
      <ErrorText value={work.error} />
    </>
  )
}
export function Profile() {
  usePrivateScreen()
  const { call, refresh, online, leave } = useSession()
  const profile = useRead('/users/me/profile'),
    [modal, show] = useState(''),
    [photo, attach] = useState<File>(),
    [copiedId, setCopiedId] = useState(false),
    work = useAction()
  const payload = object(profile.data)
  const user = object(payload.user ?? profile.data)
  const accountId = str(user.accountId) || str(payload.accountId)
  const level = user.tier ?? payload.tier
  const tier = typeof level === 'number' ? 'Tier ' + level : str(level)
  const rawAvatar = str(user.profileImageUrl) || str(payload.profileImageUrl)
  const avatar = /^https:\/\//i.test(rawAvatar) ? rawAvatar : ''
  function close() {
    show('')
    attach(undefined)
    work.setError('')
  }
  function picture(remove: boolean) {
    return work.run(async () => {
      const body = new FormData()
      if (!remove && photo) body.append('image', photo)
      await call('/users/me/profile-image', {
        method: remove ? 'DELETE' : 'PUT',
        body: remove ? undefined : body,
        timeout: 40000,
      })
      refresh()
      close()
    })
  }
  function row(title: string, Glyph: typeof Bell, onPress: () => void, danger = false) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.line, { minHeight: 52, opacity: pressed ? 0.55 : 1 }]}
      >
        <Glyph size={21} color={danger ? tone.danger : blue} />
        <View style={{ flex: 1 }}>
          <T size={16} color={danger ? tone.danger : undefined}>
            {title}
          </T>
        </View>
        {!danger && <ChevronRight size={17} color={muted} />}
      </Pressable>
    )
  }
  return (
    <Page title="Profile">
      <Read state={profile}>
        {() => (
          <View style={[styles.box, { gap: 10 }]}>
            <Pressable
              style={styles.row}
              accessibilityLabel="Personal details"
              accessibilityRole="button"
              onPress={() => show('Personal details')}
            >
              {avatar ? (
                <Image
                  source={{ uri: avatar }}
                  accessibilityLabel="Profile photo"
                  style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: tone.ice }}
                />
              ) : (
                <View style={{ backgroundColor: tone.ice, padding: 13, borderRadius: 26 }}>
                  <UserRound color={blue} size={24} />
                </View>
              )}
              <View style={{ gap: 4, flex: 1 }}>
                <T bold>
                  {[str(user.firstName), str(user.lastName)].filter(Boolean).join(' ') ||
                    'Personal details'}
                </T>
                {!!str(user.email) && <T color={muted}>{str(user.email)}</T>}
                {!!tier && (
                  <T size={12} color={tone.navy}>
                    {tier}
                  </T>
                )}
              </View>
              <ChevronRight size={19} color={muted} />
            </Pressable>
            {!!accountId && (
              <View
                style={[
                  styles.spread,
                  { borderTopWidth: 1, borderColor: tone.faint, paddingTop: 8 },
                ]}
              >
                <T size={12} color={muted}>
                  Account ID · {accountId}
                </T>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Copy account ID"
                  hitSlop={8}
                  style={[styles.row, { gap: 4, minHeight: 44, paddingHorizontal: 6 }]}
                  onPress={() =>
                    work.run(async () => {
                      await Clipboard.setStringAsync(accountId)
                      setCopiedId(true)
                    })
                  }
                >
                  <Copy size={14} color={tone.navy} />
                  <T size={12} color={tone.navy}>
                    {copiedId ? 'Copied' : 'Copy'}
                  </T>
                </Pressable>
              </View>
            )}
          </View>
        )}
      </Read>
      <T size={16} bold>
        Main
      </T>
      <View style={[styles.box, { paddingVertical: 0, gap: 0 }]}>
        {row('Account Details', Landmark, () => router.push('/salary'))}
        {row('Notification Preferences', Bell, () => show('Notification preferences'))}
        {row('Profile Picture', Camera, () => show('Profile picture'))}
        {row('Identity Verification', BadgeCheck, () => router.push('/kyc'))}
        {row('Salary Income Source', BriefcaseBusiness, () => router.push('/income'))}
      </View>
      <T size={16} bold>
        Security
      </T>
      <View style={[styles.box, { paddingVertical: 0 }]}>
        {row('Change Password', KeyRound, () => show('Security'))}
      </View>
      <T size={16} bold>
        Actions
      </T>
      <View style={[styles.box, { paddingVertical: 0 }]}>
        {row('Sign out', LogOut, () => show('Sign out of PaySplit?'), true)}
      </View>
      <Sheet visible={!!modal} title={modal} close={close}>
        {modal === 'Personal details' && (
          <Personal
            user={{ ...user, namesLocked: payload.namesLocked ?? user.namesLocked }}
            close={close}
          />
        )}
        {modal === 'Security' && <Security close={close} />}
        {modal === 'Notification preferences' && <Preferences />}
        {modal === 'Profile picture' && (
          <>
            <Capture title="Profile photo" change={attach} />
            <Btn
              title="Upload"
              disabled={!photo || !online}
              busy={work.busy}
              onPress={() => picture(false)}
            />
            <Btn
              title="Remove profile picture"
              kind="danger"
              disabled={!online || work.busy}
              onPress={() => picture(true)}
            />
          </>
        )}
        {modal === 'Sign out of PaySplit?' && (
          <>
            <T>
              This clears your local drafts and cached balance. Online sign-out revokes sessions on
              all devices.
            </T>
            <Btn title="Confirm sign out" kind="danger" onPress={() => void leave(true)} />
            <Btn kind="link" title="Cancel" onPress={close} />
          </>
        )}
        <ErrorText value={work.error} />
      </Sheet>
    </Page>
  )
}

import { useState } from 'react'
import { View } from 'react-native'
import { File } from 'expo-file-system'
import { router } from 'expo-router'
import { usePreventScreenCapture } from 'expo-screen-capture'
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
  Toggle,
  useAction,
} from './ui'
import { password } from './auth'
import { Capture } from './media'
export function Notifications() {
  const [page, set] = useState(1),
    feed = useRead(`/notifications?page=${page}&limit=20`)
  const { call, refresh, online } = useSession(),
    work = useAction()
  function read(id?: string) {
    return work.run(async () => {
      await call(id ? `/notifications/${id}/read` : '/notifications/read-all', { method: 'POST' })
      refresh()
    })
  }
  return (
    <Page title="Notifications">
      <Btn
        title="Mark all as read"
        kind="soft"
        disabled={!online || work.busy}
        onPress={() => read()}
      />
      <ErrorText value={work.error} />
      <Read state={feed}>
        {(x) => {
          const items = rows(x, 'notifications')
          return (
            <>
              <T>Unread · {int(object(x).unreadCount) ?? 'Unavailable'}</T>
              {items.length === 0 && <T>No notifications yet</T>}
              {items.map((n) => (
                <View key={idOf(n)} style={styles.box}>
                  <T bold>{str(n.title)}</T>
                  <T>{str(n.message)}</T>
                  <T size={12}>{str(n.createdAt)}</T>
                  {(n.isRead === false || n.readAt === null) && (
                    <Btn
                      title="Mark as read"
                      kind="link"
                      disabled={!online || work.busy}
                      onPress={() => read(idOf(n))}
                    />
                  )}
                </View>
              ))}
              <View style={styles.spread}>
                <Btn
                  title="Previous"
                  kind="link"
                  disabled={page === 1}
                  onPress={() => set(page - 1)}
                />
                <Btn
                  title="Next"
                  kind="link"
                  disabled={items.length !== 20}
                  onPress={() => set(page + 1)}
                />
              </View>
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
              <Toggle
                key={key}
                label={label}
                value={!!prefs[key]}
                onChange={(v) =>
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
  const [firstName, first] = useState(str(user.firstName)),
    [lastName, last] = useState(str(user.lastName)),
    [phoneNumber, phone] = useState(str(user.phoneNumber))
  return (
    <>
      <Field label="First name" value={firstName} onChangeText={first} />
      <Field label="Last name" value={lastName} onChangeText={last} />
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
                ([k, v]) => v.trim() && v !== user[k],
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
  usePreventScreenCapture()
  const { call, refresh, online, leave } = useSession()
  const profile = useRead('/users/me/profile'),
    [modal, show] = useState(''),
    [photo, attach] = useState<File>(),
    work = useAction()
  const user = object(object(profile.data).user)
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
  return (
    <Page title="Profile & Settings">
      <Read state={profile}>
        {() => (
          <View style={styles.box}>
            <T bold size={20}>
              {str(user.firstName)} {str(user.lastName)}
            </T>
            <T>{str(user.email)}</T>
            <Btn kind="soft" title="Personal details" onPress={() => show('Personal details')} />
          </View>
        )}
      </Read>
      <View style={styles.box}>
        <Btn kind="link" title="Profile picture" onPress={() => show('Profile picture')} />
        <Btn kind="link" title="Identity verification" onPress={() => router.push('/kyc')} />
        <Btn kind="link" title="Salary income source" onPress={() => router.push('/income')} />
        <Btn kind="link" title="Security" onPress={() => show('Security')} />
        <Btn
          kind="link"
          title="Notification preferences"
          onPress={() => show('Notification preferences')}
        />
      </View>
      <Btn title="Sign out" kind="danger" onPress={() => show('Sign out of PaySplit?')} />
      <Sheet visible={!!modal} title={modal} close={close}>
        {modal === 'Personal details' && <Personal user={user} close={close} />}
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

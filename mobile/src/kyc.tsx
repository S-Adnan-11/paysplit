import { View } from 'react-native'
import { Progress } from './progress'
import { useState } from 'react'
import { File } from 'expo-file-system'
import { usePrivateScreen } from './capture'
import { object, str, rows, int, Path } from './api'
import { useRead, useSession } from './session'
import { Capture } from './media'
import {
  Btn,
  Choices,
  muted,
  ErrorText,
  Field,
  InputError,
  Page,
  Pick,
  Read,
  styles,
  T,
  tone,
  useAction,
} from './ui'
import { list } from './ruleModel'
export default function Kyc() {
  usePrivateScreen()
  const status = useRead('/kyc/status'),
    salary = useRead('/salary-account'),
    countries = useRead('/kyc/countries')
  const { call, online, refresh } = useSession(),
    work = useAction()
  const [country, select] = useState(''),
    [phone, type] = useState(''),
    [method, choose] = useState(''),
    [number, enter] = useState('')
  const [front, setFront] = useState<File>(),
    [back, setBack] = useState<File>(),
    [selfie, shot] = useState<File>(),
    [version, reset] = useState(0)
  const current = object(status.data)
  const code = country || str(current.countryCode)
  const selected = list(countries.data, 'countries').find((c) => c.code === code)
  const methods = Array.isArray(selected?.methods)
    ? selected.methods.filter(
        (m): m is string =>
          typeof m === 'string' && ['nin', 'bvn', 'passport', 'drivers_license'].includes(m),
      )
    : []
  const extra = object(salary.data).actionRequired === 'add_bvn_or_nin'
  const step = extra ? 'identity' : str(current.currentStep).toLowerCase()
  const available = extra ? ['bvn', 'nin'] : methods
  const national = method === 'nin' || method === 'bvn'
  const pending = current.status === 'pending' || (current.status === 'approved' && !extra)
  function clear() {
    reset((v) => v + 1)
    setFront(undefined)
    setBack(undefined)
    shot(undefined)
    enter('')
    choose('')
  }
  async function send() {
    let path: Path, body: Record<string, unknown> | FormData
    if (step === 'profile') {
      if (!selected || !phone.trim())
        throw new InputError('Choose your country and enter your phone number.')
      path = '/kyc/profile'
      body = { countryCode: code, phoneNumber: phone.trim() }
    } else if (step === 'identity' && available.includes(method)) {
      if (national) {
        if (!/^\d{11}$/.test(number)) throw new InputError('Enter all 11 digits.')
        path = extra ? '/salary-account/identity' : '/kyc/identity/nigeria'
        body = { method, idNumber: number }
      } else {
        if (!front) throw new InputError('Add the front of your document.')
        path = '/kyc/identity/international'
        const form = new FormData()
        form.append('documentType', method)
        form.append('front', front)
        if (back) form.append('back', back)
        body = form
      }
    } else if (step === 'liveness' && selfie) {
      path = '/kyc/liveness'
      const form = new FormData()
      form.append('selfie', selfie)
      body = form
    } else throw new InputError('Check your current verification step and required fields.')
    try {
      await call(path, { method: step === 'profile' ? 'PUT' : 'POST', body, timeout: 45000 })
      type('')
      refresh()
      await status.refetch()
    } finally {
      clear()
    }
  }
  return (
    <Page title="Profile Verification">
      <Read state={status}>
        {() => (
          <>
            {!pending && ['profile', 'identity', 'liveness'].includes(step) && (
              <Progress index={['profile', 'identity', 'liveness'].indexOf(step)} />
            )}
            <T bold size={16}>
              {pending
                ? 'Verification status'
                : step === 'profile'
                  ? 'Profile Basics'
                  : step === 'identity'
                    ? 'Identity Verification'
                    : step === 'liveness'
                      ? 'Biometric Liveness'
                      : 'Verification status'}
            </T>
            {step === 'profile' && !pending && (
              <T color={muted}>
                Select your country of residence and enter your mobile number with its country code.
              </T>
            )}
            {pending || current.status === 'rejected' || !step ? (
              <T>{str(current.status) || 'Status unavailable'}</T>
            ) : null}
            {int(current.attemptsRemaining) !== undefined && (
              <T>Attempts remaining · {int(current.attemptsRemaining)}</T>
            )}
          </>
        )}
      </Read>
      {!pending && (
        <>
          {(step === 'profile' || (step === 'identity' && !selected && !extra)) && (
            <Read state={countries}>
              {(data) => (
                <Pick
                  searchable
                  label="Residence Country"
                  value={code}
                  onChange={(v) => {
                    clear()
                    select(v)
                  }}
                  items={rows(data).map((c) => ({
                    id: str(c.code),
                    name:
                      countryFlag(str(c.code)) +
                      str(c.name) +
                      ' · ' +
                      str(c.dialCode) +
                      ' · ' +
                      str(c.currency),
                  }))}
                />
              )}
            </Read>
          )}
          {step === 'profile' && (
            <View style={{ gap: 6 }}>
              {!!str(selected?.dialCode) && (
                <View style={[styles.row, { gap: 8 }]}>
                  <View
                    style={{
                      backgroundColor: tone.ice,
                      borderColor: '#D6EDFD',
                      borderWidth: 1,
                      borderRadius: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                    }}
                  >
                    <T bold color={tone.navy}>
                      {countryFlag(code)}
                      {str(selected?.dialCode)}
                    </T>
                  </View>
                  <T size={12} color={muted}>
                    Local or international format for {str(selected?.name)}.
                  </T>
                </View>
              )}
              <Field
                label="Mobile Phone Number"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={type}
              />
            </View>
          )}
          {step === 'identity' && (
            <>
              <Choices
                labels={{ nin: 'NIN', bvn: 'BVN', drivers_license: 'Driver’s licence' }}
                value={method}
                items={available}
                onChange={(v) => {
                  clear()
                  choose(v)
                }}
              />
              {national ? (
                <Field
                  label={method.toUpperCase()}
                  value={number}
                  keyboardType="number-pad"
                  maxLength={11}
                  onChangeText={(v) => enter(v.replace(/\D/g, '').slice(0, 11))}
                  secret
                />
              ) : method ? (
                <>
                  <Capture key={'front' + version} title="Document front" change={setFront} />
                  <Capture
                    key={'back' + version}
                    title="Document back (optional)"
                    change={setBack}
                  />
                </>
              ) : null}
            </>
          )}
          {step === 'identity' && !available.length && (
            <T>Choose a supported country to see available identity checks.</T>
          )}
          {step === 'liveness' && (
            <Capture key={'selfie' + version} title="Liveness check" selfie change={shot} />
          )}
          <T size={12} color={muted}>
            Use approved sandbox details only. Never upload real identity documents or personal
            selfies.
          </T>
          <View style={{ flexGrow: 1 }} />
          {['profile', 'identity', 'liveness'].includes(step) && (
            <Btn
              title={step === 'profile' ? 'Continue' : 'Submit for verification'}
              disabled={
                !online || !!status.error || status.isFetching || current.attemptsRemaining === 0
              }
              busy={work.busy}
              onPress={() => work.run(send)}
            />
          )}
        </>
      )}
      <ErrorText value={work.error} />
      <Btn kind="link" title="Refresh verification" onPress={refresh} />
    </Page>
  )
}

function countryFlag(code: string) {
  return /^[A-Z]{2}$/.test(code)
    ? Array.from(code, (c) => String.fromCodePoint(127397 + c.charCodeAt(0))).join('') + ' '
    : ''
}

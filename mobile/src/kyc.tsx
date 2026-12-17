import { useState } from 'react'
import { File } from 'expo-file-system'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { object, str, rows, int, Path } from './api'
import { useRead, useSession } from './session'
import { Capture } from './media'
import { Btn, Choices, ErrorText, Field, InputError, Page, Pick, Read, T, useAction } from './ui'
import { list } from './ruleModel'
export default function Kyc() {
  usePreventScreenCapture()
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
    } finally {
      clear()
    }
  }
  return (
    <Page title="Identity verification">
      <T>
        Use only approved sandbox details. Never upload real identity documents or personal selfies.
      </T>
      <Read state={status}>
        {(x) => (
          <>
            <T bold size={18}>
              {str(object(x).status) || 'Status unavailable'}
            </T>
            <T>Current step · {step || 'Check status'}</T>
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
                  label="Country"
                  value={code}
                  onChange={(v) => {
                    clear()
                    select(v)
                  }}
                  items={rows(data).map((c) => ({
                    id: str(c.code),
                    name: str(c.name) + ' · ' + str(c.dialCode) + ' · ' + str(c.currency),
                  }))}
                />
              )}
            </Read>
          )}
          {step === 'profile' && (
            <Field
              label={'Mobile phone ' + str(selected?.dialCode)}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={type}
            />
          )}
          {step === 'identity' && (
            <>
              <Choices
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
                  onChangeText={enter}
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
          {step === 'liveness' && (
            <Capture key={'selfie' + version} title="Liveness check" selfie change={shot} />
          )}
          {['profile', 'identity', 'liveness'].includes(step) && (
            <Btn
              title="Submit for verification"
              disabled={!online || current.attemptsRemaining === 0}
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

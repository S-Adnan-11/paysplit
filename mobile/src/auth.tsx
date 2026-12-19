import { ComponentRef, useCallback, useEffect, useState, useRef } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useForm, Controller } from 'react-hook-form'
import { View, BackHandler, Pressable, TextInput, StyleSheet } from 'react-native'
import { z } from 'zod'
import { usePreventScreenCapture } from 'expo-screen-capture'
import { Failure, int, object, request, str, unwrap, Path } from './api'
import {
  Back,
  blue,
  tone,
  Btn,
  ErrorText,
  Field,
  Page,
  T,
  Toggle,
  muted,
  styles,
  useAction,
  InputError,
} from './ui'
import { useSession } from './session'

export const password = z
  .string()
  .min(8)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/[0-9]/)
  .regex(/[^a-zA-Z0-9\s]/)
const titles = {
  login: 'Welcome back!',
  signup: 'Create an account',
  verify: 'Check Your Email',
  create: 'Create password',
  forgot: 'Forgot password?',
  resetCode: 'Verify reset code',
  reset: 'Reset password',
}
type Step = keyof typeof titles
type Fields = {
  firstName: string
  lastName: string
  email: string
  password: string
  confirm: string
  code: string
}
const empty = { firstName: '', lastName: '', email: '', password: '', confirm: '', code: '' }
export function authTopPadding(top: number, hasBack: boolean) {
  // The header spacing includes the status bar. Keep the tap target below any cutout.
  return Math.max(4, (hasBack ? 79 : 73) - top)
}
export default function Auth() {
  usePreventScreenCapture()
  const { top } = useSafeAreaInsets()
  const { online, enter, notice } = useSession()
  const [step, set] = useState<Step>('login'),
    [remember, toggle] = useState(false),
    [until, untilSet] = useState(0),
    [now, tick] = useState(Date.now)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const [feedback, say] = useState('')
  const { control, handleSubmit, reset, getValues, setValue } = useForm<Fields>({
    defaultValues: empty,
  })
  const setup = useRef(''),
    work = useAction()
  const otp = step === 'verify' || step === 'resetCode'
  const creating = step === 'create' || step === 'reset'
  const wait = Math.max(0, Math.ceil((until - now) / 1000))
  useEffect(() => {
    if (!wait) return
    const clock = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(clock)
  }, [wait])
  const { setError } = work
  const go = useCallback(
    (next: Step, email = getValues('email').trim()) => {
      if (next !== 'create') setup.current = ''
      reset({ ...empty, email })
      setError('')
      set(next)
      say('')
    },
    [getValues, reset, setError],
  )
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'login') return false
      if (!work.busy) go('login', '')
      return true
    })
    return () => listener.remove()
  }, [step, go, work.busy])
  function cooldown(seconds = 0) {
    tick(Date.now())
    untilSet(Date.now() + 1000 * seconds)
  }
  async function post(path: Path, body: Record<string, unknown>, token?: string) {
    if (!online) throw new Failure('offline')
    try {
      const controller = new AbortController()
      pending.current = controller
      const result = object(
        unwrap(await request(path, { method: 'POST', body, token, signal: controller.signal })),
      )
      if (controller.signal.aborted) throw new Failure('stale')
      if (int(result.resendAvailableInSeconds) !== undefined)
        cooldown(int(result.resendAvailableInSeconds))
      return result
    } catch (e) {
      if (e instanceof Failure && e.wait) cooldown(e.wait)
      if (e instanceof Failure && e.status === 401 && step === 'create') {
        go('verify')
        throw new InputError('Setup expired. Request a new verification code.')
      }
      throw e
    }
  }
  const submit = () =>
    handleSubmit((v) =>
      work.run(async () => {
        const email = v.email.trim(),
          code = v.code
        if (!z.email().safeParse(email).success)
          throw new InputError('Enter a valid email address.')
        if (otp && !/^\d{6}$/.test(code))
          throw new InputError('Enter the six digits from your email.')
        if (creating) {
          if (!password.safeParse(v.password).success)
            throw new InputError(
              'Use at least 8 characters, including upper and lower case, a digit and a symbol.',
            )
          if (v.confirm !== v.password) throw new InputError('Passwords do not match.')
        }
        switch (step) {
          case 'login':
            if (!v.password) throw new InputError('Enter your password.')
            try {
              await enter(
                await post('/auth/login', { email, password: v.password, rememberMe: remember }),
                remember,
              )
            } catch (e) {
              if (e instanceof Failure && e.code === 'ACCOUNT_SETUP_INCOMPLETE') go('verify')
              else throw e
            }
            break
          case 'signup':
            if (!v.firstName.trim() || !v.lastName.trim())
              throw new InputError('Enter your first and last name.')
            await post('/auth/signup', {
              firstName: v.firstName.trim(),
              lastName: v.lastName.trim(),
              email,
            })
            go('verify')
            break
          case 'verify':
            setup.current = str((await post('/auth/email/verify', { email, code })).setupToken)
            if (!setup.current) throw new Failure('format')
            go('create')
            break
          case 'create':
            await enter(
              await post(
                '/auth/password/set',
                { password: v.password, confirmPassword: v.confirm },
                setup.current,
              ),
              false,
              true,
            )
            setup.current = ''
            break
          case 'forgot':
            await post('/auth/password/forgot', { email })
            go('resetCode')
            break
          case 'resetCode':
            await post('/auth/password/verify-code', { email, code })
            go('reset')
            break
          case 'reset':
            await post('/auth/password/reset', { email, newPassword: v.password })
            go('login')
            say('Password updated. Sign in with your new password.')
        }
      }),
    )
  function input(name: keyof Fields, label: string, placeholder?: string) {
    return (
      <Controller
        control={control}
        name={name}
        render={({ field }) =>
          name === 'code' ? (
            <Code
              value={field.value}
              onChange={(next) => {
                if (work.error) setError('')
                field.onChange(next)
              }}
              disabled={work.busy}
            />
          ) : (
            <Field
              label={label}
              placeholder={placeholder}
              secret={name === 'password' || name === 'confirm'}
              editable={!work.busy}
              keyboardType={name === 'email' ? 'email-address' : 'default'}

              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
            />
          )
        }
      />
    )
  }
  const hasBack = step !== 'login' && step !== 'signup'
  return (
    <Page key={step} topPadding={authTopPadding(top, hasBack)}>
      {hasBack ? (
        <View style={{ alignSelf: 'flex-start', marginBottom: 16 }}>
          <Back
            onPress={() => {
              if (!work.busy)
                go(step === 'verify' ? 'signup' : step === 'resetCode' ? 'forgot' : 'login')
            }}
          />
        </View>
      ) : (
        <View style={[styles.row, { gap: 3, justifyContent: 'flex-end' }]}>
          <T>{step === 'login' ? 'Don’t have an account?' : 'Already registered?'}</T>
          <Btn
            title={step === 'login' ? 'Sign Up' : 'Login'}
            disabled={work.busy}
            kind="link"
            onPress={() => go(step === 'login' ? 'signup' : 'login', '')}
          />
        </View>
      )}
      <View style={{ gap: 6, marginBottom: otp ? 44 : 24 }}>
        <T center size={otp ? 24 : 20} bold>
          {titles[step]}
        </T>
        <T center color={muted}>
          {otp
            ? getValues('email').trim()
              ? 'Enter the six-digit code sent to ' + getValues('email').trim() + '.'
              : 'Enter the six-digit code sent to your email.'
            : step === 'login'
              ? 'Enter your details to log in to your account'
              : creating
                ? 'Use 8 or more characters with upper and lower case, a number and a symbol.'
                : step === 'forgot'
                  ? 'Enter the email linked to your account.'
                  : 'Use your name as it appears on your ID.'}
        </T>
      </View>
      {step === 'signup' && (
        <>
          {input('firstName', 'First name')}
          {input('lastName', 'Last name')}
        </>
      )}
      {!otp && !creating && input('email', 'Email', 'Enter your email')}
      {otp && input('code', 'Verification code')}
      {(step === 'login' || creating) && input('password', creating ? 'New password' : 'Password')}
      {creating && input('confirm', 'Confirm password')}
      {step === 'login' && (
        <View style={[styles.spread, { flexWrap: 'wrap', marginTop: -10 }]}>
          <Toggle label="Remember me" value={remember} onChange={toggle} />
          <Btn
            kind="link"
            title="Forgot password"
            disabled={work.busy}
            onPress={() => go('forgot')}
          />
        </View>
      )}
      {step === 'login' && (feedback || notice) ? <T>{feedback || notice}</T> : null}

      {otp && (
        <Btn
          kind="link"
          title={wait ? 'Resend in ' + wait + 's' : 'Resend code'}
          disabled={!online || work.busy || wait > 0}
          onPress={() =>
            work.run(async () => {
              await post(step === 'verify' ? '/auth/email/resend' : '/auth/password/forgot', {
                email: getValues('email').trim(),
              })
              setValue('code', '')
              say('Check your email for a code.')
            })
          }
        />
      )}
      {otp && feedback ? <T>{feedback}</T> : null}
      <View style={{ gap: 8, marginTop: otp ? 52 : 0 }}>
        <ErrorText value={work.error} />
        <Btn
          disabled={!online}
          busy={work.busy}
          title={
            step === 'login'
              ? 'Login'
              : step === 'signup'
                ? 'Sign Up'
                : step === 'forgot'
                  ? 'Send code'
                  : otp
                    ? 'Verify'
                    : titles[step]
          }
          onPress={() => void submit()()}
        />
      </View>
    </Page>
  )
}
export function normalizeCode(raw: string) {
  return raw.replace(/\D/g, '').slice(0, 6)
}
export function Code({
  value,
  onChange,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  disabled: boolean
}) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null)
  const [focused, set] = useState(false)
  return (
    <Pressable
      accessible={false}
      disabled={disabled}
      onPress={() => inputRef.current?.focus()}
      style={otpStyles.wrapper}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={otpStyles.slots}
      >
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && i === Math.min(value.length, 5)
          return (
            <View key={i} style={[otpStyles.slot, active && otpStyles.slotActive]}>
              <T bold size={18} color={tone.navy}>
                {value[i] || ''}
              </T>
            </View>
          )
        })}
      </View>
      <TextInput
        ref={inputRef}
        style={[StyleSheet.absoluteFill, otpStyles.hiddenInput]}
        accessibilityLabel="Verification code"
        accessibilityHint="Enter the six-digit code sent to your email."
        accessibilityState={{ disabled }}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        importantForAutofill="yes"
        autoCorrect={false}
        autoCapitalize="none"
        spellCheck={false}
        underlineColorAndroid="transparent"
        caretHidden
        cursorColor="transparent"
        selectionColor="transparent"
        contextMenuHidden={false}
        value={value}
        editable={!disabled}
        onChangeText={(v) => onChange(normalizeCode(v))}
        onFocus={() => set(true)}
        onBlur={() => set(false)}
      />
    </Pressable>
  )
}
const otpStyles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 8,
    minHeight: 48,
    position: 'relative',
  },
  slots: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 9,
    justifyContent: 'center',
  },
  slot: {
    flex: 1,
    maxWidth: 50,
    backgroundColor: 'white',
    borderColor: '#E1E8EF',
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  slotActive: {
    borderColor: blue,
  },
  hiddenInput: {
    zIndex: 1,
    opacity: 0,
    color: 'transparent',
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    margin: 0,
    fontSize: 16,
    includeFontPadding: false,
  },
})

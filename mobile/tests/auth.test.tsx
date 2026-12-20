import { act, render, screen, fireEvent, waitFor } from '@testing-library/react-native'
import { BackHandler, StyleSheet } from 'react-native'
import Auth, { authTopPadding, Code, normalizeCode } from '../src/auth'
import { Failure, request } from '../src/api'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), request: jest.fn() }))
jest.mock('../src/capture', () => ({ usePrivateScreen: jest.fn() }))
jest.mock('expo-router', () => ({ router: {} }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 52 }),
  SafeAreaView: jest.requireActual('react-native').View,
}))
jest.mock('lucide-react-native', () => ({
  Eye: () => null,
  EyeOff: () => null,
  ArrowLeft: () => null,
  WifiOff: () => null,
}))
// Loading React Native's input and accessibility modules can be slow on a cold Windows worker.
jest.setTimeout(60000)
const mockSession = { online: true, enter: jest.fn(), notice: '' }
jest.mock('../src/session', () => ({ useSession: () => mockSession }))
const send = jest.mocked(request)
beforeEach(() => {
  mockSession.online = true
  send.mockReset()
  mockSession.enter.mockReset()
})
test.each([
  [24, 49, 55],
  [68, 5, 11],
  [95, 4, 4],
])('accounts for a %i dp top inset once', (inset, login, recovery) => {
  expect(authTopPadding(inset, false)).toBe(login)
  expect(authTopPadding(inset, true)).toBe(recovery)
})
test('hardware Back clears an invalid recovery form before showing login', async () => {
  const listener = jest.spyOn(BackHandler, 'addEventListener')
  try {
    await render(<Auth />)
    await fireEvent.press(screen.getByText('Forgot password'))
    await fireEvent.changeText(screen.getByLabelText('Email'), 'invalid')
    await fireEvent.press(screen.getByText('Send code'))
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
    const back = listener.mock.calls.at(-1)?.[1]
    expect(back).toBeDefined()
    await act(async () => {
      back?.({ type: 'hardwareBackPress', timeStamp: Date.now() })
    })
    expect(screen.getByText('Welcome back!')).toBeTruthy()
    expect(screen.getByLabelText('Email').props.value).toBe('')
    expect(screen.queryByText('Enter a valid email address.')).toBeNull()
    expect(send).not.toHaveBeenCalled()
  } finally {
    listener.mockRestore()
  }
})
test('invalid email stays on the device', async () => {
  await render(<Auth />)
  await fireEvent.press(screen.getByRole('button', { name: 'Login' }))
  expect(await screen.findByText('Enter a valid email address.')).toBeTruthy()
  expect(send).not.toHaveBeenCalled()
})
test('incomplete signup prompts for a code without resending and keeps leading zeros', async () => {
  send
    .mockRejectedValueOnce(new Failure('http', 401, 'ACCOUNT_SETUP_INCOMPLETE'))
    .mockResolvedValueOnce({ setupToken: 'test' })
  await render(<Auth />)
  await fireEvent.changeText(screen.getByLabelText('Email'), 'test@example.invalid')
  await fireEvent.changeText(screen.getByLabelText('Password'), 'test')
  await fireEvent.press(screen.getByRole('button', { name: 'Login' }))
  await fireEvent.changeText(await screen.findByLabelText('Verification code'), '001234')
  expect(send).toHaveBeenCalledTimes(1)
  await fireEvent.press(screen.getByRole('button', { name: 'Verify' }))
  await waitFor(() => expect(screen.getByLabelText('New password')).toBeTruthy())
  expect(send.mock.calls[1][0]).toBe('/auth/email/verify')
  expect((send.mock.calls[1][1]?.body as { code: string }).code).toBe('001234')
  expect(mockSession.enter).not.toHaveBeenCalled()
})
test('offline sign-in cannot dispatch', async () => {
  mockSession.online = false
  await render(<Auth />)
  await fireEvent.press(screen.getByRole('button', { name: 'Login' }))
  expect(send).not.toHaveBeenCalled()
})
test('pasted code is normalized and short codes cannot be sent', async () => {
  send.mockResolvedValueOnce({})
  await render(<Auth />)
  await fireEvent.changeText(screen.getByLabelText('Email'), 'qa@example.invalid')
  await fireEvent.press(screen.getByText('Forgot password'))
  await fireEvent.press(screen.getByText('Send code'))
  const input = await screen.findByLabelText('Verification code')
  await fireEvent.changeText(input, '00 12-3')
  await fireEvent.press(screen.getByText('Verify'))
  expect(await screen.findByText('Enter the six digits from your email.')).toBeTruthy()
  expect(send).toHaveBeenCalledTimes(1)
  await fireEvent.changeText(input, '00 12-34')
  expect(screen.getByLabelText('Verification code').props.value).toBe('001234')
})
test('normalizeCode strips non-digits, preserves leading zeros and caps at six', () => {
  expect(normalizeCode('')).toBe('')
  expect(normalizeCode('0')).toBe('0')
  expect(normalizeCode('00 12-34')).toBe('001234')
  expect(normalizeCode('Code: 004819')).toBe('004819')
  expect(normalizeCode('0012345678')).toBe('001234')
  expect(normalizeCode('abc')).toBe('')
})
test('OTP backing input is visually hidden while preserving input and accessibility props', async () => {
  const onChange = jest.fn()
  await render(<Code value="012345" onChange={onChange} disabled={false} />)
  const input = screen.getByLabelText('Verification code')
  const flatStyle = StyleSheet.flatten(input.props.style)
  expect(flatStyle.opacity).toBe(0)
  expect(flatStyle.color).toBe('transparent')
  expect(flatStyle.backgroundColor).toBe('transparent')
  expect(flatStyle.borderWidth).toBe(0)
  expect(flatStyle.padding).toBe(0)
  expect(flatStyle.margin).toBe(0)
  expect(input.props.caretHidden).toBe(true)
  expect(input.props.cursorColor).toBe('transparent')
  expect(input.props.selectionColor).toBe('transparent')
  expect(input.props.underlineColorAndroid).toBe('transparent')
  expect(input.props.keyboardType).toBe('number-pad')
  expect(input.props.inputMode).toBe('numeric')
  expect(input.props.autoComplete).toBe('one-time-code')
  expect(input.props.importantForAutofill).toBe('yes')
  expect(input.props.textContentType).toBe('oneTimeCode')
  expect(input.props.contextMenuHidden).toBe(false)
})
test('OTP handles zero through six digits, deletion and replacement', async () => {
  const onChange = jest.fn()
  const { rerender } = await render(<Code value="" onChange={onChange} disabled={false} />)
  const input = screen.getByLabelText('Verification code')
  for (const next of ['0', '00', '001', '0012', '00123', '001234']) {
    await fireEvent.changeText(input, next)
    expect(onChange).toHaveBeenLastCalledWith(next)
    await rerender(<Code value={next} onChange={onChange} disabled={false} />)
    expect(screen.getByLabelText('Verification code').props.value).toBe(next)
  }
  await fireEvent.changeText(input, '00123')
  expect(onChange).toHaveBeenLastCalledWith('00123')
  await fireEvent.changeText(input, '')
  expect(onChange).toHaveBeenLastCalledWith('')
  await fireEvent.changeText(input, ' 09-87 65 extra 43 ')
  expect(onChange).toHaveBeenLastCalledWith('098765')
  // Visual slot container stays hidden from TalkBack so only the backing input is announced.
  const slots = screen.getAllByText('0', { includeHiddenElements: true })
  expect(slots.length).toBe(2)
})
test('duplicate Verify taps send only one request', async () => {
  let resolveVerify!: (value: unknown) => void
  send
    .mockRejectedValueOnce(new Failure('http', 401, 'ACCOUNT_SETUP_INCOMPLETE'))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveVerify = resolve
        }),
    )
  await render(<Auth />)
  await fireEvent.changeText(screen.getByLabelText('Email'), 'dup@example.invalid')
  await fireEvent.changeText(screen.getByLabelText('Password'), 'test')
  await fireEvent.press(screen.getByRole('button', { name: 'Login' }))
  const input = await screen.findByLabelText('Verification code')
  await fireEvent.changeText(input, '012345')
  const verifyBtn = screen.getByRole('button', { name: 'Verify' })
  await fireEvent.press(verifyBtn)
  await fireEvent.press(verifyBtn)
  expect(send).toHaveBeenCalledTimes(2)
  await act(async () => {
    resolveVerify({ setupToken: 'next-step' })
  })
  expect(await screen.findByLabelText('New password')).toBeTruthy()
})
test('invalid or expired OTP error clears when edited and resend clears old code with cooldown', async () => {
  send
    .mockRejectedValueOnce(new Failure('http', 401, 'ACCOUNT_SETUP_INCOMPLETE'))
    .mockRejectedValueOnce(new Failure('http', 400, ''))
    .mockResolvedValueOnce({ resendAvailableInSeconds: 60 })
  await render(<Auth />)
  await fireEvent.changeText(screen.getByLabelText('Email'), 'retry@example.invalid')
  await fireEvent.changeText(screen.getByLabelText('Password'), 'test')
  await fireEvent.press(screen.getByRole('button', { name: 'Login' }))
  const input = await screen.findByLabelText('Verification code')
  await fireEvent.changeText(input, '111111')
  await fireEvent.press(screen.getByRole('button', { name: 'Verify' }))
  expect(await screen.findByText('Check the details and try again.')).toBeTruthy()
  await fireEvent.changeText(input, '111112')
  expect(screen.queryByText('Check the details and try again.')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Resend code' }))
  expect(await screen.findByText('Check your email for a code.')).toBeTruthy()
  expect(screen.getByLabelText('Verification code').props.value).toBe('')
  expect(send.mock.calls[2][0]).toBe('/auth/email/resend')
  expect(screen.getByRole('button', { name: /Resend in \d+s/ })).toBeTruthy()
})
test('password recovery OTP uses the same hidden backing input and submits reset code', async () => {
  send.mockResolvedValueOnce({}).mockResolvedValueOnce({})
  await render(<Auth />)
  await fireEvent.changeText(screen.getByLabelText('Email'), 'recover@example.invalid')
  await fireEvent.press(screen.getByText('Forgot password'))
  await fireEvent.press(screen.getByRole('button', { name: 'Send code' }))
  const input = await screen.findByLabelText('Verification code')
  expect(screen.getByText('Enter the six-digit code sent to recover@example.invalid.')).toBeTruthy()
  expect(StyleSheet.flatten(input.props.style).opacity).toBe(0)
  await fireEvent.changeText(input, '007654')
  await fireEvent.press(screen.getByRole('button', { name: 'Verify' }))
  expect(await screen.findByLabelText('New password')).toBeTruthy()
  expect(send.mock.calls[1][0]).toBe('/auth/password/verify-code')
  expect((send.mock.calls[1][1]?.body as { code: string }).code).toBe('007654')
})

test('password action follows current masking', async () => {
  await render(<Auth />)
  const field = screen.getByLabelText('Password')
  expect(field.props.secureTextEntry).toBe(true)
  await fireEvent.press(screen.getByLabelText('Show password'))
  expect(field.props.secureTextEntry).toBe(false)
  await fireEvent.press(screen.getByLabelText('Hide password'))
  expect(field.props.secureTextEntry).toBe(true)
})

import { render, screen, fireEvent, waitFor } from '@testing-library/react-native'
import Auth from '../src/auth'
import { Failure, request } from '../src/api'
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
jest.mock('../src/api', () => ({ ...jest.requireActual('../src/api'), request: jest.fn() }))
jest.mock('expo-screen-capture', () => ({ usePreventScreenCapture: jest.fn() }))
jest.mock('expo-router', () => ({ router: {} }))
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}))
jest.mock('lucide-react-native', () => ({ Eye: () => null, EyeOff: () => null }))
// Loading React Native's input and accessibility modules can be slow on a cold Windows worker.
jest.setTimeout(60000)
const mockSession = { online: true, enter: jest.fn(), notice: '' }
jest.mock('../src/session', () => ({ useSession: () => mockSession }))
const send = jest.mocked(request)
beforeEach(() => {
  mockSession.online = true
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

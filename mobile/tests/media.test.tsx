import { render, fireEvent, screen } from '@testing-library/react-native'
import { Capture } from '../src/media'
jest.setTimeout(60000)
const mockSession = { active: true }
const mockPermission = { granted: false, canAskAgain: true }
const mockAsk = jest.fn(),
  mockCheck = jest.fn(async () => mockPermission)
jest.mock('expo-camera', () => ({
  CameraView: () => {
    const View = jest.requireActual('react-native').View
    return <View testID="camera" />
  },
  useCameraPermissions: () => [mockPermission, mockAsk, mockCheck],
}))
jest.mock('expo-image-manipulator', () => ({}))
jest.mock('expo-image-picker', () => ({}))
jest.mock('expo-file-system', () => ({}))
jest.mock('expo-router', () => ({ useIsFocused: () => true }))
jest.mock('lucide-react-native', () => ({}))
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }))
jest.mock('../src/session', () => ({ useSession: () => mockSession }))
test('permission is requested on demand and the camera stops while backgrounded', async () => {
  const element = () => <Capture title="Selfie" selfie change={jest.fn()} />
  const view = await render(element())
  expect(mockAsk).not.toHaveBeenCalled()
  mockAsk.mockResolvedValueOnce({ granted: false })
  await fireEvent.press(screen.getByText('Open camera'))
  expect(await screen.findByText(/Camera access denied/)).toBeTruthy()
  expect(screen.queryByTestId('camera')).toBeNull()
  mockPermission.granted = true
  await view.rerender(element())
  await fireEvent.press(screen.getByText('Open camera'))
  expect(screen.getByTestId('camera')).toBeTruthy()
  mockSession.active = false
  await view.rerender(element())
  expect(screen.queryByTestId('camera')).toBeNull()
  mockSession.active = true
  await view.rerender(element())
  expect(screen.getByTestId('camera')).toBeTruthy()
  await fireEvent.press(screen.getByText('Cancel'))
  expect(screen.queryByTestId('camera')).toBeNull()
  expect(screen.queryByText('Choose an image')).toBeNull()
})
test('returning from permission settings checks access without prompting again', async () => {
  const { Linking } = jest.requireActual('react-native')
  const opened = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined)
  mockPermission.granted = false
  mockPermission.canAskAgain = false
  mockSession.active = true
  const element = () => <Capture title="Document" change={jest.fn()} />
  const view = await render(element())
  await fireEvent.press(screen.getByText('Open permission settings'))
  expect(opened).toHaveBeenCalledTimes(1)
  mockSession.active = false
  await view.rerender(element())
  mockSession.active = true
  await view.rerender(element())
  expect(mockCheck).toHaveBeenCalledTimes(1)
  expect(mockAsk).not.toHaveBeenCalled()
  opened.mockRestore()
})

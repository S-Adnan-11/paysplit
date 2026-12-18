import { useEffect, useRef, useState } from 'react'
import { Image, Linking, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as Picker from 'expo-image-picker'
import { File, Paths } from 'expo-file-system'
import { useIsFocused } from 'expo-router'
import { useSession } from './session'
import { blue, muted, Btn, ErrorText, InputError, T, useAction } from './ui'

export function removeTemp(file?: File) {
  try {
    if (file && file.uri.startsWith(Paths.cache.uri) && file.exists) file.delete()
  } catch {}
}
async function prepare(uri: string, width: number, height: number) {
  const source = new File(uri)
  let file: File | undefined
  try {
    if (!width || !height || !source.uri.startsWith(Paths.cache.uri))
      throw new InputError('Choose a valid photo.')
    const ctx = ImageManipulator.manipulate(uri)
    if (Math.max(width, height) > 1500)
      ctx.resize(width > height ? { width: 1500 } : { height: 1500 })
    const image = await ctx.renderAsync()
    const result = await image.saveAsync({ compress: 0.82, format: SaveFormat.JPEG })
    file = new File(result.uri)
    if (!result.height || !result.width || file.size > 2000000 || !file.size)
      throw new InputError('Choose a smaller image under 2 MB.')
    const bytes = await file.bytes()
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
      throw new InputError('Choose a valid JPEG.')
    return file
  } catch (e) {
    removeTemp(file)
    throw e
  } finally {
    removeTemp(source)
  }
}
export function Capture({
  title,
  selfie = false,
  change,
}: {
  title: string
  selfie?: boolean
  change: (file?: File) => void
}) {
  const camera = useRef<CameraView>(null),
    current = useRef<File | undefined>(undefined),
    alive = useRef(true)
  const { active } = useSession(),
    focused = useIsFocused(),
    work = useAction()
  const [permission, ask, checkPermission] = useCameraPermissions()
  const returning = useRef(false)
  useEffect(() => {
    if (active && returning.current) {
      returning.current = false
      void checkPermission().catch(() => {})
    }
  }, [active, checkPermission])
  const [open, set] = useState(false),
    [ready, mark] = useState(false),
    [preview, display] = useState('')
  if (ready && (!active || !focused)) mark(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      removeTemp(current.current)
    }
  }, [])
  async function accept(uri: string, width: number, height: number) {
    const next = await prepare(uri, width, height)
    if (!alive.current) {
      removeTemp(next)
      return
    }
    removeTemp(current.current)
    current.current = next
    change(next)
    display(next.uri)
    set(false)
    mark(false)
  }
  return (
    <View style={{ gap: 8 }}>
      <T bold>{title}</T>
      {preview ? (
        <>
          <Image
            source={{ uri: preview }}
            resizeMode="contain"
            style={{ height: 180 }}
            accessibilityLabel="Check photo orientation and readability"
          />
          <Btn
            title="Remove photo"
            kind="link"
            onPress={() => {
              removeTemp(current.current)
              current.current = undefined
              change(undefined)
              display('')
            }}
          />
        </>
      ) : open && permission?.granted ? (
        <>
          {active && focused && (
            <View style={{ height: 330, borderRadius: 20, overflow: 'hidden' }}>
              <CameraView
                ref={camera}
                facing={selfie ? 'front' : 'back'}
                style={{ flex: 1 }}
                onCameraReady={() => mark(true)}
                onMountError={() => {
                  work.setError('Camera unavailable. Check camera access and try again.')
                  set(false)
                }}
              />
              {selfie && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 10,
                    bottom: 10,
                    left: '14%',
                    right: '14%',
                    borderWidth: 2,
                    borderStyle: 'dashed',
                    borderColor: blue,
                    borderRadius: 160,
                  }}
                />
              )}
            </View>
          )}
          {selfie && (
            <T center color={muted}>
              Use only the approved sandbox liveness procedure.
            </T>
          )}
          <Btn
            title="Take shot"
            disabled={!ready || !active || !focused}
            busy={work.busy}
            onPress={() =>
              work.run(async () => {
                const photo = await camera.current?.takePictureAsync({ quality: 0.9, exif: false })
                if (!photo) throw new InputError('Camera unavailable. Try again.')
                await accept(photo.uri, photo.width, photo.height)
              })
            }
          />
          <Btn
            title="Cancel"
            disabled={work.busy}
            kind="link"
            onPress={() => {
              set(false)
              mark(false)
            }}
          />
        </>
      ) : (
        <>
          <T>Allow camera access for a still photo. Only use approved test material.</T>
          {permission && !permission.granted && !permission.canAskAgain ? (
            <Btn
              kind="soft"
              title="Open permission settings"
              onPress={() =>
                work.run(async () => {
                  returning.current = true
                  await Linking.openSettings()
                })
              }
            />
          ) : (
            <Btn
              kind="soft"
              title="Open camera"
              onPress={() =>
                work.run(async () => {
                  if (!permission?.granted && !(await ask()).granted)
                    throw new InputError('Camera access denied. Enable it to take a photo.')
                  set(true)
                })
              }
            />
          )}
          {!selfie && (
            <Btn
              kind="link"
              title="Choose an image"
              busy={work.busy}
              onPress={() =>
                work.run(async () => {
                  const picked = await Picker.launchImageLibraryAsync({
                    mediaTypes: ['images'],
                    exif: false,
                  })
                  if (!picked.canceled) {
                    const p = picked.assets[0]
                    await accept(p.uri, p.width, p.height)
                  }
                })
              }
            />
          )}
        </>
      )}
      <ErrorText value={work.error} />
    </View>
  )
}

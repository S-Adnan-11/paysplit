import { useState, useEffect, useRef, useCallback } from 'react'
import { View, Pressable, BackHandler, Keyboard, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Home, History, Wallet, SlidersHorizontal } from 'lucide-react-native'
import { router, useFocusEffect } from 'expo-router'
import { blue, muted, Sheet, Btn, T } from '../../src/ui'
import { useSession, load, save } from '../../src/session'
import Dashboard from '../../src/dashboard'
import { Destinations } from '../../src/destinations'
import { Rules } from '../../src/rules'
import { Activity } from '../../src/activity'
const tabs = ['Home', 'History', 'Destination', 'Split Rules']
const icons = [Home, History, Wallet, SlidersHorizontal]
export default function Main() {
  const [tab, set] = useState(0),
    { welcome, dismiss, id } = useSession()
  const bottom = useSafeAreaInsets().bottom
  const [intent, start] = useState<string>()
  const touched = useRef(false)
  const [keyboard, show] = useState(false)
  const { width } = useWindowDimensions()
  useEffect(() => {
    const open = Keyboard.addListener('keyboardDidShow', () => show(true))
    const close = Keyboard.addListener('keyboardDidHide', () => show(false))
    return () => {
      open.remove()
      close.remove()
    }
  }, [])
  const key = 'screen.' + id
  useEffect(() => {
    let live = true
    void load(key)
      .then((x) => {
        if (live && !touched.current && typeof x === 'number' && Number.isInteger(x) && tabs[x])
          set(x)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key])
  const navigate = useCallback(
    (i: number, task?: string) => {
      start(task)
      touched.current = true
      set(i)
      void save(key, i).catch(() => {})
    },
    [key],
  )
  useFocusEffect(
    useCallback(() => {
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!tab) return false
        navigate(0)
        return true
      })
      return () => back.remove()
    }, [navigate, tab]),
  )
  return (
    <View style={{ flex: 1 }}>
      {tab === 0 ? (
        <Dashboard go={navigate} />
      ) : tab === 1 ? (
        <Activity />
      ) : tab === 2 ? (
        <Destinations start={intent} />
      ) : (
        <Rules create={intent === 'rule'} />
      )}
      {!keyboard && (
        <View
          accessibilityRole="tablist"
          style={{
            position: 'absolute',
            bottom: bottom + 10,
            left: width < 350 ? 6 : 16,
            right: width < 350 ? 6 : 16,
            flexDirection: 'row',
            backgroundColor: '#F6F6F6',
            borderRadius: 44,
            paddingHorizontal: 4,
            paddingVertical: 7,
            borderColor: 'white',
            borderWidth: 1,
            elevation: 3,
          }}
        >
          {tabs.map((label, i) => {
            const Icon = icons[i],
              color = i === tab ? blue : muted
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: i === tab }}
                key={label}
                onPress={() => navigate(i)}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 36,
                  backgroundColor: i === tab ? 'white' : 'transparent',
                  gap: 4,
                  minHeight: 64,
                }}
              >
                <Icon color={color} size={20} />
                <T center size={width < 350 ? 11 : 12} color={color}>
                  {label}
                </T>
              </Pressable>
            )
          })}
        </View>
      )}
      <Sheet visible={welcome} close={dismiss} title="Welcome to PaySplit">
        <T>Your email is verified. Complete your identity checks to continue setup.</T>
        <Btn
          title="Continue to KYC"
          onPress={() => {
            dismiss()
            router.push('/kyc')
          }}
        />
        <Btn kind="link" title="Go to Dashboard" onPress={dismiss} />
      </Sheet>
    </View>
  )
}

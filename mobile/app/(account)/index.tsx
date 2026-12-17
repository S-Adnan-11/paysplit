import { useState, useEffect } from 'react'
import { View, Pressable } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Home, History, Wallet, SlidersHorizontal } from 'lucide-react-native'
import { router } from 'expo-router'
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
  const key = 'screen.' + id
  useEffect(() => {
    let live = true
    void load(key)
      .then((x) => {
        if (live && typeof x === 'number' && Number.isInteger(x) && tabs[x]) set(x)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [key])
  function navigate(i: number) {
    set(i)
    void save(key, i).catch(() => {})
  }
  return (
    <View style={{ flex: 1 }}>
      {tab === 0 ? (
        <Dashboard go={navigate} />
      ) : tab === 1 ? (
        <Activity />
      ) : tab === 2 ? (
        <Destinations />
      ) : (
        <Rules />
      )}
      <View
        style={{
          position: 'absolute',
          bottom: bottom + 10,
          left: 14,
          right: 14,
          flexDirection: 'row',
          backgroundColor: '#F6F6F6',
          borderRadius: 44,
          padding: 5,
          elevation: 5,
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
                minHeight: 58,
              }}
            >
              <Icon color={color} size={20} />
              <T center size={11} color={color}>
                {label}
              </T>
            </Pressable>
          )
        })}
      </View>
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

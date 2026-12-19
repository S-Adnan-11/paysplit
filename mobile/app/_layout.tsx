import { cleanup } from '../src/files'
import { Stack } from 'expo-router'
import { useFonts } from 'expo-font'
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { StatusBar } from 'expo-status-bar'
import { View, ActivityIndicator } from 'react-native'
import { SessionProvider, useSession } from '../src/session'
import { blue, paper, T } from '../src/ui'
function Routes() {
  const { id, ready, active } = useSession()
  if (!ready) return <ActivityIndicator color={blue} />
  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: paper } }}>
        <Stack.Protected guard={!id}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={!!id}>
          <Stack.Screen name="(account)" />
        </Stack.Protected>
      </Stack>
      {!active && (
        <View
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: paper,
            justifyContent: 'center',
          }}
        >
          <T center bold size={25}>
            PaySplit
          </T>
        </View>
      )}
    </View>
  )
}
cleanup()
export default function Root() {
  const [fonts, error] = useFonts({ Inter_400Regular, Inter_600SemiBold })
  if (!fonts && !error) return <ActivityIndicator color={blue} />
  return (
    <SessionProvider>
      <Routes />
    </SessionProvider>
  )
}

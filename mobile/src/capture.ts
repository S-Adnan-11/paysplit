import { useCallback, useId } from 'react'
import { useFocusEffect } from 'expo-router'
import { preventScreenCaptureAsync, allowScreenCaptureAsync } from 'expo-screen-capture'

export function usePrivateScreen() {
  const key = useId()
  useFocusEffect(
    useCallback(() => {
      void preventScreenCaptureAsync(key).catch(() => console.warn('Screen protection unavailable'))
      return () => {
        void allowScreenCaptureAsync(key).catch(() => console.warn('Unable to restore capture'))
      }
    }, [key]),
  )
}

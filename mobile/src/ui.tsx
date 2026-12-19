import { ReactNode, useRef, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { ArrowLeft, Eye, EyeOff, ChevronDown, Check, X } from 'lucide-react-native'
import { Failure, message } from './api'
import { useSession } from './session'

export const blue = '#33A7F5',
  ink = '#171918',
  muted = '#475467',
  paper = '#F7F7F7',
  link = '#0673BD'
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  body: { padding: 16, gap: 16, paddingBottom: 118, flexGrow: 1 },
  row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  spread: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: { padding: 16, gap: 12, backgroundColor: 'white', borderRadius: 16 },
  field: {
    backgroundColor: 'white',
    borderColor: '#e6e7e9',
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 50,
    paddingLeft: 13,
    flexDirection: 'row',
    alignItems: 'center',
  },
  button: {
    backgroundColor: blue,
    minHeight: 50,
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  icon: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  line: {
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#e1e3e6',
    paddingVertical: 8,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
})
export function T({
  children,
  size = 14,
  bold,
  color = ink,
  center = false,
}: {
  children: ReactNode
  size?: number
  bold?: boolean
  color?: string
  center?: boolean
}) {
  return (
    <Text
      style={{
        fontSize: size,
        fontFamily: bold ? 'Inter_600SemiBold' : 'Inter_400Regular',
        color,
        textAlign: center ? 'center' : 'left',
        lineHeight: Math.round(size * 1.42),
        flexShrink: 1,
      }}
    >
      {children}
    </Text>
  )
}
export function ErrorText({ value }: { value?: string }) {
  return value ? (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{ color: '#aa2626', lineHeight: 21 }}
    >
      {value}
    </Text>
  ) : null
}
export function Btn({
  title,
  onPress,
  busy,
  disabled,
  kind = 'primary',
}: {
  title: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
  kind?: 'primary' | 'danger' | 'link' | 'soft'
}) {
  const plain = kind === 'link'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: {
            primary: blue,
            link: 'transparent',
            danger: '#AD2831',
            soft: '#E6F4FF',
          }[kind],
          paddingHorizontal: plain ? 3 : 14,
          opacity: pressed || disabled ? 0.55 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <T
          center
          size={plain ? 14 : 16}
          bold={!plain}
          color={plain || kind === 'soft' ? link : 'white'}
        >
          {title}
        </T>
      )}
    </Pressable>
  )
}
export function Icon({
  label,
  children,
  onPress,
}: {
  label: string
  children: ReactNode
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.icon}
      onPress={onPress}
    >
      {children}
    </Pressable>
  )
}
export function Field({
  label,
  error,
  secret,
  ...props
}: TextInputProps & { label: string; error?: string; secret?: boolean }) {
  const [show, set] = useState(false)
  return (
    <View style={{ gap: 8 }}>
      <T color="#344054">{label}</T>
      <View style={styles.field}>
        <TextInput
          accessibilityLabel={label}
          importantForAutofill="noExcludeDescendants"
          autoCorrect={false}
          autoCapitalize="none"
          secureTextEntry={secret && !show}
          placeholderTextColor="#667085"
          style={{
            fontFamily: 'Inter_400Regular',
            color: ink,
            fontSize: 16,
            flex: 1,
            minHeight: 48,
            paddingRight: 12,
          }}
          {...props}
        />
        {secret && (
          <Icon label={show ? 'Hide value' : 'Show value'} onPress={() => set(!show)}>
            {show ? <EyeOff size={22} color={muted} /> : <Eye size={22} color={muted} />}
          </Icon>
        )}
      </View>
      <ErrorText value={error} />
    </View>
  )
}
export function Toggle({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[styles.row, { minHeight: 48 }]}
    >
      <View
        style={{
          borderWidth: 1,
          borderColor: value ? blue : '#9DA5B1',
          backgroundColor: value ? blue : 'white',
          borderRadius: 5,
          width: 20,
          height: 20,
        }}
      >
        {value && <Check size={18} color="white" />}
      </View>
      <T>{label}</T>
    </Pressable>
  )
}
export function Page({
  title,
  children,
  back = true,
}: {
  title?: string
  children: ReactNode
  back?: boolean
}) {
  const { online } = useSession()
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
        {title && (
          <View style={[styles.row, { paddingHorizontal: back ? 6 : 16, minHeight: 60 }]}>
            {back && (
              <Icon
                label="Back"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              >
                <ArrowLeft color={ink} />
              </Icon>
            )}
            <T bold size={20}>
              {title}
            </T>
          </View>
        )}
        {!online && (
          <T center color="#824410">
            Offline · Changes can’t be sent
          </T>
        )}
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}
export function Sheet({
  title,
  visible,
  close,
  children,
}: {
  title: string
  visible: boolean
  close: () => void
  children: ReactNode
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior="height"
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#10182866' }}
      >
        <SafeAreaView
          edges={['bottom']}
          style={{
            backgroundColor: paper,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: '88%',
          }}
        >
          <View style={[styles.spread, { paddingLeft: 20, paddingTop: 8 }]}>
            <T bold size={19}>
              {title}
            </T>
            <Icon label="Close" onPress={close}>
              <X color={ink} />
            </Icon>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 14, padding: 18 }}
          >
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  )
}
export type Choice = { id: string; name: string }
export function Pick({
  label,
  items,
  value,
  onChange,
}: {
  label: string
  items: Choice[]
  value: string
  onChange: (v: string) => void
}) {
  const [open, set] = useState(false),
    [search, filter] = useState('')
  return (
    <View style={{ gap: 8 }}>
      <T>{label}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[styles.field, styles.spread, { paddingRight: 12 }]}
        onPress={() => set(true)}
      >
        <T>{items.find((i) => i.id === value)?.name || 'Select'}</T>
        <ChevronDown color={muted} size={18} />
      </Pressable>
      <Sheet title={label} visible={open} close={() => set(false)}>
        {items.length > 8 && <Field label="Search" value={search} onChangeText={filter} />}{' '}
        {!items.length && <T>No options available.</T>}
        {items
          .filter((i) => i.name.toLowerCase().includes(search.toLowerCase()))
          .map((i) => (
            <Pressable
              key={i.id}
              style={styles.line}
              accessibilityRole="button"
              onPress={() => {
                onChange(i.id)
                set(false)
                filter('')
              }}
            >
              <T bold={value === i.id}>{i.name}</T>
              {i.id === value && <Check color={blue} />}
            </Pressable>
          ))}
      </Sheet>
    </View>
  )
}
export function Choices({
  items,
  value,
  onChange,
}: {
  items: string[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {items.map((i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityState={{ selected: i === value }}
          onPress={() => onChange(i)}
          style={[
            styles.button,
            { minHeight: 48, paddingHorizontal: 12, backgroundColor: i === value ? ink : 'white' },
          ]}
        >
          <T color={i === value ? 'white' : muted}>
            {i.charAt(0).toUpperCase() + i.slice(1).replaceAll('_', ' ')}
          </T>
        </Pressable>
      ))}
    </View>
  )
}
export function useAction() {
  const lock = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function run(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await work()
    } catch (e) {
      setError(e instanceof InputError ? e.message : message(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return { busy, error, setError, run }
}
export class InputError extends Error {}
export function Read({
  state,
  children,
}: {
  state: { data: unknown; isFetching: boolean; error: unknown; refetch: () => unknown }
  children: (data: unknown) => ReactNode
}) {
  const { online } = useSession()
  if (state.data === undefined && state.isFetching)
    return <ActivityIndicator accessibilityLabel="Loading" color={blue} />
  let content: ReactNode
  try {
    if (state.data !== undefined) content = children(state.data)
  } catch {
    return <ErrorText value={message(new Failure('format'))} />
  }
  return (
    <>
      {content}
      {state.error || state.data === undefined ? (
        <>
          <ErrorText
            value={online ? message(state.error) : 'No connection. Reconnect to refresh.'}
          />
          <Btn title="Try again" kind="link" disabled={!online} onPress={() => state.refetch()} />
        </>
      ) : null}
    </>
  )
}

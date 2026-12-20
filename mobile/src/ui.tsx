import { groupMoney, editMoney } from './money'
import { ComponentRef, ReactNode, useRef, useState } from 'react'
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
import { LinearGradient } from 'expo-linear-gradient'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { ArrowLeft, Eye, EyeOff, ChevronDown, Check, X, WifiOff, Inbox } from 'lucide-react-native'
import { Failure, message } from './api'
import { useSession } from './session'

export const tone = {
  navy: '#0F324A',
  neutral: '#5F5F5F',
  faint: '#EBEBEB',
  ice: '#EBF6FE',
  success: '#147838',
  danger: '#B32730',
  pending: '#904B00',
  successFill: '#EFF7F1',
  mutedFill: '#F5F5F5',
  dangerFill: '#FFF0F1',
}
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
    borderColor: tone.faint,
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
  compact = false,
  icon,
  kind = 'primary',
}: {
  title: string
  onPress: () => void
  busy?: boolean
  disabled?: boolean
  compact?: boolean
  icon?: ReactNode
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
          minHeight: compact ? 40 : 50,
          flexDirection: 'row',
          gap: 6,
          backgroundColor:
            disabled && !plain
              ? tone.ice
              : pressed && kind === 'primary'
                ? '#2986C4'
                : {
                    primary: blue,
                    link: 'transparent',
                    danger: '#AD2831',
                    soft: '#E6F4FF',
                  }[kind],
          paddingHorizontal: plain ? 3 : compact ? 10 : 14,
          opacity: pressed && kind !== 'primary' ? 0.65 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={disabled || plain || kind === 'soft' ? link : 'white'} />
      ) : (
        <>
          {icon}
          <T
            center
            size={plain || compact ? 14 : 16}
            bold={!plain}
            color={disabled || plain || kind === 'soft' ? link : 'white'}
          >
            {title}
          </T>
        </>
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
  money,
  ...props
}: TextInputProps & { label: string; error?: string; secret?: boolean; money?: boolean }) {
  const [show, set] = useState(false),
    [focused, focus] = useState(false)
  const input = useRef<ComponentRef<typeof TextInput>>(null)
  const editSequence = useRef(0)
  const cursor = useRef({ start: 0, end: 0 })
  const subject = /password/i.test(label) ? 'password' : label.toLowerCase()
  return (
    <View style={{ gap: 8 }}>
      <T color="#344054">{label}</T>
      <View
        style={[
          styles.field,
          !!error ? { borderColor: tone.danger } : focused ? { borderColor: blue } : null,
        ]}
      >
        <TextInput
          ref={input}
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
          {...(money
            ? {
                accessibilityHint: 'Naira, up to two decimal places',
                value: groupMoney(props.value ?? ''),
                onChangeText: (next: string) => {
                  const revision = ++editSequence.current
                  const { value, caret } = editMoney(groupMoney(props.value ?? ''), next)
                  props.onChangeText?.(value)
                  if (groupMoney(value) !== next)
                    requestAnimationFrame(() => {
                      if (editSequence.current === revision && input.current?.isFocused())
                        input.current.setSelection(caret, caret)
                    })
                },
              }
            : {})}
          onSelectionChange={(event) => {
            cursor.current = event.nativeEvent.selection
            props.onSelectionChange?.(event)
          }}
          onFocus={(e) => {
            focus(true)
            props.onFocus?.(e)
          }}
          onBlur={(e) => {
            editSequence.current++
            focus(false)
            props.onBlur?.(e)
          }}
        />
        {secret && (
          <Icon
            label={(show ? 'Hide ' : 'Show ') + subject}
            onPress={() => {
              const { start, end } = cursor.current
              set(!show)
              if (focused)
                requestAnimationFrame(() => {
                  if (input.current?.isFocused()) input.current.setSelection(start, end)
                })
            }}
          >
            {show ? <Eye size={22} color={muted} /> : <EyeOff size={22} color={muted} />}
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
  header,
  topPadding = 16,
}: {
  title?: string
  children: ReactNode
  back?: boolean
  header?: ReactNode
  topPadding?: number
}) {
  const { online } = useSession()
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView behavior="height" style={{ flex: 1 }}>
        {title &&
          (back ? (
            <View style={[styles.row, { paddingHorizontal: 14, minHeight: 72, gap: 14 }]}>
              <Back onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
              <T bold size={20}>
                {title}
              </T>
            </View>
          ) : (
            <View style={{ backgroundColor: 'white', padding: 16 }}>
              <T center size={16} bold>
                {title}
              </T>
            </View>
          ))}
        {header}
        {!online && (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.row,
              { padding: 12, backgroundColor: '#FFF2DE', justifyContent: 'center' },
            ]}
          >
            <WifiOff color={tone.pending} size={16} />
            <T center color={tone.pending}>
              Offline · Reconnect to send changes
            </T>
          </View>
        )}
        <ScrollView
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.body,
            { paddingTop: topPadding },
            back && { paddingBottom: 28 },
          ]}
        >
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
            backgroundColor: 'white',
            overflow: 'hidden',
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            maxHeight: '88%',
          }}
        >
          <LinearGradient
            colors={[tone.ice, 'white']}
            style={[styles.spread, { padding: 10, paddingBottom: 0 }]}
          >
            <View style={{ width: 48 }} />
            <T center bold size={18}>
              {title}
            </T>
            <Icon label="Close" onPress={close}>
              <View style={common.circle}>
                <X size={18} color={ink} />
              </View>
            </Icon>
          </LinearGradient>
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
  searchable = false,
  label,
  items,
  value,
  onChange,
}: {
  label: string
  searchable?: boolean
  items: Choice[]
  value: string
  onChange: (v: string) => void
}) {
  const [open, set] = useState(false),
    [search, filter] = useState('')
  const filtered = items.filter((i) => i.name.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <View style={{ gap: 8 }}>
      <T>{label}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: items.find((i) => i.id === value)?.name ?? 'Select' }}
        style={[styles.field, styles.spread, { paddingRight: 12 }]}
        onPress={() => set(true)}
      >
        <T>{items.find((i) => i.id === value)?.name || 'Select'}</T>
        <ChevronDown color={muted} size={18} />
      </Pressable>
      <Sheet
        title={label}
        visible={open}
        close={() => {
          set(false)
          filter('')
        }}
      >
        {(searchable || items.length > 8) && (
          <Field label="Search" value={search} onChangeText={filter} />
        )}
        {!items.length && <T>No options available.</T>}
        {!!items.length && !filtered.length && (
          <T center color={muted}>
            No matches. Try another search.
          </T>
        )}
        {filtered.map((i) => (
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
  labels,
  accent = false,
  items,
  value,
  onChange,
}: {
  labels?: Record<string, string>
  accent?: boolean
  items: string[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        padding: accent ? 6 : 1,
        backgroundColor: accent ? 'white' : '#F1F1F1',
        borderWidth: 1,
        borderColor: accent ? 'white' : '#E6E6E6',
        borderRadius: accent ? 20 : 12,
        flexShrink: 1,
      }}
    >
      {items.map((i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityState={{ selected: i === value }}
          onPress={() => onChange(i)}
          style={[
            styles.button,
            {
              minHeight: accent ? 42 : 38,
              flexGrow: 1,
              paddingVertical: 7,
              paddingHorizontal: accent ? 18 : 8,
              backgroundColor: i === value ? (accent ? blue : 'white') : 'transparent',
            },
          ]}
        >
          <T center size={accent ? 16 : 14} color={i === value && accent ? 'white' : ink}>
            {labels?.[i] ?? i.charAt(0).toUpperCase() + i.slice(1).replaceAll('_', ' ')}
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
    return (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
        style={styles.box}
      >
        {[64, 94, 78].map((width) => (
          <View
            key={width}
            style={{ height: 14, borderRadius: 6, backgroundColor: tone.faint, width: `${width}%` }}
          />
        ))}
      </View>
    )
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
const common = StyleSheet.create({
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F4F4F4',
    borderWidth: 1,
    borderColor: '#D6EDFD',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
export function Back({ onPress }: { onPress: () => void }) {
  return (
    <Icon label="Back" onPress={onPress}>
      <View style={[common.circle, { width: 44, height: 44, borderRadius: 22 }]}>
        <ArrowLeft size={18} color={ink} />
      </View>
    </Icon>
  )
}
export function Empty({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, gap: 8 }}>
      <View
        style={[
          common.circle,
          { width: 58, height: 58, borderRadius: 20, backgroundColor: tone.ice, marginBottom: 8 },
        ]}
      >
        <Inbox color={blue} size={28} />
      </View>
      <T bold center size={16}>
        {title}
      </T>
      {detail && (
        <T center color={muted}>
          {detail}
        </T>
      )}
    </View>
  )
}
export function Dots({ count, index }: { count: number; index: number }) {
  if (count < 2) return null
  return (
    <View
      accessible
      accessibilityLabel={`Card ${index + 1} of ${count}`}
      style={{ flexDirection: 'row', gap: 3, justifyContent: 'center' }}
    >
      {Array.from({ length: Math.min(count, 7) }, (_, i) => (
        <View
          key={i}
          style={{
            width: i === Math.min(index, 6) ? 30 : 12,
            height: 4,
            borderRadius: 5,
            backgroundColor: i === Math.min(index, 6) ? ink : '#DDD',
          }}
        />
      ))}
    </View>
  )
}

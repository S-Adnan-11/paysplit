import { usePreventScreenCapture } from 'expo-screen-capture'
import { useState } from 'react'
import { Progress } from './progress'
import { Share, View } from 'react-native'
import { router } from 'expo-router'
import * as Clipboard from 'expo-clipboard'
import { Data, object, int, str } from './api'
import { useRead, useSession } from './session'
import { LinearGradient } from 'expo-linear-gradient'
import { Copy } from 'lucide-react-native'
import {
  T,
  Btn,
  Page,
  Field,
  Read,
  InputError,
  useAction,
  ErrorText,
  Icon,
  muted,
  styles,
  tone,
} from './ui'
import { units, decimal, naira, payday } from './money'
export function amount(text: string) {
  try {
    return units(text)
  } catch {
    throw new InputError('Enter a positive naira amount with up to two decimal places.')
  }
}
export function Income() {
  const income = useRead('/setup/income')
  return (
    <Page title="Account Setup">
      <T bold center size={20}>
        Configure your Salary Partitions
      </T>
      <T center>Set your income, add destinations and choose your first rule.</T>
      <Progress setup index={0} />
      <T bold size={16}>
        Salary Income Source
      </T>
      <Read state={income}>{(x) => <IncomeForm data={object(x)} />}</Read>
    </Page>
  )
}
function IncomeForm({ data }: { data: Data }) {
  const { call, refresh, online } = useSession(),
    work = useAction()
  const [employer, setEmployer] = useState(str(data.employerName)),
    [money, setMoney] = useState(
      int(data.monthlyAmount) ? decimal(Number(data.monthlyAmount)) : '',
    ),
    [day, setDay] = useState(int(data.paydayDay) ? String(data.paydayDay) : '')
  const date = /^(?:[1-9]|[12]\d|3[01])$/.test(day) ? payday(Number(day)) : null
  return (
    <>
      <T>Only confirmed credits can fund a split.</T>
      <Field label="Employer name" value={employer} maxLength={120} onChangeText={setEmployer} />
      <Field
        label="Monthly salary (₦)"
        keyboardType="decimal-pad"
        value={money}
        onChangeText={setMoney}
      />
      <Field
        label="Payday (1–31)"
        keyboardType="number-pad"
        maxLength={2}
        value={day}
        onChangeText={(v) => setDay(v.replace(/\D/g, '').slice(0, 2))}
      />
      {date && (
        <T>
          Expected this month · {date.date}
          {date.overdue ? ' · Check activity for your salary credit.' : ''}
        </T>
      )}
      <ErrorText value={work.error} />
      <View style={{ flexGrow: 1 }} />
      <Btn
        title="Save income"
        busy={work.busy}
        disabled={!online}
        onPress={() =>
          work.run(async () => {
            if (!date || !employer.trim())
              throw new InputError('Enter your employer and a payday from 1 to 31.')
            await call('/setup/income', {
              method: 'PUT',
              body: {
                monthlyAmount: amount(money),
                paydayDay: Number(day),
                employerName: employer.trim(),
              },
            })
            refresh()
            router.back()
          })
        }
      />
    </>
  )
}
export function Salary() {
  usePreventScreenCapture()
  const { online, active } = useSession()
  const salary = useRead('/salary-account'),
    income = useRead('/setup/income'),
    [show, set] = useState(false),
    [copied, setCopied] = useState(false),
    work = useAction()
  return (
    <Page title="Account Details">
      <Read state={salary}>
        {(x) => {
          const a = object(x),
            number = str(a.accountNumber),
            bank = str(a.bankName),
            accountName = str(a.accountName),
            canShare =
              a.status === 'active' &&
              !!number &&
              !!bank &&
              !salary.error &&
              online &&
              active &&
              !salary.isFetching
          return (
            <>
              <LinearGradient
                colors={[tone.ice, 'white']}
                style={[styles.box, { borderWidth: 1, borderColor: '#D6EDFD' }]}
              >
                <View style={styles.spread}>
                  <T color={muted}>Salary Account Balance</T>
                  <T size={12} color={a.status === 'active' ? tone.success : muted}>
                    {str(a.status).replaceAll('_', ' ') || 'Status unavailable'}
                  </T>
                </View>
                <T bold size={26}>
                  {naira(int(a.balance))}
                </T>
                {canShare && (
                  <View
                    style={{ gap: 8, borderTopWidth: 1, borderColor: '#E1EEF8', paddingTop: 12 }}
                  >
                    <View style={styles.spread}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <T size={12} color={muted}>
                          Account Number
                        </T>
                        <T bold size={20}>
                          {show ? number : '••••••' + number.slice(-4)}
                        </T>
                      </View>
                      {show && (
                        <Icon
                          label="Copy account number"
                          onPress={() =>
                            work.run(async () => {
                              await Clipboard.setStringAsync(number)
                              setCopied(true)
                            })
                          }
                        >
                          <Copy size={18} color={tone.navy} />
                        </Icon>
                      )}
                    </View>
                    {!!accountName && (
                      <View style={{ gap: 2 }}>
                        <T size={12} color={muted}>
                          Account Name
                        </T>
                        <T bold>{accountName}</T>
                      </View>
                    )}
                    <View style={{ gap: 2 }}>
                      <T size={12} color={muted}>
                        Bank Name
                      </T>
                      <T bold>{bank}</T>
                    </View>
                    {copied && (
                      <T size={12} color={tone.success}>
                        Account number copied.
                      </T>
                    )}
                    <Btn
                      kind="link"
                      title={show ? 'Hide details' : 'Show details'}
                      onPress={() => {
                        set(!show)
                        setCopied(false)
                      }}
                    />
                    {show && (
                      <Btn
                        title="Share account details"
                        onPress={() =>
                          work.run(async () => {
                            await Share.share({
                              message: [accountName, bank, number].filter(Boolean).join(' · '),
                            })
                          })
                        }
                      />
                    )}
                  </View>
                )}
              </LinearGradient>
              {a.actionRequired === 'add_bvn_or_nin' ? (
                <Btn title="Add BVN or NIN" onPress={() => router.push('/kyc')} />
              ) : a.status === 'not_issued' ? (
                <Btn title="Check identity verification" onPress={() => router.push('/kyc')} />
              ) : a.status === 'pending' ? (
                <T>Your account is being set up.</T>
              ) : a.status === 'failed' ? (
                <T>
                  Account setup failed. Refresh your status or contact support before sharing
                  details.
                </T>
              ) : a.status === 'closed' ? (
                <T>This account is closed. Do not send money to it.</T>
              ) : null}
            </>
          )
        }}
      </Read>
      <ErrorText value={work.error} />
      <Read state={income}>
        {(x) => <T>Expected monthly salary · {naira(int(object(x).monthlyAmount))}</T>}
      </Read>
      <Btn kind="soft" title="Edit income" onPress={() => router.push('/income')} />
      <Btn kind="link" title="Refresh status" onPress={() => void salary.refetch()} />
    </Page>
  )
}

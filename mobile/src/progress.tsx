import { Fragment, useState } from 'react'
import { Pressable, View } from 'react-native'
import {
  Check,
  ChevronDown,
  ChevronUp,
  BriefcaseBusiness,
  Wallet,
  Users,
  Split,
} from 'lucide-react-native'
import { blue, muted, styles, T, tone } from './ui'

const kyc = ['Profile basics', 'Identity document', 'Liveness']
const steps = ['Salary income source', 'Wallet', 'Beneficiary', 'Split rule']
const icons = [BriefcaseBusiness, Wallet, Users, Split]

export function Progress({ index, setup = false }: { index: number; setup?: boolean }) {
  const [expanded, set] = useState(false)
  const labels = setup ? steps : kyc
  return (
    <View style={{ borderBottomWidth: 1, borderColor: '#E0EAF1', paddingBottom: 18, gap: 12 }}>
      <Pressable
        style={[styles.box, styles.spread, { padding: 12, borderWidth: 1, borderColor: tone.ice }]}
        accessibilityRole="button"
        accessibilityLabel={labels[index] + ', step ' + (index + 1) + ' of ' + labels.length}
        accessibilityState={{ expanded }}
        onPress={() => set(!expanded)}
      >
        <View style={[styles.row, { gap: 5, flexShrink: 1 }]}>
          {labels.map((label, i) => {
            const Glyph = setup ? icons[i] : Check
            return (
              <Fragment key={label}>
                {i > 0 && (
                  <View
                    style={{
                      height: 2,
                      width: setup ? 18 : 28,
                      backgroundColor: i <= index ? blue : '#D7D7D7',
                    }}
                  />
                )}
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: setup ? 8 : 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: setup
                      ? i === index
                        ? tone.ice
                        : '#F5F5F5'
                      : i <= index
                        ? blue
                        : '#B7B7B7',
                  }}
                >
                  <Glyph size={17} color={setup ? (i === index ? blue : muted) : 'white'} />
                </View>
              </Fragment>
            )
          })}
        </View>
        {expanded ? <ChevronUp size={18} color={muted} /> : <ChevronDown size={18} color={muted} />}
      </Pressable>
      {expanded &&
        labels.map((v, i) => (
          <T key={v} bold={i === index} color={i === index ? tone.navy : muted}>
            {i + 1}. {v}
          </T>
        ))}
    </View>
  )
}

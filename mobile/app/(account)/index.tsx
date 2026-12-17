import { useRead, useSession } from '../../src/session'
import { Btn, Page, T, Read } from '../../src/ui'
import { object, str } from '../../src/api'
export default function Account() {
  const me = useRead('/auth/me')
  const { leave } = useSession()
  return (
    <Page title="PaySplit" back={false}>
      <Read state={me}>
        {(data) => <T>{str(object(object(data).user).firstName) || 'Account'}</T>}
      </Read>
      <Btn title="Sign out on all devices" onPress={() => void leave(true)} />
    </Page>
  )
}

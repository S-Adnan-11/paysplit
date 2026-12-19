import { Directory, File, Paths } from 'expo-file-system'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Failure } from './api'
const temp = new Directory(Paths.cache, 'paysplit')
export function cleanup() {
  for (const dir of [
    temp,
    new Directory(Paths.cache, 'Print'),
    new Directory(Paths.cache, 'ImageManipulator'),
    new Directory(Paths.cache, 'Camera'),
    new Directory(Paths.cache, 'ImagePicker'),
  ]) {
    try {
      if (dir.exists) dir.delete()
    } catch {}
  }
}
export async function shareCopy(content: string, pdf: boolean) {
  if (!(await Sharing.isAvailableAsync())) throw new Failure('storage')
  temp.create({ intermediates: true, idempotent: true })
  const file = new File(temp, 'PaySplit-' + Date.now() + (pdf ? '.pdf' : '.csv'))
  let printed: File | undefined
  try {
    if (pdf) {
      const out = await Print.printToFileAsync({ html: content })
      printed = new File(out.uri)
      printed.move(file)
      printed = undefined
    } else {
      file.create()
      file.write(content)
    }
    await Sharing.shareAsync(file.uri, { mimeType: pdf ? 'application/pdf' : 'text/csv' })
  } finally {
    try {
      if (printed?.exists) printed.delete()
    } catch {}
    try {
      if (file.exists) file.delete()
    } catch {}
  }
}

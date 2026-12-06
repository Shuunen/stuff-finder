import { sleep } from 'shuutils'
import type { Item } from '../types/item.types'
import { clearElementsForPrint } from '../utils/browser.utils'
import { findItemByReference } from '../utils/item-path.utils'
import { updateItem } from '../utils/item.utils'
import { logger } from '../utils/logger.utils'

export const waitDelay = 200

export function findItemOrThrow(reference: string) {
  const item = findItemByReference(reference)
  if (item === undefined) throw new Error(`Item with reference "${reference}" not found ;(`)
  return item
}

export async function handlePrintAction(item: Item, setIsPrintMode: (value: boolean) => void) {
  clearElementsForPrint()
  setIsPrintMode(true)
  await sleep(waitDelay)
  globalThis.print()
  setIsPrintMode(false)
  if (item.isPrinted) return
  item.isPrinted = true
  const result = await updateItem(item)
  logger[result.ok ? 'showSuccess' : 'showError'](`${result.ok ? 'updated' : 'failed updating'} item as printed`)
  if (!result.ok) logger.error('pushItem failed', result)
}

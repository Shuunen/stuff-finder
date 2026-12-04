import Tooltip from '@mui/material/Tooltip'
import type { MouseEvent } from 'react'
import { unknownBoxName } from '../pages/page-metrics.utils'
import type { Item } from '../types/item.types'
import { boxToColor, boxToParts } from '../utils/box.utils'
import { cn } from '../utils/class.utils'
import { navigate } from '../utils/navigation.utils'
import { AppButton } from './app-button'

const drawerPadLength = 2

function boxToUrl(box: Item['box'], drawer: Item['drawer'] | undefined) {
  const boxUrl = `/box/${encodeURIComponent(box.trim() === '' ? unknownBoxName : box)}`
  return drawer !== undefined && drawer >= 0 ? `${boxUrl}/${drawer}` : boxUrl
}

// the sticker can be inside a link (item list entry), so it is not an anchor itself to avoid nesting links
function goTo(url: string, event: MouseEvent) {
  event.preventDefault()
  event.stopPropagation()
  navigate(url)
}

type Props = Readonly<{
  box: Item['box']
  className?: string
  drawer?: Item['drawer']
  hideParentheses?: boolean
  rotate?: number
}>

export function AppLocSticker({ box, drawer, hideParentheses = false, rotate = 0, className = '' }: Props) {
  const drawerStr = drawer !== undefined && drawer >= 0 ? String(drawer).padStart(drawerPadLength, '0') : undefined
  const trimmedBox = box.trim()
  const { description: boxDescription, isSingleLetter, label } = boxToParts(box, hideParentheses)
  const sideText = drawerStr === undefined ? boxDescription : `drawer ${drawerStr}`
  const hasSideText = sideText !== ''
  const hiddenFullName = isSingleLetter && drawerStr !== undefined && boxDescription !== '' ? trimmedBox : ''
  const color = boxToColor(box)
  const drawerUrl = boxToUrl(box, drawer)
  const boxUrl = boxToUrl(box, undefined)

  const badge = (
    <Tooltip arrow title={hiddenFullName}>
      <span
        data-testid="app-loc-sticker-letter"
        onClick={event => goTo(boxUrl, event)}
        className={`grid h-9 shrink-0 place-items-center rounded-lg border-2 border-black bg-white text-[18px]! font-bold text-black ${isSingleLetter ? 'w-9' : 'min-w-9 px-2.5'}`}
      >
        {label}
      </span>
    </Tooltip>
  )

  return (
    <AppButton
      background={color}
      className={cn(
        'shrink-0 rounded-[14px]! py-1.5! pl-1.5! text-[18px]! leading-normal! font-bold tracking-normal! whitespace-nowrap normal-case! [&_.MuiButton-startIcon]:m-0!',
        hasSideText ? 'pr-3! [&_.MuiButton-startIcon]:mr-2.5!' : 'pr-1.5!',
        className,
      )}
      label={hasSideText ? sideText : undefined}
      name="loc-sticker"
      onClick={event => goTo(drawerUrl, event as MouseEvent)}
      startIcon={badge}
      style={rotate ? { rotate: `${rotate}deg` } : undefined}
    />
  )
}

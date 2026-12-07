import { memo, useCallback } from 'react'
import type { Item } from '../types/item.types'
import type { Display } from '../types/theme.types'
import { cn } from '../utils/class.utils'
import { itemToImageUrl } from '../utils/database.utils'
import { itemDetailsPath } from '../utils/item-path.utils'
import { navigate } from '../utils/navigation.utils'
import { AppCard } from './app-card'
import { AppItemImage } from './app-item-image'
import { AppLocSticker } from './app-loc-sticker'

const maxStaggerIndex = 10
const staggerStepMs = 50

type Props = Readonly<{
  className?: string
  display: Display
  index?: number
  isLoading?: boolean
  isSquare?: boolean
  item: Item
}>

function renderDetails(item: Item) {
  return (
    <>
      {item.brand.length > 0 && <em className="whitespace-normal">{item.brand}</em>}
      <h2 className="whitespace-normal">{item.name}</h2>
    </>
  )
}

function renderCardImage(item: Item, isSquare: boolean) {
  const imageClass = isSquare ? 'min-h-0 w-full flex-1 object-contain' : 'mx-auto h-auto max-h-96 w-auto max-w-full'
  return <AppItemImage alt={item.name} height={300} width={400} className={imageClass} data-testid="item-card-entry-image" loading="lazy" src={itemToImageUrl(item)} />
}

function AppItemListEntryComponent({ className, display, index = 0, item, isLoading = false, isSquare = false }: Props) {
  const detailsPath = itemDetailsPath(item)
  const goToDetails = useCallback(() => navigate(detailsPath), [detailsPath])
  const staggerDelay = `${Math.min(index, maxStaggerIndex) * staggerStepMs}ms`

  if (display === 'card')
    return (
      <a
        data-testid="app-item-list-entry-card"
        className={cn(`block animate-fade-up break-inside-avoid pt-1 pr-2 transition`, isLoading && 'opacity-60', className)}
        style={{ animationDelay: staggerDelay }}
        href={detailsPath}
        onClick={event => {
          event.preventDefault()
          goToDetails()
        }}
      >
        <AppCard name="item-card" hover className={cn(isSquare && 'aspect-square')}>
          {renderCardImage(item, isSquare)}
          <div className="grid gap-2">
            {renderDetails(item)}
            <AppLocSticker className="absolute! -top-1 -right-2" box={item.box} drawer={item.drawer} rotate={3.5} />
          </div>
        </AppCard>
      </a>
    )

  return (
    <a
      data-testid="app-item-list-entry-list"
      className={cn(`flex animate-fade-up items-center gap-4`, isLoading && 'opacity-60', className)}
      href={detailsPath}
      onClick={event => {
        event.preventDefault()
        goToDetails()
      }}
      style={{ animationDelay: staggerDelay }}
    >
      <AppCard name="item-list" hover className="w-full items-center md:flex-row">
        <AppItemImage alt={item.name} height={300} width={400} className="object-contain p-2 md:max-h-36 md:w-36" data-testid="item-list-entry-image" loading="lazy" src={itemToImageUrl(item)} />
        <div className="mr-auto grid gap-2">{renderDetails(item)}</div>
        <AppLocSticker className="absolute! -top-2 -right-2 md:relative! md:top-auto md:right-4" box={item.box} drawer={item.drawer} />
      </AppCard>
    </a>
  )
}

export const AppItemListEntry = memo(AppItemListEntryComponent)

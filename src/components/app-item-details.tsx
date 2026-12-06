import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import PrintIcon from '@mui/icons-material/Print'
import { useMemo } from 'react'
import type { Item } from '../types/item.types'
import { itemToImageUrl } from '../utils/database.utils'
import { itemEditPath, itemPrintPath } from '../utils/item-path.utils'
import { itemToLocation } from '../utils/item.utils'
import { navigate } from '../utils/navigation.utils'
import { AppButton } from './app-button'
import { AppButtonBack } from './app-button-back'
import { AppItemDetailsActions } from './app-item-details-actions'
import { AppItemImage } from './app-item-image'
import { AppLocSticker } from './app-loc-sticker'
import { AppPill } from './app-pill'
import { AppTape } from './app-tape'
import { AppWave } from './app-wave'

function renderMetaTags(item: Item) {
  return (
    <div className="flex flex-wrap gap-2" data-testid="item-detail-meta">
      {item.price > 0 && (
        <AppPill name="price" shallow>
          €{item.price}
        </AppPill>
      )}
      {item.barcode.length > 0 && (
        <AppPill name="barcode" shallow>
          {item.barcode}
        </AppPill>
      )}
      {item.reference.length > 0 && (
        <AppPill name="reference" shallow>
          {item.reference}
        </AppPill>
      )}
      {item.status.length > 0 && (
        <AppPill name="status" shallow>
          {item.status}
        </AppPill>
      )}
      <AppPill name="print-status" shallow>
        {item.isPrinted ? 'printed' : 'not printed'}
      </AppPill>
    </div>
  )
}

function renderTopActionButtons(item: Item, stepsBack?: number) {
  return (
    <div className="my-8 flex justify-between px-1" data-testid="item-detail-top-actions">
      <AppButtonBack stepsBack={stepsBack} />
      <AppItemDetailsActions item={item} />
    </div>
  )
}

function renderVisual(item: Item) {
  return (
    <div className="relative animate-fade-in px-1 pt-2" data-testid="item-detail-visual">
      <AppPill name="visual" className="relative w-full rounded-xl bg-white p-3">
        <AppItemImage alt={item.name} height={300} width={400} className="max-h-65 w-full rounded-xl object-contain md:max-h-120" data-testid="item-detail-image" loading="lazy" src={itemToImageUrl(item)} style={{ aspectRatio: '4/3' }} />
        <AppTape className="absolute -top-6 w-42 -rotate-4 md:-rotate-6" />
      </AppPill>
      <div className="absolute -top-5 right-0 md:-right-4">
        <AppLocSticker box={item.box} drawer={item.drawer} rotate={6} />
      </div>
    </div>
  )
}

function renderBottomActionButtons(item: Item) {
  return (
    <div className="relative z-30 mt-2 flex animate-fade-up justify-center gap-3 md:mt-4" data-testid="item-detail-actions">
      <AppButton label="Edit" name="edit" onClick={() => navigate(itemEditPath(item))} startIcon={<EditOutlinedIcon />} />
      <AppButton color="pastel-6" label="Print label" name="print-label" onClick={() => navigate(itemPrintPath(item))} endIcon={<PrintIcon />} />
    </div>
  )
}

export function AppItemDetails({ item, stepsBack }: Readonly<{ item: Item; stepsBack?: number }>) {
  const itemLocation = useMemo(() => itemToLocation(item), [item])
  return (
    <div className="flex flex-col gap-6" data-component="item-details" data-testid="app-item-details">
      {renderTopActionButtons(item, stepsBack)}
      {renderVisual(item)}
      <AppPill name="item-details" className="mt-6 ml-2 flex animate-fade-up flex-col items-start gap-3 rounded-xl bg-white px-6 py-8">
        <AppTape className="absolute -top-8 left-1/2 w-36 rotate-3 bg-pastel-1!" />
        <em className="whitespace-normal">{[item.brand, itemLocation].filter(Boolean).join(' · ')}</em>
        <h1 className="whitespace-normal">{item.name}</h1>
        <AppWave className="my-1" />
        <p className="mb-1 whitespace-normal">{item.details}</p>
        {renderMetaTags(item)}
      </AppPill>
      {renderBottomActionButtons(item)}
    </div>
  )
}

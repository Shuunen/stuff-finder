import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { AppItemDetails } from '../components/app-item-details'
import { setPageTitle } from '../utils/browser.utils'
import { logger } from '../utils/logger.utils'
import { state } from '../utils/state.utils'

export function PageItemDetails() {
  const { id, context } = useParams<{ id: string; context?: string }>()

  useEffect(() => {
    if (id === undefined) return
    window.scrollTo({ behavior: 'smooth', top: 0 })
  }, [id])

  if (typeof id !== 'string') return <p data-testid="item-id-required">An id in the url is required, got &quot;{id}&quot;</p>
  const item = state.items.find(one => one.$id === id)
  if (item === undefined) return <p data-testid="item-not-found">Item with id &quot;{id}&quot; not found ;(</p>
  logger.debug('PageItemDetails', { item })
  const stepsBack = context === 'single' ? 2 : 1 // oxlint-disable-line @typescript-eslint/no-magic-numbers
  setPageTitle(`${item.name} - Details`)

  return (
    <div className="mx-auto flex min-h-dvh flex-col justify-center pb-24" data-page="item-details" data-testid="page-item-details">
      <AppItemDetails item={item} stepsBack={stepsBack} />
    </div>
  )
}

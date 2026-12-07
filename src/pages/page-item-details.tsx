import { useEffect } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { AppItemDetails } from '../components/app-item-details'
import { setPageTitle } from '../utils/browser.utils'
import { findItemByReference, itemDetailsPath, itemNameSlug } from '../utils/item-path.utils'
import { logger } from '../utils/logger.utils'
import { navigate } from '../utils/navigation.utils'

/**
 * Reads how many history steps the back button goes, 2 when the search page was skipped
 * @param locationState the router navigation state
 * @returns the number of steps
 */
function stepsBackFromState(locationState: unknown) {
  if (typeof locationState === 'object' && locationState !== null && 'stepsBack' in locationState && typeof locationState.stepsBack === 'number') return locationState.stepsBack
  return 1
}

export function PageItemDetails() {
  const { name, reference } = useParams<{ name?: string; reference: string }>()
  const location = useLocation()
  const item = reference === undefined ? undefined : findItemByReference(reference)

  useEffect(() => {
    if (reference === undefined) return
    window.scrollTo({ behavior: 'smooth', top: 0 })
  }, [reference])

  // the name segment is informative only, keep it readable when missing or stale
  useEffect(() => {
    // an item whose name has no slug has no name segment, nothing to fix
    if (item === undefined || (name ?? '') === itemNameSlug(item)) return
    navigate(itemDetailsPath(item), true, location.state)
  }, [item, location.state, name])

  if (typeof reference !== 'string') return <p data-testid="item-id-required">A reference in the url is required, got &quot;{reference}&quot;</p>
  if (item === undefined) return <p data-testid="item-not-found">Item with reference &quot;{reference}&quot; not found ;(</p>
  logger.debug('PageItemDetails', { item })
  setPageTitle(`${item.name} - Details`)

  return (
    <div className="mx-auto flex min-h-dvh flex-col justify-center pb-24" data-page="item-details" data-testid="page-item-details">
      <AppItemDetails item={item} stepsBack={stepsBackFromState(location.state)} />
    </div>
  )
}

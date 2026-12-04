import { useEffect, useMemo, useState } from 'react'
import { AppItemList } from '../components/app-item-list'
import { AppListHeading } from '../components/app-list-heading'
import { setPageTitle } from '../utils/browser.utils'
import { getRecentItems } from '../utils/item.utils'
import { state, watchState } from '../utils/state.utils'

export function PageItems() {
  const [items, setItems] = useState(state.items)
  // watchers have no unsubscribe, so register once per mount and ignore calls after unmount
  useEffect(() => {
    let isMounted = true
    watchState('items', () => {
      if (isMounted) setItems(state.items)
    })
    return () => {
      isMounted = false
    }
  }, [])
  const sortedItems = useMemo(() => getRecentItems(items, items.length), [items])
  setPageTitle('All things')

  return (
    <div className="flex h-full grow animate-fade-up flex-col" data-page="items" data-testid="page-items">
      <AppListHeading name="items">All things</AppListHeading>
      <AppItemList items={sortedItems} />
    </div>
  )
}

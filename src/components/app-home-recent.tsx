import { useEffect, useState } from 'react'
import { listBoxes } from '../utils/box.utils'
import { getRecentItems, getUpdatedItems } from '../utils/item.utils'
import { state, watchState } from '../utils/state.utils'
import { AppItemListEntry } from './app-item-list-entry'
import { AppLocSticker } from './app-loc-sticker'

const recentCount = 3

const titleClass = 'mb-3 text-xs tracking-widest text-grey uppercase'

export function AppHomeRecent() {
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
  if (items.length === 0) return undefined
  const recentItems = getRecentItems(items, recentCount)
  const updatedItems = getUpdatedItems(items, recentCount, recentItems)
  const boxes = listBoxes(items)
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-1 pt-2 pb-6" data-testid="home-recent">
      <div className="mb-4" data-testid="home-recent-items">
        <h2 className={titleClass}>Recently added</h2>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
          {recentItems.map((item, index) => (
            <AppItemListEntry display="card" index={index} isSquare item={item} key={item.$id} />
          ))}
        </div>
      </div>
      {updatedItems.length > 0 && (
        <div className="mb-4" data-testid="home-updated-items">
          <h2 className={titleClass}>Recently updated</h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
            {updatedItems.map((item, index) => (
              <AppItemListEntry display="card" index={index} isSquare item={item} key={item.$id} />
            ))}
          </div>
        </div>
      )}
      {boxes.length > 0 && (
        <div data-testid="home-recent-boxes">
          <h2 className={titleClass}>Your boxes</h2>
          <div className="flex flex-wrap gap-4">
            {boxes.map(box => (
              <AppLocSticker box={box} hideParentheses key={box} />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

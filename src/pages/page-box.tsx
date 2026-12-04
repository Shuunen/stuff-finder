import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AppBoxDrawers } from '../components/app-box-drawers'
import { AppButton } from '../components/app-button'
import { AppListHeading } from '../components/app-list-heading'
import { boxToTitle, groupItemsByDrawer } from '../utils/box.utils'
import { setPageTitle } from '../utils/browser.utils'
import { navigate } from '../utils/navigation.utils'
import { state, watchState } from '../utils/state.utils'
import { sadAscii } from '../utils/strings.utils'
import { unknownBoxName } from './page-metrics.utils'

export function PageBox() {
  const { box: boxParameter = '', drawer: drawerParameter } = useParams<{ box: string; drawer?: string }>()
  const box = boxParameter === unknownBoxName ? '' : boxParameter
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
  const boxItems = useMemo(() => items.filter(item => item.box === box && (drawerParameter === undefined || item.drawer === Number(drawerParameter))), [items, box, drawerParameter])
  const drawerGroups = useMemo(() => groupItemsByDrawer(boxItems), [boxItems])
  setPageTitle(`Box ${boxToTitle(boxParameter)}`)

  return (
    <div className="flex h-full grow animate-fade-up flex-col" data-page="box" data-testid="page-box">
      <AppListHeading name="box">{boxParameter === unknownBoxName ? 'No box specified' : boxToTitle(boxParameter)}</AppListHeading>

      {drawerParameter !== undefined && (
        <div className="flex justify-center px-5">
          <AppButton color="pastel-3" label="Show other drawers" name="show-other-drawers" onClick={() => navigate(`/box/${encodeURIComponent(boxParameter)}`)} />
        </div>
      )}

      <AppBoxDrawers groups={drawerGroups} />

      {boxItems.length === 0 && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-24" data-testid="box-empty">
          <code className="animate-bounce text-4xl text-primary">{sadAscii()}</code>
          <p className="text-center text-grey">Nothing in this box</p>
        </div>
      )}
    </div>
  )
}

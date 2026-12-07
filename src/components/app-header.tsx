import AddIcon from '@mui/icons-material/Add'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SettingsIcon from '@mui/icons-material/Settings'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { cn } from '../utils/class.utils'
import { navigate } from '../utils/navigation.utils'
import { searchCountState, watchSearchCountState } from '../utils/search-count.utils'
import { state, watchState } from '../utils/state.utils'
import { AppButton } from './app-button'
import { useIsSettingsRequired } from './use-is-settings-required'

export function AppHeader() {
  const { pathname } = useLocation()
  const [itemCount, setItemCount] = useState(state.items.length)
  const [searchResultCount, setSearchResultCount] = useState(searchCountState.resultCount)
  const isSettingsRequired = useIsSettingsRequired()

  // watchers have no unsubscribe, so register once per mount and ignore calls after unmount
  useEffect(() => {
    let isMounted = true
    watchState('items', () => {
      if (isMounted) setItemCount(state.items.length)
    })
    watchSearchCountState('resultCount', () => {
      if (isMounted) setSearchResultCount(searchCountState.resultCount)
    })
    return () => {
      isMounted = false
    }
  }, [])

  const isSearch = pathname.startsWith('/search')
  const countLabel = isSearch ? `${searchResultCount ?? '…'} results found` : `${itemCount} things`

  return (
    <div className={cn('flex items-center justify-between pt-12 print:hidden', pathname !== '/' && 'max-md:hidden')} data-testid="app-header">
      <div className="flex items-end gap-4">
        {pathname !== '/' && (
          <button className="cursor-pointer self-center font-display text-3xl leading-none font-extrabold" data-testid="app-header-logo" onClick={() => navigate('/')} type="button">
            Stuff Finder
            <span className="ml-0.5 inline-block size-2.5 rounded-full border-2 bg-primary align-baseline" />
          </button>
        )}
        {!isSettingsRequired && (
          <>
            <AppButton color="pastel-1" label={countLabel} name="item-count" onClick={() => navigate('/items')} />
            <AppButton name="see-all" onClick={() => navigate('/items')} label="See all" endIcon={<ArrowForwardIcon />} variant="text" />
          </>
        )}
      </div>
      <div className="flex items-end gap-4">
        {!isSettingsRequired && <AppButton className="max-lg:hidden!" color="pastel-1" name="add-item" onClick={() => navigate('/item/add')} label="Add item" endIcon={<AddIcon />} />}
        <AppButton name="settings" onClick={() => navigate('/settings')} label="Settings" endIcon={<SettingsIcon />} />
      </div>
    </div>
  )
}

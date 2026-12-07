import { useCallback, useEffect, useState } from 'react'
import { itemsLoadCopy, itemsLoadView, loadItems } from '../utils/items-load.utils'
import { navigate } from '../utils/navigation.utils'
import { state, watchState } from '../utils/state.utils'
import { AppButton } from './app-button'
import { AppLoader } from './app-loader'

function openSettings() {
  navigate('/settings')
}

export function AppItemsStatus() {
  const [view, setView] = useState(() => itemsLoadView(state.status, state.items.length))
  const [isRetrying, setIsRetrying] = useState(false)
  useEffect(() => {
    const sync = () => setView(itemsLoadView(state.status, state.items.length))
    watchState(['status', 'items'], sync)
    // the first load can end between the first render and this effect, that change would be missed without this sync
    sync()
  }, [])
  const retry = useCallback(async () => {
    setIsRetrying(true)
    await loadItems()
    setIsRetrying(false)
  }, [])
  const onRetry = useCallback(() => {
    void retry()
  }, [retry])
  if (view === 'loading') return <AppLoader label={itemsLoadCopy.loading} />
  if (view === 'none') return undefined
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 bg-pastel-1 px-4 py-2 text-center text-sm font-semibold text-black" data-testid="items-failed" role="alert">
      <span>{itemsLoadCopy.failed}</span>
      <AppButton label="Retry" loading={isRetrying} name="items-retry" onClick={onRetry} testId="items-retry" variant="outlined" />
      <AppButton label="Settings" name="items-settings" onClick={openSettings} testId="items-settings" variant="text" />
    </div>
  )
}

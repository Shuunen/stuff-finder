import { useEffect, useState } from 'react'
import { isSettingsRequired } from '../utils/settings.utils'
import { state, watchState } from '../utils/state.utils'

/**
 * Tells if the app still waits for a deployment url, the features that need items are hidden meanwhile
 * @returns true once the first load found no deployment url, until the page reloads after a save
 */
export function useIsSettingsRequired() {
  const [isRequired, setIsRequired] = useState(isSettingsRequired(state.status))
  // watchers have no unsubscribe, so register once per mount and ignore calls after unmount
  useEffect(() => {
    let isMounted = true
    watchState('status', () => {
      if (isMounted) setIsRequired(isSettingsRequired(state.status))
    })
    return () => {
      isMounted = false
    }
  }, [])
  return isRequired
}

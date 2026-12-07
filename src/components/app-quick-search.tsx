import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { off, on } from 'shuutils'
import { navigateToSearch } from '../pages/page-search.const'
import { logger } from '../utils/logger.utils'
import { listenUserSpeech } from '../utils/speech.utils'
import { state } from '../utils/state.utils'
import { AppFloatingDock } from './app-floating-dock'
import { useIsSettingsRequired } from './use-is-settings-required'

const focusDelay = 100

function hasNativeInput(path: string) {
  return path.startsWith('/item/add') || path === '/item/edit' || path.startsWith('/item/edit/')
}

function startSpeechSearch() {
  state.status = 'listening'
  listenUserSpeech((transcript: string) => {
    logger.showInfo(`searching for "${transcript}"`)
    navigateToSearch(transcript)
  })
}

function setupListeners(path: string, searchRef: React.RefObject<HTMLInputElement | null>) {
  const focusHandler = on('focus', () => {
    if (path !== '/') return
    setTimeout(() => {
      searchRef.current?.focus()
    }, focusDelay)
  })
  const keypressHandler = on('keypress', (_data, event) => {
    if (!(event instanceof KeyboardEvent) || hasNativeInput(path)) return
    if (event.target instanceof HTMLElement && event.target.tagName.toLowerCase() === 'input') return
    searchRef.current?.focus()
  })
  return () => {
    off(focusHandler)
    off(keypressHandler)
  }
}

export function AppQuickSearch({ placeholder = 'label maker, AAA batteries…' }: Readonly<{ placeholder?: string }>) {
  const searchReference = useRef<HTMLInputElement>(null)
  const isSettingsRequired = useIsSettingsRequired()
  const { pathname: path } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (isSettingsRequired) return undefined
    return setupListeners(path, searchReference)
  }, [isSettingsRequired, path])

  // nothing to search, speak or scan for without a deployment url
  if (isSettingsRequired) return undefined

  return <AppFloatingDock onScan={() => navigate('/scan')} onSpeech={startSpeechSearch} placeholder={placeholder} searchRef={searchReference} />
}

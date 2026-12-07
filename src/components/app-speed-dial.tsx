import AddIcon from '@mui/icons-material/Add'
import SpeedDialIcon from '@mui/icons-material/EjectOutlined'
import HomeIcon from '@mui/icons-material/Home'
import HourglassTop from '@mui/icons-material/HourglassTop'
import InsightsIcon from '@mui/icons-material/Insights'
import QrCodeScannerIcon from '@mui/icons-material/QrCodeScanner'
import SettingsIcon from '@mui/icons-material/Settings'
import type { FabProps } from '@mui/material'
import Fade from '@mui/material/Fade'
import SpeedDial from '@mui/material/SpeedDial'
import SpeedDialAction from '@mui/material/SpeedDialAction'
import { useCallback, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { isMobile } from 'shuutils'
import { clearDraft, getDraftKey } from '../utils/draft.utils'
import { logger } from '../utils/logger.utils'
import { navigate } from '../utils/navigation.utils'
import { AppQuickSearch } from './app-quick-search'
import { useIsSettingsRequired } from './use-is-settings-required'

const actions = [
  { handleClick: () => navigate('/'), icon: <HomeIcon />, name: 'Home' },
  {
    handleClick: () => {
      clearDraft(getDraftKey('')) // a new item is wanted on purpose, not a reload
      navigate('/item/add')
    },
    icon: <AddIcon />,
    name: 'Add',
  },
  { handleClick: () => navigate('/settings'), icon: <SettingsIcon />, name: 'Settings' },
  { handleClick: () => navigate('/metrics'), icon: <InsightsIcon />, name: 'Metrics' },
  { handleClick: () => navigate('/scan'), icon: <QrCodeScannerIcon />, name: 'Scan' },
]

// oxlint-disable-next-line max-lines-per-function
export function AppSpeedDial({ isLoading = false }: Readonly<{ isLoading?: boolean }>) {
  const isSettingsRequired = useIsSettingsRequired()
  const { pathname: path } = useLocation()
  const [openForPath, setOpenForPath] = useState<string | null>(null)
  const isOpen = openForPath === path
  const toggleOpen = useCallback(() => {
    setOpenForPath(prev => (prev === path ? null : path))
  }, [path])
  const onMouse = useCallback(
    (status: 'enter' | 'leave') => {
      if (!isMobile()) {
        logger.debug('open cause mouse', status)
        setOpenForPath(status === 'enter' ? path : null)
      }
    },
    [path],
  )
  const onMouseEnter = useCallback(() => {
    onMouse('enter')
  }, [onMouse])
  const onMouseLeave = useCallback(() => {
    onMouse('leave')
  }, [onMouse])
  const options: Partial<FabProps> & { 'data-testid': string } = {
    color: 'default',
    'data-testid': 'speed-dial-fab',
    sx: {
      '&:hover': { backgroundColor: 'white', boxShadow: '2px 2px 0 var(--color-black)' },
      backgroundColor: 'white',
      border: '2px solid var(--color-black)',
      boxShadow: '3px 3px 0 var(--color-black)',
      opacity: 0.85,
    },
  } as const
  const icon = useMemo(() => (isLoading ? <HourglassTop /> : <SpeedDialIcon />), [isLoading])
  const isHome = path === '/'
  const availableActions = useMemo(() => {
    const visibleActions = isHome ? actions.filter(action => action.name !== 'Home') : actions // already on home, a home button is useless
    // without a deployment url every other page sends back to Settings
    return isSettingsRequired ? visibleActions.filter(action => action.name === 'Settings') : visibleActions
  }, [isHome, isSettingsRequired])
  const isQuickSearchAvailable = !isHome

  return (
    <>
      <Fade in={isOpen}>
        <div className="absolute right-0 bottom-0 z-10 size-full" data-component="speed-dial-backdrop" data-testid="app-speed-dial-backdrop" onClick={toggleOpen} />
      </Fade>
      <div className="pointer-events-none fixed right-4 bottom-4 z-20 flex w-full items-end justify-end gap-4 md:right-6 md:bottom-6 print:hidden" data-component="speed-dial" data-testid="app-speed-dial">
        <Fade in={isQuickSearchAvailable}>
          <div className="pointer-events-auto mb-1 ml-8 flex grow justify-end">
            <AppQuickSearch />
          </div>
        </Fade>
        <SpeedDial ariaLabel="Actions" FabProps={options} icon={icon} onClick={toggleOpen} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave} open={isOpen}>
          {availableActions.map(action => (
            <SpeedDialAction
              icon={action.icon}
              key={action.name}
              onClick={() => {
                toggleOpen()
                action.handleClick()
              }}
              slotProps={{ fab: { 'data-testid': `speed-dial-action-${action.name.toLowerCase()}` }, tooltip: () => ({ title: action.name }) }}
              sx={{ '&:hover': { boxShadow: '1px 1px 0 var(--color-black)' }, border: '2px solid var(--color-black)', boxShadow: '2px 2px 0 var(--color-black)' }}
            />
          ))}
        </SpeedDial>
      </div>
    </>
  )
}

import type { ReactNode } from 'react'
import { AppButtonBack } from './app-button-back'
import { AppDisplayToggle } from './app-display-toggle'
import { AppPageTitle } from './app-page-title'

type Props = Readonly<{
  /** Shown on the right of the actions row, before the display toggle */
  aside?: ReactNode
  children: ReactNode
  /** Set to false to hide the display toggle, for example when there is nothing to display */
  hasToggle?: boolean
  name: string
}>

// the title of a page listing things, followed by the back button and the display toggle, right above the list
export function AppListHeading({ aside, children, hasToggle = true, name }: Props) {
  return (
    <>
      <AppPageTitle className="mt-9 mb-1 md:mt-14 md:mb-5" name={name}>
        {children}
      </AppPageTitle>
      <div className="flex items-center justify-between px-5" data-testid={`${name}-actions`}>
        <AppButtonBack />
        <div className="flex items-center gap-4">
          {aside}
          {hasToggle && <AppDisplayToggle />}
        </div>
      </div>
    </>
  )
}

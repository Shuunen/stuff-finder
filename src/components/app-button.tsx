import { Button } from '@mui/material'
import { kebabCase } from 'es-toolkit'
import type { Colors } from '../types/theme.types'
import { cn } from '../utils/class.utils'

type Props = Readonly<{
  /** Optional custom background, replaces the one of the color */
  background?: string
  'aria-controls'?: string
  'aria-expanded'?: 'true' | 'false'
  'aria-haspopup'?: 'true' | 'false' | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog'
  color?: Colors
  className?: string
  disabled?: boolean
  endIcon?: React.ReactNode
  label?: string
  loading?: boolean
  name: string
  onClick?: (event?: React.MouseEvent<HTMLElement>) => void
  startIcon?: React.ReactNode
  style?: React.CSSProperties
  /** Optional test id, defaults to one derived from the name */
  testId?: string
  type?: 'button' | 'submit'
  variant?: 'text' | 'outlined'
}>

const textHoverClass = 'rounded-[12px]! outline-2 outline-transparent transition-all hover:bg-pastel-1/40! hover:outline-black'

export function AppButton({ background, className, color = 'white', label, name, style: styleProp, testId: customTestId, variant = 'outlined', ...rest }: Props) {
  const ariaLabel = label ? `${name} button` : undefined
  const testId = customTestId ?? kebabCase(`app-button-${name}`)
  const style = { backgroundColor: variant === 'text' ? 'transparent' : (background ?? `var(--color-${color})`), color: color === 'primary' ? 'var(--color-white)' : `var(--color-black)`, ...styleProp }
  const props = { 'aria-label': ariaLabel, className: cn(variant === 'text' && textHoverClass, className), 'data-testid': testId, style, variant, ...rest }
  return <Button {...props}>{label === undefined ? undefined : <span className="relative top-px">{label}</span>}</Button>
}

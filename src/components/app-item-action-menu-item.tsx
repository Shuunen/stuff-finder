import MenuItem from '@mui/material/MenuItem'
import type { Colors } from '../types/theme.types'

type Props = Readonly<{
  color: Colors
  icon: React.ReactNode
  index: number
  label: string
  name: string
  onClick: () => void
}>

const baseDelayMs = 80
const itemDelayMs = 70

export function AppItemActionMenuItem({ color, icon, index, label, name, onClick }: Props) {
  const isPrimary = color === 'primary'
  const hoverBackground = `color-mix(in srgb, var(--color-${color}), var(--color-black) 8%)`
  const sx = {
    '&.Mui-focusVisible': { backgroundColor: hoverBackground },
    '&:hover': { backgroundColor: hoverBackground },
    backgroundColor: `var(--color-${color})`,
    borderRadius: 0, // the paper already clips the corners, rounded items would reveal its white background
    borderTop: index > 0 ? '2px solid var(--color-black)' : undefined,
    color: isPrimary ? 'var(--color-white)' : 'var(--color-black)',
    fontWeight: 700,
    gap: '12px',
    minWidth: '10rem',
    paddingBlock: '10px',
  }
  return (
    <MenuItem className="animate-menu-item" data-testid={`menu-item-${name}`} onClick={onClick} style={{ animationDelay: `${baseDelayMs + index * itemDelayMs}ms` }} sx={sx}>
      <span className="flex size-7 items-center justify-center rounded-md border-2 border-black bg-white text-black">{icon}</span>
      {label}
    </MenuItem>
  )
}

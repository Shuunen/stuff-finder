import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import FileCopyIcon from '@mui/icons-material/FileCopy'
import MoreDots from '@mui/icons-material/MoreVert'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogContentText from '@mui/material/DialogContentText'
import DialogTitle from '@mui/material/DialogTitle'
import Menu from '@mui/material/Menu'
import { useState } from 'react'
import { copyToClipboard } from 'shuutils'
import type { Item } from '../types/item.types'
import { clearDraft, getDraftKey } from '../utils/draft.utils'
import { itemEditPath } from '../utils/item-path.utils'
import { deleteItem } from '../utils/item.utils'
import { logger } from '../utils/logger.utils'
import { navigate } from '../utils/navigation.utils'
import { AppButton } from './app-button'
import { AppItemActionMenuItem } from './app-item-action-menu-item'

const menuPaperSx = { border: '2px solid var(--color-black)', borderRadius: '12px', boxShadow: '3px 3px 0 var(--color-black)', marginTop: '8px', overflow: 'hidden' }

// oxlint-disable-next-line max-lines-per-function
export function AppItemDetailsActions({ className, item }: Readonly<{ className?: string; item: Item }>) {
  logger.info('AppItemDetailsActions', item)

  async function doDelete() {
    logger.info('deleting item', item)
    const result = await deleteItem(item)
    if (!result.ok) {
      logger.showError('item deletion failed', result.error)
      return
    }
    const noBack = globalThis.history.length === 1
    logger.showSuccess(`item deleted, going ${noBack ? 'home' : 'back'}...`)
    if (noBack) navigate('/')
    else globalThis.history.back()
  }

  function doEdit() {
    logger.info('editing item', item)
    navigate(itemEditPath(item))
  }

  async function doClone() {
    const data = {
      barcode: item.barcode,
      box: item.box,
      brand: item.brand,
      details: item.details,
      drawer: item.drawer.toString(),
      name: item.name,
      photo: item.photos[0]?.url,
      price: item.price.toString(),
      reference: item.reference,
      status: item.status,
    }
    logger.info('cloning item', data)
    await copyToClipboard(data)
    clearDraft(getDraftKey('')) // a new item is wanted on purpose, not a reload
    navigate('/item/add')
  }

  const [anchorElement, setAnchorElement] = useState<HTMLElement | null>(null)
  const isOpen = Boolean(anchorElement)
  const handleClick = (event?: React.MouseEvent<HTMLElement>) => {
    if (!event) return
    setAnchorElement(event.currentTarget)
  }
  const closeMenu = () => {
    setAnchorElement(null)
  }
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const openDialog = () => {
    setIsDialogOpen(true)
  }
  const closeDialog = () => {
    setIsDialogOpen(false)
  }

  return (
    <div className={className} data-testid="app-item-details-actions">
      <AppButton
        aria-controls={isOpen ? 'item-actions-menu' : undefined}
        aria-expanded={isOpen ? 'true' : undefined}
        aria-haspopup="true"
        name="more"
        label="More"
        onClick={handleClick}
        endIcon={<MoreDots className={isOpen ? 'rotate-90 transition-transform duration-300' : 'transition-transform duration-300'} />}
      />
      <Menu
        data-testid="item-actions-menu"
        id="item-actions-menu"
        anchorEl={anchorElement}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        onClose={closeMenu}
        open={isOpen}
        slotProps={{ backdrop: { invisible: false, sx: { backgroundColor: 'color-mix(in srgb, var(--color-black) 25%, transparent)' } }, list: { sx: { padding: 0 } }, paper: { className: 'animate-menu-pop', sx: menuPaperSx } }}
        transitionDuration={0}
      >
        <AppItemActionMenuItem color="pastel-3" icon={<EditIcon fontSize="small" />} index={0} label="Edit" name="edit" onClick={doEdit} />
        <AppItemActionMenuItem color="pastel-2" icon={<FileCopyIcon fontSize="small" />} index={1} label="Clone" name="clone" onClick={doClone} />
        <AppItemActionMenuItem color="pastel-5" icon={<DeleteIcon fontSize="small" />} index={2} label="Delete" name="delete" onClick={openDialog} />
      </Menu>
      <Dialog data-testid="delete-dialog" aria-describedby="delete-dialog-description" aria-labelledby="delete-dialog-title" onClose={closeDialog} open={isDialogOpen}>
        <DialogTitle id="delete-dialog-title">Delete item ?</DialogTitle>
        <DialogContent>
          <DialogContentText id="delete-dialog-description">We need to confirm the deletion of this item.</DialogContentText>
        </DialogContent>
        <DialogActions>
          <AppButton name="cancel" label="Cancel" onClick={closeDialog} />
          <AppButton name="delete" color="pastel-5" label="Delete" onClick={doDelete} />
        </DialogActions>
      </Dialog>
    </div>
  )
}

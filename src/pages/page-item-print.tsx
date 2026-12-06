import PrintIcon from '@mui/icons-material/Print'
import FormControlLabel from '@mui/material/FormControlLabel'
import Switch from '@mui/material/Switch'
import ToggleButton from '@mui/material/ToggleButton'
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup'
import { kebabCase } from 'es-toolkit'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { sleep } from 'shuutils'
import { AppBarcode } from '../components/app-barcode'
import { AppButton } from '../components/app-button'
import { AppItemImage } from '../components/app-item-image'
import { AppPageCard } from '../components/app-page-card'
import { type PrintSize, printSizes } from '../types/print.types'
import { itemToImageUrl } from '../utils/database.utils'
import { logger } from '../utils/logger.utils'
import { itemToPrintData } from '../utils/print.utils'
import { findItemOrThrow, handlePrintAction, waitDelay } from './page-item-print.utils'

// oxlint-disable-next-line max-lines-per-function
export function PageItemPrint() {
  const { reference } = useParams<{ reference: string }>()
  if (typeof reference !== 'string') throw new TypeError('A reference in the url is required')
  const item = findItemOrThrow(reference)
  const { value } = itemToPrintData(item)
  const [size, setSize] = useState<PrintSize>('40x20')
  const [isPrintMode, setIsPrintMode] = useState<boolean>(false)
  const [isHighlighted, setIsHighlighted] = useState<boolean>(false)
  logger.debug('PageItemPrint', { item })
  const onSizeChange = useCallback(
    (_event: unknown, selectedSize: PrintSize) => {
      setSize(selectedSize)
    },
    [setSize],
  )
  const onHighlightChange = useCallback(
    (_event: unknown, isChecked: boolean) => {
      setIsHighlighted(isChecked)
    },
    [setIsHighlighted],
  )
  const highlightSwitch = useMemo(() => <Switch checked={isHighlighted} onChange={onHighlightChange} />, [isHighlighted, onHighlightChange])
  const onPrint = useCallback(async () => {
    await handlePrintAction(item, setIsPrintMode)
  }, [item, setIsPrintMode])
  // trigger print directly on page load
  const onPrintRef = useRef(onPrint)
  useLayoutEffect(() => {
    onPrintRef.current = onPrint
  })
  useEffect(() => {
    async function triggerPrint() {
      await sleep(waitDelay)
      await onPrintRef.current()
    }
    void triggerPrint()
  }, [])

  return (
    <>
      <AppPageCard cardTitle="Print" pageCode="item-print" pageTitle={`${item.name} - Print`}>
        <div className="flex flex-col md:flex-row">
          <AppItemImage data-testid="print-item-image" alt={item.name} height={300} width={400} className="mx-auto max-h-64 w-1/3 object-contain" src={itemToImageUrl(item)} />
          <div className="flex flex-col gap-4 text-center md:items-start md:text-left">
            <h1 className="w-full" data-testid="print-item-name">
              {item.name}
            </h1>
            <p data-testid="print-value">You are about to print a barcode with the following value : {value}</p>
            <div className="flex flex-col items-center pt-3 md:flex-row md:items-start">
              <AppBarcode isHighlighted={isHighlighted} item={item} size={size} />
              <div className="flex flex-col gap-3 md:ml-6 md:items-start">
                <ToggleButtonGroup data-testid="print-size-group" aria-label="Size" color="primary" exclusive onChange={onSizeChange} size="small" value={size}>
                  {Object.keys(printSizes).map(one => (
                    <ToggleButton data-testid={kebabCase(`print-size-${one}`)} key={one} value={one}>
                      {one}
                    </ToggleButton>
                  ))}
                </ToggleButtonGroup>
                <FormControlLabel control={highlightSwitch} data-testid="highlight-switch" label="Highlight zones" />
                <AppButton name="print" color="pastel-4" label="Print" onClick={onPrint} startIcon={<PrintIcon />} />
              </div>
            </div>
          </div>
        </div>
      </AppPageCard>
      {isPrintMode && <AppBarcode item={item} size={size} />}
    </>
  )
}

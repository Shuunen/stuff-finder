// oxlint-disable promise/prefer-await-to-then
import { lazy, useEffect } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { setNavigate } from '../utils/navigation.utils'
import { AppHeader } from './app-header'
import { AppLoader } from './app-loader'

const AsyncPageHome = lazy(() => import('../pages/page-home').then(({ PageHome }) => ({ default: PageHome })))
const AsyncPageError = lazy(() => import('../pages/page-error').then(({ PageError }) => ({ default: PageError })))
const AsyncPageScan = lazy(() => import('../pages/page-scan').then(({ PageScan }) => ({ default: PageScan })))
const AsyncPageItemAddEdit = lazy(() => import('../pages/page-item-add-edit').then(({ PageItemAddEdit }) => ({ default: PageItemAddEdit })))
const AsyncPageItemDetails = lazy(() => import('../pages/page-item-details').then(({ PageItemDetails }) => ({ default: PageItemDetails })))
const AsyncPageItemPrint = lazy(() => import('../pages/page-item-print').then(({ PageItemPrint }) => ({ default: PageItemPrint })))
const AsyncPageBox = lazy(() => import('../pages/page-box').then(({ PageBox }) => ({ default: PageBox })))
const AsyncPageItems = lazy(() => import('../pages/page-items').then(({ PageItems }) => ({ default: PageItems })))
const AsyncPageSearch = lazy(() => import('../pages/page-search').then(({ PageSearch }) => ({ default: PageSearch })))
const AsyncPageSettings = lazy(() => import('../pages/page-settings').then(({ PageSettings }) => ({ default: PageSettings })))
const AsyncPageMetrics = lazy(() => import('../pages/page-metrics').then(({ PageMetrics }) => ({ default: PageMetrics })))
const AsyncPageKitchenSink = lazy(() => import('../pages/page-kitchen-sink').then(({ PageKitchenSink }) => ({ default: PageKitchenSink })))

export function AppRoutes() {
  const navigate = useNavigate()
  useEffect(() => {
    setNavigate(navigate)
  }, [navigate])
  return (
    <>
      <AppHeader />
      <Routes>
        <Route element={<AsyncPageHome />} path="/" />
        <Route element={<AsyncPageItemAddEdit />} path="/item/add/:id?" />
        <Route element={<AsyncPageItemAddEdit isEdit />} path="/item/edit/:reference" />
        <Route element={<AsyncPageItemDetails />} path="/item/details/:reference/:name?" />
        <Route element={<AsyncPageItemPrint />} path="/item/print/:reference" />
        <Route element={<AsyncPageScan />} path="/scan" />
        <Route element={<AsyncPageBox />} path="/box/:box/:drawer?" />
        <Route element={<AsyncPageItems />} path="/items" />
        <Route element={<AsyncPageSearch />} path="/search/:input" />
        <Route element={<AsyncPageSettings />} path="/settings" />
        <Route element={<AsyncPageMetrics />} path="/metrics" />
        <Route element={<AsyncPageKitchenSink />} path="/kitchen-sink" />
        <Route element={<AppLoader isLoading />} path="/loading" />
        <Route element={<AsyncPageError code="page-not-found" />} path="*" />
      </Routes>
    </>
  )
}

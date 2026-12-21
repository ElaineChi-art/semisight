import { lazy } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './layout'
import { EvidenceProvider, Empty } from './ui/kit'

// 每頁分開載入，第一次開啟只下載需要的部分
const P1 = lazy(() => import('./pages/P1'))
const P4 = lazy(() => import('./pages/P4'))
const P3 = lazy(() => import('./pages/P3'))
const Research = lazy(() => import('./pages/Research'))
const Overview = lazy(() => import('./pages/Intel').then(m => ({ default: m.Overview })))
const Feed = lazy(() => import('./pages/Intel').then(m => ({ default: m.Feed })))
const Search = lazy(() => import('./pages/Intel').then(m => ({ default: m.Search })))
const P2 = lazy(() => import('./pages/Intel').then(m => ({ default: m.P2 })))
const Ledger = lazy(() => import('./pages/Evidence').then(m => ({ default: m.Ledger })))
const Review = lazy(() => import('./pages/Evidence').then(m => ({ default: m.Review })))
const History = lazy(() => import('./pages/Evidence').then(m => ({ default: m.History })))
const ReportCenter = lazy(() => import('./pages/Reports').then(m => ({ default: m.ReportCenter })))
const Exports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Exports })))
const Sources = lazy(() => import('./pages/Admin').then(m => ({ default: m.Sources })))
const Models = lazy(() => import('./pages/Admin').then(m => ({ default: m.Models })))
const Roles = lazy(() => import('./pages/Admin').then(m => ({ default: m.Roles })))
const Audit = lazy(() => import('./pages/Admin').then(m => ({ default: m.Audit })))
const Health = lazy(() => import('./pages/Admin').then(m => ({ default: m.Health })))
const Methods = lazy(() => import('./pages/Transparency').then(m => ({ default: m.Methods })))
const DataLicenses = lazy(() => import('./pages/Transparency').then(m => ({ default: m.DataLicenses })))
const Limits = lazy(() => import('./pages/Transparency').then(m => ({ default: m.Limits })))

export default function App() {
  return (
    <HashRouter>
      <EvidenceProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Overview />} />
            <Route path="feed" element={<Feed />} />
            <Route path="search" element={<Search />} />
            <Route path="p1/*" element={<P1 />} />
            <Route path="p2" element={<P2 />} />
            <Route path="p3/*" element={<P3 />} />
            <Route path="research" element={<Research />} />
            <Route path="p4" element={<P4 />} />
            <Route path="evidence" element={<Ledger />} />
            <Route path="review" element={<Review />} />
            <Route path="history" element={<History />} />
            <Route path="reports" element={<ReportCenter />} />
            <Route path="exports" element={<Exports />} />
            <Route path="admin/sources" element={<Sources />} />
            <Route path="admin/models" element={<Models />} />
            <Route path="admin/roles" element={<Roles />} />
            <Route path="admin/audit" element={<Audit />} />
            <Route path="admin/health" element={<Health />} />
            <Route path="methods" element={<Methods />} />
            <Route path="data" element={<DataLicenses />} />
            <Route path="limits" element={<Limits />} />
            <Route path="*" element={<Empty title="找不到這一頁" why="請從左側選單選擇。" />} />
          </Route>
        </Routes>
      </EvidenceProvider>
    </HashRouter>
  )
}

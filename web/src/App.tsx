import { HashRouter, Route, Routes } from 'react-router-dom'
import { Layout } from './layout'
import { EvidenceProvider, Empty } from './ui/kit'
import P1 from './pages/P1'
import P4 from './pages/P4'
import P3 from './pages/P3'
import Research from './pages/Research'
import { Overview, Feed, Search, Module } from './pages/Intel'
import { Ledger, Review, History } from './pages/Evidence'
import { ReportCenter, Exports } from './pages/Reports'
import { Sources, Models, Roles, Audit, Health } from './pages/Admin'
import { Methods, DataLicenses, Limits } from './pages/Transparency'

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
            <Route path="p2" element={<Module k="P2" />} />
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

import { MotionConfig } from 'motion/react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminLayout } from './admin/AdminLayout'
import { CustomizerPage } from './admin/CustomizerPage'
import { DashboardPage } from './admin/DashboardPage'
import { InboxPage } from './admin/InboxPage'
import { LeadsPage } from './admin/LeadsPage'
import { LivePage } from './admin/LivePage'
import { PipelinePage } from './admin/PipelinePage'
import { SettingsPage } from './admin/SettingsPage'
import { TodayPage } from './admin/TodayPage'
import { DemoSite } from './demo/DemoSite'

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Routes>
        <Route path="/" element={<DemoSite />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<InboxPage />} />
          <Route path="today" element={<TodayPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="live" element={<LivePage />} />
          <Route path="pipeline" element={<PipelinePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="customize" element={<CustomizerPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MotionConfig>
  )
}

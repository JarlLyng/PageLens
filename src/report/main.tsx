import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { reportTitle } from '@/core/report'
import { loadReport } from '@/lib/report'
import { ReportPage } from './ReportPage'
import '../popup/index.css'
import './report.css'

const root = document.getElementById('report')
if (!root) throw new Error('PageLens: #report element not found')

const report = await loadReport(location.hash.slice(1)).catch(() => null)
if (report) document.title = reportTitle(report.snapshot)

createRoot(root).render(
  <StrictMode>
    <ReportPage report={report} />
  </StrictMode>,
)

'use client'

import AiGenericAnalysis from './ai-generic-analysis'
import AiDashboardPage from './ai-dashboard-page'
import AiChatPage from './ai-chat-page'
import AiOperationsPage from './ai-operations-page'
import {
  AiDischargeSummaryPage,
  AiDoctorRoundPage,
  AiDashboardAnalyticsPage,
  AiEmergencyAnalysisPage,
  AiAnalyticsPage,
  AiFinanceAnalysisPage,
  AiHealthScorePage,
  AiHealthTimelinePage,
  AiIcuAnalysisPage,
  AiBillingAnalysisPage,
  AiIpdAnalysisPage,
  AiKnowledgePage,
  AiLabAnalysisPage,
  AiMedicationReviewPage,
  AiNursingSummaryPage,
  AiOpdAnalysisPage,
  AiOtAnalysisPage,
  AiPatientAnalysisPage,
  AiRiskDetectionPage,
} from './ai-patient-pages'
import AiVoicePage from './ai-voice-page'
import AiApiSettingsPage from './ai-api-settings-page'
import {
  AiAuditLogPage,
  AiDatabaseQueryPage,
  AiRadiologyPage,
  AiRoleAccessPage,
  AiSqlValidatorPage,
} from './ai-tools-pages'
import { aiAnalysisConfigs } from '@/lib/ai-analysis-configs'

export default function AiRouter({ slug }: { slug: string[] }) {
  const key = slug[0] ?? 'dashboard'

  if (key === 'dashboard') return <AiDashboardPage />
  if (key === 'chat') return <AiChatPage />
  if (key === 'operations') return <AiOperationsPage />
  if (key === 'ot-analysis') return <AiOtAnalysisPage />
  if (key === 'icu-analysis') return <AiIcuAnalysisPage />
  if (key === 'billing') return <AiBillingAnalysisPage />
  if (key === 'finance') return <AiFinanceAnalysisPage />
  if (key === 'analytics') return <AiAnalyticsPage />
  if (key === 'dashboard-analytics') return <AiDashboardAnalyticsPage />
  if (key === 'ipd-analysis') return <AiIpdAnalysisPage />
  if (key === 'opd-analysis') return <AiOpdAnalysisPage />
  if (key === 'emergency-analysis') return <AiEmergencyAnalysisPage />
  if (key === 'voice') return <AiVoicePage />
  if (key === 'api-settings') return <AiApiSettingsPage />
  if (key === 'radiology') return <AiRadiologyPage />
  if (key === 'database-query') return <AiDatabaseQueryPage />
  if (key === 'sql-validator') return <AiSqlValidatorPage />
  if (key === 'audit-log') return <AiAuditLogPage />
  if (key === 'role-access') return <AiRoleAccessPage />
  if (key === 'patient-analysis') return <AiPatientAnalysisPage />
  if (key === 'lab-analysis') return <AiLabAnalysisPage />
  if (key === 'medication-review') return <AiMedicationReviewPage />
  if (key === 'health-timeline') return <AiHealthTimelinePage />
  if (key === 'health-score') return <AiHealthScorePage />
  if (key === 'risk-detection') return <AiRiskDetectionPage />
  if (key === 'nursing-summary') return <AiNursingSummaryPage />
  if (key === 'doctor-round') return <AiDoctorRoundPage />
  if (key === 'discharge-summary') return <AiDischargeSummaryPage />
  if (key === 'knowledge') return <AiKnowledgePage />

  const config = aiAnalysisConfigs[key]
  if (config) return <AiGenericAnalysis config={config} />
  return <AiDashboardPage />
}

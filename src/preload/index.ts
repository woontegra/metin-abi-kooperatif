import { contextBridge, ipcRenderer } from 'electron'
import type {
  ApiResult,
  AccrualBulkPayload,
  AccrualBulkResult,
  AccrualListFilters,
  AccrualListItem,
  AccrualPreviewRow,
  AccrualSummary,
  AllocationPreviewRow,
  DebtAllocationPreviewRow,
  OpenDebtListFilters,
  OpenDebtSummaryRow,
  DashboardStats,
  DashboardSummary,
  InterestPolicy,
  InterestPreviewResult,
  InterestRunDetail,
  InterestRunListFilters,
  InterestRunPayload,
  InterestRunResult,
  InterestRun,
  LedgerEntry,
  PartnerInterestEntry,
  PartnerAccrualDebtOption,
  HistoricalInterestPayload,
  HistoricalInterestPreviewResult,
  HistoricalInterestApplyResult,
  CreateMissingHistoricalPoliciesPayload,
  CreateMissingHistoricalPoliciesResult,
  RangeInterestPayload,
  RangeInterestPreviewResult,
  RangeInterestApplyResult,
  SaveRangeInterestPolicyResult,
  InterestLinkAuditResult,
  InterestLinkRepairResult,
  PartnerInterestCleanupPayload,
  PartnerInterestCleanupResult,
  Partner,
  PartnerInput,
  PartnerDeletePreview,
  PartnerDeleteResult,
  PartnerListFilters,
  PartnerPaymentBalance,
  PaymentCreatePayload,
  PaymentCreateResult,
  PaymentDetail,
  PaymentListFilters,
  PaymentListItem,
  Settings,
  AppSettingsAll,
  GeneralSettingsPayload,
  AccrualSettingsPayload,
  DataInfo,
  InterestPolicyInput,
  YearlyInterestPolicyInput,
  BulkYearPoliciesInput,
  BulkYearPoliciesResult,
  CreateYearPoliciesInput,
  ActivePeriod,
  UnpaidDebitRow,
  BackupInfo,
  BackupLog,
  BackupCreateResult,
  BackupValidateResult,
  ReportType,
  ReportFilters,
  GeneralBalanceFilters,
  GeneralBalanceReport,
  DebtorPartnersFilters,
  DebtorPartnersReport,
  NonPayingFilters,
  NonPayingReport,
  AccrualReportFilters,
  AccrualReportResult,
  PaymentReportFilters,
  PaymentReportResult,
  InterestReportFilters,
  InterestReportResult,
  PartnerLedgerFilters,
  PartnerLedgerReport,
  PartnerDebtScheduleFilters,
  PartnerDebtScheduleReport,
  ReportExportResult,
  DocumentPdfResult,
  AuthUser,
  InitialAdminPayload,
  User,
  UserCreatePayload,
  UserUpdatePayload,
  ChangePasswordPayload,
  ChangeOwnPasswordPayload,
  ChangeOwnSecurityQuestionPayload,
  OwnSecurityStatus,
  PasswordResetQuestionResult,
  ResetPasswordWithSecurityPayload,
  DemoDataStatus,
  DemoDataResult,
  ManualLedgerEntryPayload,
  ManualLedgerCreateResult,
  ManualLedgerDeleteResult,
  MemberDebtTableReport,
  MemberDuePayload,
  MemberDueUpdatePayload,
  MemberExtraDebtPayload,
  MemberExtraDebtRow,
  MemberExtraDebtUpdatePayload,
  MemberPaymentPayload,
  CashEntry,
  CashEntryFilters,
  CashEntryPayload,
  CashEntryUpdatePayload,
  CashSummary,
  CashClosePeriodResult,
  CashPeriodClosedCheck,
  CashPeriodSummary,
  SimpleSettingsPayload,
  LedgerCanEditResult,
  LedgerListFilters,
  LedgerListItem,
  InterestGroupDetail
} from '../shared/types'

const api = {
  auth: {
    hasUsers: (): Promise<ApiResult<boolean>> => ipcRenderer.invoke('auth:hasUsers'),
    createInitialAdmin: (payload: InitialAdminPayload): Promise<ApiResult<AuthUser>> =>
      ipcRenderer.invoke('auth:createInitialAdmin', payload),
    login: (username: string, password: string): Promise<ApiResult<AuthUser>> =>
      ipcRenderer.invoke('auth:login', username, password),
    logout: (): Promise<ApiResult<void>> => ipcRenderer.invoke('auth:logout'),
    getSession: (): Promise<ApiResult<AuthUser | null>> => ipcRenderer.invoke('auth:getSession'),
    changeOwnPassword: (payload: ChangeOwnPasswordPayload): Promise<ApiResult<void>> =>
      ipcRenderer.invoke('auth:changeOwnPassword', payload),
    changeOwnSecurityQuestion: (
      payload: ChangeOwnSecurityQuestionPayload
    ): Promise<ApiResult<void>> => ipcRenderer.invoke('auth:changeOwnSecurityQuestion', payload),
    getOwnSecurityStatus: (): Promise<ApiResult<OwnSecurityStatus>> =>
      ipcRenderer.invoke('auth:getOwnSecurityStatus'),
    getPasswordResetQuestion: (username: string): Promise<ApiResult<PasswordResetQuestionResult>> =>
      ipcRenderer.invoke('auth:getPasswordResetQuestion', username),
    resetPasswordWithSecurityAnswer: (
      payload: ResetPasswordWithSecurityPayload
    ): Promise<ApiResult<void>> => ipcRenderer.invoke('auth:resetPasswordWithSecurityAnswer', payload)
  },
  users: {
    list: (): Promise<ApiResult<User[]>> => ipcRenderer.invoke('users:list'),
    create: (payload: UserCreatePayload): Promise<ApiResult<User>> =>
      ipcRenderer.invoke('users:create', payload),
    update: (id: number, payload: UserUpdatePayload): Promise<ApiResult<User>> =>
      ipcRenderer.invoke('users:update', id, payload),
    changePassword: (id: number, payload: ChangePasswordPayload): Promise<ApiResult<User>> =>
      ipcRenderer.invoke('users:changePassword', id, payload),
    setActive: (id: number, isActive: number): Promise<ApiResult<User>> =>
      ipcRenderer.invoke('users:setActive', id, isActive)
  },
  demo: {
    getStatus: (): Promise<ApiResult<DemoDataStatus>> => ipcRenderer.invoke('demo:getStatus'),
    create: (): Promise<ApiResult<DemoDataResult>> => ipcRenderer.invoke('demo:create')
  },
  partners: {
    list: (filters?: PartnerListFilters): Promise<ApiResult<Partner[]>> =>
      ipcRenderer.invoke('partners:list', filters ?? {}),
    listWithDebtBalance: (filters?: PartnerListFilters): Promise<ApiResult<Partner[]>> =>
      ipcRenderer.invoke('partners:listWithDebtBalance', filters ?? {}),
    getDeletePreview: (id: number): Promise<ApiResult<PartnerDeletePreview>> =>
      ipcRenderer.invoke('partners:getDeletePreview', id),
    delete: (id: number): Promise<ApiResult<PartnerDeleteResult>> =>
      ipcRenderer.invoke('partners:delete', id),
    get: (id: number): Promise<ApiResult<Partner>> => ipcRenderer.invoke('partners:get', id),
    create: (input: PartnerInput): Promise<ApiResult<Partner>> =>
      ipcRenderer.invoke('partners:create', input),
    update: (id: number, input: PartnerInput): Promise<ApiResult<Partner>> =>
      ipcRenderer.invoke('partners:update', id, input),
    deactivate: (id: number): Promise<ApiResult<Partner>> =>
      ipcRenderer.invoke('partners:deactivate', id),
    nextNo: (): Promise<ApiResult<string>> => ipcRenderer.invoke('partners:nextNo')
  },
  ledger: {
    listByPartner: (partnerId: number): Promise<ApiResult<LedgerEntry[]>> =>
      ipcRenderer.invoke('ledger:listByPartner', partnerId),
    interestByPartner: (partnerId: number): Promise<ApiResult<LedgerEntry[]>> =>
      ipcRenderer.invoke('ledger:interestByPartner', partnerId),
    listAll: (filters?: LedgerListFilters): Promise<ApiResult<LedgerListItem[]>> =>
      ipcRenderer.invoke('ledger:listAll', filters ?? {}),
    getInterestGroupDetail: (
      relatedLedgerEntryId: number
    ): Promise<ApiResult<InterestGroupDetail>> =>
      ipcRenderer.invoke('ledger:getInterestGroupDetail', relatedLedgerEntryId),
    createManual: (payload: ManualLedgerEntryPayload): Promise<ApiResult<ManualLedgerCreateResult>> =>
      ipcRenderer.invoke('ledger:createManual', payload),
    updateManual: (
      entryId: number,
      payload: ManualLedgerEntryPayload
    ): Promise<ApiResult<LedgerEntry>> =>
      ipcRenderer.invoke('ledger:updateManual', entryId, payload),
    deleteManual: (
      entryId: number,
      deletedReason?: string | null
    ): Promise<ApiResult<ManualLedgerDeleteResult>> =>
      ipcRenderer.invoke('ledger:deleteManual', entryId, deletedReason),
    canEditEntry: (entryId: number): Promise<ApiResult<LedgerCanEditResult>> =>
      ipcRenderer.invoke('ledger:canEditEntry', entryId),
    listOpenPrincipalDebts: (
      partnerId: number
    ): Promise<
      ApiResult<
        Array<{
          id: number
          entry_type: string
          period_year: number | null
          period_month: number | null
          description: string | null
          debit: number
        }>
      >
    > => ipcRenderer.invoke('ledger:listOpenPrincipalDebts', partnerId)
  },
  accruals: {
    getSummary: (
      periodYear: number,
      periodMonth: number,
      amount: number
    ): Promise<ApiResult<AccrualSummary>> =>
      ipcRenderer.invoke('accruals:getSummary', periodYear, periodMonth, amount),
    preview: (
      periodYear: number,
      periodMonth: number,
      amount: number
    ): Promise<ApiResult<AccrualPreviewRow[]>> =>
      ipcRenderer.invoke('accruals:preview', periodYear, periodMonth, amount),
    createBulk: (payload: AccrualBulkPayload): Promise<ApiResult<AccrualBulkResult>> =>
      ipcRenderer.invoke('accruals:createBulk', payload),
    list: (filters?: AccrualListFilters): Promise<ApiResult<AccrualListItem[]>> =>
      ipcRenderer.invoke('accruals:list', filters ?? {}),
    countForPeriod: (periodYear: number, periodMonth: number): Promise<ApiResult<number>> =>
      ipcRenderer.invoke('accruals:countForPeriod', periodYear, periodMonth)
  },
  payments: {
    getPartnerBalance: (partnerId: number): Promise<ApiResult<PartnerPaymentBalance>> =>
      ipcRenderer.invoke('payments:getPartnerBalance', partnerId),
    getUnpaidDebits: (partnerId: number): Promise<ApiResult<UnpaidDebitRow[]>> =>
      ipcRenderer.invoke('payments:getUnpaidDebits', partnerId),
    previewAllocation: (
      partnerId: number,
      amount: number
    ): Promise<ApiResult<DebtAllocationPreviewRow[]>> =>
      ipcRenderer.invoke('payments:previewAllocation', partnerId, amount),
    listOpenDebts: (
      filters?: OpenDebtListFilters
    ): Promise<ApiResult<OpenDebtSummaryRow[]>> =>
      ipcRenderer.invoke('payments:listOpenDebts', filters ?? {}),
    create: (payload: PaymentCreatePayload): Promise<ApiResult<PaymentCreateResult>> =>
      ipcRenderer.invoke('payments:create', payload),
    list: (filters?: PaymentListFilters): Promise<ApiResult<PaymentListItem[]>> =>
      ipcRenderer.invoke('payments:list', filters ?? {}),
    getDetail: (paymentId: number): Promise<ApiResult<PaymentDetail>> =>
      ipcRenderer.invoke('payments:getDetail', paymentId),
    listByPartner: (partnerId: number): Promise<ApiResult<PaymentListItem[]>> =>
      ipcRenderer.invoke('payments:listByPartner', partnerId)
  },
  interest: {
    getActivePolicy: (calculationDate: string): Promise<ApiResult<InterestPolicy | null>> =>
      ipcRenderer.invoke('interest:getActivePolicy', calculationDate),
    preview: (
      periodYear: number,
      periodMonth: number,
      calculationDate: string
    ): Promise<ApiResult<InterestPreviewResult>> =>
      ipcRenderer.invoke('interest:preview', periodYear, periodMonth, calculationDate),
    createRun: (payload: InterestRunPayload): Promise<ApiResult<InterestRunResult>> =>
      ipcRenderer.invoke('interest:createRun', payload),
    listRuns: (filters?: InterestRunListFilters): Promise<ApiResult<InterestRun[]>> =>
      ipcRenderer.invoke('interest:listRuns', filters ?? {}),
    getRunDetail: (runId: number): Promise<ApiResult<InterestRunDetail>> =>
      ipcRenderer.invoke('interest:getRunDetail', runId),
    listByPartner: (partnerId: number): Promise<ApiResult<PartnerInterestEntry[]>> =>
      ipcRenderer.invoke('interest:listByPartner', partnerId),
    countForPeriod: (periodYear: number, periodMonth: number): Promise<ApiResult<number>> =>
      ipcRenderer.invoke('interest:countForPeriod', periodYear, periodMonth),
    listPolicies: (): Promise<ApiResult<InterestPolicy[]>> =>
      ipcRenderer.invoke('interest:listPolicies'),
    listPartnerDebts: (partnerId: number): Promise<ApiResult<PartnerAccrualDebtOption[]>> =>
      ipcRenderer.invoke('interest:listPartnerDebts', partnerId),
    previewHistorical: (
      payload: HistoricalInterestPayload
    ): Promise<ApiResult<HistoricalInterestPreviewResult>> =>
      ipcRenderer.invoke('interest:previewHistorical', payload),
    applyHistorical: (
      payload: HistoricalInterestPayload
    ): Promise<ApiResult<HistoricalInterestApplyResult>> =>
      ipcRenderer.invoke('interest:applyHistorical', payload),
    createMissingPolicies: (
      payload: CreateMissingHistoricalPoliciesPayload
    ): Promise<ApiResult<CreateMissingHistoricalPoliciesResult>> =>
      ipcRenderer.invoke('interest:createMissingPolicies', payload),
    previewRange: (payload: RangeInterestPayload): Promise<ApiResult<RangeInterestPreviewResult>> =>
      ipcRenderer.invoke('interest:previewRange', payload),
    applyRange: (payload: RangeInterestPayload): Promise<ApiResult<RangeInterestApplyResult>> =>
      ipcRenderer.invoke('interest:applyRange', payload),
    saveRangePolicy: (
      payload: RangeInterestPayload
    ): Promise<ApiResult<SaveRangeInterestPolicyResult>> =>
      ipcRenderer.invoke('interest:saveRangePolicy', payload),
    auditPartnerLinks: (partnerId: number): Promise<ApiResult<InterestLinkAuditResult>> =>
      ipcRenderer.invoke('interest:auditPartnerLinks', partnerId),
    repairPartnerLinks: (partnerId?: number): Promise<ApiResult<InterestLinkRepairResult>> =>
      ipcRenderer.invoke('interest:repairPartnerLinks', partnerId),
    cleanupPartnerForRetest: (
      payload: PartnerInterestCleanupPayload
    ): Promise<ApiResult<PartnerInterestCleanupResult>> =>
      ipcRenderer.invoke('interest:cleanupPartnerForRetest', payload)
  },
  settings: {
    get: (): Promise<ApiResult<Settings>> => ipcRenderer.invoke('settings:get'),
    getAll: (): Promise<ApiResult<AppSettingsAll>> => ipcRenderer.invoke('settings:getAll'),
    updateGeneral: (payload: GeneralSettingsPayload): Promise<ApiResult<AppSettingsAll>> =>
      ipcRenderer.invoke('settings:updateGeneral', payload),
    updateAccrualSettings: (payload: AccrualSettingsPayload): Promise<ApiResult<AppSettingsAll>> =>
      ipcRenderer.invoke('settings:updateAccrualSettings', payload),
    getDataInfo: (): Promise<ApiResult<DataInfo>> => ipcRenderer.invoke('settings:getDataInfo'),
    getActivePeriod: (): Promise<ApiResult<ActivePeriod>> =>
      ipcRenderer.invoke('settings:getActivePeriod'),
    getSimple: (): Promise<ApiResult<SimpleSettingsPayload>> =>
      ipcRenderer.invoke('settings:getSimple'),
    updateSimple: (payload: SimpleSettingsPayload): Promise<ApiResult<SimpleSettingsPayload>> =>
      ipcRenderer.invoke('settings:updateSimple', payload),
    update: (partial: Partial<Settings>): Promise<ApiResult<Settings>> =>
      ipcRenderer.invoke('settings:update', partial)
  },
  memberDebtTable: {
    get: (partnerId: number): Promise<ApiResult<MemberDebtTableReport>> =>
      ipcRenderer.invoke('memberDebtTable:get', partnerId),
    defaultDueDate: (year: number, month: number): Promise<ApiResult<string>> =>
      ipcRenderer.invoke('memberDebtTable:defaultDueDate', year, month),
    createDue: (payload: MemberDuePayload): Promise<ApiResult<ManualLedgerCreateResult>> =>
      ipcRenderer.invoke('memberDebtTable:createDue', payload),
    updateDue: (
      entryId: number,
      partnerId: number,
      payload: MemberDueUpdatePayload
    ): Promise<ApiResult<void>> =>
      ipcRenderer.invoke('memberDebtTable:updateDue', entryId, partnerId, payload),
    deleteDue: (entryId: number): Promise<ApiResult<ManualLedgerDeleteResult>> =>
      ipcRenderer.invoke('memberDebtTable:deleteDue', entryId),
    createPayment: (payload: MemberPaymentPayload): Promise<ApiResult<PaymentCreateResult>> =>
      ipcRenderer.invoke('memberDebtTable:createPayment', payload),
    updatePayment: (
      paymentId: number,
      partnerId: number,
      payload: { payment_date: string; amount: number }
    ): Promise<ApiResult<void>> =>
      ipcRenderer.invoke('memberDebtTable:updatePayment', paymentId, partnerId, payload),
    deletePayment: (
      paymentId: number,
      partnerId: number
    ): Promise<ApiResult<{ message: string }>> =>
      ipcRenderer.invoke('memberDebtTable:deletePayment', paymentId, partnerId),
    getPrintHtml: (partnerId: number): Promise<ApiResult<{ html: string }>> =>
      ipcRenderer.invoke('memberDebtTable:getPrintHtml', partnerId)
  },
  memberExtraDebts: {
    create: (payload: MemberExtraDebtPayload): Promise<ApiResult<MemberExtraDebtRow>> =>
      ipcRenderer.invoke('memberExtraDebts:create', payload),
    update: (
      id: number,
      partnerId: number,
      payload: MemberExtraDebtUpdatePayload
    ): Promise<ApiResult<MemberExtraDebtRow>> =>
      ipcRenderer.invoke('memberExtraDebts:update', id, partnerId, payload),
    delete: (id: number, partnerId: number): Promise<ApiResult<{ message: string }>> =>
      ipcRenderer.invoke('memberExtraDebts:delete', id, partnerId)
  },
  cash: {
    getSummary: (filters?: CashEntryFilters): Promise<ApiResult<CashSummary>> =>
      ipcRenderer.invoke('cash:getSummary', filters ?? {}),
    list: (filters?: CashEntryFilters): Promise<ApiResult<CashEntry[]>> =>
      ipcRenderer.invoke('cash:list', filters ?? {}),
    getDefaultFilters: (): Promise<ApiResult<CashEntryFilters>> =>
      ipcRenderer.invoke('cash:getDefaultFilters'),
    create: (payload: CashEntryPayload): Promise<ApiResult<CashEntry>> =>
      ipcRenderer.invoke('cash:create', payload),
    update: (id: number, payload: CashEntryUpdatePayload): Promise<ApiResult<CashEntry>> =>
      ipcRenderer.invoke('cash:update', id, payload),
    delete: (id: number): Promise<ApiResult<{ message: string }>> =>
      ipcRenderer.invoke('cash:delete', id),
    getPrintHtml: (filters?: CashEntryFilters): Promise<ApiResult<{ html: string }>> =>
      ipcRenderer.invoke('cash:getPrintHtml', filters ?? {}),
    print: (filters?: CashEntryFilters): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('cash:print', filters ?? {}),
    savePdf: (filters?: CashEntryFilters): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('cash:savePdf', filters ?? {}),
    exportExcel: (filters?: CashEntryFilters): Promise<ApiResult<ReportExportResult>> =>
      ipcRenderer.invoke('cash:exportExcel', filters ?? {}),
    getPeriodSummary: (year: number, month: number): Promise<ApiResult<CashPeriodSummary>> =>
      ipcRenderer.invoke('cash:getPeriodSummary', year, month),
    closePeriod: (
      year: number,
      month: number,
      options?: { update?: boolean }
    ): Promise<ApiResult<CashClosePeriodResult>> =>
      ipcRenderer.invoke('cash:closePeriod', year, month, options),
    checkPeriodClosed: (entryDate: string): Promise<ApiResult<CashPeriodClosedCheck>> =>
      ipcRenderer.invoke('cash:checkPeriodClosed', entryDate)
  },
  interestPolicies: {
    list: (): Promise<ApiResult<InterestPolicy[]>> =>
      ipcRenderer.invoke('interestPolicies:list'),
    create: (payload: InterestPolicyInput): Promise<ApiResult<InterestPolicy>> =>
      ipcRenderer.invoke('interestPolicies:create', payload),
    update: (id: number, payload: InterestPolicyInput): Promise<ApiResult<InterestPolicy>> =>
      ipcRenderer.invoke('interestPolicies:update', id, payload),
    setActive: (id: number, isActive: number): Promise<ApiResult<InterestPolicy>> =>
      ipcRenderer.invoke('interestPolicies:setActive', id, isActive),
    delete: (id: number): Promise<ApiResult<void>> =>
      ipcRenderer.invoke('interestPolicies:delete', id),
    createYearly: (payload: YearlyInterestPolicyInput): Promise<ApiResult<InterestPolicy>> =>
      ipcRenderer.invoke('interestPolicies:createYearly', payload),
    createBulkYears: (payload: BulkYearPoliciesInput): Promise<ApiResult<BulkYearPoliciesResult>> =>
      ipcRenderer.invoke('interestPolicies:createBulkYears', payload),
    createForYears: (payload: CreateYearPoliciesInput): Promise<ApiResult<BulkYearPoliciesResult>> =>
      ipcRenderer.invoke('interestPolicies:createForYears', payload)
  },
  dashboard: {
    stats: (): Promise<ApiResult<DashboardStats>> => ipcRenderer.invoke('dashboard:stats'),
    getSummary: (): Promise<ApiResult<DashboardSummary>> =>
      ipcRenderer.invoke('dashboard:getSummary')
  },
  backup: {
    getInfo: (): Promise<ApiResult<BackupInfo>> => ipcRenderer.invoke('backup:getInfo'),
    createBackup: (targetFolder?: string): Promise<ApiResult<BackupCreateResult>> =>
      ipcRenderer.invoke('backup:createBackup', targetFolder),
    selectBackupFolder: (): Promise<ApiResult<{ folder: string }>> =>
      ipcRenderer.invoke('backup:selectBackupFolder'),
    validateBackupFile: (filePath: string): Promise<ApiResult<BackupValidateResult>> =>
      ipcRenderer.invoke('backup:validateBackupFile', filePath),
    selectBackupFile: (): Promise<ApiResult<BackupValidateResult>> =>
      ipcRenderer.invoke('backup:selectBackupFile'),
    restoreBackup: (filePath: string): Promise<ApiResult<void>> =>
      ipcRenderer.invoke('backup:restoreBackup', filePath),
    listLogs: (): Promise<ApiResult<BackupLog[]>> => ipcRenderer.invoke('backup:listLogs')
  },
  reports: {
    generalBalance: (filters: GeneralBalanceFilters): Promise<ApiResult<GeneralBalanceReport>> =>
      ipcRenderer.invoke('reports:generalBalance', filters),
    debtorPartners: (filters: DebtorPartnersFilters): Promise<ApiResult<DebtorPartnersReport>> =>
      ipcRenderer.invoke('reports:debtorPartners', filters),
    nonPayingPartners: (filters: NonPayingFilters): Promise<ApiResult<NonPayingReport>> =>
      ipcRenderer.invoke('reports:nonPayingPartners', filters),
    accrualReport: (filters: AccrualReportFilters): Promise<ApiResult<AccrualReportResult>> =>
      ipcRenderer.invoke('reports:accrualReport', filters),
    paymentReport: (filters: PaymentReportFilters): Promise<ApiResult<PaymentReportResult>> =>
      ipcRenderer.invoke('reports:paymentReport', filters),
    interestReport: (filters: InterestReportFilters): Promise<ApiResult<InterestReportResult>> =>
      ipcRenderer.invoke('reports:interestReport', filters),
    partnerLedger: (filters: PartnerLedgerFilters): Promise<ApiResult<PartnerLedgerReport>> =>
      ipcRenderer.invoke('reports:partnerLedger', filters),
    partnerDebtSchedule: (
      filters: PartnerDebtScheduleFilters
    ): Promise<ApiResult<PartnerDebtScheduleReport>> =>
      ipcRenderer.invoke('reports:partnerDebtSchedule', filters),
    exportPartnerDebtScheduleExcel: (
      filters: PartnerDebtScheduleFilters
    ): Promise<ApiResult<ReportExportResult>> =>
      ipcRenderer.invoke('reports:exportPartnerDebtScheduleExcel', filters),
    exportMemberDebtTableExcel: (partnerId: number): Promise<ApiResult<ReportExportResult>> =>
      ipcRenderer.invoke('reports:exportMemberDebtTableExcel', partnerId),
    exportExcel: (
      reportType: ReportType,
      filters: ReportFilters
    ): Promise<ApiResult<ReportExportResult>> =>
      ipcRenderer.invoke('reports:exportExcel', reportType, filters)
  },
  documents: {
    createPaymentReceipt: (paymentId: number): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:createPaymentReceipt', paymentId),
    printPaymentReceipt: (paymentId: number): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:printPaymentReceipt', paymentId),
    savePaymentReceipt: (paymentId: number): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:savePaymentReceipt', paymentId),
    createPartnerLedgerPdf: (
      filters: PartnerLedgerFilters
    ): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:createPartnerLedgerPdf', filters),
    savePartnerLedgerPdf: (
      filters: PartnerLedgerFilters
    ): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:savePartnerLedgerPdf', filters),
    savePartnerDebtSchedulePdf: (
      filters: PartnerDebtScheduleFilters
    ): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:savePartnerDebtSchedulePdf', filters),
    printPartnerDebtSchedule: (
      filters: PartnerDebtScheduleFilters
    ): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:printPartnerDebtSchedule', filters),
    createMemberDebtTablePdf: (partnerId: number): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:createMemberDebtTablePdf', partnerId),
    saveMemberDebtTablePdf: (partnerId: number): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:saveMemberDebtTablePdf', partnerId),
    printMemberDebtTable: (partnerId: number): Promise<ApiResult<DocumentPdfResult>> =>
      ipcRenderer.invoke('documents:printMemberDebtTable', partnerId)
  }
}

contextBridge.exposeInMainWorld('api', api)

export type AppApi = typeof api

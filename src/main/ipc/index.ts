import { BrowserWindow, type IpcMain } from 'electron'
import type {
  ApiResult,
  AccrualBulkPayload,
  AccrualBulkResult,
  AccrualListFilters,
  AccrualListItem,
  AccrualPreviewRow,
  AccrualSummary,
  InterestRunDetail,
  InterestRunListFilters,
  InterestRunPayload,
  InterestRunResult,
  InterestPreviewResult,
  InterestPolicy,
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
  PaymentCreatePayload,
  PaymentCreateResult,
  PaymentDetail,
  PaymentListFilters,
  PaymentListItem,
  PartnerPaymentBalance,
  AllocationPreviewRow,
  DebtAllocationPreviewRow,
  OpenDebtListFilters,
  OpenDebtSummaryRow,
  UnpaidDebitRow,
  DashboardStats,
  DashboardSummary,
  LedgerEntry,
  InterestGroupDetail,
  Partner,
  PartnerInput,
  PartnerListFilters,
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
  BackupInfo,
  BackupLog,
  BackupCreateResult,
  BackupValidateResult,
  GeneralBalanceFilters,
  DebtorPartnersFilters,
  NonPayingFilters,
  AccrualReportFilters,
  PaymentReportFilters,
  InterestReportFilters,
  PartnerLedgerFilters,
  PartnerDebtScheduleFilters,
  ReportType,
  ReportFilters,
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
  LedgerListItem
} from '../../shared/types'
import * as authRepo from '../database/repositories/auth'
import * as usersRepo from '../database/repositories/users'
import * as demoRepo from '../database/repositories/demo'
import * as backupRepo from '../database/repositories/backup'
import * as reportsRepo from '../database/repositories/reports'
import { exportReportExcel } from '../services/reportExport'
import { exportPartnerDebtScheduleExcel } from '../services/partnerDebtScheduleExport'
import { partnerDebtSchedule } from '../database/repositories/partnerDebtSchedule'
import * as documentsService from '../services/documents'
import * as interestRepo from '../database/repositories/interest'
import * as paymentsRepo from '../database/repositories/payments'
import * as accrualsRepo from '../database/repositories/accruals'
import * as partnersRepo from '../database/repositories/partners'
import * as ledgerRepo from '../database/repositories/ledger'
import * as settingsRepo from '../database/repositories/settings'
import * as memberDebtTableRepo from '../database/repositories/memberDebtTable'
import * as memberExtraDebtsRepo from '../database/repositories/memberExtraDebts'
import * as cashEntriesRepo from '../database/repositories/cashEntries'
import * as cashPeriodsRepo from '../database/repositories/cashPeriods'
import { getDashboardSummary } from '../database/repositories/dashboard'
import { exportMemberDebtTableExcel } from '../services/memberDebtTableExport'
import {
  getCashExportData,
  exportCashExcel,
  getCashPrintHtml,
  printCashExport,
  saveCashPdfExport
} from '../services/cashExportService'
import { getMemberDebtTablePrintHtml } from '../services/memberDebtTableExportService'

function wrap<T>(fn: () => T): ApiResult<T> {
  try {
    return { success: true, data: fn() }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
    return { success: false, error: message }
  }
}

export function registerIpcHandlers(ipcMain: IpcMain): void {
  ipcMain.handle('auth:hasUsers', () => wrap(() => authRepo.hasUsers()))

  ipcMain.handle('auth:createInitialAdmin', (_event, payload: InitialAdminPayload) =>
    wrap((): AuthUser => authRepo.createInitialAdmin(payload))
  )

  ipcMain.handle('auth:login', (_event, username: string, password: string) =>
    wrap((): AuthUser => authRepo.login(username, password))
  )

  ipcMain.handle('auth:logout', () => wrap(() => authRepo.logout()))

  ipcMain.handle('auth:getSession', () => wrap((): AuthUser | null => authRepo.getSession()))

  ipcMain.handle('auth:changeOwnPassword', (_event, payload: ChangeOwnPasswordPayload) =>
    wrap(() => authRepo.changeOwnPassword(payload))
  )

  ipcMain.handle('auth:changeOwnSecurityQuestion', (_event, payload: ChangeOwnSecurityQuestionPayload) =>
    wrap(() => authRepo.changeOwnSecurityQuestion(payload))
  )

  ipcMain.handle('auth:getOwnSecurityStatus', () =>
    wrap((): OwnSecurityStatus => authRepo.getOwnSecurityStatus())
  )

  ipcMain.handle('auth:getPasswordResetQuestion', (_event, username: string) =>
    wrap((): PasswordResetQuestionResult => authRepo.getPasswordResetQuestion(username))
  )

  ipcMain.handle('auth:resetPasswordWithSecurityAnswer', (_event, payload: ResetPasswordWithSecurityPayload) =>
    wrap(() => authRepo.resetPasswordWithSecurityAnswer(payload))
  )

  ipcMain.handle('users:list', () => wrap((): User[] => usersRepo.listUsers()))

  ipcMain.handle('users:create', (_event, payload: UserCreatePayload) =>
    wrap((): User => usersRepo.createUser(payload))
  )

  ipcMain.handle('users:update', (_event, id: number, payload: UserUpdatePayload) =>
    wrap((): User => usersRepo.updateUser(id, payload))
  )

  ipcMain.handle('users:changePassword', (_event, id: number, payload: ChangePasswordPayload) =>
    wrap((): User => usersRepo.changePassword(id, payload))
  )

  ipcMain.handle('users:setActive', (_event, id: number, isActive: number) =>
    wrap((): User => usersRepo.setUserActive(id, isActive))
  )

  ipcMain.handle('demo:getStatus', () => wrap((): DemoDataStatus => demoRepo.getDemoStatus()))

  ipcMain.handle('demo:create', () => wrap((): DemoDataResult => demoRepo.createDemoData()))

  ipcMain.handle('partners:list', (_event, filters: PartnerListFilters) =>
    wrap(() => partnersRepo.listPartners(filters))
  )

  ipcMain.handle('partners:listWithDebtBalance', (_event, filters: PartnerListFilters) =>
    wrap(() => partnersRepo.listPartnersWithDebtBalance(filters))
  )

  ipcMain.handle('partners:getDeletePreview', (_event, id: number) =>
    wrap(() => partnersRepo.getPartnerDeletePreview(id))
  )

  ipcMain.handle('partners:delete', (_event, id: number) =>
    wrap(() => partnersRepo.deletePartner(id))
  )

  ipcMain.handle('partners:get', (_event, id: number) =>
    wrap(() => {
      const partner = partnersRepo.getPartnerById(id)
      if (!partner) throw new Error('Ortak bulunamadı')
      return partner
    })
  )

  ipcMain.handle('partners:create', (_event, input: PartnerInput) =>
    wrap(() => {
      if (partnersRepo.partnerNoExists(input.partner_no)) {
        throw new Error('Bu ortak numarası zaten kullanılıyor')
      }
      return partnersRepo.createPartner(input)
    })
  )

  ipcMain.handle('partners:update', (_event, id: number, input: PartnerInput) =>
    wrap(() => {
      if (partnersRepo.partnerNoExists(input.partner_no, id)) {
        throw new Error('Bu ortak numarası zaten kullanılıyor')
      }
      return partnersRepo.updatePartner(id, input)
    })
  )

  ipcMain.handle('partners:deactivate', (_event, id: number) =>
    wrap(() => partnersRepo.deactivatePartner(id))
  )

  ipcMain.handle('partners:nextNo', () => wrap(() => partnersRepo.getNextPartnerNo()))

  ipcMain.handle('ledger:listByPartner', (_event, partnerId: number) =>
    wrap(() => ledgerRepo.getLedgerEntriesByPartner(partnerId))
  )

  ipcMain.handle('ledger:interestByPartner', (_event, partnerId: number) =>
    wrap(() => ledgerRepo.getInterestEntriesByPartner(partnerId))
  )

  ipcMain.handle('ledger:listAll', (_event, filters: LedgerListFilters) =>
    wrap((): LedgerListItem[] => ledgerRepo.listAllLedgerEntries(filters))
  )

  ipcMain.handle('ledger:getInterestGroupDetail', (_event, relatedLedgerEntryId: number) =>
    wrap((): InterestGroupDetail => ledgerRepo.getInterestGroupDetail(relatedLedgerEntryId))
  )

  ipcMain.handle('ledger:createManual', (_event, payload: ManualLedgerEntryPayload) =>
    wrap((): ManualLedgerCreateResult => ledgerRepo.createManualEntry(payload))
  )

  ipcMain.handle('ledger:updateManual', (_event, entryId: number, payload: ManualLedgerEntryPayload) =>
    wrap((): LedgerEntry => ledgerRepo.updateManualEntry(entryId, payload))
  )

  ipcMain.handle('ledger:deleteManual', (_event, entryId: number, deletedReason?: string | null) =>
    wrap((): ManualLedgerDeleteResult => ledgerRepo.deleteManualEntry(entryId, deletedReason))
  )

  ipcMain.handle('ledger:canEditEntry', (_event, entryId: number) =>
    wrap(() => ledgerRepo.canEditEntry(entryId))
  )

  ipcMain.handle('settings:get', () => wrap(() => settingsRepo.getSettings()))

  ipcMain.handle('settings:getAll', () => wrap((): AppSettingsAll => settingsRepo.getAllSettings()))

  ipcMain.handle('settings:updateGeneral', (_event, payload: GeneralSettingsPayload) =>
    wrap((): AppSettingsAll => settingsRepo.updateGeneral(payload))
  )

  ipcMain.handle('settings:updateAccrualSettings', (_event, payload: AccrualSettingsPayload) =>
    wrap((): AppSettingsAll => settingsRepo.updateAccrualSettings(payload))
  )

  ipcMain.handle('settings:getDataInfo', () =>
    wrap((): DataInfo => settingsRepo.getDataInfo())
  )

  ipcMain.handle('settings:update', (_event, partial: Partial<Settings>) =>
    wrap(() => settingsRepo.updateSettings(partial))
  )

  ipcMain.handle('settings:getActivePeriod', () =>
    wrap(() => settingsRepo.getActivePeriod())
  )

  ipcMain.handle('settings:getSimple', () =>
    wrap((): SimpleSettingsPayload => settingsRepo.getSimpleSettings())
  )

  ipcMain.handle('settings:updateSimple', (_event, payload: SimpleSettingsPayload) =>
    wrap((): SimpleSettingsPayload => settingsRepo.updateSimpleSettings(payload))
  )

  ipcMain.handle('memberDebtTable:get', (_event, partnerId: number) =>
    wrap((): MemberDebtTableReport => memberDebtTableRepo.getMemberDebtTable(partnerId))
  )

  ipcMain.handle('memberDebtTable:defaultDueDate', (_event, year: number, month: number) =>
    wrap((): string => memberDebtTableRepo.defaultDueDateForPeriod(year, month))
  )

  ipcMain.handle('memberDebtTable:createDue', (_event, payload: MemberDuePayload) =>
    wrap((): ManualLedgerCreateResult => memberDebtTableRepo.createMemberDue(payload))
  )

  ipcMain.handle(
    'memberDebtTable:updateDue',
    (_event, entryId: number, partnerId: number, payload: MemberDueUpdatePayload) =>
      wrap((): void => memberDebtTableRepo.updateMemberDue(entryId, partnerId, payload))
  )

  ipcMain.handle('memberDebtTable:deleteDue', (_event, entryId: number) =>
    wrap((): ManualLedgerDeleteResult => memberDebtTableRepo.deleteMemberDue(entryId))
  )

  ipcMain.handle(
    'memberDebtTable:createPayment',
    (_event, payload: MemberPaymentPayload) =>
      wrap((): PaymentCreateResult => memberDebtTableRepo.createMemberPayment(payload))
  )

  ipcMain.handle(
    'memberDebtTable:updatePayment',
    (
      _event,
      paymentId: number,
      partnerId: number,
      payload: { payment_date: string; amount: number }
    ) => wrap((): void => memberDebtTableRepo.updateMemberPayment(paymentId, partnerId, payload))
  )

  ipcMain.handle('memberDebtTable:deletePayment', (_event, paymentId: number, partnerId: number) =>
    wrap((): { message: string } => memberDebtTableRepo.deleteMemberPayment(paymentId, partnerId))
  )

  ipcMain.handle('memberDebtTable:getPrintHtml', (_event, partnerId: number) =>
    wrap((): { html: string } => ({ html: getMemberDebtTablePrintHtml(partnerId) }))
  )

  ipcMain.handle('memberExtraDebts:create', (_event, payload: MemberExtraDebtPayload) =>
    wrap((): MemberExtraDebtRow => memberExtraDebtsRepo.createMemberExtraDebt(payload))
  )

  ipcMain.handle(
    'memberExtraDebts:update',
    (_event, id: number, partnerId: number, payload: MemberExtraDebtUpdatePayload) =>
      wrap((): MemberExtraDebtRow => memberExtraDebtsRepo.updateMemberExtraDebt(id, partnerId, payload))
  )

  ipcMain.handle('memberExtraDebts:delete', (_event, id: number, partnerId: number) =>
    wrap((): { message: string } => memberExtraDebtsRepo.deleteMemberExtraDebt(id, partnerId))
  )

  ipcMain.handle('cash:getSummary', (_event, filters: CashEntryFilters) =>
    wrap((): CashSummary => cashEntriesRepo.getCashSummary(filters))
  )

  ipcMain.handle('cash:list', (_event, filters: CashEntryFilters) =>
    wrap((): CashEntry[] => cashEntriesRepo.listCashEntries(filters))
  )

  ipcMain.handle('cash:getDefaultFilters', () =>
    wrap((): CashEntryFilters => cashEntriesRepo.getDefaultCashFilters())
  )

  ipcMain.handle('cash:create', (_event, payload: CashEntryPayload) =>
    wrap((): CashEntry => cashEntriesRepo.createCashEntry(payload))
  )

  ipcMain.handle('cash:update', (_event, id: number, payload: CashEntryUpdatePayload) =>
    wrap((): CashEntry => cashEntriesRepo.updateCashEntry(id, payload))
  )

  ipcMain.handle('cash:delete', (_event, id: number) =>
    wrap((): { message: string } => cashEntriesRepo.deleteCashEntry(id))
  )

  ipcMain.handle('cash:getPrintHtml', (_event, filters: CashEntryFilters) =>
    wrap((): { html: string } => ({ html: getCashPrintHtml(filters) }))
  )

  ipcMain.handle('cash:print', (_event, filters: CashEntryFilters) =>
    wrap((): DocumentPdfResult => printCashExport(filters))
  )

  ipcMain.handle('cash:savePdf', (_event, filters: CashEntryFilters) =>
    wrap((): DocumentPdfResult => saveCashPdfExport(filters))
  )

  ipcMain.handle('cash:exportExcel', (_event, filters: CashEntryFilters) =>
    wrap((): ReportExportResult => exportCashExcel(filters))
  )

  ipcMain.handle('cash:getPeriodSummary', (_event, year: number, month: number) =>
    wrap((): CashPeriodSummary => cashPeriodsRepo.getCashPeriodSummary(year, month))
  )

  ipcMain.handle(
    'cash:closePeriod',
    (_event, year: number, month: number, options?: { update?: boolean }) =>
      wrap((): CashClosePeriodResult => cashPeriodsRepo.closeCashPeriod(year, month, options))
  )

  ipcMain.handle('cash:checkPeriodClosed', (_event, entryDate: string) =>
    wrap((): CashPeriodClosedCheck => cashPeriodsRepo.checkPeriodClosedForDate(entryDate))
  )

  ipcMain.handle('dashboard:stats', () =>
    wrap((): DashboardStats => settingsRepo.getDashboardStats())
  )

  ipcMain.handle('dashboard:getSummary', () =>
    wrap((): DashboardSummary => getDashboardSummary())
  )

  ipcMain.handle(
    'accruals:getSummary',
    (_event, periodYear: number, periodMonth: number, amount: number) =>
      wrap(() => accrualsRepo.getSummary(periodYear, periodMonth, amount))
  )

  ipcMain.handle(
    'accruals:preview',
    (_event, periodYear: number, periodMonth: number, amount: number) =>
      wrap((): AccrualPreviewRow[] => accrualsRepo.preview(periodYear, periodMonth, amount))
  )

  ipcMain.handle('accruals:createBulk', (_event, payload: AccrualBulkPayload) =>
    wrap((): AccrualBulkResult => accrualsRepo.createBulk(payload))
  )

  ipcMain.handle('accruals:list', (_event, filters: AccrualListFilters) =>
    wrap((): AccrualListItem[] => accrualsRepo.listAccruals(filters))
  )

  ipcMain.handle(
    'accruals:countForPeriod',
    (_event, periodYear: number, periodMonth: number) =>
      wrap(() => accrualsRepo.countAccrualsForPeriod(periodYear, periodMonth))
  )

  ipcMain.handle('payments:getPartnerBalance', (_event, partnerId: number) =>
    wrap((): PartnerPaymentBalance => paymentsRepo.getPartnerBalance(partnerId))
  )

  ipcMain.handle('payments:getUnpaidDebits', (_event, partnerId: number) =>
    wrap((): UnpaidDebitRow[] => paymentsRepo.getUnpaidDebits(partnerId))
  )

  ipcMain.handle('payments:previewAllocation', (_event, partnerId: number, amount: number) =>
    wrap((): DebtAllocationPreviewRow[] => paymentsRepo.previewAllocation(partnerId, amount))
  )

  ipcMain.handle('payments:listOpenDebts', (_event, filters: OpenDebtListFilters) =>
    wrap((): OpenDebtSummaryRow[] => paymentsRepo.listOpenDebts(filters))
  )

  ipcMain.handle('ledger:listOpenPrincipalDebts', (_event, partnerId: number) =>
    wrap(() => ledgerRepo.listOpenPrincipalDebts(partnerId))
  )

  ipcMain.handle('payments:create', (_event, payload: PaymentCreatePayload) =>
    wrap((): PaymentCreateResult => paymentsRepo.createPayment(payload))
  )

  ipcMain.handle('payments:list', (_event, filters: PaymentListFilters) =>
    wrap((): PaymentListItem[] => paymentsRepo.listPayments(filters))
  )

  ipcMain.handle('payments:getDetail', (_event, paymentId: number) =>
    wrap((): PaymentDetail => paymentsRepo.getPaymentDetail(paymentId))
  )

  ipcMain.handle('payments:listByPartner', (_event, partnerId: number) =>
    wrap((): PaymentListItem[] => paymentsRepo.listPaymentsByPartner(partnerId))
  )

  ipcMain.handle('interest:getActivePolicy', (_event, calculationDate: string) =>
    wrap((): InterestPolicy | null => interestRepo.getActivePolicy(calculationDate))
  )

  ipcMain.handle(
    'interest:preview',
    (_event, periodYear: number, periodMonth: number, calculationDate: string) =>
      wrap((): InterestPreviewResult =>
        interestRepo.preview(periodYear, periodMonth, calculationDate)
      )
  )

  ipcMain.handle('interest:createRun', (_event, payload: InterestRunPayload) =>
    wrap((): InterestRunResult => interestRepo.createRun(payload))
  )

  ipcMain.handle('interest:listRuns', (_event, filters: InterestRunListFilters) =>
    wrap(() => interestRepo.listRuns(filters))
  )

  ipcMain.handle('interest:getRunDetail', (_event, runId: number) =>
    wrap((): InterestRunDetail => interestRepo.getRunDetail(runId))
  )

  ipcMain.handle('interest:listByPartner', (_event, partnerId: number) =>
    wrap((): PartnerInterestEntry[] => interestRepo.listByPartner(partnerId))
  )

  ipcMain.handle(
    'interest:countForPeriod',
    (_event, periodYear: number, periodMonth: number) =>
      wrap(() => interestRepo.countInterestForPeriod(periodYear, periodMonth))
  )

  ipcMain.handle('interest:listPolicies', () => wrap(() => interestRepo.listPolicies()))

  ipcMain.handle('interest:listPartnerDebts', (_event, partnerId: number) =>
    wrap((): PartnerAccrualDebtOption[] => interestRepo.listPartnerAccrualDebts(partnerId))
  )

  ipcMain.handle('interest:previewHistorical', (_event, payload: HistoricalInterestPayload) =>
    wrap((): HistoricalInterestPreviewResult => interestRepo.previewHistoricalInterest(payload))
  )

  ipcMain.handle('interest:applyHistorical', (_event, payload: HistoricalInterestPayload) =>
    wrap((): HistoricalInterestApplyResult => interestRepo.applyHistoricalInterest(payload))
  )

  ipcMain.handle(
    'interest:createMissingPolicies',
    (_event, payload: CreateMissingHistoricalPoliciesPayload) =>
      wrap((): CreateMissingHistoricalPoliciesResult =>
        interestRepo.createMissingPoliciesForHistoricalPreview(payload)
      )
  )

  ipcMain.handle('interest:previewRange', (_event, payload: RangeInterestPayload) =>
    wrap((): RangeInterestPreviewResult => interestRepo.previewRangeInterest(payload))
  )

  ipcMain.handle('interest:applyRange', (_event, payload: RangeInterestPayload) =>
    wrap((): RangeInterestApplyResult => interestRepo.applyRangeInterest(payload))
  )

  ipcMain.handle('interest:saveRangePolicy', (_event, payload: RangeInterestPayload) =>
    wrap((): SaveRangeInterestPolicyResult => interestRepo.saveRangeInterestPolicy(payload))
  )

  ipcMain.handle('interest:auditPartnerLinks', (_event, partnerId: number) =>
    wrap((): InterestLinkAuditResult => interestRepo.auditPartnerInterestLinks(partnerId))
  )

  ipcMain.handle('interest:repairPartnerLinks', (_event, partnerId?: number) =>
    wrap((): InterestLinkRepairResult => interestRepo.repairPartnerInterestLinks(partnerId))
  )

  ipcMain.handle('interest:cleanupPartnerForRetest', (_event, payload: PartnerInterestCleanupPayload) =>
    wrap((): PartnerInterestCleanupResult => interestRepo.cleanupPartnerInterestForRetest(payload))
  )

  ipcMain.handle('interestPolicies:list', () => wrap(() => interestRepo.listPolicies()))

  ipcMain.handle('interestPolicies:create', (_event, payload: InterestPolicyInput) =>
    wrap(() => interestRepo.createPolicy(payload))
  )

  ipcMain.handle('interestPolicies:update', (_event, id: number, payload: InterestPolicyInput) =>
    wrap(() => interestRepo.updatePolicy(id, payload))
  )

  ipcMain.handle('interestPolicies:setActive', (_event, id: number, isActive: number) =>
    wrap(() => interestRepo.setPolicyActive(id, isActive))
  )

  ipcMain.handle('interestPolicies:delete', (_event, id: number) =>
    wrap(() => {
      interestRepo.deletePolicy(id)
    })
  )

  ipcMain.handle('interestPolicies:createYearly', (_event, payload: YearlyInterestPolicyInput) =>
    wrap(() => interestRepo.createYearlyPolicy(payload))
  )

  ipcMain.handle('interestPolicies:createBulkYears', (_event, payload: BulkYearPoliciesInput) =>
    wrap(() => interestRepo.createBulkYearPolicies(payload))
  )

  ipcMain.handle('interestPolicies:createForYears', (_event, payload: CreateYearPoliciesInput) =>
    wrap(() => interestRepo.createYearPoliciesForYears(payload))
  )

  ipcMain.handle('backup:getInfo', () => wrap((): BackupInfo => backupRepo.getBackupInfo()))

  ipcMain.handle('backup:listLogs', () => wrap((): BackupLog[] => backupRepo.listBackupLogs()))

  ipcMain.handle('backup:validateBackupFile', (_event, filePath: string) =>
    wrap((): BackupValidateResult => backupRepo.validateBackupFile(filePath))
  )

  ipcMain.handle('backup:createBackup', async (event, targetFolder?: string) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const data = await backupRepo.createBackup(win, targetFolder)
      return { success: true, data } satisfies ApiResult<BackupCreateResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('backup:selectBackupFolder', async (event) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const folder = await backupRepo.selectBackupFolder(win)
      return { success: true, data: { folder } } satisfies ApiResult<{ folder: string }>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('backup:selectBackupFile', async (event) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const data = await backupRepo.selectBackupFile(win)
      return { success: true, data } satisfies ApiResult<BackupValidateResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('backup:restoreBackup', async (_event, filePath: string) => {
    try {
      await backupRepo.restoreBackup(filePath)
      return { success: true } satisfies ApiResult<void>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('reports:generalBalance', (_event, filters: GeneralBalanceFilters) =>
    wrap(() => reportsRepo.generalBalance(filters))
  )

  ipcMain.handle('reports:debtorPartners', (_event, filters: DebtorPartnersFilters) =>
    wrap(() => reportsRepo.debtorPartners(filters))
  )

  ipcMain.handle('reports:nonPayingPartners', (_event, filters: NonPayingFilters) =>
    wrap(() => reportsRepo.nonPayingPartners(filters))
  )

  ipcMain.handle('reports:accrualReport', (_event, filters: AccrualReportFilters) =>
    wrap(() => reportsRepo.accrualReport(filters))
  )

  ipcMain.handle('reports:paymentReport', (_event, filters: PaymentReportFilters) =>
    wrap(() => reportsRepo.paymentReport(filters))
  )

  ipcMain.handle('reports:interestReport', (_event, filters: InterestReportFilters) =>
    wrap(() => reportsRepo.interestReport(filters))
  )

  ipcMain.handle('reports:partnerLedger', (_event, filters: PartnerLedgerFilters) =>
    wrap(() => reportsRepo.partnerLedger(filters))
  )

  ipcMain.handle('reports:partnerDebtSchedule', (_event, filters: PartnerDebtScheduleFilters) =>
    wrap(() => partnerDebtSchedule(filters))
  )

  ipcMain.handle(
    'reports:exportPartnerDebtScheduleExcel',
    async (event, filters: PartnerDebtScheduleFilters) => {
      try {
        const win = BrowserWindow.fromWebContents(event.sender)
        const data = await exportPartnerDebtScheduleExcel(win, filters)
        return { success: true, data } satisfies ApiResult<{ file_path: string }>
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
        return { success: false, error: message }
      }
    }
  )

  ipcMain.handle(
    'reports:exportExcel',
    async (event, reportType: ReportType, filters: ReportFilters) => {
      try {
        const win = BrowserWindow.fromWebContents(event.sender)
        const data = await exportReportExcel(win, reportType, filters)
        return { success: true, data } satisfies ApiResult<{ file_path: string }>
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
        return { success: false, error: message }
      }
    }
  )

  ipcMain.handle('documents:createPaymentReceipt', async (_event, paymentId: number) => {
    try {
      const data = await documentsService.createPaymentReceipt(paymentId)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('documents:printPaymentReceipt', async (_event, paymentId: number) => {
    try {
      const data = await documentsService.printPaymentReceipt(paymentId)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('documents:savePaymentReceipt', async (event, paymentId: number) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const data = await documentsService.savePaymentReceipt(win, paymentId)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('documents:createPartnerLedgerPdf', async (_event, filters: PartnerLedgerFilters) => {
    try {
      const data = await documentsService.createPartnerLedgerPdf(filters)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle(
    'documents:savePartnerLedgerPdf',
    async (event, filters: PartnerLedgerFilters) => {
      try {
        const win = BrowserWindow.fromWebContents(event.sender)
        const data = await documentsService.savePartnerLedgerPdf(win, filters)
        return { success: true, data } satisfies ApiResult<DocumentPdfResult>
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
        return { success: false, error: message }
      }
    }
  )

  ipcMain.handle(
    'documents:savePartnerDebtSchedulePdf',
    async (event, filters: PartnerDebtScheduleFilters) => {
      try {
        const win = BrowserWindow.fromWebContents(event.sender)
        const data = await documentsService.savePartnerDebtSchedulePdf(win, filters)
        return { success: true, data } satisfies ApiResult<DocumentPdfResult>
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
        return { success: false, error: message }
      }
    }
  )

  ipcMain.handle(
    'documents:printPartnerDebtSchedule',
    async (_event, filters: PartnerDebtScheduleFilters) => {
      try {
        const data = await documentsService.printPartnerDebtSchedule(filters)
        return { success: true, data } satisfies ApiResult<DocumentPdfResult>
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
        return { success: false, error: message }
      }
    }
  )

  ipcMain.handle('documents:createMemberDebtTablePdf', async (_event, partnerId: number) => {
    try {
      const data = await documentsService.createMemberDebtTablePdf(partnerId)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('documents:saveMemberDebtTablePdf', async (event, partnerId: number) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const data = await documentsService.saveMemberDebtTablePdf(win, partnerId)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      console.error('[memberDebtPdf] PDF oluşturma hatası:', error)
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('documents:printMemberDebtTable', async (_event, partnerId: number) => {
    try {
      const data = await documentsService.printMemberDebtTable(partnerId)
      return { success: true, data } satisfies ApiResult<DocumentPdfResult>
    } catch (error) {
      console.error('[memberDebtPrint] Yazdırma hatası:', error)
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })

  ipcMain.handle('reports:exportMemberDebtTableExcel', async (event, partnerId: number) => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender)
      const data = await exportMemberDebtTableExcel(win, partnerId)
      return { success: true, data }
    } catch (error) {
      console.error('[memberDebtExcel] Excel oluşturma hatası:', error)
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata'
      return { success: false, error: message }
    }
  })
}

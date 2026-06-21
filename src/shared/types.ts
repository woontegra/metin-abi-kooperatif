export type PaymentMethod = 'Nakit' | 'Banka' | 'POS' | 'Diğer'

export type LedgerEntryType =
  | 'Devreden Bakiye'
  | 'Aidat Tahakkuku'
  | 'Geçmiş Aidat Borcu'
  | 'Aidat Borcu'
  | 'Özel Tahakkuk'
  | 'Ek Aidat'
  | 'Ödeme'
  | 'Gecikme Faizi'
  | 'İhtar Ücreti'
  | 'Masraf'
  | 'Düzeltme Borç'
  | 'Düzeltme Alacak'
  | 'Diğer'

/** Faiz hesaplamasında aidat borcu olarak değerlendirilen işlem türleri */
export const INTEREST_ELIGIBLE_ACCRUAL_TYPES: LedgerEntryType[] = [
  'Aidat Tahakkuku',
  'Geçmiş Aidat Borcu',
  'Aidat Borcu'
]

export type ManualLedgerEntryType =
  | 'Devreden Bakiye'
  | 'Geçmiş Aidat Borcu'
  | 'Aidat Borcu'
  | 'Ek Aidat'
  | 'İhtar Ücreti'
  | 'Masraf'
  | 'Düzeltme Borç'
  | 'Düzeltme Alacak'
  | 'Özel Tahakkuk'
  | 'Diğer'

/** Cari Hareket Ekle formunda gösterilen işlem türleri */
export type ManualFormEntryType =
  | 'Devreden Bakiye'
  | 'Geçmiş Aidat Borcu'
  | 'Aidat Borcu'
  | 'Ek Aidat'
  | 'İhtar Ücreti'
  | 'Masraf'
  | 'Ödeme Al'
  | 'Düzeltme'

export type PaymentAllocationType = 'INTEREST' | 'EXPENSE' | 'PRINCIPAL'

export type LedgerDirectionFilter = 'all' | 'debit' | 'credit'

export interface Partner {
  id: number
  partner_no: string
  full_name: string
  tax_id: string | null
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  district: string | null
  join_date: string | null
  is_active: number
  opening_balance: number
  notes: string | null
  created_at: string
  updated_at: string
  is_deleted?: number
  deleted_at?: string | null
  deleted_reason?: string | null
  balance?: number
  debt_balance?: number
}

export interface PartnerInput {
  partner_no: string
  full_name: string
  tax_id?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  city?: string | null
  district?: string | null
  join_date?: string | null
  is_active?: number
  opening_balance?: number
  notes?: string | null
}

export interface PartnerListFilters {
  search?: string
  is_active?: number | null
}

export interface PartnerDeletePreview {
  due_count: number
  payment_count: number
  has_records: boolean
}

export interface PartnerDeleteResult {
  message: string
}

export interface Accrual {
  id: number
  partner_id: number
  period_year: number
  period_month: number
  amount: number
  accrual_date: string
  due_date: string | null
  description: string | null
  created_at: string
}

export interface AccrualSummary {
  active_partner_count: number
  already_accrued_count: number
  to_accrue_count: number
  amount_per_partner: number
  total_amount: number
}

export interface AccrualPreviewRow {
  partner_id: number
  partner_no: string
  full_name: string
  balance: number
  period_status: 'existing' | 'new'
  accrual_amount: number
  action_status: string
}

export interface AccrualBulkPayload {
  period_year: number
  period_month: number
  accrual_date: string
  due_date: string
  amount: number
  description?: string | null
}

export interface AccrualBulkResult {
  created_count: number
  skipped_count: number
  total_amount: number
  skipped_partners: string[]
  message: string
}

export interface AccrualListItem extends Accrual {
  partner_no: string
  full_name: string
  is_active: number
  partner_balance: number
}

export interface AccrualListFilters {
  period_year?: number
  period_month?: number
  search?: string
  status?: 'all' | 'pending' | 'cleared'
}

export interface Payment {
  id: number
  partner_id: number
  payment_date: string
  amount: number
  payment_method: PaymentMethod
  receipt_no: string | null
  description: string | null
  is_cancelled: number
  created_at: string
}

export interface PaymentCreatePayload {
  partner_id: number
  payment_date: string
  amount: number
  payment_method: PaymentMethod
  receipt_no?: string | null
  description?: string | null
}

export interface PaymentCreateResult {
  payment_id: number
  ledger_entry_id: number
  allocated_count: number
  allocated_amount: number
  unallocated_amount: number
  message: string
}

export interface PartnerPaymentBalance {
  total_debt: number
  total_payments: number
  current_balance: number
  overdue_amount: number
  unpaid_accrual_count: number
}

export interface UnpaidDebitRow {
  ledger_entry_id: number
  entry_date: string
  entry_type: LedgerEntryType
  description: string | null
  period_year: number | null
  period_month: number | null
  debit_amount: number
  previously_paid: number
  remaining_debt: number
  due_date: string | null
}

export interface DebtAllocationPreviewRow {
  debt_ledger_entry_id: number
  period_year: number | null
  period_month: number | null
  debt_type: LedgerEntryType
  description: string | null
  interest_allocated: number
  expense_allocated: number
  principal_allocated: number
  remaining_debt: number
  final_status: string
}

export interface AllocationPreviewRow extends UnpaidDebitRow {
  allocation_amount: number
  final_status: string
}

export interface PaymentListItem extends Payment {
  partner_no: string
  full_name: string
}

export interface PaymentListFilters {
  date_from?: string
  date_to?: string
  search?: string
  payment_method?: PaymentMethod | ''
  receipt_no?: string
}

export interface PaymentAllocationDetail {
  id: number
  debit_ledger_entry_id: number
  debt_ledger_entry_id: number | null
  target_ledger_entry_id: number | null
  allocation_type: PaymentAllocationType | null
  allocated_amount: number
  entry_date: string
  entry_type: LedgerEntryType
  description: string | null
  period_year: number | null
  period_month: number | null
  debit_amount: number
  debt_period_year: number | null
  debt_period_month: number | null
  debt_type: LedgerEntryType | null
}

export interface PaymentDetail {
  payment: PaymentListItem
  ledger_entry: LedgerEntry | null
  allocations: PaymentAllocationDetail[]
}

export interface InterestPolicy {
  id: number
  start_date: string
  end_date: string
  is_active: number
  monthly_rate: number
  decision_description: string | null
  decision_date: string
  created_at: string
}

export interface InterestPolicyInput {
  start_date: string
  end_date: string
  is_active: number
  monthly_rate: number
  decision_description?: string | null
  decision_date: string
}

export interface YearlyInterestPolicyInput {
  year: number
  monthly_rate: number
  is_active: number
  decision_date: string
  decision_description?: string | null
}

export interface BulkYearPoliciesInput {
  start_year: number
  end_year: number
  monthly_rate?: number
  is_active?: number
}

export interface CreateYearPoliciesInput {
  years: number[]
  monthly_rate?: number
  is_active?: number
  description_prefix?: string | null
}

export interface BulkYearPoliciesResult {
  created_count: number
  skipped_years: number[]
  message: string
}

export type InterestPreviewStatus =
  | 'Faiz hesaplanacak'
  | 'Faiz uygulanacak'
  | 'Tamamen ödenmiş'
  | 'Son ödeme tarihi geçmemiş'
  | 'Son ödeme tarihi tanımlı değil'
  | 'Daha önce işlenmiş'
  | 'Bu ay için faiz kararı tanımlı değil'
  | 'Bu aralıkta faiz yok'
  | 'Vadesi geçmemiş'

export type RangeInterestStatus =
  | 'Faiz uygulanacak'
  | 'Tamamen ödenmiş'
  | 'Bu aralıkta faiz yok'
  | 'Daha önce işlenmiş'
  | 'Vadesi geçmemiş'
  | 'Son ödeme tarihi tanımlı değil'

export interface InterestPreviewRow {
  partner_id: number
  partner_no: string
  full_name: string
  accrual_period_year: number | null
  accrual_period_month: number | null
  due_date: string | null
  principal_amount: number
  paid_amount: number
  remaining_principal: number
  interest_rate: number
  calculated_interest: number
  related_ledger_entry_id: number
  status: InterestPreviewStatus
}

export interface InterestPreviewSummary {
  policy: InterestPolicy | null
  partner_count: number
  accrual_count: number
  total_remaining_principal: number
  monthly_rate: number
  total_interest: number
  already_interest_count: number
  applicable_count: number
  skipped_count: number
}

export interface InterestPreviewResult {
  summary: InterestPreviewSummary
  rows: InterestPreviewRow[]
}

export interface InterestRunPayload {
  period_year: number
  period_month: number
  calculation_date: string
  description?: string | null
}

export interface RangeInterestPayload {
  start_date: string
  end_date: string
  monthly_rate: number
  description?: string | null
}

export interface RangeInterestMonthDetail {
  interest_period_year: number
  interest_period_month: number
  remaining_principal: number
  calculated_interest: number
}

export interface RangeInterestPreviewRow {
  partner_id: number
  partner_no: string
  full_name: string
  accrual_period_year: number | null
  accrual_period_month: number | null
  due_date: string | null
  principal_amount: number
  paid_amount: number
  remaining_principal: number
  interest_month_count: number
  interest_rate: number
  calculated_interest: number
  related_ledger_entry_id: number
  status: RangeInterestStatus
}

export interface RangeInterestPreviewSummary {
  partner_count: number
  debt_count: number
  total_principal: number
  total_interest: number
  grand_total: number
  skipped_count: number
  monthly_rate: number
  start_date: string
  end_date: string
}

export interface RangeInterestPreviewResult {
  summary: RangeInterestPreviewSummary
  rows: RangeInterestPreviewRow[]
}

export interface RangeInterestApplyResult {
  run_id: number
  policy_id: number
  processed_debt_count: number
  processed_month_count: number
  processed_partner_count: number
  total_principal: number
  total_interest: number
  skipped_count: number
  message: string
}

export interface SaveRangeInterestPolicyResult {
  policy: InterestPolicy
  message: string
}

export interface InterestRunResult {
  run_id: number
  processed_partner_count: number
  processed_accrual_count: number
  total_principal: number
  total_interest: number
  skipped_count: number
  message: string
}

export interface InterestRun {
  id: number
  period_year: number
  period_month: number
  calculation_date: string
  policy_id: number
  interest_rate: number
  total_principal: number
  total_interest: number
  affected_partner_count: number
  affected_debt_count: number
  range_start_date: string | null
  range_end_date: string | null
  description: string | null
  created_at: string
}

export interface InterestRunListFilters {
  period_year?: number
  period_month?: number
}

export interface InterestRunDetailItem {
  ledger_entry_id: number
  partner_id: number
  partner_no: string
  full_name: string
  accrual_period_year: number | null
  accrual_period_month: number | null
  related_ledger_entry_id: number
  principal_amount: number
  remaining_principal: number
  interest_rate: number
  interest_amount: number
  description: string | null
}

export interface InterestRunDetail {
  run: InterestRun
  policy: InterestPolicy | null
  items: InterestRunDetailItem[]
}

export interface PartnerAccrualDebtOption {
  ledger_entry_id: number
  entry_type: LedgerEntryType
  accrual_period_year: number | null
  accrual_period_month: number | null
  due_date: string | null
  entry_date: string
  principal_amount: number
  paid_amount: number
  remaining_principal: number
  description: string | null
}

export interface HistoricalInterestPayload {
  partner_id: number
  ledger_entry_id: number
  end_date: string
  description?: string | null
}

export interface HistoricalInterestPreviewRow {
  interest_period_year: number
  interest_period_month: number
  principal_amount: number
  paid_until_month: number
  remaining_principal: number
  interest_rate: number
  calculated_interest: number
  status: InterestPreviewStatus
}

export interface HistoricalInterestMissingPolicyRange {
  start_year: number
  start_month: number
  end_year: number
  end_month: number
  label: string
}

export interface CreateMissingHistoricalPoliciesPayload {
  partner_id: number
  ledger_entry_id: number
  end_date: string
  monthly_rate?: number
}

export interface CreateMissingHistoricalPoliciesResult {
  created_count: number
  message: string
}

export interface HistoricalInterestPreviewResult {
  ledger_entry_id: number
  partner_id: number
  partner_no: string
  full_name: string
  accrual_period_year: number | null
  accrual_period_month: number | null
  due_date: string
  end_date: string
  principal_amount: number
  total_debt: number
  policy_warning: string | null
  policy_gap_warning: string | null
  missing_policy_period_label: string | null
  missing_policy_ranges: HistoricalInterestMissingPolicyRange[]
  missing_policy_years: number[]
  help_text: string
  rows: HistoricalInterestPreviewRow[]
  summary: {
    applicable_count: number
    skipped_count: number
    total_months: number
    missing_policy_count: number
    total_interest: number
    avg_remaining_principal: number
  }
}

export interface HistoricalInterestApplyResult {
  run_id: number
  processed_count: number
  total_interest: number
  total_principal: number
  skipped_count: number
  message: string
}

export interface PartnerInterestEntry extends LedgerEntry {
  partner_no?: string
  full_name?: string
  accrual_period_year?: number | null
  accrual_period_month?: number | null
}

export interface InterestLinkAuditItem {
  interest_id: number
  partner_id: number
  partner_no: string
  interest_period_year: number | null
  interest_period_month: number | null
  related_ledger_entry_id: number | null
  linked_parent_period: string | null
  description: string | null
  issue: string
  suggested_parent_id: number | null
  suggested_parent_period: string | null
}

export interface InterestLinkAuditResult {
  partner_id: number | null
  total_interest_count: number
  eligible_debt_count: number
  wrong_link_count: number
  suspicious_cluster: boolean
  cluster_note: string | null
  items: InterestLinkAuditItem[]
  summary: string
}

export interface InterestLinkRepairResult {
  repaired_link_count: number
  repaired_description_count: number
  skipped_count: number
  skipped: Array<{ interest_id: number; reason: string }>
}

export interface PartnerInterestCleanupPayload {
  partner_id: number
  confirm_partner_no: string
  reason: string
  dry_run?: boolean
  reapply?: {
    start_date: string
    end_date: string
    monthly_rate?: number
  }
}

export interface PartnerInterestCleanupResult {
  dry_run: boolean
  deleted_count: number
  blocked_interest_ids: number[]
  audit_before: InterestLinkAuditResult
  audit_after: InterestLinkAuditResult | null
  reapply_message: string | null
  message: string
}

export interface LedgerEntry {
  id: number
  partner_id: number
  entry_date: string
  entry_type: LedgerEntryType
  description: string | null
  debit: number
  credit: number
  period_year: number | null
  period_month: number | null
  due_date: string | null
  interest_rate: number | null
  principal_amount: number | null
  calculation_date: string | null
  source_id: number | null
  source_type: string | null
  related_ledger_entry_id: number | null
  is_deleted?: number
  deleted_at?: string | null
  deleted_reason?: string | null
  is_interest_eligible?: number
  created_at: string
  running_balance?: number
}

export interface LedgerCanEditResult {
  can_edit: boolean
  can_delete: boolean
  is_manual: boolean
  message: string | null
}

export interface ManualLedgerEntryPayload {
  partner_id: number
  entry_date: string
  period_year?: number | null
  period_month?: number | null
  due_date?: string | null
  entry_type: ManualLedgerEntryType
  debit?: number
  credit?: number
  description?: string | null
  related_ledger_entry_id?: number | null
}

export interface ManualLedgerCreateResult {
  entry: LedgerEntry
  message: string
  interest_applied: boolean
}

export interface ManualLedgerDeleteResult {
  deleted_entry_id: number
  deleted_interest_count: number
  message: string
}

export interface OpenDebtSummaryRow {
  debt_ledger_entry_id: number
  partner_id: number
  partner_no: string
  full_name: string
  entry_date: string
  period_year: number | null
  period_month: number | null
  debt_type: LedgerEntryType
  description: string | null
  due_date: string | null
  principal_amount: number
  interest_amount: number
  expense_amount: number
  total_debt: number
  paid_amount: number
  remaining_debt: number
  can_delete: boolean
}

export interface OpenDebtListFilters {
  partner_id?: number
  search?: string
  date_from?: string
  date_to?: string
  entry_type?: LedgerEntryType | ''
  include_closed?: boolean
}

export interface LedgerListFilters {
  search?: string
  date_from?: string
  date_to?: string
  entry_type?: LedgerEntryType | ''
  direction?: LedgerDirectionFilter
  partner_id?: number
}

export interface LedgerListItem {
  id: number
  partner_id: number
  partner_no: string
  full_name: string
  entry_date: string
  entry_type: LedgerEntryType
  period_year: number | null
  period_month: number | null
  description: string | null
  debit: number
  credit: number
  due_date: string | null
  is_interest_eligible: number
  source_type: string | null
  related_ledger_entry_id: number | null
  created_at: string
}

export interface GroupedInterestDisplayRow {
  kind: 'grouped-interest'
  id: string
  partner_id: number
  partner_no: string
  full_name: string
  related_ledger_entry_id: number
  entry_date: string
  period_start_year: number
  period_start_month: number
  period_end_year: number
  period_end_month: number
  description: string
  debit: number
  credit: number
  entry_count: number
  display_type: 'İşlemiş Faiz'
}

export type LedgerDisplayRow =
  | { kind: 'entry'; entry: LedgerListItem | LedgerEntry }
  | GroupedInterestDisplayRow

export interface InterestGroupDetail {
  parent: LedgerEntry | null
  interest_entries: LedgerEntry[]
  partner_id: number
  partner_no: string
  full_name: string
  total_interest: number
}

export interface Settings {
  cooperative_name: string
  cooperative_address: string
  cooperative_phone: string
  cooperative_email: string
  authorized_person: string
  cooperative_city: string
  cooperative_district: string
  cooperative_tax_id: string
  cooperative_description: string
  default_monthly_dues: string
  last_payment_day: string
  default_accrual_description: string
  active_period_month: string
  active_period_year: string
  backup_folder: string
  last_backup_date: string
  last_backup_file: string
  monthly_interest_rate: string
  use_end_of_month_due: string
}

export interface GeneralSettingsPayload {
  cooperative_name: string
  authorized_person?: string
  phone?: string
  email?: string
  address?: string
  city?: string
  district?: string
  tax_id?: string
  description?: string
}

export interface AccrualSettingsPayload {
  default_monthly_dues: string
  last_payment_day: string
  default_accrual_description?: string
  active_period_month: string
  active_period_year: string
}

export interface AppSettingsAll {
  general: {
    cooperative_name: string
    authorized_person: string
    phone: string
    email: string
    address: string
    city: string
    district: string
    tax_id: string
    description: string
  }
  accrual: {
    default_monthly_dues: string
    last_payment_day: string
    default_accrual_description: string
    active_period_month: string
    active_period_year: string
  }
  backup_folder: string
  last_backup_date: string
}

export interface DataInfo {
  database_path: string
  user_data_path: string
  last_backup_date: string
  last_backup_file?: string
}

export interface DemoDataStatus {
  exists: boolean
  partner_count: number
  accrual_count: number
  payment_count: number
  interest_run_count: number
  backup_log_count: number
}

export interface DemoDataResult {
  partner_count: number
  accrual_count: number
  payment_count: number
  interest_run_count: number
  backup_log_count: number
  message: string
}

export interface BackupInfo {
  database_path: string
  database_size: number
  database_size_label: string
  backup_folder: string
  last_backup_date: string
  last_backup_file: string
  user_data_path: string
  partner_count: number
  ledger_entry_count: number
}

export type BackupLogType = 'BACKUP' | 'RESTORE'

export interface BackupLog {
  id: number
  type: BackupLogType
  file_path: string
  file_size: number
  created_at: string
  note: string | null
}

export interface BackupCreateResult {
  file_path: string
  file_size: number
}

export interface BackupValidateResult {
  valid: boolean
  file_path: string
  file_size: number
  error?: string
}

export interface ActivePeriod {
  year: number
  month: number
}

export interface DashboardStats {
  total_partners: number
  active_partners: number
  total_receivable: number
  total_collected_this_month: number
  overdue_count: number
}

export interface DashboardDebtorRow {
  partnerId: number
  partnerNo: string
  name: string
  remainingPrincipal: number
  remainingInterest: number
  totalDebt: number
}

export interface DashboardRecentPaymentRow {
  id: number
  date: string
  partnerNo: string
  partnerName: string
  amount: number
}

export type DashboardPeriodFilter =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_12_months'
  | 'this_year'

export interface DashboardPeriodSummary {
  enteredDue: number
  collectedPayment: number
  payerCount: number
  newlyDebtorMembers: number
  closedDebtAmount: number
  remainingDebtChange: number
}

export interface DashboardMonthlySummaryRow {
  year: number
  month: number
  label: string
  enteredDue: number
  collectedPayment: number
  periodBalance: number
}

export interface DashboardSummary {
  totalMembers: number
  totalPrincipal: number
  totalPaid: number
  totalRemainingDebt: number
  activePeriodLabel: string
  periodSummaries: Record<DashboardPeriodFilter, DashboardPeriodSummary>
  topDebtors: DashboardDebtorRow[]
  recentPayments: DashboardRecentPaymentRow[]
  monthlySummary: DashboardMonthlySummaryRow[]
}

export interface ApiResult<T = void> {
  success: boolean
  data?: T
  error?: string
}

export type ReportType =
  | 'general-balance'
  | 'debtor-partners'
  | 'non-paying'
  | 'accrual'
  | 'payment'
  | 'interest'
  | 'partner-ledger'
  | 'partner-debt-schedule'

export type BalanceStatusFilter = 'all' | 'debtor' | 'creditor' | 'zero'

export interface GeneralBalanceFilters {
  is_active?: number | null
  balance_status?: BalanceStatusFilter
  search?: string
}

export interface GeneralBalanceRow {
  partner_no: string
  full_name: string
  phone: string | null
  total_debit: number
  total_payment: number
  total_interest: number
  balance: number
  status: string
}

export interface GeneralBalanceSummary {
  total_partners: number
  debtor_count: number
  total_debit: number
  total_collected: number
  total_remaining: number
}

export interface GeneralBalanceReport {
  summary: GeneralBalanceSummary
  rows: GeneralBalanceRow[]
}

export interface DebtorPartnersFilters {
  min_balance?: number
  is_active?: number | null
  search?: string
}

export interface DebtorPartnersRow {
  partner_no: string
  full_name: string
  phone: string | null
  email: string | null
  address: string | null
  balance: number
  oldest_debt_period: string | null
  last_payment_date: string | null
}

export interface DebtorPartnersSummary {
  debtor_count: number
  total_debt: number
}

export interface DebtorPartnersReport {
  summary: DebtorPartnersSummary
  rows: DebtorPartnersRow[]
}

export interface NonPayingFilters {
  period_month: number
  period_year: number
  is_active?: number | null
}

export interface NonPayingRow {
  partner_no: string
  full_name: string
  period: string
  accrual_amount: number
  paid_amount: number
  remaining_amount: number
  due_date: string | null
  delay_status: string
}

export interface NonPayingSummary {
  accrued_partner_count: number
  fully_paid_count: number
  unpaid_or_partial_count: number
  total_remaining: number
}

export interface NonPayingReport {
  summary: NonPayingSummary
  rows: NonPayingRow[]
}

export interface AccrualReportFilters {
  period_month?: number
  period_year?: number
  search?: string
}

export interface AccrualReportRow {
  period: string
  accrual_date: string
  due_date: string | null
  partner_no: string
  full_name: string
  amount: number
  description: string | null
}

export interface AccrualReportSummary {
  accrual_count: number
  total_amount: number
}

export interface AccrualReportResult {
  summary: AccrualReportSummary
  rows: AccrualReportRow[]
}

export interface PaymentReportFilters {
  date_from?: string
  date_to?: string
  payment_method?: PaymentMethod | ''
  search?: string
  receipt_no?: string
}

export interface PaymentReportRow {
  payment_date: string
  partner_no: string
  full_name: string
  payment_method: PaymentMethod
  receipt_no: string | null
  description: string | null
  amount: number
}

export interface PaymentReportSummary {
  total_collected: number
  cash_total: number
  bank_total: number
  pos_total: number
  other_total: number
}

export interface PaymentReportResult {
  summary: PaymentReportSummary
  rows: PaymentReportRow[]
}

export interface InterestReportFilters {
  period_month?: number
  period_year?: number
  date_from?: string
  date_to?: string
  search?: string
}

export interface InterestReportRow {
  period: string
  calculation_date: string | null
  partner_no: string
  full_name: string
  principal_amount: number | null
  interest_rate: number | null
  interest_amount: number
  description: string | null
}

export interface InterestReportSummary {
  partner_count: number
  total_principal: number
  total_interest: number
}

export interface InterestReportResult {
  summary: InterestReportSummary
  rows: InterestReportRow[]
}

export interface PartnerLedgerFilters {
  partner_id: number
  date_from?: string
  date_to?: string
  entry_type?: LedgerEntryType | ''
}

export interface PartnerLedgerRow {
  entry_date: string
  entry_type: LedgerEntryType
  period: string
  description: string | null
  debit: number
  credit: number
  running_balance: number
}

export interface PartnerLedgerReport {
  partner_no: string
  partner_name: string
  rows: PartnerLedgerRow[]
}

export interface PartnerDebtScheduleFilters {
  partner_id: number
  start_year: number
  start_month: number
  end_year: number
  end_month: number
  include_calculated_interest_preview: boolean
  only_recorded_interest: boolean
}

export interface PartnerDebtScheduleInterestColumn {
  year: number
  month: number
  key: string
  label: string
}

export interface PartnerDebtScheduleInterestCell {
  amount: number
  is_preview: boolean
}

export interface PartnerDebtScheduleRow {
  ledger_entry_id: number
  entry_type: string
  accrual_year: number | null
  accrual_month: number | null
  year_group: number
  month_label: string
  aidat: number
  interest_cells: Record<string, PartnerDebtScheduleInterestCell>
  payment: number
  remaining: number
  is_paid: boolean
  is_opening_balance: boolean
}

export interface PartnerDebtScheduleYearGroup {
  year: number
  row_start_index: number
  row_count: number
}

export interface PartnerDebtScheduleReport {
  partner_id: number
  partner_no: string
  full_name: string
  filters: PartnerDebtScheduleFilters
  period_label: string
  interest_columns: PartnerDebtScheduleInterestColumn[]
  year_groups: PartnerDebtScheduleYearGroup[]
  rows: PartnerDebtScheduleRow[]
  totals: {
    total_aidat: number
    total_interest: number
    total_payment: number
    total_remaining: number
  }
  generated_at: string
}

export interface PartnerDebtSchedulePdfData {
  cooperative: CooperativeInfo
  partner: {
    partner_no: string
    full_name: string
    phone: string | null
    email: string | null
    address: string | null
  }
  report: PartnerDebtScheduleReport
  issue_date: string
}

export interface ReportExportResult {
  file_path: string
}

export interface CooperativeInfo {
  name: string
  address: string
  phone: string
  email: string
  authorized_person: string
}

export interface PaymentReceiptData {
  cooperative: CooperativeInfo
  payment: PaymentListItem
  partner_phone: string | null
  allocations: PaymentAllocationDetail[]
  issue_date: string
}

export interface PartnerLedgerPdfData {
  cooperative: CooperativeInfo
  partner: {
    partner_no: string
    full_name: string
    phone: string | null
    email: string | null
    address: string | null
  }
  filters: {
    date_from: string
    date_to: string
    entry_type: string
  }
  rows: PartnerLedgerRow[]
  totals: {
    total_debit: number
    total_credit: number
    current_balance: number
  }
  issue_date: string
}

export interface DocumentPdfResult {
  file_path: string
  default_file_name: string
}

export type ReportFilters =
  | GeneralBalanceFilters
  | DebtorPartnersFilters
  | NonPayingFilters
  | AccrualReportFilters
  | PaymentReportFilters
  | InterestReportFilters
  | PartnerLedgerFilters
  | PartnerDebtScheduleFilters

export type UserRole = 'ADMIN' | 'STAFF' | 'VIEWER'

export interface AuthUser {
  id: number
  username: string
  full_name: string
  role: UserRole
  has_security_question: boolean
}

export interface User {
  id: number
  username: string
  full_name: string
  role: UserRole
  is_active: number
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface SecurityQuestionInput {
  security_question: string
  security_question_custom?: string | null
  security_answer: string
}

export interface InitialAdminPayload extends SecurityQuestionInput {
  full_name: string
  username: string
  password: string
  password_confirm: string
}

export interface UserCreatePayload extends SecurityQuestionInput {
  full_name: string
  username: string
  role: UserRole
  password: string
  password_confirm: string
  is_active?: number
}

export interface UserUpdatePayload {
  full_name: string
  username: string
  role: UserRole
  is_active: number
  password?: string
  password_confirm?: string
}

export interface ChangePasswordPayload {
  password: string
  password_confirm: string
}

export interface ChangeOwnPasswordPayload {
  current_password: string
  password: string
  password_confirm: string
}

export interface ChangeOwnSecurityQuestionPayload extends SecurityQuestionInput {
  current_password: string
}

export interface PasswordResetQuestionResult {
  security_question: string
}

export interface ResetPasswordWithSecurityPayload {
  username: string
  security_answer: string
  password: string
  password_confirm: string
}

export interface OwnSecurityStatus {
  has_security_question: boolean
  security_question: string | null
}

/** Üye Borç Tablosu — sade kullanım sürümü */
export interface MemberPaymentHistoryItem {
  payment_id: number
  payment_date: string
  amount: number
}

export interface MemberPaymentUpdatePayload {
  payment_date: string
  amount: number
}

export interface MemberDebtTableRow {
  ledger_entry_id: number
  period_label: string
  period_month: number
  period_year: number
  monthly_due: number
  interest_rate: number
  due_date: string
  /** Ödeme tarihleri (virgülle ayrılmış veya tek tarih) */
  payment_date: string | null
  /** Kullanıcının girdiği gerçek ödeme tutarı (o ay) */
  paid_amount: number
  remaining_due: number
  running_debt: number
  monthly_interest: number
  delay_month_count: number
  delay_interest: number
  can_edit: boolean
  can_delete: boolean
  is_payment_only?: boolean
}

export interface MemberDebtTableTotals {
  total_due: number
  /** Gerçek ödeme toplamı (payments tablosu) */
  total_paid: number
  remaining_principal: number
  total_delay_interest: number
  /** Kalan aidat borcu (ana borç + gecikme faizi) */
  grand_total: number
  /** Kalan ek borç toplamı */
  extra_debts_total: number
  /** Aidat + ek borç genel toplamı */
  general_grand_total: number
}

export interface MemberDebtTableReport {
  partner_id: number
  partner_no: string
  full_name: string
  interest_rate: number
  as_of_date: string
  rows: MemberDebtTableRow[]
  totals: MemberDebtTableTotals
  extra_debts: MemberExtraDebtRow[]
  payment_history: MemberPaymentHistoryItem[]
}

export type MemberExtraDebtType = 'NOTARY_NOTICE' | 'SEREFIYE' | 'OTHER'
export type MemberPaymentScope = 'GENERAL' | 'AIDAT_ONLY' | 'EXTRA_ONLY'

export interface MemberExtraDebtRow {
  id: number
  partner_id: number
  debt_date: string
  debt_type: MemberExtraDebtType
  debt_type_label: string
  description: string | null
  amount: number
  due_date: string | null
  interest_enabled: number
  interest_amount: number
  paid_amount: number
  remaining_amount: number
  can_edit: boolean
  can_delete: boolean
}

export interface MemberExtraDebtPayload {
  partner_id: number
  debt_date: string
  debt_type: MemberExtraDebtType
  amount: number
  due_date?: string | null
  interest_enabled: number
  description?: string | null
}

export interface MemberExtraDebtUpdatePayload {
  debt_date: string
  debt_type: MemberExtraDebtType
  amount: number
  due_date?: string | null
  interest_enabled: number
  description?: string | null
}

export interface MemberPaymentPayload {
  partner_id: number
  payment_date: string
  amount: number
  payment_scope?: MemberPaymentScope
}

export type CashEntryType = 'INCOME' | 'EXPENSE'
export type CashSourceType = 'MANUAL' | 'MEMBER_PAYMENT' | 'SYSTEM' | 'CARRY_FORWARD'

export interface CashEntry {
  id: number
  entry_date: string
  entry_type: CashEntryType
  transaction_type: string
  category: string
  description: string | null
  amount: number
  signed_amount: number
  source_type: CashSourceType
  source_id: number | null
  is_locked: number
  running_balance: number
  source_label: string
  can_edit: boolean
  can_delete: boolean
}

export interface CashEntryPayload {
  entry_date: string
  entry_type: CashEntryType
  category: string
  category_custom?: string | null
  amount: number
  description?: string | null
}

export interface CashEntryUpdatePayload extends CashEntryPayload {}

export interface CashEntryFilters {
  date_from?: string
  date_to?: string
  period_year?: number
  period_month?: number
  entry_type?: CashEntryType | ''
  category?: string
}

export interface CashPeriodSummary {
  period_year: number
  period_month: number
  period_label: string
  opening_balance: number
  period_income: number
  period_expense: number
  period_end_balance: number
  is_closed: boolean
}

export interface CashClosePeriodResult {
  status: 'success' | 'already_closed'
  message: string
  closing_balance: number
  from_period_label: string
  to_period_label: string
  carry_forward_entry_id?: number
}

export interface CashPeriodClosedCheck {
  is_closed: boolean
  period_year: number
  period_month: number
  period_label: string
}

export interface CashSummary {
  total_income: number
  total_expense: number
  balance: number
  month_income: number
  month_expense: number
  month_net: number
  period?: CashPeriodSummary
}

export interface CashExportData {
  cooperative: CooperativeInfo
  summary: CashSummary
  entries: CashEntry[]
  issue_date: string
  filters: CashEntryFilters
}

export interface MemberDuePayload {
  partner_id: number
  period_year: number
  period_month: number
  amount: number
  due_date: string
  description?: string | null
}

export interface MemberDueUpdatePayload {
  period_year: number
  period_month: number
  amount: number
  due_date: string
  description?: string | null
}

export interface SimpleSettingsPayload {
  cooperative_name: string
  monthly_interest_rate: number
  last_payment_day: number
  use_end_of_month_due: boolean
}

export interface MemberDebtTablePdfData {
  cooperative: CooperativeInfo
  partner: {
    partner_no: string
    full_name: string
  }
  report: MemberDebtTableReport
  issue_date: string
}

/** Önizleme, yazdır, PDF ve Excel için ortak borç tablosu verisi */
export interface MemberDebtTableExportData {
  cooperative: CooperativeInfo
  partner: {
    partner_no: string
    full_name: string
  }
  report: MemberDebtTableReport
}


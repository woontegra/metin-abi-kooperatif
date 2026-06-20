/** Aktif (silinmemiş) cari hareket filtresi — tablo alias: le */
export const LEDGER_ACTIVE = 'COALESCE(le.is_deleted, 0) = 0'

/** Alias olmayan sorgular için (tek tablo ledger_entries) */
export const LEDGER_ACTIVE_BARE = 'COALESCE(is_deleted, 0) = 0'

/** Faiz hesabına dahil aidat borçları */
export const INTEREST_ELIGIBLE_DEBT_SQL = `
  le.debit > 0
  AND ${LEDGER_ACTIVE}
  AND (
    le.entry_type = 'Aidat Tahakkuku'
    OR (
      le.entry_type IN ('Geçmiş Aidat Borcu', 'Aidat Borcu')
      AND COALESCE(le.is_interest_eligible, 0) = 1
    )
  )
`

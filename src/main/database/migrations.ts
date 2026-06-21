import type Database from 'better-sqlite3'
import { repairInterestDescriptions } from './interestDescription'

function columnExists(db: Database.Database, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  return cols.some((c) => c.name === column)
}

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_no TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      tax_id TEXT,
      phone TEXT,
      email TEXT,
      address TEXT,
      city TEXT,
      district TEXT,
      join_date TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      opening_balance REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS accruals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      period_year INTEGER NOT NULL,
      period_month INTEGER NOT NULL,
      amount REAL NOT NULL,
      accrual_date TEXT NOT NULL,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT,
      UNIQUE(partner_id, period_year, period_month)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('Nakit', 'Banka', 'POS', 'Diğer')),
      receipt_no TEXT,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS interest_policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      monthly_rate REAL NOT NULL DEFAULT 0,
      decision_description TEXT,
      decision_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN (
        'Devreden Bakiye',
        'Aidat Tahakkuku',
        'Ödeme',
        'Gecikme Faizi',
        'Düzeltme Borç',
        'Düzeltme Alacak'
      )),
      description TEXT,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      period_year INTEGER,
      period_month INTEGER,
      interest_rate REAL,
      principal_amount REAL,
      calculation_date TEXT,
      source_id INTEGER,
      source_type TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_partners_active ON partners(is_active);
    CREATE INDEX IF NOT EXISTS idx_partners_no ON partners(partner_no);
    CREATE INDEX IF NOT EXISTS idx_ledger_partner ON ledger_entries(partner_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_type ON ledger_entries(entry_type);
    CREATE INDEX IF NOT EXISTS idx_ledger_period ON ledger_entries(partner_id, period_year, period_month);
    CREATE INDEX IF NOT EXISTS idx_accruals_partner ON accruals(partner_id);
    CREATE INDEX IF NOT EXISTS idx_accruals_period ON accruals(period_year, period_month);
    CREATE INDEX IF NOT EXISTS idx_payments_partner ON payments(partner_id);
    CREATE INDEX IF NOT EXISTS idx_interest_policies_dates ON interest_policies(start_date, end_date);

    CREATE TABLE IF NOT EXISTS payment_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id INTEGER NOT NULL,
      partner_id INTEGER NOT NULL,
      debit_ledger_entry_id INTEGER NOT NULL,
      allocated_amount REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT,
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT,
      FOREIGN KEY (debit_ledger_entry_id) REFERENCES ledger_entries(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_payment_alloc_payment ON payment_allocations(payment_id);
    CREATE INDEX IF NOT EXISTS idx_payment_alloc_debit ON payment_allocations(debit_ledger_entry_id);
    CREATE INDEX IF NOT EXISTS idx_payment_alloc_partner ON payment_allocations(partner_id);

    CREATE TABLE IF NOT EXISTS interest_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_year INTEGER NOT NULL,
      period_month INTEGER NOT NULL,
      calculation_date TEXT NOT NULL,
      policy_id INTEGER NOT NULL,
      interest_rate REAL NOT NULL,
      total_principal REAL NOT NULL DEFAULT 0,
      total_interest REAL NOT NULL DEFAULT 0,
      affected_partner_count INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (policy_id) REFERENCES interest_policies(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_interest_runs_period ON interest_runs(period_year, period_month);

    CREATE TABLE IF NOT EXISTS backup_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('BACKUP', 'RESTORE')),
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      note TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_backup_logs_created ON backup_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'STAFF')),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active);
  `)

  if (!columnExists(db, 'accruals', 'due_date')) {
    db.exec(`ALTER TABLE accruals ADD COLUMN due_date TEXT`)
  }

  if (!columnExists(db, 'payments', 'is_cancelled')) {
    db.exec(`ALTER TABLE payments ADD COLUMN is_cancelled INTEGER NOT NULL DEFAULT 0`)
  }

  if (!columnExists(db, 'ledger_entries', 'related_ledger_entry_id')) {
    db.exec(`ALTER TABLE ledger_entries ADD COLUMN related_ledger_entry_id INTEGER REFERENCES ledger_entries(id)`)
  }

  if (!columnExists(db, 'interest_runs', 'range_start_date')) {
    db.exec(`ALTER TABLE interest_runs ADD COLUMN range_start_date TEXT`)
  }
  if (!columnExists(db, 'interest_runs', 'range_end_date')) {
    db.exec(`ALTER TABLE interest_runs ADD COLUMN range_end_date TEXT`)
  }
  if (!columnExists(db, 'interest_runs', 'affected_debt_count')) {
    db.exec(`ALTER TABLE interest_runs ADD COLUMN affected_debt_count INTEGER NOT NULL DEFAULT 0`)
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_ledger_related ON ledger_entries(related_ledger_entry_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_interest_unique
      ON ledger_entries(related_ledger_entry_id, period_year, period_month)
      WHERE entry_type = 'Gecikme Faizi' AND related_ledger_entry_id IS NOT NULL;
  `)

  seedDefaultSettings(db)
  migrateLedgerEntryTypes(db)
  migrateLedgerAccrualDebtTypes(db)
  migrateLedgerSoftDelete(db)
  migrateBrandingDefaults(db)
  migrateExpenseAndWarningTypes(db)
  migratePaymentAllocationColumns(db)
  migrateInterestUniqueIndexExcludeDeleted(db)
  migratePartnerSoftDelete(db)
  migrateUserRoles(db)
  migrateUserSecurityFields(db)
  migrateExtraDebtsAndCash(db)
  migrateCashPeriodClosures(db)
  migrateCashEntriesCarryForwardSource(db)
  repairInterestDescriptions(db)
}

function migrateCashPeriodClosures(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cash_period_closures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_year INTEGER NOT NULL,
      period_month INTEGER NOT NULL,
      closing_balance REAL NOT NULL,
      carry_forward_entry_id INTEGER,
      closed_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      closed_by INTEGER,
      UNIQUE(period_year, period_month),
      FOREIGN KEY (carry_forward_entry_id) REFERENCES cash_entries(id),
      FOREIGN KEY (closed_by) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_cash_period_closures_period
      ON cash_period_closures(period_year, period_month);
  `)
}

function migrateCashEntriesCarryForwardSource(db: Database.Database): void {
  const row = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'cash_entries'`)
    .get() as { sql: string } | undefined

  if (!row?.sql || row.sql.includes("'CARRY_FORWARD'")) return

  db.exec('PRAGMA foreign_keys = OFF')
  db.exec(`
    BEGIN TRANSACTION;

    CREATE TABLE cash_entries_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN ('INCOME', 'EXPENSE')),
      category TEXT NOT NULL,
      description TEXT,
      amount REAL NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'MANUAL'
        CHECK(source_type IN ('MANUAL', 'MEMBER_PAYMENT', 'SYSTEM', 'CARRY_FORWARD')),
      source_id INTEGER,
      is_locked INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      is_deleted INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    INSERT INTO cash_entries_new (
      id, entry_date, entry_type, category, description, amount,
      source_type, source_id, is_locked, created_by, created_at, updated_at, is_deleted
    )
    SELECT
      id, entry_date, entry_type, category, description, amount,
      source_type, source_id, is_locked, created_by, created_at, updated_at, is_deleted
    FROM cash_entries;

    DROP TABLE cash_entries;
    ALTER TABLE cash_entries_new RENAME TO cash_entries;

    CREATE INDEX IF NOT EXISTS idx_cash_entries_date ON cash_entries(entry_date);
    CREATE INDEX IF NOT EXISTS idx_cash_entries_type ON cash_entries(entry_type);
    CREATE INDEX IF NOT EXISTS idx_cash_entries_source ON cash_entries(source_type, source_id);

    COMMIT;
  `)
  db.exec('PRAGMA foreign_keys = ON')
}

function migrateExtraDebtsAndCash(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS member_extra_debts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      debt_date TEXT NOT NULL,
      debt_type TEXT NOT NULL CHECK(debt_type IN ('NOTARY_NOTICE', 'SEREFIYE', 'OTHER')),
      description TEXT,
      amount REAL NOT NULL,
      due_date TEXT,
      interest_enabled INTEGER NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      is_deleted INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_member_extra_debts_partner ON member_extra_debts(partner_id);
    CREATE INDEX IF NOT EXISTS idx_member_extra_debts_active ON member_extra_debts(partner_id, is_deleted);

    CREATE TABLE IF NOT EXISTS member_extra_debt_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      extra_debt_id INTEGER NOT NULL,
      payment_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (extra_debt_id) REFERENCES member_extra_debts(id) ON DELETE RESTRICT,
      FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT
    );

    CREATE INDEX IF NOT EXISTS idx_extra_debt_payments_debt ON member_extra_debt_payments(extra_debt_id);
    CREATE INDEX IF NOT EXISTS idx_extra_debt_payments_payment ON member_extra_debt_payments(payment_id);

    CREATE TABLE IF NOT EXISTS cash_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN ('INCOME', 'EXPENSE')),
      category TEXT NOT NULL,
      description TEXT,
      amount REAL NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'MANUAL' CHECK(source_type IN ('MANUAL', 'MEMBER_PAYMENT', 'SYSTEM')),
      source_id INTEGER,
      is_locked INTEGER NOT NULL DEFAULT 0,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      is_deleted INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE INDEX IF NOT EXISTS idx_cash_entries_date ON cash_entries(entry_date);
    CREATE INDEX IF NOT EXISTS idx_cash_entries_type ON cash_entries(entry_type);
    CREATE INDEX IF NOT EXISTS idx_cash_entries_source ON cash_entries(source_type, source_id);
  `)
}

function migrateUserSecurityFields(db: Database.Database): void {
  if (!columnExists(db, 'users', 'security_question')) {
    db.exec(`ALTER TABLE users ADD COLUMN security_question TEXT`)
  }
  if (!columnExists(db, 'users', 'security_answer_hash')) {
    db.exec(`ALTER TABLE users ADD COLUMN security_answer_hash TEXT`)
  }
  if (!columnExists(db, 'users', 'must_change_password')) {
    db.exec(`ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0`)
  }
  if (!columnExists(db, 'users', 'password_updated_at')) {
    db.exec(`ALTER TABLE users ADD COLUMN password_updated_at TEXT`)
  }
}

const LEDGER_ENTRY_TYPES_SQL = `'Devreden Bakiye', 'Aidat Tahakkuku', 'Geçmiş Aidat Borcu', 'Aidat Borcu', 'Özel Tahakkuk', 'Ek Aidat', 'Ödeme', 'Gecikme Faizi', 'Düzeltme Borç', 'Düzeltme Alacak', 'Diğer'`

function migrateLedgerEntryTypes(db: Database.Database): void {
  const tableRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ledger_entries'`)
    .get() as { sql: string } | undefined

  if (!tableRow?.sql || tableRow.sql.includes('Özel Tahakkuk')) return

  db.exec('PRAGMA foreign_keys = OFF')
  db.exec(`
    BEGIN TRANSACTION;

    CREATE TABLE ledger_entries_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN (${LEDGER_ENTRY_TYPES_SQL})),
      description TEXT,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      period_year INTEGER,
      period_month INTEGER,
      interest_rate REAL,
      principal_amount REAL,
      calculation_date TEXT,
      source_id INTEGER,
      source_type TEXT,
      related_ledger_entry_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
    );

    INSERT INTO ledger_entries_new (
      id, partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id, created_at
    )
    SELECT
      id, partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id, created_at
    FROM ledger_entries;

    DROP TABLE ledger_entries;
    ALTER TABLE ledger_entries_new RENAME TO ledger_entries;

    CREATE INDEX IF NOT EXISTS idx_ledger_partner ON ledger_entries(partner_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_type ON ledger_entries(entry_type);
    CREATE INDEX IF NOT EXISTS idx_ledger_period ON ledger_entries(partner_id, period_year, period_month);
    CREATE INDEX IF NOT EXISTS idx_ledger_related ON ledger_entries(related_ledger_entry_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_interest_unique
      ON ledger_entries(related_ledger_entry_id, period_year, period_month)
      WHERE entry_type = 'Gecikme Faizi' AND related_ledger_entry_id IS NOT NULL;

    COMMIT;
  `)
  db.exec('PRAGMA foreign_keys = ON')
}

function migrateLedgerAccrualDebtTypes(db: Database.Database): void {
  if (!columnExists(db, 'ledger_entries', 'due_date')) {
    db.exec(`ALTER TABLE ledger_entries ADD COLUMN due_date TEXT`)
  }

  const tableRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ledger_entries'`)
    .get() as { sql: string } | undefined

  if (!tableRow?.sql || tableRow.sql.includes('Geçmiş Aidat Borcu')) return

  db.exec('PRAGMA foreign_keys = OFF')
  db.exec(`
    BEGIN TRANSACTION;

    CREATE TABLE ledger_entries_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN (${LEDGER_ENTRY_TYPES_SQL})),
      description TEXT,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      period_year INTEGER,
      period_month INTEGER,
      due_date TEXT,
      interest_rate REAL,
      principal_amount REAL,
      calculation_date TEXT,
      source_id INTEGER,
      source_type TEXT,
      related_ledger_entry_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
    );

    INSERT INTO ledger_entries_new (
      id, partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, due_date, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id, created_at
    )
    SELECT
      id, partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, due_date, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id, created_at
    FROM ledger_entries;

    DROP TABLE ledger_entries;
    ALTER TABLE ledger_entries_new RENAME TO ledger_entries;

    CREATE INDEX IF NOT EXISTS idx_ledger_partner ON ledger_entries(partner_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_type ON ledger_entries(entry_type);
    CREATE INDEX IF NOT EXISTS idx_ledger_period ON ledger_entries(partner_id, period_year, period_month);
    CREATE INDEX IF NOT EXISTS idx_ledger_related ON ledger_entries(related_ledger_entry_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_interest_unique
      ON ledger_entries(related_ledger_entry_id, period_year, period_month)
      WHERE entry_type = 'Gecikme Faizi' AND related_ledger_entry_id IS NOT NULL;

    COMMIT;
  `)
  db.exec('PRAGMA foreign_keys = ON')
}

function migrateLedgerSoftDelete(db: Database.Database): void {
  if (!columnExists(db, 'ledger_entries', 'is_deleted')) {
    db.exec(`ALTER TABLE ledger_entries ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0`)
  }
  if (!columnExists(db, 'ledger_entries', 'deleted_at')) {
    db.exec(`ALTER TABLE ledger_entries ADD COLUMN deleted_at TEXT`)
  }
  if (!columnExists(db, 'ledger_entries', 'deleted_reason')) {
    db.exec(`ALTER TABLE ledger_entries ADD COLUMN deleted_reason TEXT`)
  }
  if (!columnExists(db, 'ledger_entries', 'is_interest_eligible')) {
    db.exec(`ALTER TABLE ledger_entries ADD COLUMN is_interest_eligible INTEGER NOT NULL DEFAULT 0`)
  }

  db.exec(`
    UPDATE ledger_entries
    SET is_interest_eligible = 1
    WHERE entry_type = 'Aidat Tahakkuku'
      AND COALESCE(is_interest_eligible, 0) = 0
  `)

  db.exec(`
    UPDATE ledger_entries
    SET is_interest_eligible = 1
    WHERE entry_type IN ('Geçmiş Aidat Borcu', 'Aidat Borcu')
      AND due_date IS NOT NULL
      AND COALESCE(is_interest_eligible, 0) = 0
  `)

  db.exec(`
    UPDATE ledger_entries
    SET is_interest_eligible = 0
    WHERE entry_type = 'Devreden Bakiye'
  `)
}

function migrateBrandingDefaults(db: Database.Database): void {
  db.exec(`
    UPDATE settings
    SET value = 'S.S. 19 MAYIS KENT KONUT YAPI KOOPERATİFİ'
    WHERE key = 'cooperative_name'
      AND (value IS NULL OR TRIM(value) = '')
  `)
}

const LEDGER_ENTRY_TYPES_WITH_EXPENSE_SQL = `'Devreden Bakiye', 'Aidat Tahakkuku', 'Geçmiş Aidat Borcu', 'Aidat Borcu', 'Özel Tahakkuk', 'Ek Aidat', 'Ödeme', 'Gecikme Faizi', 'İhtar Ücreti', 'Masraf', 'Düzeltme Borç', 'Düzeltme Alacak', 'Diğer'`

function migrateExpenseAndWarningTypes(db: Database.Database): void {
  const tableRow = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ledger_entries'`)
    .get() as { sql: string } | undefined

  if (!tableRow?.sql || tableRow.sql.includes('İhtar Ücreti')) return

  db.exec('PRAGMA foreign_keys = OFF')
  db.exec(`
    BEGIN TRANSACTION;

    CREATE TABLE ledger_entries_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL CHECK(entry_type IN (${LEDGER_ENTRY_TYPES_WITH_EXPENSE_SQL})),
      description TEXT,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      period_year INTEGER,
      period_month INTEGER,
      due_date TEXT,
      interest_rate REAL,
      principal_amount REAL,
      calculation_date TEXT,
      source_id INTEGER,
      source_type TEXT,
      related_ledger_entry_id INTEGER,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      deleted_reason TEXT,
      is_interest_eligible INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (partner_id) REFERENCES partners(id) ON DELETE RESTRICT
    );

    INSERT INTO ledger_entries_new (
      id, partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, due_date, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id, is_deleted, deleted_at, deleted_reason,
      is_interest_eligible, created_at
    )
    SELECT
      id, partner_id, entry_date, entry_type, description, debit, credit,
      period_year, period_month, due_date, interest_rate, principal_amount, calculation_date,
      source_id, source_type, related_ledger_entry_id, is_deleted, deleted_at, deleted_reason,
      is_interest_eligible, created_at
    FROM ledger_entries;

    DROP TABLE ledger_entries;
    ALTER TABLE ledger_entries_new RENAME TO ledger_entries;

    CREATE INDEX IF NOT EXISTS idx_ledger_partner ON ledger_entries(partner_id);
    CREATE INDEX IF NOT EXISTS idx_ledger_type ON ledger_entries(entry_type);
    CREATE INDEX IF NOT EXISTS idx_ledger_period ON ledger_entries(partner_id, period_year, period_month);
    CREATE INDEX IF NOT EXISTS idx_ledger_related ON ledger_entries(related_ledger_entry_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_interest_unique
      ON ledger_entries(related_ledger_entry_id, period_year, period_month)
      WHERE entry_type = 'Gecikme Faizi' AND related_ledger_entry_id IS NOT NULL;

    COMMIT;
  `)
  db.exec('PRAGMA foreign_keys = ON')
}

function migratePaymentAllocationColumns(db: Database.Database): void {
  if (!columnExists(db, 'payment_allocations', 'debt_ledger_entry_id')) {
    db.exec(
      `ALTER TABLE payment_allocations ADD COLUMN debt_ledger_entry_id INTEGER REFERENCES ledger_entries(id)`
    )
  }
  if (!columnExists(db, 'payment_allocations', 'target_ledger_entry_id')) {
    db.exec(
      `ALTER TABLE payment_allocations ADD COLUMN target_ledger_entry_id INTEGER REFERENCES ledger_entries(id)`
    )
  }
  if (!columnExists(db, 'payment_allocations', 'allocation_type')) {
    db.exec(`ALTER TABLE payment_allocations ADD COLUMN allocation_type TEXT`)
  }

  db.exec(`
    UPDATE payment_allocations
    SET target_ledger_entry_id = debit_ledger_entry_id
    WHERE target_ledger_entry_id IS NULL
  `)

  db.exec(`
    UPDATE payment_allocations
    SET debt_ledger_entry_id = COALESCE(
      (SELECT related_ledger_entry_id FROM ledger_entries WHERE id = debit_ledger_entry_id),
      debit_ledger_entry_id
    )
    WHERE debt_ledger_entry_id IS NULL
  `)

  db.exec(`
    UPDATE payment_allocations
    SET allocation_type = CASE
      WHEN (SELECT entry_type FROM ledger_entries WHERE id = debit_ledger_entry_id) = 'Gecikme Faizi' THEN 'INTEREST'
      WHEN (SELECT entry_type FROM ledger_entries WHERE id = debit_ledger_entry_id) IN ('İhtar Ücreti', 'Masraf') THEN 'EXPENSE'
      ELSE 'PRINCIPAL'
    END
    WHERE allocation_type IS NULL
  `)
}

function migrateInterestUniqueIndexExcludeDeleted(db: Database.Database): void {
  db.exec(`
    DROP INDEX IF EXISTS idx_ledger_interest_unique;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_interest_unique
      ON ledger_entries(related_ledger_entry_id, period_year, period_month)
      WHERE entry_type = 'Gecikme Faizi'
        AND related_ledger_entry_id IS NOT NULL
        AND COALESCE(is_deleted, 0) = 0;
  `)
}

function migratePartnerSoftDelete(db: Database.Database): void {
  if (!columnExists(db, 'partners', 'is_deleted')) {
    db.exec(`ALTER TABLE partners ADD COLUMN is_deleted INTEGER NOT NULL DEFAULT 0`)
  }
  if (!columnExists(db, 'partners', 'deleted_at')) {
    db.exec(`ALTER TABLE partners ADD COLUMN deleted_at TEXT`)
  }
  if (!columnExists(db, 'partners', 'deleted_reason')) {
    db.exec(`ALTER TABLE partners ADD COLUMN deleted_reason TEXT`)
  }
}

function migrateUserRoles(db: Database.Database): void {
  const row = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`)
    .get() as { sql: string } | undefined

  if (!row?.sql || row.sql.includes("'VIEWER'")) return

  db.exec(`
    CREATE TABLE users_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'STAFF', 'VIEWER')),
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    INSERT INTO users_new (
      id, username, full_name, password_hash, role, is_active, last_login_at, created_at, updated_at
    )
    SELECT
      id, username, full_name, password_hash, role, is_active, last_login_at, created_at, updated_at
    FROM users;

    DROP TABLE users;
    ALTER TABLE users_new RENAME TO users;
    CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active);
  `)
}

function seedDefaultSettings(db: Database.Database): void {
  const now = new Date()
  const defaults: Record<string, string> = {
    cooperative_name: 'S.S. 19 MAYIS KENT KONUT YAPI KOOPERATİFİ',
    cooperative_address: '',
    cooperative_phone: '',
    cooperative_email: '',
    authorized_person: '',
    cooperative_city: '',
    cooperative_district: '',
    cooperative_tax_id: '',
    cooperative_description: '',
    default_monthly_dues: '500',
    last_payment_day: '15',
    default_accrual_description: '',
    active_period_month: String(now.getMonth() + 1),
    active_period_year: String(now.getFullYear()),
    backup_folder: '',
    last_backup_date: '',
    last_backup_file: '',
    monthly_interest_rate: '5',
    use_end_of_month_due: '1'
  }

  const insert = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (@key, @value)'
  )

  const insertMany = db.transaction(() => {
    for (const [key, value] of Object.entries(defaults)) {
      insert.run({ key, value })
    }
  })

  insertMany()
}

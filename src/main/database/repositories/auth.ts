import bcrypt from 'bcryptjs'
import { getDatabase } from '../index'
import type {
  AuthUser,
  ChangeOwnPasswordPayload,
  InitialAdminPayload,
  UserRole
} from '../../../shared/types'

const SALT_ROUNDS = 10
const MIN_PASSWORD_LENGTH = 6

let currentSession: AuthUser | null = null

function validatePassword(password: string, passwordConfirm: string): void {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır`)
  }
  if (password !== passwordConfirm) {
    throw new Error('Şifreler eşleşmiyor')
  }
}

function mapAuthUser(row: {
  id: number
  username: string
  full_name: string
  role: UserRole
}): AuthUser {
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role
  }
}

export function getSession(): AuthUser | null {
  return currentSession
}

export function requireSession(): AuthUser {
  if (!currentSession) {
    throw new Error('Oturum bulunamadı. Lütfen tekrar giriş yapın')
  }
  return currentSession
}

export function requireAdmin(): AuthUser {
  const session = requireSession()
  if (session.role !== 'ADMIN') {
    throw new Error('Bu işlem için yönetici yetkisi gerekir')
  }
  return session
}

export function hasUsers(): boolean {
  const db = getDatabase()
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }
  return row.count > 0
}

export function createInitialAdmin(payload: InitialAdminPayload): AuthUser {
  if (hasUsers()) {
    throw new Error('Sistem zaten kurulmuş')
  }

  const username = payload.username?.trim()
  const fullName = payload.full_name?.trim()

  if (!fullName) throw new Error('Ad soyad zorunludur')
  if (!username) throw new Error('Kullanıcı adı zorunludur')
  validatePassword(payload.password, payload.password_confirm)

  const db = getDatabase()
  const passwordHash = bcrypt.hashSync(payload.password, SALT_ROUNDS)

  const result = db
    .prepare(
      `
      INSERT INTO users (username, full_name, password_hash, role, is_active)
      VALUES (@username, @full_name, @password_hash, 'ADMIN', 1)
    `
    )
    .run({
      username,
      full_name: fullName,
      password_hash: passwordHash
    })

  return {
    id: Number(result.lastInsertRowid),
    username,
    full_name: fullName,
    role: 'ADMIN'
  }
}

export function login(username: string, password: string): AuthUser {
  const trimmedUsername = username?.trim()
  if (!trimmedUsername || !password) {
    throw new Error('Kullanıcı adı ve şifre zorunludur')
  }

  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT id, username, full_name, password_hash, role, is_active
      FROM users
      WHERE username = ? COLLATE NOCASE
    `
    )
    .get(trimmedUsername) as
    | {
        id: number
        username: string
        full_name: string
        password_hash: string
        role: UserRole
        is_active: number
      }
    | undefined

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new Error('Kullanıcı adı veya şifre hatalı')
  }

  if (row.is_active !== 1) {
    throw new Error('Bu kullanıcı hesabı pasif durumda. Giriş yapılamaz')
  }

  db.prepare(
    `UPDATE users SET last_login_at = datetime('now', 'localtime'), updated_at = datetime('now', 'localtime') WHERE id = ?`
  ).run(row.id)

  const user = mapAuthUser(row)
  currentSession = user
  return user
}

export function changeOwnPassword(payload: ChangeOwnPasswordPayload): void {
  const session = requireSession()
  if (!payload.current_password) {
    throw new Error('Mevcut şifre zorunludur')
  }
  validatePassword(payload.password, payload.password_confirm)

  const db = getDatabase()
  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(session.id) as { password_hash: string } | undefined

  if (!row || !bcrypt.compareSync(payload.current_password, row.password_hash)) {
    throw new Error('Mevcut şifre hatalı')
  }

  const passwordHash = bcrypt.hashSync(payload.password, SALT_ROUNDS)
  db.prepare(
    `
    UPDATE users SET
      password_hash = @password_hash,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({ id: session.id, password_hash: passwordHash })
}

export function logout(): void {
  currentSession = null
}

export function roleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'Yönetici'
    case 'STAFF':
      return 'İşlem Yetkilisi'
    case 'VIEWER':
      return 'Sadece Görüntüleme'
    default:
      return role
  }
}

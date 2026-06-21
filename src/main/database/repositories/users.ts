import bcrypt from 'bcryptjs'
import { getDatabase } from '../index'
import { requireAdmin } from './auth'
import {
  hashSecurityAnswer,
  requireSecurityAnswer,
  resolveSecurityQuestion
} from '../securityAnswer'
import type {
  ChangePasswordPayload,
  User,
  UserCreatePayload,
  UserRole,
  UserUpdatePayload
} from '../../../shared/types'

const SALT_ROUNDS = 10
const MIN_PASSWORD_LENGTH = 6

function validatePasswordPair(password: string, passwordConfirm: string): void {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır`)
  }
  if (password !== passwordConfirm) {
    throw new Error('Şifreler eşleşmiyor')
  }
}

function mapUser(row: {
  id: number
  username: string
  full_name: string
  role: UserRole
  is_active: number
  last_login_at: string | null
  created_at: string
  updated_at: string
}): User {
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    is_active: row.is_active,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
    updated_at: row.updated_at
  }
}

function countActiveAdmins(excludeId?: number): number {
  const db = getDatabase()
  if (excludeId) {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND is_active = 1 AND id != ?`
      )
      .get(excludeId) as { count: number }
    return row.count
  }
  const row = db
    .prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND is_active = 1`)
    .get() as { count: number }
  return row.count
}

function ensureAdminWillRemain(userId: number, nextRole: UserRole, nextActive: number): void {
  const db = getDatabase()
  const existing = db
    .prepare(`SELECT role, is_active FROM users WHERE id = ?`)
    .get(userId) as { role: UserRole; is_active: number } | undefined

  if (!existing) throw new Error('Kullanıcı bulunamadı')

  const wasActiveAdmin = existing.role === 'ADMIN' && existing.is_active === 1
  const willBeActiveAdmin = nextRole === 'ADMIN' && nextActive === 1

  if (wasActiveAdmin && !willBeActiveAdmin && countActiveAdmins(userId) === 0) {
    throw new Error('En az bir aktif yönetici hesabı kalmalıdır')
  }
}

function usernameExists(username: string, excludeId?: number): boolean {
  const db = getDatabase()
  const row = excludeId
    ? db
        .prepare(`SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?`)
        .get(username, excludeId)
    : db.prepare(`SELECT id FROM users WHERE username = ? COLLATE NOCASE`).get(username)
  return !!row
}

export function listUsers(): User[] {
  requireAdmin()
  const db = getDatabase()
  const rows = db
    .prepare(
      `
      SELECT id, username, full_name, role, is_active, last_login_at, created_at, updated_at
      FROM users
      ORDER BY role ASC, username ASC
    `
    )
    .all() as Array<{
    id: number
    username: string
    full_name: string
    role: UserRole
    is_active: number
    last_login_at: string | null
    created_at: string
    updated_at: string
  }>

  return rows.map(mapUser)
}

export function createUser(payload: UserCreatePayload): User {
  requireAdmin()

  const username = payload.username?.trim()
  const fullName = payload.full_name?.trim()

  if (!fullName) throw new Error('Ad soyad zorunludur')
  if (!username) throw new Error('Kullanıcı adı zorunludur')
  if (usernameExists(username)) throw new Error('Bu kullanıcı adı zaten kullanılıyor')
  validatePasswordPair(payload.password, payload.password_confirm)

  const securityQuestion = resolveSecurityQuestion(
    payload.security_question,
    payload.security_question_custom
  )
  requireSecurityAnswer(payload.security_answer)
  const securityAnswerHash = hashSecurityAnswer(payload.security_answer)

  const db = getDatabase()
  const passwordHash = bcrypt.hashSync(payload.password, SALT_ROUNDS)

  const result = db
    .prepare(
      `
      INSERT INTO users (
        username, full_name, password_hash, role, is_active,
        security_question, security_answer_hash, password_updated_at
      )
      VALUES (
        @username, @full_name, @password_hash, @role, @is_active,
        @security_question, @security_answer_hash, datetime('now', 'localtime')
      )
    `
    )
    .run({
      username,
      full_name: fullName,
      password_hash: passwordHash,
      role: payload.role,
      is_active: payload.is_active ?? 1,
      security_question: securityQuestion,
      security_answer_hash: securityAnswerHash
    })

  return getUserById(Number(result.lastInsertRowid))!
}

export function updateUser(id: number, payload: UserUpdatePayload): User {
  requireAdmin()

  const username = payload.username?.trim()
  const fullName = payload.full_name?.trim()
  const isActive = payload.is_active ?? 1

  if (!fullName) throw new Error('Ad soyad zorunludur')
  if (!username) throw new Error('Kullanıcı adı zorunludur')
  if (usernameExists(username, id)) throw new Error('Bu kullanıcı adı zaten kullanılıyor')

  ensureAdminWillRemain(id, payload.role, isActive)

  const db = getDatabase()
  const existing = db.prepare(`SELECT id FROM users WHERE id = ?`).get(id)
  if (!existing) throw new Error('Kullanıcı bulunamadı')

  if (payload.password || payload.password_confirm) {
    validatePasswordPair(payload.password ?? '', payload.password_confirm ?? '')
    const passwordHash = bcrypt.hashSync(payload.password!, SALT_ROUNDS)
    db.prepare(
      `
      UPDATE users SET
        username = @username,
        full_name = @full_name,
        role = @role,
        is_active = @is_active,
        password_hash = @password_hash,
        updated_at = datetime('now', 'localtime')
      WHERE id = @id
    `
    ).run({
      id,
      username,
      full_name: fullName,
      role: payload.role,
      is_active: isActive,
      password_hash: passwordHash
    })
  } else {
    db.prepare(
      `
      UPDATE users SET
        username = @username,
        full_name = @full_name,
        role = @role,
        is_active = @is_active,
        updated_at = datetime('now', 'localtime')
      WHERE id = @id
    `
    ).run({
      id,
      username,
      full_name: fullName,
      role: payload.role,
      is_active: isActive
    })
  }

  return getUserById(id)!
}

export function changePassword(id: number, payload: ChangePasswordPayload): User {
  requireAdmin()
  validatePasswordPair(payload.password, payload.password_confirm)

  const db = getDatabase()
  const existing = db.prepare(`SELECT id FROM users WHERE id = ?`).get(id)
  if (!existing) throw new Error('Kullanıcı bulunamadı')

  const passwordHash = bcrypt.hashSync(payload.password, SALT_ROUNDS)
  db.prepare(
    `
    UPDATE users SET
      password_hash = @password_hash,
      password_updated_at = datetime('now', 'localtime'),
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({ id, password_hash: passwordHash })

  return getUserById(id)!
}

export function setUserActive(id: number, isActive: number): User {
  requireAdmin()

  const user = getUserById(id)
  if (!user) throw new Error('Kullanıcı bulunamadı')

  ensureAdminWillRemain(id, user.role, isActive)

  const db = getDatabase()
  db.prepare(
    `
    UPDATE users SET
      is_active = @is_active,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({ id, is_active: isActive })

  return getUserById(id)!
}

function getUserById(id: number): User | undefined {
  const db = getDatabase()
  const row = db
    .prepare(
      `
      SELECT id, username, full_name, role, is_active, last_login_at, created_at, updated_at
      FROM users WHERE id = ?
    `
    )
    .get(id) as
    | {
        id: number
        username: string
        full_name: string
        role: UserRole
        is_active: number
        last_login_at: string | null
        created_at: string
        updated_at: string
      }
    | undefined

  return row ? mapUser(row) : undefined
}

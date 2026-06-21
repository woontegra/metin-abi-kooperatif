import bcrypt from 'bcryptjs'
import { getDatabase } from '../index'
import {
  hashSecurityAnswer,
  requireSecurityAnswer,
  resolveSecurityQuestion,
  verifySecurityAnswer
} from '../securityAnswer'
import type {
  AuthUser,
  ChangeOwnPasswordPayload,
  ChangeOwnSecurityQuestionPayload,
  InitialAdminPayload,
  OwnSecurityStatus,
  PasswordResetQuestionResult,
  ResetPasswordWithSecurityPayload,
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

function hasSecurityQuestion(
  securityQuestion: string | null | undefined,
  securityAnswerHash: string | null | undefined
): boolean {
  return !!securityQuestion?.trim() && !!securityAnswerHash
}

function mapAuthUser(row: {
  id: number
  username: string
  full_name: string
  role: UserRole
  security_question?: string | null
  security_answer_hash?: string | null
}): AuthUser {
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    has_security_question: hasSecurityQuestion(row.security_question, row.security_answer_hash)
  }
}

function getUserRowByUsername(username: string): {
  id: number
  username: string
  full_name: string
  password_hash: string
  role: UserRole
  is_active: number
  security_question: string | null
  security_answer_hash: string | null
} | undefined {
  const db = getDatabase()
  return db
    .prepare(
      `
      SELECT id, username, full_name, password_hash, role, is_active,
             security_question, security_answer_hash
      FROM users
      WHERE username = ? COLLATE NOCASE
    `
    )
    .get(username) as
    | {
        id: number
        username: string
        full_name: string
        password_hash: string
        role: UserRole
        is_active: number
        security_question: string | null
        security_answer_hash: string | null
      }
    | undefined
}

function buildSecurityFields(payload: {
  security_question: string
  security_question_custom?: string | null
  security_answer: string
}): { security_question: string; security_answer_hash: string } {
  const securityQuestion = resolveSecurityQuestion(
    payload.security_question,
    payload.security_question_custom
  )
  requireSecurityAnswer(payload.security_answer)
  return {
    security_question: securityQuestion,
    security_answer_hash: hashSecurityAnswer(payload.security_answer)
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

export function requireWriteAccess(): AuthUser {
  const session = requireSession()
  if (session.role === 'VIEWER') {
    throw new Error('Bu işlem için yetkiniz yok.')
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

  const security = buildSecurityFields(payload)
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
        @username, @full_name, @password_hash, 'ADMIN', 1,
        @security_question, @security_answer_hash, datetime('now', 'localtime')
      )
    `
    )
    .run({
      username,
      full_name: fullName,
      password_hash: passwordHash,
      security_question: security.security_question,
      security_answer_hash: security.security_answer_hash
    })

  const user = mapAuthUser({
    id: Number(result.lastInsertRowid),
    username,
    full_name: fullName,
    role: 'ADMIN',
    security_question: security.security_question,
    security_answer_hash: security.security_answer_hash
  })

  return user
}

export function login(username: string, password: string): AuthUser {
  const trimmedUsername = username?.trim()
  if (!trimmedUsername || !password) {
    throw new Error('Kullanıcı adı ve şifre zorunludur')
  }

  const row = getUserRowByUsername(trimmedUsername)

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    throw new Error('Kullanıcı adı veya şifre hatalı')
  }

  if (row.is_active !== 1) {
    throw new Error('Bu kullanıcı hesabı pasif durumda. Giriş yapılamaz')
  }

  const db = getDatabase()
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
      must_change_password = 0,
      password_updated_at = datetime('now', 'localtime'),
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({ id: session.id, password_hash: passwordHash })

  currentSession = {
    ...session,
    has_security_question: session.has_security_question
  }
}

export function changeOwnSecurityQuestion(payload: ChangeOwnSecurityQuestionPayload): void {
  const session = requireSession()
  if (!payload.current_password) {
    throw new Error('Mevcut şifre zorunludur')
  }

  const db = getDatabase()
  const row = db
    .prepare(`SELECT password_hash FROM users WHERE id = ?`)
    .get(session.id) as { password_hash: string } | undefined

  if (!row || !bcrypt.compareSync(payload.current_password, row.password_hash)) {
    throw new Error('Mevcut şifre hatalı')
  }

  const security = buildSecurityFields(payload)

  db.prepare(
    `
    UPDATE users SET
      security_question = @security_question,
      security_answer_hash = @security_answer_hash,
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({
    id: session.id,
    security_question: security.security_question,
    security_answer_hash: security.security_answer_hash
  })

  currentSession = {
    ...session,
    has_security_question: true
  }
}

export function getOwnSecurityStatus(): OwnSecurityStatus {
  const session = requireSession()
  const db = getDatabase()
  const row = db
    .prepare(`SELECT security_question, security_answer_hash FROM users WHERE id = ?`)
    .get(session.id) as {
    security_question: string | null
    security_answer_hash: string | null
  } | undefined

  if (!row) {
    throw new Error('Kullanıcı bulunamadı')
  }

  const hasQuestion = hasSecurityQuestion(row.security_question, row.security_answer_hash)
  return {
    has_security_question: hasQuestion,
    security_question: hasQuestion ? row.security_question : null
  }
}

export function getPasswordResetQuestion(username: string): PasswordResetQuestionResult {
  const trimmedUsername = username?.trim()
  if (!trimmedUsername) {
    throw new Error('Kullanıcı adı zorunludur')
  }

  const row = getUserRowByUsername(trimmedUsername)
  if (!row) {
    throw new Error('Kullanıcı bulunamadı')
  }

  if (!hasSecurityQuestion(row.security_question, row.security_answer_hash)) {
    throw new Error('Bu kullanıcı için güvenlik sorusu tanımlı değil')
  }

  return { security_question: row.security_question! }
}

export function resetPasswordWithSecurityAnswer(payload: ResetPasswordWithSecurityPayload): void {
  const trimmedUsername = payload.username?.trim()
  if (!trimmedUsername) {
    throw new Error('Kullanıcı adı zorunludur')
  }

  validatePassword(payload.password, payload.password_confirm)

  const row = getUserRowByUsername(trimmedUsername)
  if (!row) {
    throw new Error('Kullanıcı bulunamadı')
  }

  if (!hasSecurityQuestion(row.security_question, row.security_answer_hash)) {
    throw new Error('Bu kullanıcı için güvenlik sorusu tanımlı değil')
  }

  if (!verifySecurityAnswer(payload.security_answer, row.security_answer_hash)) {
    throw new Error('Güvenlik cevabı hatalı')
  }

  const db = getDatabase()
  const passwordHash = bcrypt.hashSync(payload.password, SALT_ROUNDS)
  db.prepare(
    `
    UPDATE users SET
      password_hash = @password_hash,
      must_change_password = 0,
      password_updated_at = datetime('now', 'localtime'),
      updated_at = datetime('now', 'localtime')
    WHERE id = @id
  `
  ).run({ id: row.id, password_hash: passwordHash })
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

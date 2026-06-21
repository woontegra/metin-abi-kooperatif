import bcrypt from 'bcryptjs'
import { SECURITY_QUESTION_CUSTOM } from '../../shared/securityQuestions'

const SALT_ROUNDS = 10

export function normalizeSecurityAnswer(answer: string): string {
  return answer.trim().toLocaleLowerCase('tr-TR')
}

export function hashSecurityAnswer(answer: string): string {
  const normalized = normalizeSecurityAnswer(answer)
  if (!normalized) {
    throw new Error('Güvenlik cevabı zorunludur')
  }
  return bcrypt.hashSync(normalized, SALT_ROUNDS)
}

export function verifySecurityAnswer(answer: string, hash: string | null | undefined): boolean {
  if (!hash) return false
  const normalized = normalizeSecurityAnswer(answer)
  if (!normalized) return false
  return bcrypt.compareSync(normalized, hash)
}

export function resolveSecurityQuestion(questionKey: string, customText?: string | null): string {
  const key = questionKey?.trim()
  if (!key) {
    throw new Error('Güvenlik sorusu zorunludur')
  }

  if (key === SECURITY_QUESTION_CUSTOM) {
    const custom = customText?.trim()
    if (!custom) {
      throw new Error('Güvenlik sorusu zorunludur')
    }
    return custom
  }

  return key
}

export function requireSecurityAnswer(answer: string | undefined | null): void {
  if (!answer?.trim()) {
    throw new Error('Güvenlik cevabı zorunludur')
  }
}

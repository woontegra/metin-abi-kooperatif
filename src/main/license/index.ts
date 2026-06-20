/**
 * İleride lisans doğrulama modülü buraya eklenecek.
 * Şu an uygulama lisans kontrolü yapmadan çalışır.
 */
export function validateLicense(): boolean {
  return true
}

export function getLicenseInfo(): { valid: true; message: string } {
  return { valid: true, message: 'Lisans kontrolü devre dışı (geliştirme sürümü)' }
}

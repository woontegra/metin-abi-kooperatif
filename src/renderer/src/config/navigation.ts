import { APP_SHORT_NAME } from '../../../shared/branding'

export interface NavItem {
  path: string
  label: string
  description: string
  end?: boolean
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    title: 'Genel',
    items: [
      {
        path: '/',
        label: 'Dashboard',
        description: 'Dönem özeti ve hızlı işlemler',
        end: true
      }
    ]
  },
  {
    title: 'Cari & Ortak',
    items: [
      {
        path: '/ortaklar',
        label: 'Ortak Yönetimi',
        description: 'Ortak kartları ve bakiyeler'
      },
      {
        path: '/cari-hareketler',
        label: 'Cari Defter',
        description: 'Tüm cari hareket kayıtları'
      }
    ]
  },
  {
    title: 'Tahakkuk & Tahsilat',
    items: [
      {
        path: '/tahakkuklar',
        label: 'Aidat / Tahakkuk',
        description: 'Aylık aidat tahakkuku'
      },
      {
        path: '/odemeler',
        label: 'Tahsilatlar',
        description: 'Ödeme giriş ve takibi'
      },
      {
        path: '/faiz-isletme',
        label: 'Faiz Kararı ve Uygulama',
        description: 'Faiz kararı tanımı ve gecikme faizi uygulama'
      }
    ]
  },
  {
    title: 'Yönetim',
    items: [
      {
        path: '/raporlar',
        label: 'Rapor Merkezi',
        description: 'Borç, tahsilat ve ekstre raporları'
      },
      {
        path: '/ayarlar',
        label: 'Sistem Ayarları',
        description: 'Kooperatif ve faiz ayarları'
      },
      {
        path: '/yedekleme',
        label: 'Yedekleme',
        description: 'Veritabanı yedekle / geri yükle'
      }
    ]
  }
]

export interface RibbonAction {
  label: string
  path: string
  icon: string
}

export const ribbonActions: RibbonAction[] = [
  { label: 'Yeni Ortak', path: '/ortaklar?action=new', icon: 'user-plus' },
  { label: 'Toplu Tahakkuk', path: '/tahakkuklar', icon: 'calendar' },
  { label: 'Ödeme Al', path: '/odemeler', icon: 'wallet' },
  { label: 'Faiz İşlet', path: '/faiz-isletme', icon: 'percent' },
  { label: 'Cari Ekstre', path: '/raporlar?report=partner-ledger', icon: 'file-text' },
  { label: 'Rapor Al', path: '/raporlar', icon: 'chart' },
  { label: 'Yedekle', path: '/yedekleme', icon: 'save' }
]

export const pageTitles: Record<string, string> = {
  '/': 'Dashboard — Dönem Özeti',
  '/ortaklar': 'Ortak Yönetimi',
  '/tahakkuklar': 'Aidat / Tahakkuk',
  '/odemeler': 'Tahsilatlar',
  '/faiz-isletme': 'Faiz Kararı ve Uygulama',
  '/cari-hareketler': 'Cari Defter',
  '/raporlar': 'Rapor Merkezi',
  '/ayarlar': 'Sistem Ayarları',
  '/yedekleme': 'Yedekleme / Geri Yükleme'
}

export function getPageTitle(pathname: string): string {
  if (pathname.startsWith('/ortaklar/')) return 'Ortak Kartı — Detay'
  return pageTitles[pathname] ?? APP_SHORT_NAME
}

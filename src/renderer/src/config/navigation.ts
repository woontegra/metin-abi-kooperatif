import { APP_SHORT_NAME } from '../../../shared/branding'
import { SIMPLIFIED_UI } from '../../../shared/appMode'
import type { UserRole } from '../../../shared/types'

export { SIMPLIFIED_UI }

export interface NavItem {
  path: string
  label: string
  description: string
  end?: boolean
  adminOnly?: boolean
}

export interface NavGroup {
  title: string
  items: NavItem[]
}

const simplifiedNavGroups: NavGroup[] = [
  {
    title: 'Ana Menü',
    items: [
      {
        path: '/',
        label: 'Yönetim Paneli',
        description: 'Kooperatif genel durumu',
        end: true
      },
      {
        path: '/uye-borc-tablosu',
        label: 'Üye Borç Tablosu',
        description: 'Aidat, ödeme ve faiz tablosu'
      },
      {
        path: '/uyeler',
        label: 'Üyeler',
        description: 'Üye kayıtları'
      },
      {
        path: '/faiz-isletme',
        label: 'Faiz Kararı',
        description: 'Gecikme faizi oranları',
        adminOnly: true
      },
      {
        path: '/kooperatif-kasasi',
        label: 'Kooperatif Kasası',
        description: 'Gelir, gider ve kasa takibi'
      },
      {
        path: '/ayarlar',
        label: 'Ayarlar',
        description: 'Kooperatif, kullanıcı ve yedekleme ayarları'
      },
      {
        path: '/yedekleme',
        label: 'Yedekleme',
        description: 'Veritabanı yedekle / geri yükle'
      }
    ]
  }
]

const fullNavGroups: NavGroup[] = [
  {
    title: 'Genel',
    items: [
      {
        path: '/',
        label: 'Yönetim Paneli',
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

export const navGroups: NavGroup[] = SIMPLIFIED_UI ? simplifiedNavGroups : fullNavGroups

export function getNavGroupsForRole(role: UserRole | undefined): NavGroup[] {
  const isAdmin = role === 'ADMIN'
  return navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || isAdmin)
  }))
}

export interface RibbonAction {
  label: string
  path: string
  icon: string
}

export const ribbonActions: RibbonAction[] = SIMPLIFIED_UI
  ? [
      { label: 'Yeni Üye', path: '/uyeler?action=new', icon: 'user-plus' },
      { label: 'Aidat Gir', path: '/?action=due', icon: 'calendar' },
      { label: 'Ödeme Gir', path: '/?action=payment', icon: 'wallet' },
      { label: 'Faiz Ekle', path: '/faiz-isletme', icon: 'percent' },
      { label: 'Ayarlar', path: '/ayarlar', icon: 'settings' },
      { label: 'Yedekle', path: '/yedekleme', icon: 'save' }
    ]
  : [
      { label: 'Yeni Ortak', path: '/ortaklar?action=new', icon: 'user-plus' },
      { label: 'Toplu Tahakkuk', path: '/tahakkuklar', icon: 'calendar' },
      { label: 'Ödeme Al', path: '/odemeler', icon: 'wallet' },
      { label: 'Faiz İşlet', path: '/faiz-isletme', icon: 'percent' },
      { label: 'Cari Ekstre', path: '/raporlar?report=partner-ledger', icon: 'file-text' },
      { label: 'Rapor Al', path: '/raporlar', icon: 'chart' },
      { label: 'Yedekle', path: '/yedekleme', icon: 'save' }
    ]

export const pageTitles: Record<string, string> = SIMPLIFIED_UI
  ? {
      '/': 'Yönetim Paneli',
      '/uye-borc-tablosu': 'Üye Borç Tablosu',
      '/uyeler': 'Üyeler',
      '/faiz-isletme': 'Faiz Kararı',
      '/kooperatif-kasasi': 'Kooperatif Kasası',
      '/ayarlar': 'Ayarlar',
      '/yedekleme': 'Yedekleme'
    }
  : {
      '/': 'Yönetim Paneli — Dönem Özeti',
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
  if (pathname.startsWith('/uyeler/')) return 'Üye Detayı'
  if (pathname.startsWith('/uye-borc-tablosu')) return 'Üye Borç Tablosu'
  if (pathname.startsWith('/uyeler')) return 'Üyeler'
  return pageTitles[pathname] ?? APP_SHORT_NAME
}

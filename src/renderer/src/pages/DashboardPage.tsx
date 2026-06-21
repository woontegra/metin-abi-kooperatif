import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DataPanel from '../components/ui/DataPanel'
import EmptyState from '../components/ui/EmptyState'
import StatPanel from '../components/ui/StatPanel'
import { IconAlert, IconCheck, IconUsers } from '../components/ui/icons'
import { loadDashboardData, type DashboardData, type DashboardTaskItem } from '../utils/dashboardData'
import { formatDate, formatMoney, formatPeriod, formatMonthYear } from '../utils/format'

export default function DashboardPage(): JSX.Element {
  const navigate = useNavigate()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [periodLabel, setPeriodLabel] = useState('')

  useEffect(() => {
    Promise.all([loadDashboardData(), window.api.settings.getActivePeriod()])
      .then(([dashboard, periodRes]) => {
        setData(dashboard)
        if (periodRes.success && periodRes.data) {
          setPeriodLabel(formatMonthYear(periodRes.data.month, periodRes.data.year))
        } else {
          const now = new Date()
          setPeriodLabel(formatMonthYear(now.getMonth() + 1, now.getFullYear()))
        }
      })
      .catch(() => setError('Yönetim paneli verileri yüklenemedi'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="page-loading">Yönetim paneli yükleniyor...</div>
  }

  return (
    <div className="dashboard">
      {error && <div className="alert alert-error">{error}</div>}

      <div className="dashboard__top-row">
        <DataPanel title="Dönem Özeti" subtitle={periodLabel} className="dashboard__period">
          <div className="stat-stack">
            <StatPanel
              label="Toplam Ortak"
              value={data?.stats.total_partners ?? 0}
              hint={`${data?.stats.active_partners ?? 0} aktif kayıt`}
              icon={<IconUsers size={14} />}
            />
            <StatPanel
              label="Toplam Alacak"
              value={formatMoney(data?.stats.total_receivable ?? 0)}
              hint="Pozitif bakiyeli ortaklar"
              variant="debit"
            />
            <StatPanel
              label="Bu Ay Tahsilat"
              value={formatMoney(data?.stats.total_collected_this_month ?? 0)}
              hint="Cari ödeme hareketleri"
              variant="credit"
            />
            <StatPanel
              label="Borçlu Ortak"
              value={data?.stats.overdue_count ?? 0}
              hint="Bakiyesi borç yönde"
              variant="accent"
            />
          </div>
        </DataPanel>

        <DataPanel title="Bu Ay Yapılacak İşlemler" subtitle="Dönem kontrol listesi">
          <ul className="task-list">
            {(data?.tasks ?? []).map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
            {(data?.tasks ?? []).length === 0 && (
              <EmptyState message="Kontrol maddesi bulunmuyor." compact />
            )}
          </ul>
        </DataPanel>

        <DataPanel title="Hızlı İşlemler" subtitle="Sık kullanılan modüller">
          <div className="quick-actions">
            <button type="button" className="quick-action" onClick={() => navigate('/ortaklar?action=new')}>
              <span className="quick-action__title">Yeni Ortak</span>
              <span className="quick-action__desc">Ortak kartı oluştur</span>
            </button>
            <button type="button" className="quick-action" onClick={() => navigate('/tahakkuklar')}>
              <span className="quick-action__title">Toplu Tahakkuk</span>
              <span className="quick-action__desc">Aylık aidat borçlandır</span>
            </button>
            <button type="button" className="quick-action" onClick={() => navigate('/odemeler')}>
              <span className="quick-action__title">Ödeme Al</span>
              <span className="quick-action__desc">Tahsilat kaydı gir</span>
            </button>
            <button type="button" className="quick-action" onClick={() => navigate('/faiz-isletme')}>
              <span className="quick-action__title">Faiz İşlet</span>
              <span className="quick-action__desc">Gecikme faizi uygula</span>
            </button>
            <button type="button" className="quick-action" onClick={() => navigate('/raporlar')}>
              <span className="quick-action__title">Rapor Merkezi</span>
              <span className="quick-action__desc">Borç ve tahsilat raporları</span>
            </button>
            <button type="button" className="quick-action" onClick={() => navigate('/yedekleme')}>
              <span className="quick-action__title">Yedekle</span>
              <span className="quick-action__desc">Veritabanı yedeği al</span>
            </button>
          </div>
        </DataPanel>
      </div>

      <div className="dashboard__bottom-row">
        <DataPanel
          title="En Borçlu Ortaklar"
          subtitle="Cari bakiyeye göre sıralı"
          actions={
            <button type="button" className="btn btn-sm" onClick={() => navigate('/ortaklar')}>
              Tümünü Gör
            </button>
          }
          noPadding
        >
          {(data?.topDebtors ?? []).length === 0 ? (
            <EmptyState
              title="Borç kaydı yok"
              message="Henüz borç bakiyesi olan ortak bulunmuyor veya ortak kaydı oluşturulmadı."
              compact
            />
          ) : (
            <div className="table-wrap table-wrap--compact">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ortak No</th>
                    <th>Ad Soyad</th>
                    <th>Telefon</th>
                    <th className="text-right">Bakiye</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.topDebtors.map((p) => (
                    <tr
                      key={p.id}
                      className="clickable"
                      onClick={() => navigate(`/ortaklar/${p.id}`)}
                    >
                      <td>{p.partner_no}</td>
                      <td>{p.full_name}</td>
                      <td>{p.phone || '—'}</td>
                      <td className="money debit">{formatMoney(p.balance ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataPanel>

        <DataPanel title="Son Cari Hareketler" subtitle="En güncel 10 kayıt" noPadding>
          {(data?.recentEntries ?? []).length === 0 ? (
            <EmptyState
              title="Hareket kaydı yok"
              message="Tahakkuk, ödeme veya faiz işlemi yapıldığında hareketler burada listelenecek."
              compact
            />
          ) : (
            <div className="table-wrap table-wrap--compact">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Ortak</th>
                    <th>İşlem</th>
                    <th>Dönem</th>
                    <th className="text-right">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {data!.recentEntries.map((e) => (
                    <tr
                      key={e.id}
                      className="clickable"
                      onClick={() => navigate(`/ortaklar/${e.partner_id}`)}
                    >
                      <td>{formatDate(e.entry_date)}</td>
                      <td>
                        {e.partner_no} — {e.partner_name}
                      </td>
                      <td>{e.entry_type}</td>
                      <td>{formatPeriod(e.period_year, e.period_month)}</td>
                      <td className="money">
                        {e.debit > 0 ? formatMoney(e.debit) : formatMoney(-e.credit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DataPanel>
      </div>
    </div>
  )
}

function TaskRow({ task }: { task: DashboardTaskItem }): JSX.Element {
  const icon =
    task.level === 'ok' ? (
      <IconCheck size={14} />
    ) : (
      <IconAlert size={14} />
    )

  return (
    <li className={`task-item task-item--${task.level}`}>
      <span className="task-item__icon">{icon}</span>
      <div className="task-item__body">
        <div className="task-item__title">{task.title}</div>
        <div className="task-item__detail">{task.detail}</div>
      </div>
    </li>
  )
}

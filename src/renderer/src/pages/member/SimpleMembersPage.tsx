import { useCallback, useEffect, useState } from 'react'

import { useNavigate, useSearchParams } from 'react-router-dom'

import type { Partner } from '../../../shared/types'

import DataPanel from '../../components/ui/DataPanel'

import EmptyState from '../../components/ui/EmptyState'

import StatusBadge from '../../components/ui/StatusBadge'

import TableToolbar from '../../components/ui/TableToolbar'

import { formatDate, formatMoney } from '../../utils/format'

import PartnerFormModal from '../partners/PartnerFormModal'



function cityDistrict(partner: Partner): string {

  const city = partner.city?.trim()

  const district = partner.district?.trim()

  if (city && district) return `${city} / ${district}`

  return city || district || '—'

}



export default function SimpleMembersPage(): JSX.Element {

  const navigate = useNavigate()

  const [searchParams, setSearchParams] = useSearchParams()

  const [partners, setPartners] = useState<Partner[]>([])

  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)

  const [success, setSuccess] = useState('')

  const [error, setError] = useState('')

  const [showModal, setShowModal] = useState(false)

  const [editPartner, setEditPartner] = useState<Partner | null>(null)



  const load = useCallback(async () => {

    setLoading(true)

    setError('')

    const res = await window.api.partners.listWithDebtBalance({

      search: search.trim() || undefined

    })

    setLoading(false)

    if (res.success && res.data) setPartners(res.data)

    else setError(res.error ?? 'Üyeler yüklenemedi')

  }, [search])



  useEffect(() => {

    load()

  }, [load])



  useEffect(() => {

    if (searchParams.get('action') === 'new') {

      setEditPartner(null)

      setShowModal(true)

      setSearchParams({}, { replace: true })

    }

  }, [searchParams, setSearchParams])



  const openDetail = (partnerId: number): void => {

    navigate(`/uyeler/${partnerId}`)

  }



  const openEdit = async (partner: Partner): Promise<void> => {

    const res = await window.api.partners.get(partner.id)

    if (res.success && res.data) {

      setEditPartner(res.data)

      setShowModal(true)

      return

    }

    setEditPartner(partner)

    setShowModal(true)

  }



  const handleDelete = async (partner: Partner): Promise<void> => {

    const previewRes = await window.api.partners.getDeletePreview(partner.id)

    if (!previewRes.success || !previewRes.data) {

      alert(previewRes.error ?? 'Üye silinemedi.')

      return

    }



    const { has_records } = previewRes.data

    const confirmMessage = has_records

      ? 'Bu üyeye ait aidat ve ödeme kayıtları var. Üyeyi silerseniz bu kayıtlar da silinir. Devam etmek istiyor musunuz?'

      : 'Bu üye silinecek. Devam etmek istiyor musunuz?'



    if (!confirm(confirmMessage)) return



    const deleteRes = await window.api.partners.delete(partner.id)

    if (deleteRes.success) {

      setSuccess(deleteRes.data?.message ?? 'Üye silindi.')

      load()

    } else {

      alert(deleteRes.error ?? 'Üye silinemedi.')

    }

  }



  return (

    <div className="simple-members-page">

      {success && (

        <div className="alert alert-success" onAnimationEnd={() => setSuccess('')}>

          {success}

        </div>

      )}

      {error && <div className="alert alert-error">{error}</div>}



      <DataPanel

        title="Üyeler"

        subtitle="Kayıtlı kooperatif üyeleri"

        actions={

          <button

            type="button"

            className="btn btn-sm btn-primary"

            onClick={() => {

              setEditPartner(null)

              setShowModal(true)

            }}

          >

            + Yeni Üye

          </button>

        }

        noPadding

      >

        <TableToolbar meta={`${partners.length} üye`}>

          <input

            className="field-input field-input--search"

            placeholder="Üye no, ad, telefon..."

            value={search}

            onChange={(e) => setSearch(e.target.value)}

          />

        </TableToolbar>



        {loading ? (

          <div className="page-loading">Üyeler yükleniyor...</div>

        ) : partners.length === 0 ? (

          <EmptyState message="Kayıtlı üye bulunamadı." compact />

        ) : (

          <div className="table-wrap">

            <table className="data-table simple-members-table">

              <thead>

                <tr>

                  <th>Üye No</th>

                  <th>Ad Soyad / Ünvan</th>

                  <th>Telefon</th>

                  <th className="simple-members-table__hide-narrow">E-posta</th>

                  <th className="simple-members-table__hide-narrow">İl / İlçe</th>

                  <th className="simple-members-table__hide-narrow">Giriş Tarihi</th>

                  <th>Durum</th>

                  <th className="text-right">Bakiye</th>

                  <th className="text-center simple-members-table__actions-col">İşlem</th>

                </tr>

              </thead>

              <tbody>

                {partners.map((p) => (

                  <tr key={p.id}>

                    <td className="cell-mono">{p.partner_no}</td>

                    <td>{p.full_name}</td>

                    <td>{p.phone || '—'}</td>

                    <td className="cell-ellipsis simple-members-table__hide-narrow">{p.email || '—'}</td>

                    <td className="simple-members-table__hide-narrow">{cityDistrict(p)}</td>

                    <td className="simple-members-table__hide-narrow">

                      {p.join_date ? formatDate(p.join_date) : '—'}

                    </td>

                    <td>

                      <StatusBadge active={p.is_active === 1} />

                    </td>

                    <td className="money text-right debit">

                      {formatMoney(p.debt_balance ?? p.balance ?? 0)}

                    </td>

                    <td className="text-center">

                      <div className="row-actions">

                        <button type="button" className="btn btn-xs" onClick={() => openDetail(p.id)}>

                          Detay

                        </button>

                        <button type="button" className="btn btn-xs" onClick={() => openEdit(p)}>

                          Düzenle

                        </button>

                        <button type="button" className="btn btn-xs btn-danger" onClick={() => handleDelete(p)}>

                          Sil

                        </button>

                      </div>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

      </DataPanel>



      {showModal && (

        <PartnerFormModal

          partner={editPartner}

          onClose={() => {

            setShowModal(false)

            setEditPartner(null)

          }}

          onSaved={() => {

            const wasEdit = !!editPartner

            setShowModal(false)

            setEditPartner(null)

            setSuccess(wasEdit ? 'Üye güncellendi.' : 'Yeni üye eklendi.')

            load()

          }}

        />

      )}

    </div>

  )

}



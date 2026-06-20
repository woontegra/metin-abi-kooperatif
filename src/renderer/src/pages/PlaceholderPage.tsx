import DataPanel from '../components/ui/DataPanel'
import EmptyState from '../components/ui/EmptyState'

interface PlaceholderPageProps {
  title: string
  description: string
}

export default function PlaceholderPage({ title, description }: PlaceholderPageProps): JSX.Element {
  return (
    <DataPanel title={title}>
      <EmptyState
        title="Modül hazırlanıyor"
        message={description}
      />
      <p className="placeholder-note">
        Bu modül bir sonraki geliştirme aşamasında aktif edilecektir. Mevcut verileriniz güvende
        tutulmaktadır.
      </p>
    </DataPanel>
  )
}

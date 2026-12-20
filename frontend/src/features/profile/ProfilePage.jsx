import { PageHeader } from '../../components/ui/PageHeader'
import { vi } from '../../i18n/vi'
import { AllergySection } from './AllergySection'
import { PreferencesSection } from './PreferencesSection'
import { ProfileForm } from './ProfileForm'

// Route /me/profile nằm trong RequireAuth. Các phần lưu riêng, mỗi phần tự tải và tự báo lỗi.
export default function ProfilePage() {
  return (
    <>
      <PageHeader title={vi.profile.title} subtitle={vi.profile.subtitle} />
      <div className="max-w-3xl">
        <ProfileForm />
        <PreferencesSection />
        <AllergySection />
      </div>
    </>
  )
}

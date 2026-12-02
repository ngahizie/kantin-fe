import { ShieldAlert } from 'lucide-react'
import { BackofficeHeader } from '@/components/layout/backoffice-header'
import { Main } from '@/components/layout/main'
import {
  CanteenEmptyIllustration,
  CanteenTopAccent,
} from '@/components/shared/canteen-decorations'
import { Skeleton } from '@/components/ui/skeleton'
import { useRoleStore } from '@/stores/use-role-store'
import { PengelolaDashboard } from './components/pengelola-dashboard'
import { TuDashboard } from './components/tu-dashboard'
import { BendaharaDashboard } from './components/bendahara-dashboard'
import { AdminDashboard } from './components/admin-dashboard'
import { KepsekDashboard } from './components/kepsek-dashboard'

export function DashboardPage() {
  const { currentRole } = useRoleStore()

  const renderDashboardByRole = () => {
    if (!currentRole) {
      return (
        <div className='space-y-6' data-testid='dashboard-role-skeleton'>
          <div className='space-y-2'>
            <Skeleton className='h-8 w-56' />
            <Skeleton className='h-4 w-80' />
          </div>
          <div className='grid gap-4 md:grid-cols-2 lg:grid-cols-4'>
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className='h-28 w-full rounded-xl' />
            ))}
          </div>
          <Skeleton className='h-64 w-full rounded-xl' />
        </div>
      )
    }

    switch (currentRole) {
      case 'pengelola':
        return <PengelolaDashboard />
      case 'tu':
        return <TuDashboard />
      case 'bendahara':
        return <BendaharaDashboard />
      case 'admin':
        return <AdminDashboard />
      case 'kepsek':
        return <KepsekDashboard />
      default:
        return (
          <div className='flex flex-col items-center justify-center py-16 text-center space-y-4' data-testid='unauthorized-role-fallback'>
            <CanteenEmptyIllustration variant='forbidden' />
            <div className='rounded-full bg-destructive/10 p-3 text-destructive'>
              <ShieldAlert className='h-6 w-6' />
            </div>
            <div className='space-y-2'>
              <h3 className='text-lg font-semibold tracking-tight'>Akses Tidak Dikenal</h3>
              <p className='text-sm text-muted-foreground max-w-sm'>
                Peran akun Anda tidak memiliki izin untuk melihat dashboard ini.
              </p>
            </div>
          </div>
        )
    }
  }

  return (
    <>
      {/* Top Header Shell dengan breadcrumb, sekolah, modul status, search & profil */}
      <BackofficeHeader />
      <CanteenTopAccent variant='line' />

      <Main className='space-y-6'>
        {renderDashboardByRole()}
      </Main>
    </>
  )
}

import { ShieldAlert } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { getRoleLabel } from '@/lib/role-utils'
import { useAuthStore } from '@/stores/auth-store'
import { useRoleStore } from '@/stores/use-role-store'

interface LaporanForbiddenStateProps {
  reportTitle?: string
}

/**
 * Tampilan state khusus HTTP 403 pada halaman laporan agar pengguna memahami
 * hak akses peran aktifnya tanpa toast ganda yang membingungkan.
 */
export function LaporanForbiddenState({
  reportTitle,
}: LaporanForbiddenStateProps) {
  const { currentRole, userEmail } = useRoleStore()
  const { user } = useAuthStore().auth
  const activeRole = currentRole || user?.currentRole || null
  const roleLabel = activeRole
    ? getRoleLabel(activeRole, user?.roles, user?.username || userEmail)
    : 'Belum Diketahui'

  return (
    <Card
      className='border-amber-500/40 bg-amber-500/5'
      data-testid='laporan-forbidden-state'
    >
      <CardContent className='flex flex-col items-center justify-center gap-3 py-12 text-center'>
        <div className='rounded-full bg-amber-500/15 p-3 text-amber-700 dark:text-amber-300'>
          <ShieldAlert className='size-7' />
        </div>
        <div className='space-y-1.5'>
          <h2 className='text-base font-semibold text-foreground'>
            Anda tidak berhak melihat laporan ini
          </h2>
          <p className='max-w-md text-sm text-muted-foreground'>
            Peran aktif Anda saat ini (<strong className='text-foreground'>{roleLabel}</strong>) tidak memiliki izin untuk mengakses{' '}
            {reportTitle || 'halaman laporan ini'}.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

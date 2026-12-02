import { useNavigate, useRouter } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import {
  CanteenEmptyIllustration,
  CanteenPatternBackground,
} from '@/components/shared/canteen-decorations'
import { useRobotsNoindex } from '@/hooks/useRobotsNoindex'

export function UnauthorisedError() {
  useRobotsNoindex()
  const navigate = useNavigate()
  const { history } = useRouter()

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 2) {
      history.go(-1)
    } else {
      navigate({ to: '/' })
    }
  }

  return (
    <div className='relative h-svh overflow-hidden bg-background text-foreground'>
      <CanteenPatternBackground variant='rich' />
      <div className='relative z-10 m-auto flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center'>
        <CanteenEmptyIllustration variant='forbidden' className='mb-2' />
        <h1 className='text-[7rem] leading-tight font-bold tabular-nums'>401</h1>
        <span className='font-semibold text-lg'>Akses Tidak Sah</span>
        <p className='text-center text-sm text-muted-foreground max-w-md'>
          Sesi Anda mungkin telah kedaluwarsa atau belum memiliki otorisasi. Silakan masuk kembali dengan akun yang sesuai untuk melanjutkan.
        </p>
        <div className='mt-6 flex flex-wrap justify-center gap-3'>
          <Button variant='outline' onClick={handleBack}>
            Kembali
          </Button>
          <Button variant='secondary' onClick={() => navigate({ to: '/' })}>
            Kembali ke Beranda
          </Button>
          <Button onClick={() => navigate({ to: '/sign-in' })}>
            Masuk Kembali
          </Button>
        </div>
      </div>
    </div>
  )
}

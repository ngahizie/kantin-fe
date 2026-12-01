import { useRef } from 'react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { idleRedirect } from '@/lib/idle-timeout'
import { useAuthStore } from '@/stores/auth-store'
import { useCartStore } from '@/stores/use-cart-store'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'

export function IdleTimeoutDialog() {
  const open = useIdleDialogStore((s) => s.open)
  const holderName = useIdleDialogStore((s) => s.holderName)
  const roleLabel = useIdleDialogStore((s) => s.roleLabel)
  const closeDialog = useIdleDialogStore((s) => s.closeDialog)
  const confirmBtnRef = useRef<HTMLButtonElement>(null)

  const handleConfirm = () => {
    useCartStore.getState().clearCart()
    useAuthStore.getState().auth.reset()
    closeDialog()
    idleRedirect.toSignIn()
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={() => {
        // Memblokir penutupan dialog sampai pengguna menekan tombol Masuk Kembali
      }}
      role='dialog'
      hideCancel
      title='Sesi Berakhir'
      desc={`Sesi berakhir karena terlalu lama tidak ada aktivitas. Perangkat ini sebelumnya dipegang oleh ${holderName} sebagai ${roleLabel}. Silakan masuk kembali.`}
      confirmText='Masuk Kembali'
      confirmBtnRef={confirmBtnRef}
      onOpenAutoFocus={(e) => {
        e.preventDefault()
        confirmBtnRef.current?.focus()
      }}
      onEscapeKeyDown={(e) => {
        // Memblokir penutupan otomatis lewat tombol Escape
        e.preventDefault()
      }}
      handleConfirm={handleConfirm}
      className='sm:max-w-md'
    />
  )
}

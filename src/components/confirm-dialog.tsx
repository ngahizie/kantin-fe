import { cn } from '@/lib/utils'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  disabled?: boolean
  desc: React.JSX.Element | string
  cancelBtnText?: string
  cancelBtnClassName?: string
  confirmBtnClassName?: string
  confirmBtnRef?: React.Ref<HTMLButtonElement>
  hideCancel?: boolean
  role?: 'dialog' | 'alertdialog'
  confirmText?: React.ReactNode
  destructive?: boolean
  isLoading?: boolean
  className?: string
  children?: React.ReactNode
  onOpenAutoFocus?: (e: Event) => void
  onEscapeKeyDown?: (e: KeyboardEvent) => void
} & (
  | { form: string; handleConfirm?: undefined }
  | { form?: undefined; handleConfirm: () => void }
)

export function ConfirmDialog(props: ConfirmDialogProps) {
  const {
    title,
    desc,
    children,
    className,
    confirmText,
    cancelBtnText,
    cancelBtnClassName,
    confirmBtnClassName,
    confirmBtnRef,
    hideCancel = false,
    role,
    destructive,
    isLoading,
    disabled = false,
    form,
    handleConfirm,
    onOpenAutoFocus,
    onEscapeKeyDown,
    ...actions
  } = props
  return (
    <AlertDialog {...actions}>
      <AlertDialogContent
        role={role}
        className={cn(className && className)}
        onOpenAutoFocus={onOpenAutoFocus ?? ((e) => e.preventDefault())}
        onEscapeKeyDown={onEscapeKeyDown}
      >
        <AlertDialogHeader className='text-start'>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{desc}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          {!hideCancel && (
            <AlertDialogCancel className={cancelBtnClassName} disabled={isLoading}>
              {cancelBtnText ?? 'Batal'}
            </AlertDialogCancel>
          )}
          <Button
            ref={confirmBtnRef}
            type={form ? 'submit' : 'button'}
            form={form}
            onClick={handleConfirm}
            variant={destructive ? 'destructive' : 'default'}
            className={confirmBtnClassName}
            disabled={disabled || isLoading}
          >
            {confirmText ?? 'Lanjutkan'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

import { BarcodeCameraDialog } from '@/components/shared/barcode-camera-dialog'
import type { CartItem } from '@/stores/use-cart-store'
import type { TapTransaksiData } from '../api/kasir-api'
import {
  getOwnedPendingTapIds,
  isPendingTapOwnedByCurrentSession,
} from '../pending-tap-session'
import type {
  ReceiptData,
  RekapSesiData,
  SesiKasirData,
  TransaksiSesiItem,
} from '../types'
import { CekSaldoModal } from './cek-saldo-modal'
import { CloseSessionModal } from './close-session-modal'
import { KasirConfirmManualDialog } from './kasir-confirm-manual-dialog'
import { ManualRfidModal } from './manual-rfid-modal'
import { PendingTapDialog } from './pending-tap-dialog'
import { ReceiptDialog } from './receipt-dialog'
import { SessionHistoryModal } from './session-history-modal'
import { StokMinusConfirmDialog } from './stok-minus-confirm-dialog'
import { StudentFeedbackModal } from './student-feedback-modal'
import {
  TransactionErrorModal,
  type TransactionErrorInfo,
} from './transaction-error-modal'

interface KasirPosModalsProps {
  cekSaldoOpen: boolean
  onCekSaldoOpenChange: (open: boolean) => void
  manualRfidOpen: boolean
  onManualRfidOpenChange: (open: boolean) => void
  onProcessTap: (uid: string) => void
  isProcessing: boolean
  studentModalOpen: boolean
  onStudentModalOpenChange: (open: boolean) => void
  successData: TapTransaksiData | null
  onTransactionComplete: () => void
  durasiFotoDetik: number
  receiptModalOpen: boolean
  onReceiptModalOpenChange: (open: boolean) => void
  receiptData: ReceiptData | null
  confirmManualOpen: boolean
  onConfirmManualOpenChange: (open: boolean) => void
  pendingCashAmount: number | null
  pendingScannedUid: string | null
  totalItemsCount: number
  totalHarga: number
  onCancelConfirmManual: () => void
  onConfirmManual: () => void
  stokMinusConfirmOpen: boolean
  onStokMinusConfirmOpenChange: (open: boolean) => void
  minusItemsInCart: CartItem[]
  onCancelStokMinus: () => void
  onConfirmStokMinus: (alasan: string) => void
  pendingTapDialogOpen: boolean
  onPendingTapDialogOpenChange: (open: boolean) => void
  pendingTaps: TapTransaksiData[]
  onConfirmPendingTap: (pendingId: number) => Promise<void>
  onCancelPendingTap: (pendingId: number) => Promise<void>
  isPendingActionProcessing: boolean
  pendingTapError: string | null
  currentUserId?: string | number | null
  sesi: SesiKasirData | null
  errorModalOpen: boolean
  onErrorModalOpenChange: (open: boolean) => void
  errorInfo: TransactionErrorInfo | null
  onRetryTransient?: () => void
  historyModalOpen: boolean
  onHistoryModalOpenChange: (open: boolean) => void
  transactions: TransaksiSesiItem[]
  namaKantin: string
  titikKasirNama: string | null
  isHistoryLoading: boolean
  isSessionClosed: boolean
  isOnline: boolean
  onTransactionRefunded: () => void
  cameraScannerOpen: boolean
  onCameraScannerOpenChange: (open: boolean) => void
  onBarcodeScan: (code: string) => void
  closeSessionModalOpen: boolean
  onCloseSessionModalOpenChange: (open: boolean) => void
  rekapSesi: RekapSesiData | null
  onSessionClosed: (closedSesi?: SesiKasirData) => void
}

export function KasirPosModals({
  cekSaldoOpen,
  onCekSaldoOpenChange,
  manualRfidOpen,
  onManualRfidOpenChange,
  onProcessTap,
  isProcessing,
  studentModalOpen,
  onStudentModalOpenChange,
  successData,
  onTransactionComplete,
  durasiFotoDetik,
  receiptModalOpen,
  onReceiptModalOpenChange,
  receiptData,
  confirmManualOpen,
  onConfirmManualOpenChange,
  pendingCashAmount,
  pendingScannedUid,
  totalItemsCount,
  totalHarga,
  onCancelConfirmManual,
  onConfirmManual,
  stokMinusConfirmOpen,
  onStokMinusConfirmOpenChange,
  minusItemsInCart,
  onCancelStokMinus,
  onConfirmStokMinus,
  pendingTapDialogOpen,
  onPendingTapDialogOpenChange,
  pendingTaps,
  onConfirmPendingTap,
  onCancelPendingTap,
  isPendingActionProcessing,
  pendingTapError,
  currentUserId,
  sesi,
  errorModalOpen,
  onErrorModalOpenChange,
  errorInfo,
  onRetryTransient,
  historyModalOpen,
  onHistoryModalOpenChange,
  transactions,
  namaKantin,
  titikKasirNama,
  isHistoryLoading,
  isSessionClosed,
  isOnline,
  onTransactionRefunded,
  cameraScannerOpen,
  onCameraScannerOpenChange,
  onBarcodeScan,
  closeSessionModalOpen,
  onCloseSessionModalOpenChange,
  rekapSesi,
  onSessionClosed,
}: KasirPosModalsProps) {
  return (
    <>
      <CekSaldoModal open={cekSaldoOpen} onOpenChange={onCekSaldoOpenChange} />

      <ManualRfidModal
        open={manualRfidOpen}
        onOpenChange={onManualRfidOpenChange}
        onScan={onProcessTap}
        isProcessing={isProcessing}
      />

      <StudentFeedbackModal
        key={
          successData?.transaksi_id ||
          successData?.transaksiId ||
          'student-modal'
        }
        open={studentModalOpen}
        onOpenChange={onStudentModalOpenChange}
        data={successData}
        onComplete={onTransactionComplete}
        durasiDetik={durasiFotoDetik}
      />

      <ReceiptDialog
        open={receiptModalOpen}
        onOpenChange={onReceiptModalOpenChange}
        receipt={receiptData}
      />

      <KasirConfirmManualDialog
        open={confirmManualOpen}
        onOpenChange={onConfirmManualOpenChange}
        pendingCashAmount={pendingCashAmount}
        pendingScannedUid={pendingScannedUid}
        totalItemsCount={totalItemsCount}
        totalHarga={totalHarga}
        isProcessing={isProcessing}
        onCancel={onCancelConfirmManual}
        onConfirm={onConfirmManual}
      />

      <StokMinusConfirmDialog
        open={stokMinusConfirmOpen}
        onOpenChange={onStokMinusConfirmOpenChange}
        minusItems={minusItemsInCart}
        isProcessing={isProcessing}
        onCancel={onCancelStokMinus}
        onConfirm={onConfirmStokMinus}
      />

      <PendingTapDialog
        open={pendingTapDialogOpen}
        onOpenChange={onPendingTapDialogOpenChange}
        pendingTaps={pendingTaps}
        onConfirm={onConfirmPendingTap}
        onCancel={onCancelPendingTap}
        isSubmitting={isPendingActionProcessing}
        errorMessage={pendingTapError}
        isOtherSession={Boolean(
          pendingTaps[0] &&
            !isPendingTapOwnedByCurrentSession(pendingTaps[0], {
              ownedPendingIds: getOwnedPendingTapIds(
                currentUserId != null ? String(currentUserId) : null,
                sesi?.id
              ),
              currentSesiId: sesi?.id,
              currentUserId:
                currentUserId != null ? String(currentUserId) : null,
            })
        )}
      />

      <TransactionErrorModal
        open={errorModalOpen}
        onOpenChange={onErrorModalOpenChange}
        errorInfo={errorInfo}
        onRetry={onRetryTransient}
      />

      <SessionHistoryModal
        open={historyModalOpen}
        onOpenChange={onHistoryModalOpenChange}
        transactions={transactions}
        namaKantin={namaKantin}
        titikKasirNama={titikKasirNama}
        isLoading={isHistoryLoading}
        isSessionClosed={isSessionClosed}
        isOffline={!isOnline}
        onTransactionRefunded={onTransactionRefunded}
      />

      <BarcodeCameraDialog
        open={cameraScannerOpen}
        onOpenChange={onCameraScannerOpenChange}
        onDetected={onBarcodeScan}
        continuous
        title='Scan Barcode Produk (POS Kasir)'
        description='Arahkan kamera ke barcode menu untuk menambahkannya langsung ke keranjang belanja.'
      />

      <CloseSessionModal
        open={closeSessionModalOpen}
        onOpenChange={onCloseSessionModalOpenChange}
        sesi={sesi}
        rekap={rekapSesi}
        onSuccess={onSessionClosed}
      />
    </>
  )
}

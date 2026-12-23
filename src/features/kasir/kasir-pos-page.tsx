import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { ShoppingCart, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { useCartStore, type AddCartItemOptions } from '@/stores/use-cart-store'
import { useAuthStore } from '@/stores/auth-store'
import { useIdleDialogStore } from '@/stores/use-idle-dialog-store'
import { usePengaturanStore } from '@/stores/use-pengaturan-store'
import { formatRupiah } from '@/lib/formatters'
import { subscribeKatalogChanges } from '@/lib/katalog-sync'
import { useBeepAudio } from '@/hooks/use-beep-audio'
import { useRfidScanner } from '@/hooks/use-rfid-scanner'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { OfflineBanner } from '@/components/shared/offline-banner'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  findMenuByBarcodeExact,
  matchesMenuSearchQuery,
} from '@/features/katalog/menu-utils'
import type { MenuItem } from '@/features/katalog/types'
import {
  kasirApi,
  generateIdempotencyKey,
  type TapTransaksiData,
} from './api/kasir-api'
import { logKasirAuditEvent } from './api/kasir-audit'
import type {
  ReceiptData,
  ReceiptLineItem,
  MetodeBayarKasir,
} from './types'
import { evaluateCashPayment } from './cash-payment'
import { CartSidebar } from './components/cart-sidebar'
import { MenuGrid } from './components/menu-grid'
import { type TransactionErrorInfo } from './components/transaction-error-modal'
import { KasirPosHeader } from './components/kasir-pos-header'
import { KasirPosModals } from './components/kasir-pos-modals'
import { useKasirPendingTaps } from './hooks/use-kasir-pending-taps'
import { useKasirSession } from './hooks/use-kasir-session'
import {
  buildKasirReceiptData,
  extractKasirTransactionError,
  type PendingRetryTransaction,
} from './kasir-pos-utils'

export const KasirPosPage: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedKategoriId, setSelectedKategoriId] = useState<number | null>(
    null
  )
  const [mobileCartOpen, setMobileCartOpen] = useState(false)

  // Pengaturan operasional & Titik Kasir store
  const {
    pengaturan,
    fetchPengaturan,
    fetchTitikKasir,
    activeTitikKasirId,
    getActiveTitikKasir,
  } = usePengaturanStore()

  // Online Status & Sesi Kasir Harian
  const isOnline = useOnlineStatus()
  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [closeSessionModalOpen, setCloseSessionModalOpen] = useState(false)

  // Modals & Transaksi state
  const [metodeBayar, setMetodeBayar] = useState<MetodeBayarKasir>('SALDO')
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false)
  const [manualRfidOpen, setManualRfidOpen] = useState(false)
  const [cekSaldoOpen, setCekSaldoOpen] = useState(false)
  const [studentModalOpen, setStudentModalOpen] = useState(false)
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const [errorModalOpen, setErrorModalOpen] = useState(false)
  const [confirmManualOpen, setConfirmManualOpen] = useState(false)
  const [stokMinusConfirmOpen, setStokMinusConfirmOpen] = useState(false)
  const [confirmedAlasanStokMinus, setConfirmedAlasanStokMinus] = useState<string | null>(null)
  const [pendingScannedUid, setPendingScannedUid] = useState<string | null>(null)
  const [pendingCashAmount, setPendingCashAmount] = useState<number | null>(null)
  const [successData, setSuccessData] = useState<TapTransaksiData | null>(null)
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null)
  const [errorInfo, setErrorInfo] = useState<TransactionErrorInfo | null>(null)
  const [pendingRetry, setPendingRetry] = useState<PendingRetryTransaction | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const processingLockRef = useRef(false)
  const tapCompletedRef = useRef(false)
  const isPendingConfirmFlowRef = useRef(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const { items, addItem, getItemQty, totalItems, totalHarga, clearCart, setCartOwner } =
    useCartStore()
  const { auth } = useAuthStore()
  const { playSuccess, playError } = useBeepAudio()

  const loadPendingTapsRef = useRef<
    (autoOpenIfPresent?: boolean, sesiIdOverride?: number | null) => Promise<void>
  >(async () => {})

  const {
    menus,
    kategoris,
    loading,
    sesi,
    sesiIdRef,
    isSessionClosed,
    rekapSesi,
    transactions,
    isHistoryLoading,
    loadSesiData,
    handleSessionClosed,
    loadKatalogData,
  } = useKasirSession({
    activeTitikKasirId,
    userId: auth.user?.userId,
    clearCart,
    setCartOwner,
    fetchPengaturan,
    fetchTitikKasir,
    isBackgroundSyncPaused:
      isProcessing ||
      studentModalOpen ||
      receiptModalOpen ||
      confirmManualOpen ||
      stokMinusConfirmOpen ||
      closeSessionModalOpen ||
      historyModalOpen ||
      cekSaldoOpen,
    onSessionLoaded: (sesiId) => loadPendingTapsRef.current(true, sesiId),
  })

  // Bangun payload struk dari hasil tap/konfirmasi yang sudah final
  const buildReceiptData = useCallback(
    (
      result: TapTransaksiData,
      snapshotItems: ReceiptLineItem[],
      fallbackMetode: MetodeBayarKasir = 'SALDO'
    ): ReceiptData =>
      buildKasirReceiptData({
        result,
        snapshotItems,
        fallbackMetode,
        namaKantin: pengaturan.namaKantin,
        activeTitikNama: getActiveTitikKasir()?.nama,
        sesi,
      }),
    [getActiveTitikKasir, pengaturan.namaKantin, sesi]
  )

  const handlePendingConfirmSuccess = useCallback(
    (confirmed: TapTransaksiData, snapshotItems: ReceiptLineItem[]) => {
      const nextReceipt = buildReceiptData(confirmed, snapshotItems, 'SALDO')
      playSuccess()
      tapCompletedRef.current = false
      isPendingConfirmFlowRef.current = true
      setReceiptModalOpen(false)
      setReceiptData(nextReceipt)
      setSuccessData(confirmed)
      setStudentModalOpen(true)
    },
    [buildReceiptData, playSuccess]
  )

  const {
    pendingTaps,
    pendingTapDialogOpen,
    setPendingTapDialogOpen,
    isPendingActionProcessing,
    pendingTapError,
    setPendingTapError,
    loadPendingTaps,
    registerPendingTap,
    handleConfirmPendingTap,
    handleCancelPendingTap,
  } = useKasirPendingTaps({
    sesiIdRef,
    items,
    onConfirmSuccess: handlePendingConfirmSuccess,
    onErrorAudio: playError,
  })

  useEffect(() => {
    loadPendingTapsRef.current = loadPendingTaps
  }, [loadPendingTaps])

  // Sinkronisasi otomatis saat ada pembaruan pengaturan kantin dari tab lain
  useEffect(() => {
    const unsubscribe = subscribeKatalogChanges((evt) => {
      if (evt.reason === 'kasir' && !useIdleDialogStore.getState().open) {
        void fetchPengaturan({ silent: true, skipIdleActivity: true })
      }
    })
    return () => unsubscribe()
  }, [fetchPengaturan])

  // Cek apakah waktu saat ini telah melewati batas jam tutup kasir otomatis (diperbarui tiap menit)
  const [minuteTick, setMinuteTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => {
      setMinuteTick((t) => t + 1)
    }, 60_000)
    return () => clearInterval(timer)
  }, [])

  const isPastClosingTime = useMemo(() => {
    void minuteTick
    const jamTutup = pengaturan.jamTutupOtomatis || '23:59'
    const [targetH, targetM] = jamTutup.split(':').map(Number)
    if (isNaN(targetH) || isNaN(targetM)) return false
    const now = new Date()
    const currentMinutes = now.getHours() * 60 + now.getMinutes()
    const targetMinutes = targetH * 60 + targetM
    return currentMinutes >= targetMinutes
  }, [pengaturan.jamTutupOtomatis, minuteTick])

  // Shortcut keyboard: tombol '/' untuk fokus input search, 'Escape' untuk bersihkan / blur
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if (
        e.key === 'Escape' &&
        document.activeElement === searchInputRef.current
      ) {
        if (searchQuery) {
          setSearchQuery('')
        } else {
          searchInputRef.current?.blur()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [searchQuery])

  // Filter menu berdasarkan kategori & pencarian
  const filteredMenus = useMemo(() => {
    return menus.filter((item) => {
      if (!item.aktif) return false

      if (
        selectedKategoriId !== null &&
        item.kategoriId !== selectedKategoriId
      ) {
        return false
      }

      if (searchQuery.trim()) {
        return matchesMenuSearchQuery(item, searchQuery)
      }

      return true
    })
  }, [menus, selectedKategoriId, searchQuery])

  // Hitung jumlah item per kategori
  const kategoriCounts = useMemo(() => {
    const map = new Map<number, number>()
    menus.forEach((m) => {
      if (m.aktif && m.kategoriId) {
        map.set(m.kategoriId, (map.get(m.kategoriId) || 0) + 1)
      }
    })
    return map
  }, [menus])

  // Daftar item bertanda jual melebihi catatan stok (C.1)
  const minusItemsInCart = useMemo(
    () => items.filter((it) => Boolean(it.jualMelebihiCatatan)),
    [items]
  )

  // Handler tambah menu ke keranjang (mendukung penambahan melewati catatan stok saat barang ada di gudang)
  const handleAddToCart = useCallback(
    (menu: MenuItem, options?: AddCartItemOptions) => {
      const availableStock = menu.stokBerjalan ?? 0
      const currentQty = getItemQty(menu.id)
      const shouldAllowExceed =
        Boolean(options?.jualMelebihiCatatan) || currentQty >= availableStock
      const res = addItem(
        menu,
        1,
        shouldAllowExceed ? { jualMelebihiCatatan: true } : options
      )
      if (!res.success) {
        toast.warning(res.reason || 'Tidak dapat menambahkan menu')
      }
      return res.success
    },
    [addItem, getItemQty]
  )

  // Handler scan barcode produk (input + Enter maupun pemindai kamera)
  const handleBarcodeScan = useCallback(
    (rawCode: string) => {
      const lookup = findMenuByBarcodeExact(menus, rawCode)
      if (lookup.status === 'empty') return

      if (isSessionClosed) {
        playError()
        toast.warning('Sesi kasir sudah ditutup. Tidak dapat menambahkan barang.')
        setSearchQuery('')
        return
      }

      if (lookup.status === 'found') {
        const added = handleAddToCart(lookup.menu)
        if (added) {
          playSuccess()
          toast.success(`Ditambahkan: ${lookup.menu.nama}`)
        }
        setSearchQuery('')
        return
      }

      playError()
      if (lookup.status === 'inactive') {
        toast.error(`Menu "${lookup.menu.nama}" sedang nonaktif dan tidak dapat dijual.`)
      } else {
        toast.error(`Barcode "${lookup.code}" tidak ditemukan di katalog.`)
      }
      setSearchQuery('')
    },
    [menus, isSessionClosed, handleAddToCart, playSuccess, playError]
  )

  // Handler reset semua filter
  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedKategoriId(null)
  }

  // Eksekusi transaksi tap RFID ke backend
  const executeTapTransaction = useCallback(
    async (
      scannedUid: string,
      alasanStokMinusOverride?: string,
      reuseIdempotencyKey?: string
    ) => {
      const cleanUid = scannedUid.trim().toUpperCase()
      if (!cleanUid || processingLockRef.current || isProcessing) return

      const targetTitikKasirId = activeTitikKasirId ?? sesi?.titikKasirId
      if (!targetTitikKasirId || targetTitikKasirId <= 0) {
        toast.warning('Titik kasir belum dipilih. Silakan pilih titik kasir terlebih dahulu.')
        return
      }

      const idempotencyKey = reuseIdempotencyKey ?? generateIdempotencyKey()
      const hasMarkedMinus = items.some((it) => Boolean(it.jualMelebihiCatatan))
      const alasanStokMinus = hasMarkedMinus
        ? (alasanStokMinusOverride ?? confirmedAlasanStokMinus ?? undefined)
        : undefined
      setPendingRetry(null)
      processingLockRef.current = true
      setIsProcessing(true)

      try {
        const result = await kasirApi.prosesTap({
          rfidUid: cleanUid,
          metodeBayar: 'SALDO',
          items: items.map((it) => ({
            menuId: it.menu.id,
            qty: it.qty,
          })),
          idempotencyKey,
          titikKasirId: targetTitikKasirId,
          ...(hasMarkedMinus
            ? {
                izinkanStokMinus: true,
                ...(alasanStokMinus ? { alasanStokMinus } : {}),
              }
            : {}),
        })

        const snapshotItems: ReceiptLineItem[] = items.map((it) => ({
          menuId: it.menu.id,
          namaMenu: it.menu.nama,
          qty: it.qty,
          hargaSatuan: it.menu.hargaJual,
          subtotal: it.subtotal,
        }))

        // Mode Konfirmasi Manual (Issue #220): backend menyimpan tap sebagai pending & belum memotong saldo/stok
        if (result.menungguKonfirmasi && result.pendingId) {
          registerPendingTap(result, snapshotItems, auth.user?.userId, sesi?.id)
          setManualRfidOpen(false)
          setMobileCartOpen(false)
          toast.info('Tap menunggu konfirmasi petugas. Saldo dan stok belum dipotong.')
          return
        }

        const nextReceipt = buildReceiptData(result, snapshotItems, 'SALDO')

        // Transaksi Sukses: kosongkan keranjang segera agar navigasi SPA di tengah countdown tidak menyisakan item terbayar
        playSuccess()
        clearCart()
        tapCompletedRef.current = false
        isPendingConfirmFlowRef.current = false
        setReceiptModalOpen(false)
        setReceiptData(nextReceipt)
        setSuccessData(result)
        setStudentModalOpen(true)
        setMobileCartOpen(false)
        setManualRfidOpen(false)
      } catch (err: unknown) {
        // Transaksi Gagal (Validasi 6 Tahap atau HTTP 503/timeout BE #449)
        playError()
        const info = extractKasirTransactionError(
          err,
          'Terjadi kesalahan saat memproses transaksi tap',
          cleanUid
        )

        if (info.isTransient) {
          setPendingRetry({
            type: 'SALDO',
            uid: cleanUid,
            alasanStokMinus,
            idempotencyKey,
          })
        }
        setErrorInfo({ ...info, metodeBayar: 'SALDO' })
        setErrorModalOpen(true)

        void logKasirAuditEvent({
          action: 'TRANSAKSI_GAGAL',
          titikKasirId: targetTitikKasirId,
          sesiId: sesi?.id,
          detail: {
            alasan: info.message,
            kekurangan: info.kekurangan,
            metodeBayar: 'SALDO',
          },
        })
      } finally {
        processingLockRef.current = false
        setIsProcessing(false)
        setConfirmedAlasanStokMinus(null)
      }
    },
    [
      items,
      isProcessing,
      activeTitikKasirId,
      auth.user,
      sesi,
      confirmedAlasanStokMinus,
      registerPendingTap,
      buildReceiptData,
      clearCart,
      playSuccess,
      playError,
    ]
  )

  // Handler proses tap RFID: cek konfirmasi stok minus, lalu kirim ke backend (konfirmasi manual ditangani via pendingId BE)
  const handleProcessTap = useCallback(
    async (scannedUid: string) => {
      const cleanUid = scannedUid.trim().toUpperCase()
      if (!isOnline) {
        playError()
        toast.error('Offline - transaksi tidak tersedia saat koneksi terputus')
        return
      }

      if (isSessionClosed) {
        playError()
        toast.error('Sesi kasir hari ini telah ditutup. Transaksi baru tidak diizinkan.')
        return
      }

      if (!cleanUid || processingLockRef.current || isProcessing) return

      if (items.length === 0) {
        playError()
        toast.warning(
          'Keranjang belanja kosong! Pilih menu makanan atau minuman terlebih dahulu.'
        )
        return
      }

      const hasMarkedMinus = items.some((it) => Boolean(it.jualMelebihiCatatan))
      if (hasMarkedMinus && !confirmedAlasanStokMinus) {
        setPendingCashAmount(null)
        setPendingScannedUid(cleanUid)
        setStokMinusConfirmOpen(true)
        return
      }

      await executeTapTransaction(cleanUid, confirmedAlasanStokMinus ?? undefined)
    },
    [
      isOnline,
      isSessionClosed,
      items,
      isProcessing,
      confirmedAlasanStokMinus,
      executeTapTransaction,
      playError,
    ]
  )

  // Eksekusi transaksi TUNAI (Kartu Tamu / tanpa kartu, tanpa potong saldo)
  const executeCashTransaction = useCallback(
    async (
      uangDiterima: number,
      alasanStokMinusOverride?: string,
      reuseIdempotencyKey?: string
    ) => {
      if (processingLockRef.current || isProcessing) return

      const targetTitikKasirId = activeTitikKasirId ?? sesi?.titikKasirId
      if (!targetTitikKasirId || targetTitikKasirId <= 0) {
        toast.warning('Titik kasir belum dipilih. Silakan pilih titik kasir terlebih dahulu.')
        return
      }

      const currentTotal = totalHarga()
      const idempotencyKey = reuseIdempotencyKey ?? generateIdempotencyKey()
      const hasMarkedMinus = items.some((it) => Boolean(it.jualMelebihiCatatan))
      const alasanStokMinus = hasMarkedMinus
        ? (alasanStokMinusOverride ?? confirmedAlasanStokMinus ?? undefined)
        : undefined
      setPendingRetry(null)
      processingLockRef.current = true
      setIsProcessing(true)

      try {
        const result = await kasirApi.prosesTap({
          metodeBayar: 'TUNAI',
          uangDiterima,
          items: items.map((it) => ({
            menuId: it.menu.id,
            qty: it.qty,
          })),
          idempotencyKey,
          titikKasirId: targetTitikKasirId,
          ...(hasMarkedMinus
            ? {
                izinkanStokMinus: true,
                ...(alasanStokMinus ? { alasanStokMinus } : {}),
              }
            : {}),
        })

        const snapshotItems: ReceiptLineItem[] = items.map((it) => ({
          menuId: it.menu.id,
          namaMenu: it.menu.nama,
          qty: it.qty,
          hargaSatuan: it.menu.hargaJual,
          subtotal: it.subtotal,
        }))
        const activeTitik = getActiveTitikKasir()
        const finalTotal = Number(result.total ?? currentTotal)
        // Gunakan uangDiterima & kembalian apa adanya dari respons BE (Issue #170 / C.2e)
        const finalUangDiterima =
          result.uangDiterima !== undefined ? result.uangDiterima : null
        const finalKembalian =
          result.kembalian !== undefined ? result.kembalian : null

        const nextReceipt: ReceiptData = {
          transaksiId: Number(result.transaksiId || result.transaksi_id || 0),
          nomorStruk: result.nomorStruk || null,
          waktu: result.waktu || new Date().toISOString(),
          namaKantin: pengaturan.namaKantin || 'Kantin Sehat SKOOLIA',
          titikKasir:
            result.titikKasir ||
            activeTitik?.nama ||
            sesi?.titikKasirNama ||
            null,
          pembeliNama: result.pembeli?.nama || 'Tamu (tunai)',
          pembeliKelas: null,
          pembeliNis: null,
          pembeliFotoUrl: null,
          metodeBayar: result.metodeBayar ?? 'TUNAI',
          uangDiterima: finalUangDiterima,
          kembalian: finalKembalian,
          items: snapshotItems,
          namaItemFallback: result.namaItem,
          total: finalTotal,
          saldoSisa: null,
        }

        // Transaksi Tunai Sukses: langsung bersihkan keranjang & buka struk (tanpa modal foto siswa)
        playSuccess()
        clearCart()
        setMobileCartOpen(false)
        setReceiptData(nextReceipt)
        setReceiptModalOpen(true)
        const toastDescParts = [`Total ${formatRupiah(finalTotal)}`]
        if (finalUangDiterima !== null) {
          toastDescParts.push(`Diterima ${formatRupiah(finalUangDiterima)}`)
        }
        if (finalKembalian !== null) {
          toastDescParts.push(`Kembalian ${formatRupiah(finalKembalian)}`)
        }
        toast.success('Transaksi tunai berhasil!', {
          description: toastDescParts.join(' • '),
        })
        void loadKatalogData()
        void loadSesiData()
      } catch (err: unknown) {
        playError()
        const info = extractKasirTransactionError(
          err,
          'Terjadi kesalahan saat memproses transaksi tunai'
        )

        if (info.isTransient) {
          setPendingRetry({
            type: 'TUNAI',
            uangDiterima,
            alasanStokMinus,
            idempotencyKey,
          })
        }
        setErrorInfo({ ...info, metodeBayar: 'TUNAI' })
        setErrorModalOpen(true)

        void logKasirAuditEvent({
          action: 'TRANSAKSI_GAGAL',
          titikKasirId: targetTitikKasirId,
          sesiId: sesi?.id,
          detail: {
            alasan: info.message,
            kekurangan: info.kekurangan,
            metodeBayar: 'TUNAI',
          },
        })
      } finally {
        processingLockRef.current = false
        setIsProcessing(false)
        setConfirmedAlasanStokMinus(null)
      }
    },
    [
      isProcessing,
      totalHarga,
      items,
      activeTitikKasirId,
      getActiveTitikKasir,
      pengaturan.namaKantin,
      sesi,
      confirmedAlasanStokMinus,
      playSuccess,
      playError,
      clearCart,
      loadKatalogData,
      loadSesiData,
    ]
  )

  const handleRetryTransientTransaction = useCallback(() => {
    if (!pendingRetry) return
    const targetRetry = pendingRetry
    setErrorModalOpen(false)
    if (targetRetry.type === 'SALDO') {
      void executeTapTransaction(
        targetRetry.uid,
        targetRetry.alasanStokMinus,
        targetRetry.idempotencyKey
      )
    } else {
      void executeCashTransaction(
        targetRetry.uangDiterima,
        targetRetry.alasanStokMinus,
        targetRetry.idempotencyKey
      )
    }
  }, [pendingRetry, executeTapTransaction, executeCashTransaction])

  const handleProcessCash = useCallback(
    async (uangDiterima: number) => {
      if (!isOnline) {
        playError()
        toast.error('Offline - transaksi tidak tersedia saat koneksi terputus')
        return
      }

      if (isSessionClosed) {
        playError()
        toast.error('Sesi kasir hari ini telah ditutup. Transaksi baru tidak diizinkan.')
        return
      }

      if (processingLockRef.current || isProcessing) return

      if (items.length === 0) {
        playError()
        toast.warning(
          'Keranjang belanja kosong! Pilih menu makanan atau minuman terlebih dahulu.'
        )
        return
      }

      const cashCheck = evaluateCashPayment(totalHarga(), uangDiterima)
      // Bila uang kurang, langsung kirim ke BE agar mendapat respons 409 "Uang tunai kurang Rp ..." (tanpa kosongkan keranjang)
      if (!cashCheck.isValid) {
        await executeCashTransaction(uangDiterima, confirmedAlasanStokMinus ?? undefined)
        return
      }

      const hasMarkedMinus = items.some((it) => Boolean(it.jualMelebihiCatatan))
      if (hasMarkedMinus && !confirmedAlasanStokMinus) {
        setPendingScannedUid(null)
        setPendingCashAmount(cashCheck.uangDiterima)
        setStokMinusConfirmOpen(true)
        return
      }

      if (pengaturan.konfirmasiManual) {
        setPendingScannedUid(null)
        setPendingCashAmount(cashCheck.uangDiterima)
        setConfirmManualOpen(true)
        return
      }

      await executeCashTransaction(
        cashCheck.uangDiterima,
        confirmedAlasanStokMinus ?? undefined
      )
    },
    [
      isOnline,
      isSessionClosed,
      isProcessing,
      items,
      totalHarga,
      confirmedAlasanStokMinus,
      pengaturan.konfirmasiManual,
      executeCashTransaction,
      playError,
    ]
  )

  // Bersihkan UID yang ikut tertulis bila scan terjadi saat kursor berada di input cari menu
  const handleHardwareRfidScan = useCallback(
    (scannedUid: string) => {
      const cleanUid = scannedUid.trim().toUpperCase()
      if (document.activeElement === searchInputRef.current) {
        setSearchQuery((prev) => {
          if (!prev) return prev
          const lowerUid = cleanUid.toLowerCase()
          return prev.toLowerCase().endsWith(lowerUid)
            ? prev.slice(0, prev.length - cleanUid.length)
            : prev
        })
        searchInputRef.current?.blur()
      }
      void handleProcessTap(cleanUid)
    },
    [handleProcessTap]
  )

  // Integrasi USB RFID Reader Hook (hanya aktif saat metode bayar Saldo)
  useRfidScanner({
    onScan: handleHardwareRfidScan,
    enabled:
      metodeBayar === 'SALDO' &&
      isOnline &&
      !isSessionClosed &&
      !studentModalOpen &&
      !receiptModalOpen &&
      !pendingTapDialogOpen &&
      !isPendingActionProcessing &&
      !isProcessing &&
      !confirmManualOpen &&
      !stokMinusConfirmOpen &&
      !historyModalOpen &&
      !closeSessionModalOpen &&
      !cameraScannerOpen &&
      !manualRfidOpen &&
      !cekSaldoOpen,
  })

  // Selesai transaksi (hitung mundur selesai, tombol selesai, atau dialog ditutup): bersihkan & buka dialog Cetak Struk
  const handleTransactionComplete = useCallback(() => {
    if (tapCompletedRef.current) return
    tapCompletedRef.current = true
    const wasPendingConfirm = isPendingConfirmFlowRef.current
    isPendingConfirmFlowRef.current = false
    setStudentModalOpen(false)
    setSuccessData(null)
    if (!wasPendingConfirm) {
      clearCart()
    }
    loadKatalogData()
    loadSesiData()
    setReceiptModalOpen(true)
  }, [clearCart, loadKatalogData, loadSesiData])

  const handleStudentModalOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        handleTransactionComplete()
        return
      }
      setStudentModalOpen(true)
    },
    [handleTransactionComplete]
  )

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedKategoriId !== null
  )

  return (
    <div className='flex h-full w-full flex-col overflow-hidden bg-background text-foreground'>
      {/* Banner Peringatan Offline */}
      {!isOnline && <OfflineBanner className='border-none' />}

      {/* Banner Sesi Kasir Ditutup */}
      {isSessionClosed && (
        <div className='flex flex-wrap items-center justify-between gap-2 border-b border-destructive/20 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive'>
          <div className='flex items-center gap-2'>
            <Lock className='h-4 w-4 shrink-0' />
            <span>Sesi kasir hari ini telah ditutup. Transaksi baru dikunci dan tidak dapat diproses.</span>
          </div>
          {sesi?.uangFisik != null && (
            <span className='font-semibold tabular-nums'>
              Kas Fisik: {formatRupiah(sesi.uangFisik)}
              {sesi.selisih != null &&
                ` (Selisih: ${sesi.selisih > 0 ? '+' : ''}${formatRupiah(sesi.selisih)})`}
            </span>
          )}
        </div>
      )}

      <div className='flex flex-1 overflow-hidden'>
        {/* Sisi Kiri: Katalog POS (Pencarian, Filter Kategori, Grid Menu) */}
        <div className='flex min-w-0 flex-1 flex-col overflow-hidden'>
          {/* Top Control Bar: Search, Status & Filter Pills Kategori */}
          <KasirPosHeader
            searchInputRef={searchInputRef}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onBarcodeEnter={handleBarcodeScan}
            isSessionClosed={isSessionClosed}
            pendingTapsCount={pendingTaps.length}
            transactionsCount={transactions.length}
            isPastClosingTime={isPastClosingTime}
            jamTutupOtomatis={pengaturan.jamTutupOtomatis}
            activeMenuCount={menus.filter((m) => m.aktif).length}
            kategoris={kategoris}
            kategoriCounts={kategoriCounts}
            selectedKategoriId={selectedKategoriId}
            onSelectKategori={setSelectedKategoriId}
            onOpenCameraScanner={() => setCameraScannerOpen(true)}
            onOpenPendingTapDialog={() => {
              setPendingTapError(null)
              setPendingTapDialogOpen(true)
            }}
            onOpenCekSaldo={() => setCekSaldoOpen(true)}
            onOpenHistoryModal={() => setHistoryModalOpen(true)}
            onOpenCloseSessionModal={() => {
              void loadSesiData()
              setCloseSessionModalOpen(true)
            }}
          />

        {/* Area Scrollable Katalog Menu */}
        <div className='min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] bg-background'>
          <MenuGrid
            menus={filteredMenus}
            loading={loading}
            getCartQty={getItemQty}
            onAddToCart={handleAddToCart}
            onResetFilters={handleResetFilters}
            hasFilters={hasActiveFilters}
          />
        </div>

        {/* Floating Cart Trigger untuk Layar Mobile / Tablet Kecil (< lg) */}
        <div className='flex shrink-0 border-t border-border bg-card p-3 lg:hidden'>
          <Button
            type='button'
            className='h-11 w-full justify-between rounded-xl font-bold'
            onClick={() => setMobileCartOpen(true)}
          >
            <div className='flex items-center gap-2'>
              <ShoppingCart className='h-4 w-4' />
              <span className='tabular-nums'>Keranjang ({totalItems()} item)</span>
            </div>
            <span className='font-bold tabular-nums'>{formatRupiah(totalHarga())}</span>
          </Button>
        </div>
      </div>

      {/* Sisi Kanan: Panel Keranjang Belanja Desktop/Tablet Besar (>= lg) */}
      <div className='hidden h-full shrink-0 border-l border-border lg:flex'>
        <CartSidebar
          onCheckout={() => setManualRfidOpen(true)}
          onCashCheckout={(uangDiterima) => void handleProcessCash(uangDiterima)}
          onManualRfidOpen={() => setManualRfidOpen(true)}
          metodeBayar={metodeBayar}
          onMetodeBayarChange={setMetodeBayar}
          isProcessing={isProcessing}
          isOffline={!isOnline}
          isSessionClosed={isSessionClosed}
        />
      </div>
    </div>

      {/* Mobile / Tablet Small Sheet Keranjang */}
      <Sheet open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
        <SheetContent
          side='right'
          className='flex w-full flex-col gap-0 border-l border-border bg-card p-0 text-card-foreground sm:max-w-md'
        >
          <SheetHeader className='sr-only'>
            <SheetTitle>Keranjang Belanja Kasir</SheetTitle>
          </SheetHeader>
          <CartSidebar
            onCheckout={() => setManualRfidOpen(true)}
            onCashCheckout={(uangDiterima) => void handleProcessCash(uangDiterima)}
            onManualRfidOpen={() => setManualRfidOpen(true)}
            metodeBayar={metodeBayar}
            onMetodeBayarChange={setMetodeBayar}
            isProcessing={isProcessing}
            isOffline={!isOnline}
            isSessionClosed={isSessionClosed}
            className='border-none'
          />
        </SheetContent>
      </Sheet>

      <KasirPosModals
        cekSaldoOpen={cekSaldoOpen}
        onCekSaldoOpenChange={setCekSaldoOpen}
        manualRfidOpen={manualRfidOpen}
        onManualRfidOpenChange={setManualRfidOpen}
        onProcessTap={handleProcessTap}
        isProcessing={isProcessing}
        studentModalOpen={studentModalOpen}
        onStudentModalOpenChange={handleStudentModalOpenChange}
        successData={successData}
        onTransactionComplete={handleTransactionComplete}
        durasiFotoDetik={pengaturan.durasiFotoDetik ?? 3}
        receiptModalOpen={receiptModalOpen}
        onReceiptModalOpenChange={setReceiptModalOpen}
        receiptData={receiptData}
        confirmManualOpen={confirmManualOpen}
        onConfirmManualOpenChange={setConfirmManualOpen}
        pendingCashAmount={pendingCashAmount}
        pendingScannedUid={pendingScannedUid}
        totalItemsCount={totalItems()}
        totalHarga={totalHarga()}
        onCancelConfirmManual={() => {
          setConfirmManualOpen(false)
          setConfirmedAlasanStokMinus(null)
          setPendingScannedUid(null)
          setPendingCashAmount(null)
        }}
        onConfirmManual={async () => {
          if (processingLockRef.current || isProcessing) return
          const alasan = confirmedAlasanStokMinus ?? undefined
          if (pendingCashAmount !== null) {
            const cashAmount = pendingCashAmount
            setConfirmManualOpen(false)
            setPendingCashAmount(null)
            await executeCashTransaction(cashAmount, alasan)
          } else if (pendingScannedUid) {
            const uid = pendingScannedUid
            setConfirmManualOpen(false)
            setPendingScannedUid(null)
            await executeTapTransaction(uid, alasan)
          }
        }}
        stokMinusConfirmOpen={stokMinusConfirmOpen}
        onStokMinusConfirmOpenChange={setStokMinusConfirmOpen}
        minusItemsInCart={minusItemsInCart}
        onCancelStokMinus={() => {
          setStokMinusConfirmOpen(false)
          setConfirmedAlasanStokMinus(null)
          setPendingScannedUid(null)
          setPendingCashAmount(null)
        }}
        onConfirmStokMinus={async (alasan) => {
          setStokMinusConfirmOpen(false)
          if (pendingCashAmount !== null) {
            if (pengaturan.konfirmasiManual) {
              setConfirmedAlasanStokMinus(alasan)
              setConfirmManualOpen(true)
              return
            }
            const cashAmount = pendingCashAmount
            setPendingCashAmount(null)
            await executeCashTransaction(cashAmount, alasan)
          } else if (pendingScannedUid) {
            const uid = pendingScannedUid
            setPendingScannedUid(null)
            await executeTapTransaction(uid, alasan)
          }
        }}
        pendingTapDialogOpen={pendingTapDialogOpen}
        onPendingTapDialogOpenChange={setPendingTapDialogOpen}
        pendingTaps={pendingTaps}
        onConfirmPendingTap={handleConfirmPendingTap}
        onCancelPendingTap={handleCancelPendingTap}
        isPendingActionProcessing={isPendingActionProcessing}
        pendingTapError={pendingTapError}
        currentUserId={auth.user?.userId}
        sesi={sesi}
        errorModalOpen={errorModalOpen}
        onErrorModalOpenChange={(open) => {
          setErrorModalOpen(open)
          if (!open) {
            setPendingRetry(null)
          }
        }}
        errorInfo={errorInfo}
        onRetryTransient={pendingRetry ? handleRetryTransientTransaction : undefined}
        historyModalOpen={historyModalOpen}
        onHistoryModalOpenChange={setHistoryModalOpen}
        transactions={transactions}
        namaKantin={pengaturan.namaKantin || 'Kantin Sehat SKOOLIA'}
        titikKasirNama={getActiveTitikKasir()?.nama || sesi?.titikKasirNama || null}
        isHistoryLoading={isHistoryLoading}
        isSessionClosed={isSessionClosed}
        isOnline={isOnline}
        onTransactionRefunded={() => {
          loadKatalogData()
          loadSesiData()
        }}
        cameraScannerOpen={cameraScannerOpen}
        onCameraScannerOpenChange={setCameraScannerOpen}
        onBarcodeScan={handleBarcodeScan}
        closeSessionModalOpen={closeSessionModalOpen}
        onCloseSessionModalOpenChange={setCloseSessionModalOpen}
        rekapSesi={rekapSesi}
        onSessionClosed={handleSessionClosed}
      />
    </div>
  )
}

import { TableToolbar } from '@/components/data-table'
import { ExportButton } from '@/components/export-button'
import { useState, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { tuApi } from './api/tu-api'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { formatRupiah, formatDateTime } from '@/lib/formatters'
import { getErrorMessage } from '@/lib/validation-error'
import { exportTableToPdf } from '@/lib/pdfExport'
import {
  LaporanDateFilter,
  getDefaultDateFilter,
  formatYmd,
} from '@/features/laporan/components'
import { laporanApi } from '@/features/laporan/api/laporan-api'
import type { LaporanFilterParams } from '@/features/laporan/types'
import { KonfirmasiSetoranModal } from './konfirmasi-setoran-modal'
import { SetoranKasKpiCards } from './components/setoran-kas-kpi-cards'
import { SetoranKasTableCard } from './components/setoran-kas-table-card'
import {
  SetoranDetailDialog,
  SetoranPrintDialog,
} from './components/setoran-kas-modals'
import {
  type SetoranKasItem,
  type TransaksiTopupDetail,
  type RawRekapTu,
  mapRekapSetoranTuItem,
  isSetoranConfirmed,
  isSetoranWaiting,
  KNOWN_PETUGAS_MAP,
} from './types'
import {
  getStoredTopupTransactions,
  saveStoredSetoranConfirmation,
  applyStoredSetoranConfirmations,
} from './saldo-storage'

function resolveFilterDates(params: LaporanFilterParams): string[] {
  if (params.tanggal) return [params.tanggal]
  if (params.dari && params.sampai) {
    const startYmd = params.dari.slice(0, 10)
    const endYmd = params.sampai.slice(0, 10)
    const [sy, sm, sd] = startYmd.split('-').map(Number)
    const [ey, em, ed] = endYmd.split('-').map(Number)
    if (sy && sm && sd && ey && em && ed) {
      const cursor = new Date(sy, sm - 1, sd)
      const end = new Date(ey, em - 1, ed)
      const dates: string[] = []
      while (cursor < end && dates.length < 62) {
        dates.push(formatYmd(cursor))
        cursor.setDate(cursor.getDate() + 1)
      }
      if (dates.length > 0) return dates
    }
  }
  return [formatYmd(new Date())]
}

export function SetoranKasPage() {
  const { auth } = useAuthStore()
  // Konfirmasi penerimaan kas TU hanya wewenang Bendahara (PRD §9.2 & §9.5; Admin ditolak BE 403).
  const canConfirmSetoran = auth.hasRole(['bendahara'])
  const canAccessLaporanSetoran = auth.hasRole(['tu', 'bendahara'])

  const [dateFilterParams, setDateFilterParams] = useState<LaporanFilterParams>(
    () => getDefaultDateFilter().params
  )
  const [dateFilterLabel, setDateFilterLabel] = useState<string>(
    () => getDefaultDateFilter().label
  )
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [setoranList, setSetoranList] = useState<SetoranKasItem[]>([])
  const [isLoading, setIsLoading] = useState(false)

  // State modal konfirmasi
  const [selectedSetoranForConfirm, setSelectedSetoranForConfirm] =
    useState<SetoranKasItem | null>(null)
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false)

  // State modal rincian transaksi topup
  const [selectedSetoranForDetail, setSelectedSetoranForDetail] =
    useState<SetoranKasItem | null>(null)
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)

  // State modal berita acara cetak
  const [selectedSetoranForPrint, setSelectedSetoranForPrint] =
    useState<SetoranKasItem | null>(null)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  useEffect(() => {
    let isMounted = true
    const targetDates = resolveFilterDates(dateFilterParams)
    const defaultFallbackDate =
      dateFilterParams.tanggal || targetDates[0] || formatYmd(new Date())

    const load = async () => {
      setIsLoading(true)
      try {
        let items: SetoranKasItem[] = []

        let isBackendAvailable = false
        let isForbidden = false
        try {
          const rawItems = canAccessLaporanSetoran
            ? await laporanApi
                .getSetoranTu(dateFilterParams)
                .catch(async (laporanErr: unknown) => {
                  const status = (laporanErr as { response?: { status?: number } })?.response?.status
                  if (status === 401 || status === 403) {
                    throw laporanErr
                  }
                  const fallback = await tuApi.getRekapSetoran(dateFilterParams)
                  return fallback.data?.data
                })
            : (
                await tuApi.getRekapSetoran(dateFilterParams)
              ).data?.data
          if (Array.isArray(rawItems)) {
            items = rawItems.map((item: RawRekapTu) =>
              mapRekapSetoranTuItem(
                item,
                typeof item.tanggal === 'string' && item.tanggal
                  ? item.tanggal
                  : defaultFallbackDate
              )
            )
            isBackendAvailable = true
          }
        } catch (err: unknown) {
          const status = (err as { response?: { status?: number } })?.response?.status
          if (status === 401 || status === 403) {
            isForbidden = true
          }
        }

        if (isBackendAvailable || isForbidden) {
          // Ketika backend tersedia sebagai SSOT (Single Source of Truth),
          // gunakan data ledger resmi backend untuk angka finansial dan status konfirmasi.
          // Hanya tambahkan rincian transaksi lokal bila backend tidak menyediakan rincian.
          for (const item of items) {
            if (!item.rincian_transaksi || item.rincian_transaksi.length === 0) {
              const localTxs = getStoredTopupTransactions(
                item.tanggal,
                item.petugas_id
              )
              if (localTxs.length > 0) {
                item.rincian_transaksi = localTxs
              }
            }
          }
        } else {
          // Fallback offline / dev: ambil transaksi top-up lokal dan konfirmasi lokal
          for (const tgl of targetDates) {
            const localTxs = getStoredTopupTransactions(tgl)
            if (localTxs.length === 0) continue

            const groupedByPetugas = new Map<number, TransaksiTopupDetail[]>()
            for (const tx of localTxs) {
              const pId =
                tx.petugas_id ??
                (auth.user?.userId ? Number(auth.user.userId) : 2)
              const currentGroup = groupedByPetugas.get(pId) || []
              currentGroup.push(tx)
              groupedByPetugas.set(pId, currentGroup)
            }

            for (const [pId, txs] of groupedByPetugas.entries()) {
              const existingIdx = items.findIndex(
                (it) => it.petugas_id === pId && it.tanggal === tgl
              )
              const totalSiswa = txs.reduce(
                (sum, t) => sum + (t.nominal || 0),
                0
              )
              const totalSistem = totalSiswa

              if (existingIdx >= 0) {
                const existing = items[existingIdx]
                items[existingIdx] = {
                  ...existing,
                  total_transaksi: Math.max(existing.total_transaksi, txs.length),
                  total_topup_siswa: Math.max(
                    existing.total_topup_siswa,
                    totalSiswa
                  ),
                  total_sistem: Math.max(existing.total_sistem, totalSistem),
                  rincian_transaksi:
                    existing.rincian_transaksi &&
                    existing.rincian_transaksi.length > 0
                      ? existing.rincian_transaksi
                      : txs,
                }
              } else {
                const currentUser = auth.user
                const isCurrentPetugas =
                  currentUser?.userId && Number(currentUser.userId) === pId
                const petugasNama = isCurrentPetugas
                  ? currentUser?.nama || 'Petugas TU'
                  : KNOWN_PETUGAS_MAP[pId]?.nama || `Petugas TU #${pId}`
                const petugasNip = KNOWN_PETUGAS_MAP[pId]?.nip

                items.push({
                  id: `SETOR-${tgl.replace(/-/g, '')}-${pId}`,
                  tanggal: tgl,
                  petugas_id: pId,
                  petugas_nama: petugasNama,
                  petugas_nip: petugasNip,
                  total_transaksi: txs.length,
                  total_topup_siswa: totalSiswa,
                  total_sistem: totalSistem,
                  uang_fisik: null,
                  selisih: null,
                  status: 'MENUNGGU_KONFIRMASI',
                  rincian_transaksi: txs,
                })
              }
            }
          }

          // Terapkan data konfirmasi yang tersimpan di storage lokal jika mode fallback lokal
          items = applyStoredSetoranConfirmations(items)
        }

        // Urutkan terbaru lebih dulu untuk mode rentang
        items.sort((a, b) => {
          if (a.tanggal !== b.tanggal) return b.tanggal.localeCompare(a.tanggal)
          return a.petugas_id - b.petugas_id
        })

        if (isMounted) {
          setSetoranList(items)
        }
      } catch {
        if (isMounted) {
          setSetoranList([])
        }
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }
    void load()
    return () => {
      isMounted = false
    }
  }, [dateFilterParams, auth.user, canAccessLaporanSetoran])

  // Handle successful confirmation from modal
  const handleConfirmSuccess = (updatedItem: SetoranKasItem) => {
    saveStoredSetoranConfirmation(updatedItem)
    setSetoranList((prev) =>
      prev.map((item) =>
        item.id === updatedItem.id ||
        (item.tanggal === updatedItem.tanggal &&
          item.petugas_id === updatedItem.petugas_id)
          ? updatedItem
          : item
      )
    )
  }

  // Filtered list based on search and status
  const filteredList = useMemo(() => {
    return setoranList.filter((item) => {
      const pNama = (item.petugas_nama || '').toLowerCase()
      const sId = (item.id || '').toLowerCase()
      const query = (searchQuery || '').toLowerCase().trim()
      const matchSearch =
        !query || pNama.includes(query) || sId.includes(query)

      let matchStatus = true
      if (statusFilter === 'MENUNGGU_KONFIRMASI') {
        matchStatus = isSetoranWaiting(item.status)
      } else if (statusFilter === 'TERKONFIRMASI') {
        matchStatus = isSetoranConfirmed(item.status)
      } else if (statusFilter === 'SELISIH') {
        matchStatus = item.selisih !== null && item.selisih !== 0
      }

      return matchSearch && matchStatus
    })
  }, [setoranList, searchQuery, statusFilter])

  // Summary Metrics Calculation
  const totalPenerimaanSistem = useMemo(() => {
    return filteredList.reduce((acc, curr) => acc + (curr.total_sistem || 0), 0)
  }, [filteredList])

  const totalUangFisikDisetor = useMemo(() => {
    return filteredList.reduce((acc, curr) => acc + (curr.uang_fisik || 0), 0)
  }, [filteredList])

  const totalSelisihFisik = useMemo(() => {
    return filteredList.reduce((acc, curr) => acc + (curr.selisih || 0), 0)
  }, [filteredList])

  const totalPetugasSelesai = useMemo(() => {
    return filteredList.filter((i) => isSetoranConfirmed(i.status)).length
  }, [filteredList])

  const handleExportExcel = async () => {
    if (filteredList.length === 0) {
      toast.warning('Tidak ada data untuk diekspor')
      return
    }
    try {
      await laporanApi.eksporExcel({
        jenis: 'SETORAN_TU',
        ...dateFilterParams,
      })
      toast.success('Ekspor Excel Setoran TU berhasil diunduh')
    } catch (err: unknown) {
      toast.error('Gagal Ekspor Excel', {
        description: getErrorMessage(err, 'Gagal mengekspor laporan setoran TU'),
      })
    }
  }

  const handleExportPdf = () => {
    if (filteredList.length === 0) {
      toast.warning('Tidak ada data setoran untuk diekspor')
      return
    }

    try {
      const rows = filteredList.map((item) => ({
        id: item.id,
        tanggal: item.tanggal,
        petugas: item.petugas_nama,
        trx: item.total_transaksi,
        topupSiswa: formatRupiah(item.total_topup_siswa),
        totalSistem: formatRupiah(item.total_sistem),
        uangFisik: item.uang_fisik !== null ? formatRupiah(item.uang_fisik) : '-',
        selisih: item.selisih !== null ? formatRupiah(item.selisih) : '-',
        status: item.status,
      }))

      const fileSlug =
        dateFilterParams.tanggal ||
        `${dateFilterParams.dari?.slice(0, 10) || 'awal'}_sd_${dateFilterParams.sampai?.slice(0, 10) || 'akhir'}`

      exportTableToPdf({
        filename: `Rekap_Setoran_Kas_TU_${fileSlug}`,
        title: 'REKAPITULASI & SETORAN KAS TU',
        subtitle: `Periode: ${dateFilterLabel}`,
        metadata: {
          'Tanggal Cetak': formatDateTime(new Date()),
          'Total Setoran Sistem': formatRupiah(totalPenerimaanSistem),
          'Total Uang Fisik Diterima': formatRupiah(totalUangFisikDisetor),
          'Total Selisih Kas': formatRupiah(totalSelisihFisik),
          'Petugas Terlibat': `${filteredList.length} Petugas`,
        },
        columns: [
          { header: 'ID Setoran', key: 'id' },
          { header: 'Tanggal', key: 'tanggal' },
          { header: 'Petugas TU', key: 'petugas' },
          { header: 'Trx', key: 'trx' },
          { header: 'Topup Siswa', key: 'topupSiswa' },
          { header: 'Total Sistem', key: 'totalSistem' },
          { header: 'Uang Fisik', key: 'uangFisik' },
          { header: 'Selisih', key: 'selisih' },
          { header: 'Status', key: 'status' },
        ],
        data: rows,
      })

      toast.success('Ekspor PDF Berhasil', {
        description: 'Laporan Setoran Kas TU (.pdf) berhasil diunduh.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor PDF'
      toast.error('Gagal Ekspor PDF', { description: msg })
    }
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb section='Layanan TU' title='Setoran Kas TU Harian' />
        <HeaderActions />
      </Header>

      <Main className='space-y-6'>
        {/* Title Header */}
        <div className='flex flex-col gap-4 md:flex-row md:items-center md:justify-between'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight text-foreground'>
              Setoran Kas TU Harian
            </h1>
            <p className='mt-0.5 text-xs text-muted-foreground'>
              Periode: <strong className='text-foreground'>{dateFilterLabel}</strong>
            </p>
          </div>

          <div className='flex flex-wrap items-center gap-2.5'>
            <LaporanDateFilter
              initialPreset='TODAY'
              hidePresets
              onChange={(params, label) => {
                setDateFilterParams(params)
                setDateFilterLabel(label)
              }}
            />
            <ExportButton
              onExportExcel={auth.hasRole(['tu', 'bendahara']) ? handleExportExcel : undefined}
              onExportPdf={handleExportPdf}
              disabled={filteredList.length === 0}
              data-testid='btn-setoran-kas-export'
            />
          </div>
        </div>

        {/* Top KPI Cards */}
        <SetoranKasKpiCards
          totalPenerimaanSistem={totalPenerimaanSistem}
          totalTransaksiTopup={filteredList.reduce(
            (acc, c) => acc + (c.total_transaksi || 0),
            0
          )}
          totalUangFisikDisetor={totalUangFisikDisetor}
          totalSelisihFisik={totalSelisihFisik}
          totalPetugasSelesai={totalPetugasSelesai}
          totalPetugasCount={filteredList.length}
        />

        {/* Filter Bar */}
        <TableToolbar
          searchPlaceholder='Cari nama petugas atau No. Setoran...'
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          filters={[
            {
              title: 'Status',
              options: [
                { label: 'Menunggu Verifikasi', value: 'MENUNGGU_KONFIRMASI' },
                { label: 'Sudah Diverifikasi', value: 'TERKONFIRMASI' },
                { label: 'Ada Selisih Kas', value: 'SELISIH' },
              ],
              selectedValues: statusFilter !== 'ALL' ? [statusFilter] : [],
              onSelect: (vals) => setStatusFilter(vals[0] || 'ALL'),
              isSingleSelect: true,
            },
          ]}
          isFiltered={Boolean(searchQuery || statusFilter !== 'ALL')}
          onReset={() => {
            setSearchQuery('')
            setStatusFilter('ALL')
          }}
        />

        {/* Rekapitulasi Table */}
        <SetoranKasTableCard
          dateFilterLabel={dateFilterLabel}
          filteredList={filteredList}
          isLoading={isLoading}
          canConfirmSetoran={canConfirmSetoran}
          onConfirmClick={(item) => {
            setSelectedSetoranForConfirm(item)
            setIsConfirmModalOpen(true)
          }}
          onDetailClick={(item) => {
            const rincian =
              item.rincian_transaksi && item.rincian_transaksi.length > 0
                ? item.rincian_transaksi
                : getStoredTopupTransactions(item.tanggal, item.petugas_id)
            setSelectedSetoranForDetail({
              ...item,
              rincian_transaksi: rincian,
            })
            setIsDetailModalOpen(true)
          }}
          onPrintClick={(item) => {
            setSelectedSetoranForPrint(item)
            setIsPrintModalOpen(true)
          }}
        />
      </Main>

      {/* Modal Konfirmasi Setoran Kas Bendahara */}
      <KonfirmasiSetoranModal
        open={isConfirmModalOpen}
        onOpenChange={setIsConfirmModalOpen}
        setoran={selectedSetoranForConfirm}
        onSuccess={handleConfirmSuccess}
      />

      {/* Modal Dialog Rincian Transaksi Topup Petugas */}
      <SetoranDetailDialog
        open={isDetailModalOpen}
        onOpenChange={setIsDetailModalOpen}
        setoran={selectedSetoranForDetail}
      />

      {/* Modal Dialog Cetak Berita Acara Setoran Kas */}
      <SetoranPrintDialog
        open={isPrintModalOpen}
        onOpenChange={setIsPrintModalOpen}
        setoran={selectedSetoranForPrint}
      />
    </>
  )
}

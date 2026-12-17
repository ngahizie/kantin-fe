import { useState, useEffect, useMemo, useCallback } from 'react'
import { History, Plus, ReceiptText } from 'lucide-react'
import { toast } from 'sonner'
import { siswaApi } from '@/lib/siswa-api'
import { saldoRefundApi } from './api/saldo-refund-api'
import { useRoleStore } from '@/stores/use-role-store'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { ExportButton } from '@/components/export-button'
import { printHtmlInHiddenIframe } from '@/lib/print-iframe'
import { getErrorMessage } from '@/lib/validation-error'
import { laporanApi } from '@/features/laporan/api/laporan-api'
import { type KartuSiswaMock } from '@/types/kantin'
import { KoreksiMutasiModal } from './koreksi-mutasi-modal'
import { KoreksiKpiCards } from './components/koreksi-kpi-cards'
import { KoreksiPrintDialog } from './components/koreksi-print-dialog'
import { KoreksiRiwayatTab } from './components/koreksi-riwayat-tab'
import { KoreksiTransaksiTab } from './components/koreksi-transaksi-tab'
import { buildKoreksiBeritaAcaraHtml, exportKoreksiPdf } from './koreksi-utils'
import {
  type MutasiKoreksiItem,
  type TransaksiSesiTutupItem,
  mapTransaksiKasirItemToSesiTutup,
  mapMutasiKoreksiItem,
} from './types'

export function KoreksiBendaharaPage() {
  const [students, setStudents] = useState<KartuSiswaMock[]>([])
  const [koreksiList, setKoreksiList] = useState<MutasiKoreksiItem[]>([])
  const [transaksiList, setTransaksiList] = useState<TransaksiSesiTutupItem[]>(
    []
  )
  const [totalKoreksiDb, setTotalKoreksiDb] = useState<number | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [errorKoreksi, setErrorKoreksi] = useState<string | null>(null)
  const [errorTransaksi, setErrorTransaksi] = useState<string | null>(null)

  // Filters state Tab 1 (Mutasi Koreksi)
  const [searchQuery, setSearchQuery] = useState('')
  const [arahFilter, setArahFilter] = useState<string>('ALL')
  const [activeTab, setActiveTab] = useState<string>('riwayat')

  // Filters state Tab 2 (Transaksi Lampau Sesi Tutup)
  const [txSearchQuery, setTxSearchQuery] = useState('')
  const [txStatusFilter, setTxStatusFilter] = useState<string>('ALL')

  // Modal create koreksi
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [selectedTxForKoreksi, setSelectedTxForKoreksi] =
    useState<TransaksiSesiTutupItem | null>(null)

  // Modal print berita acara
  const [selectedKoreksiForPrint, setSelectedKoreksiForPrint] =
    useState<MutasiKoreksiItem | null>(null)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)

  const { currentRole, schoolName, userName } = useRoleStore()
  const isKepsek = currentRole === 'kepsek'
  const canAccessSesiTutup = !isKepsek

  const executeFetch = useCallback(async () => {
    const [resSiswa, resKoreksi, resTx] = await Promise.allSettled([
      siswaApi.getList({ batas: 100 }),
      saldoRefundApi.getKoreksiList({ ukuran: 100 }),
      canAccessSesiTutup
        ? saldoRefundApi.getSesiTutupTransaksiList({ ukuran: 100 })
        : Promise.resolve({ data: { data: { items: [] } } }),
    ])

    let loadedStudents: KartuSiswaMock[] = []
    if (
      resSiswa.status === 'fulfilled' &&
      Array.isArray(resSiswa.value.data?.data)
    ) {
      loadedStudents = (
        resSiswa.value.data.data as Record<string, unknown>[]
      ).map((raw) => {
        const sid = Number(raw.siswaId ?? raw.siswa_id ?? raw.id ?? 0)
        const nis = String(raw.nis ?? '')
        return {
          uid: String(raw.uid ?? raw.rfidUid ?? (nis ? `UID-${nis}` : `UID-${sid}`)),
          siswa_id: sid,
          nis,
          nama: String(raw.nama ?? `Siswa #${sid}`),
          kelas: String(raw.kelas ?? '-'),
          foto_url: String(raw.fotoUrl ?? raw.foto_url ?? ''),
          saldo: Number(raw.saldo ?? 0),
          limit_harian: 0,
          belanja_hari_ini: 0,
          is_blocked: Boolean(raw.diblokir ?? raw.tidakAktif),
        }
      })
      setStudents(loadedStudents)
    }

    // 1. Process GET /api/saldo/koreksi
    if (resKoreksi.status === 'fulfilled') {
      const rawData = resKoreksi.value.data
      const items =
        rawData?.data?.items ??
        (Array.isArray(rawData?.data)
          ? rawData.data
          : Array.isArray(rawData)
            ? rawData
            : [])
      const totalCount =
        typeof rawData?.data?.total === 'number'
          ? rawData.data.total
          : items.length
      setTotalKoreksiDb(totalCount)
      setKoreksiList(
        items.map((it: unknown) =>
          mapMutasiKoreksiItem(it as Record<string, unknown>, loadedStudents)
        )
      )
      setErrorKoreksi(null)
    } else {
      const err = resKoreksi.reason as
        | { response?: { data?: { message?: string } }; message?: string }
        | undefined
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Gagal memuat log mutasi koreksi bendahara'
      setErrorKoreksi(msg)
      setKoreksiList([])
    }

    // 2. Process GET /api/kasir/transaksi/sesi-tutup
    if (resTx.status === 'fulfilled') {
      const rawData = resTx.value.data as Record<string, unknown> | undefined
      const rawDataObj = rawData?.data as Record<string, unknown> | unknown[] | undefined
      const items =
        (rawDataObj as { items?: unknown[] })?.items ??
        (Array.isArray(rawDataObj)
          ? rawDataObj
          : Array.isArray(rawData)
            ? rawData
            : [])
      setTransaksiList(
        items.map((it: unknown) =>
          mapTransaksiKasirItemToSesiTutup(
            it as Record<string, unknown>,
            loadedStudents
          )
        )
      )
      setErrorTransaksi(null)
    } else {
      const err = resTx.reason as
        | { response?: { data?: { message?: string } }; message?: string }
        | undefined
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Gagal memuat daftar transaksi sesi tutup'
      setErrorTransaksi(msg)
      setTransaksiList([])
    }
  }, [canAccessSesiTutup])

  const loadData = useCallback(
    async (showSuccessToast = false) => {
      setIsLoading(true)
      try {
        await executeFetch()
        if (showSuccessToast) {
          toast.success(
            'Data mutasi dan transaksi sesi tutup berhasil diperbarui'
          )
        }
      } finally {
        setIsLoading(false)
      }
    },
    [executeFetch]
  )

  useEffect(() => {
    let isMounted = true
    const init = async () => {
      try {
        await executeFetch()
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    void init()
    return () => {
      isMounted = false
    }
  }, [executeFetch])

  const handleCreateSuccess = (newKoreksi: MutasiKoreksiItem) => {
    const safeKoreksi = mapMutasiKoreksiItem(newKoreksi, students)
    setKoreksiList((prev) => [safeKoreksi, ...prev])
    if (safeKoreksi.transaksi_terkait_id) {
      setTransaksiList((prev) =>
        prev.map((t) =>
          String(t.id) === String(safeKoreksi.transaksi_terkait_id)
            ? {
                ...t,
                status: 'DIKOREKSI',
                koreksi_referensi_id: safeKoreksi.referensi_id,
                dapatDikoreksi: false,
                dapat_dikoreksi: false,
              }
            : t
        )
      )
    }
    void executeFetch()
  }

  // Filtered koreksi list
  const filteredKoreksi = useMemo(() => {
    return koreksiList.filter((k) => {
      const q = (searchQuery || '').toLowerCase().trim()
      const refId = String(k.referensi_id || k.referensiId || '').toLowerCase()
      const nama = String(k.siswa_nama || k.siswaNama || '').toLowerCase()
      const info = String(k.siswa_info || k.siswaInfo || '').toLowerCase()
      const alasan = String(k.alasan || k.keterangan || '').toLowerCase()
      const bendahara = String(k.bendahara_nama || k.bendaharaNama || '').toLowerCase()

      const matchSearch =
        !q ||
        refId.includes(q) ||
        nama.includes(q) ||
        info.includes(q) ||
        alasan.includes(q) ||
        bendahara.includes(q)

      let matchArah = true
      if (arahFilter !== 'ALL') {
        matchArah = k.arah === arahFilter
      }

      return matchSearch && matchArah
    })
  }, [koreksiList, searchQuery, arahFilter])

  // Filtered transaksi sesi tutup list
  const filteredTransaksi = useMemo(() => {
    return transaksiList.filter((tx) => {
      const q = (txSearchQuery || '').toLowerCase().trim()
      const id = String(tx.id || '').toLowerCase()
      const sesi = String(tx.sesi_kasir_id || '').toLowerCase()
      const nama = String(tx.siswa_nama || '').toLowerCase()
      const info = String(tx.siswa_info || '').toLowerCase()
      const titik = String(tx.titik_kasir || '').toLowerCase()
      const uid = String(tx.kartu_uid || '').toLowerCase()
      const petugas = String(tx.petugas_kasir || '').toLowerCase()

      const matchSearch =
        !q ||
        id.includes(q) ||
        sesi.includes(q) ||
        nama.includes(q) ||
        info.includes(q) ||
        titik.includes(q) ||
        uid.includes(q) ||
        petugas.includes(q)

      let matchStatus = true
      if (txStatusFilter !== 'ALL') {
        if (txStatusFilter === 'BISA_DIKOREKSI') {
          matchStatus = tx.status !== 'VOID' && tx.status !== 'DIKOREKSI' && tx.dapatDikoreksi !== false
        } else if (txStatusFilter === 'VOID') {
          matchStatus = tx.status === 'VOID'
        } else if (txStatusFilter === 'DIKOREKSI') {
          matchStatus = tx.status === 'DIKOREKSI'
        }
      }

      return matchSearch && matchStatus
    })
  }, [transaksiList, txSearchQuery, txStatusFilter])

  // Summary Metrics Calculation
  const totalKoreksiKredit = useMemo(() => {
    return koreksiList
      .filter((k) => k.arah === 'KREDIT')
      .reduce((acc, curr) => acc + curr.nominal, 0)
  }, [koreksiList])

  const totalKoreksiDebit = useMemo(() => {
    return koreksiList
      .filter((k) => k.arah === 'DEBIT')
      .reduce((acc, curr) => acc + curr.nominal, 0)
  }, [koreksiList])

  const totalTransaksiTerkoreksi = useMemo(() => {
    return transaksiList.filter((t) => t.status === 'DIKOREKSI').length
  }, [transaksiList])

  const handleExportExcel = async () => {
    if (filteredKoreksi.length === 0) {
      toast.warning('Tidak ada data mutasi koreksi untuk diekspor')
      return
    }

    try {
      await laporanApi.eksporExcel({ jenis: 'KOREKSI_SALDO' })
      toast.success('Ekspor Excel Berhasil', {
        description: 'Laporan penyesuaian saldo (.xlsx) berhasil diunduh.',
      })
    } catch (err: unknown) {
      toast.error('Gagal Ekspor Excel', {
        description: getErrorMessage(err, 'Gagal mengekspor laporan penyesuaian saldo'),
      })
    }
  }

  const handleExportPdf = () => {
    if (filteredKoreksi.length === 0) {
      toast.warning('Tidak ada data mutasi koreksi untuk diekspor')
      return
    }

    try {
      exportKoreksiPdf(filteredKoreksi)
      toast.success('Ekspor PDF Berhasil', {
        description: 'Laporan penyesuaian saldo (.pdf) berhasil diunduh.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor PDF'
      toast.error('Gagal Ekspor PDF', { description: msg })
    }
  }

  const kepalaSekolah = isKepsek && userName ? userName : 'Kepala Sekolah'

  const handlePrintBeritaAcara = () => {
    if (!selectedKoreksiForPrint) return
    const html = buildKoreksiBeritaAcaraHtml({
      item: selectedKoreksiForPrint,
      schoolName,
      kepalaSekolah,
    })
    printHtmlInHiddenIframe(html, 'berita-acara-koreksi-iframe')
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb section='Saldo & Pengawasan' title='Penyesuaian Saldo Bendahara' />
        <HeaderActions />
      </Header>

      <Main className='space-y-6'>
        {/* Header Title & Actions */}
        <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight text-foreground'>
              Penyesuaian Saldo Bendahara
            </h1>
          </div>
          <div className='flex items-center gap-2'>
            <ExportButton
              onExportExcel={handleExportExcel}
              onExportPdf={handleExportPdf}
              disabled={filteredKoreksi.length === 0}
              data-testid='btn-koreksi-export'
            />
            {!isKepsek && (
              <Button
                size='sm'
                onClick={() => {
                  setSelectedTxForKoreksi(null)
                  setIsCreateModalOpen(true)
                }}
                className='gap-1.5 text-xs'
              >
                <Plus className='h-4 w-4' />
                Buat Penyesuaian Saldo
              </Button>
            )}
          </div>
        </div>

        {/* KPI Summary Cards */}
        <KoreksiKpiCards
          totalCatatan={totalKoreksiDb !== null ? totalKoreksiDb : koreksiList.length}
          totalKoreksiKredit={totalKoreksiKredit}
          totalKoreksiDebit={totalKoreksiDebit}
          totalTransaksiTerkoreksi={totalTransaksiTerkoreksi}
        />

        {/* Main Content Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className='space-y-4'
        >
          <TabsList className={`grid w-full ${isKepsek ? 'max-w-xs grid-cols-1' : 'max-w-xl grid-cols-2'}`}>
            <TabsTrigger value='riwayat' className='gap-2 text-xs'>
              <History className='h-3.5 w-3.5' />
              Riwayat Penyesuaian ({filteredKoreksi.length})
            </TabsTrigger>
            {!isKepsek && (
              <TabsTrigger value='transaksi-lampau' className='gap-2 text-xs'>
                <ReceiptText className='h-3.5 w-3.5' />
                Transaksi Kasir Terdahulu ({filteredTransaksi.length})
              </TabsTrigger>
            )}
          </TabsList>

          <KoreksiRiwayatTab
            isLoading={isLoading}
            errorKoreksi={errorKoreksi}
            searchQuery={searchQuery}
            arahFilter={arahFilter}
            filteredKoreksi={filteredKoreksi}
            onSearchChange={setSearchQuery}
            onArahFilterChange={setArahFilter}
            onResetFilters={() => {
              setSearchQuery('')
              setArahFilter('ALL')
            }}
            onRetry={() => void loadData(true)}
            onPrintBeritaAcara={(item) => {
              setSelectedKoreksiForPrint(item)
              setIsPrintModalOpen(true)
            }}
          />

          <KoreksiTransaksiTab
            isLoading={isLoading}
            errorTransaksi={errorTransaksi}
            txSearchQuery={txSearchQuery}
            txStatusFilter={txStatusFilter}
            filteredTransaksi={filteredTransaksi}
            onSearchChange={setTxSearchQuery}
            onStatusFilterChange={setTxStatusFilter}
            onResetFilters={() => {
              setTxSearchQuery('')
              setTxStatusFilter('ALL')
            }}
            onRetry={() => void loadData(true)}
            onSelectTxForKoreksi={(tx) => {
              setSelectedTxForKoreksi(tx)
              setIsCreateModalOpen(true)
            }}
          />
        </Tabs>
      </Main>

      {/* Modal Dialog Form Buat Mutasi Koreksi */}
      <KoreksiMutasiModal
        open={isCreateModalOpen}
        onOpenChange={setIsCreateModalOpen}
        initialTransaction={selectedTxForKoreksi}
        students={students}
        onSuccess={handleCreateSuccess}
      />

      {/* Modal Dialog Cetak Berita Acara Koreksi Audit */}
      <KoreksiPrintDialog
        open={isPrintModalOpen}
        onOpenChange={setIsPrintModalOpen}
        item={selectedKoreksiForPrint}
        schoolName={schoolName}
        kepalaSekolah={kepalaSekolah}
        onPrint={handlePrintBeritaAcara}
      />
    </>
  )
}

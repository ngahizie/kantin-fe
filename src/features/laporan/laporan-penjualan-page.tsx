import { TableToolbar } from '@/components/data-table'
import { useState, useEffect, useMemo } from 'react'
import { Layers, Store, Tag, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { getErrorMessage } from '@/lib/validation-error'
import { useRoleStore } from '@/stores/use-role-store'
import {
  LaporanDateFilter,
  getDefaultDateFilter,
  LaporanExportButton,
  LaporanForbiddenState,
  isForbiddenError,
} from './components'
import { PenjualanSummaryCards } from './components/penjualan-summary-cards'
import {
  PenjualanItemTab,
  PenjualanKategoriTab,
} from './components/penjualan-item-kategori-tabs'
import {
  PenjualanDimensiTab,
  PenjualanKasirTab,
} from './components/penjualan-kasir-dimensi-tabs'
import { laporanApi } from './api/laporan-api'
import { exportPenjualanPdf } from './penjualan-utils'
import type {
  RingkasanPenjualan,
  BarisPenjualanItem,
  BarisPenjualanKategori,
  BarisPenjualanDimensi,
  BarisPenjualanKasir,
  JenisLaporanEkspor,
  LaporanFilterParams,
} from './types'

export function LaporanPenjualanPage() {
  const { currentRole } = useRoleStore()
  const isAdmin = currentRole === 'admin'
  const [ringkasan, setRingkasan] = useState<RingkasanPenjualan | null>(null)
  const [items, setItems] = useState<BarisPenjualanItem[]>([])
  const [kategoris, setKategoris] = useState<BarisPenjualanKategori[]>([])
  const [titikList, setTitikList] = useState<BarisPenjualanDimensi[]>([])
  const [petugasList, setPetugasList] = useState<BarisPenjualanDimensi[]>([])
  const [kasirs, setKasirs] = useState<BarisPenjualanKasir[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isForbidden, setIsForbidden] = useState(false)
  const [isKasirError, setIsKasirError] = useState(false)
  const [isRetryingKasir, setIsRetryingKasir] = useState(false)

  const [activeTab, setActiveTab] = useState<
    'item' | 'kategori' | 'titik' | 'petugas' | 'kasir'
  >('item')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<'terlaris' | 'laba' | 'margin'>('terlaris')

  // Filter Tanggal / Rentang Waktu (Default: Hari Ini)
  const [dateFilterParams, setDateFilterParams] = useState<LaporanFilterParams>(
    () => getDefaultDateFilter().params
  )
  const [dateFilterLabel, setDateFilterLabel] = useState<string>(
    () => getDefaultDateFilter().label
  )

  useEffect(() => {
    let isMounted = true
    const init = async () => {
      try {
        setIsLoading(true)
        setIsForbidden(false)
        setIsKasirError(false)
        let breakdownFailed = false
        const [resRingkasan, resItems, resKategoris, resTitik, resPetugas] = await Promise.all([
          laporanApi.getPenjualan(dateFilterParams),
          laporanApi.getPenjualanPerItem(dateFilterParams),
          laporanApi.getPenjualanPerKategori(dateFilterParams),
          laporanApi.getPenjualanPerTitik(dateFilterParams).catch(() => {
            breakdownFailed = true
            return []
          }),
          laporanApi.getPenjualanPerPetugas(dateFilterParams).catch(() => {
            breakdownFailed = true
            return []
          }),
        ])
        if (breakdownFailed) {
          toast.warning('Sebagian rincian penjualan (per titik/petugas) gagal dimuat')
        }
        let kasirFailed = false
        const resKasirs = await laporanApi.getPenjualanPerKasir(dateFilterParams).catch((err) => {
          kasirFailed = true
          // eslint-disable-next-line no-console
          console.warn('Endpoint penjualan per kasir belum tersedia atau gagal:', err)
          return []
        })
        if (!isMounted) return
        setRingkasan(resRingkasan)
        setItems(resItems)
        setKategoris(resKategoris)
        setTitikList(resTitik)
        setPetugasList(resPetugas)
        setKasirs(resKasirs)
        setIsKasirError(kasirFailed)
      } catch (err: unknown) {
        if (!isMounted) return
        if (isForbiddenError(err)) {
          setIsForbidden(true)
        } else {
          const msg = err instanceof Error ? err.message : 'Gagal memuat data penjualan'
          toast.error('Gagal Memuat Laporan Penjualan', { description: msg })
        }
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }
    void init()
    return () => {
      isMounted = false
    }
  }, [dateFilterParams])

  const handleRetryKasir = async () => {
    try {
      setIsRetryingKasir(true)
      const res = await laporanApi.getPenjualanPerKasir(dateFilterParams)
      setKasirs(res)
      setIsKasirError(false)
      toast.success('Data titik kasir berhasil dimuat ulang')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat ulang data kasir'
      toast.error('Gagal Memuat Kasir', { description: msg })
    } finally {
      setIsRetryingKasir(false)
    }
  }

  const summaryPenjualanBersih = ringkasan?.penjualanBersih ?? 0
  const summaryTotalModal = ringkasan?.totalModal ?? 0
  const summaryLaba = ringkasan?.laba ?? 0
  const summaryMargin = ringkasan?.marginPersen ?? 0

  // Filter & Sort Items
  const filteredItems = useMemo(() => {
    let list = [...items]
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      list = list.filter(
        (i) =>
          (i.nama || '').toLowerCase().includes(q) ||
          (i.kategoriNama || '').toLowerCase().includes(q)
      )
    }

    if (sortBy === 'terlaris') {
      list.sort((a, b) => (b.qty ?? 0) - (a.qty ?? 0))
    } else if (sortBy === 'laba') {
      list.sort(
        (a, b) =>
          (b.laba ?? b.labaKotor ?? 0) - (a.laba ?? a.labaKotor ?? 0)
      )
    } else if (sortBy === 'margin') {
      list.sort(
        (a, b) =>
          (b.marginPersen ?? b.margin ?? 0) - (a.marginPersen ?? a.margin ?? 0)
      )
    }
    return list
  }, [items, searchQuery, sortBy])

  // Filter Kategoris
  const filteredKategoris = useMemo(() => {
    if (!searchQuery.trim()) return kategoris
    const q = searchQuery.toLowerCase()
    return kategoris.filter((k) => (k.nama || '').toLowerCase().includes(q))
  }, [kategoris, searchQuery])

  // Filter Kasirs
  const filteredKasirs = useMemo(() => {
    if (!searchQuery.trim()) return kasirs
    const q = searchQuery.toLowerCase()
    return kasirs.filter(
      (k) =>
        (k.namaTitikKasir || '').toLowerCase().includes(q) ||
        (k.petugas || '').toLowerCase().includes(q)
    )
  }, [kasirs, searchQuery])

  // Filter Titik Kasir
  const filteredTitik = useMemo(() => {
    if (!searchQuery.trim()) return titikList
    const q = searchQuery.toLowerCase()
    return titikList.filter(
      (t) =>
        (t.nama || '').toLowerCase().includes(q) ||
        String(t.kunciId).includes(q)
    )
  }, [titikList, searchQuery])

  // Filter Petugas
  const filteredPetugas = useMemo(() => {
    if (!searchQuery.trim()) return petugasList
    const q = searchQuery.toLowerCase()
    return petugasList.filter(
      (p) =>
        (p.nama || '').toLowerCase().includes(q) ||
        String(p.kunciId).includes(q)
    )
  }, [petugasList, searchQuery])

  const hasExportData =
    items.length > 0 ||
    kategoris.length > 0 ||
    titikList.length > 0 ||
    petugasList.length > 0 ||
    kasirs.length > 0

  // Handler Ekspor Excel resmi via backend (tercatat audit & konsisten RBAC)
  const handleExportExcel = async () => {
    if (!ringkasan) {
      toast.error('Data belum siap untuk diekspor')
      return
    }

    const tabToJenis: Record<typeof activeTab, JenisLaporanEkspor> = {
      item: 'PENJUALAN_ITEM',
      kategori: 'PENJUALAN_KATEGORI',
      titik: 'PENJUALAN_TITIK',
      petugas: 'PENJUALAN_PETUGAS',
      kasir: 'PENJUALAN_KASIR',
    }

    try {
      await laporanApi.eksporExcel({
        jenis: tabToJenis[activeTab],
        ...dateFilterParams,
      })

      toast.success('Ekspor Excel Berhasil', {
        description: `Laporan ${tabToJenis[activeTab]} berhasil diunduh dari server.`,
      })
    } catch (err: unknown) {
      toast.error('Gagal Ekspor', {
        description: getErrorMessage(err, 'Gagal mengekspor berkas Excel'),
      })
    }
  }

  // Handler Ekspor PDF (Multi-Section Dokumen Resmi)
  const handleExportPdf = () => {
    if (!ringkasan) {
      toast.error('Data belum siap untuk diekspor')
      return
    }

    try {
      exportPenjualanPdf({
        isAdmin,
        dateFilterLabel,
        ringkasan,
        items,
        kategoris,
        kasirs,
      })

      toast.success('Ekspor PDF Berhasil', {
        description: 'Dokumen PDF laporan penjualan berhasil diunduh.',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor berkas PDF'
      toast.error('Gagal Ekspor PDF', { description: msg })
    }
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb
          section='Laporan Keuangan'
          title={isAdmin ? 'Laporan Penjualan' : 'Penjualan & Keuntungan'}
        />
        <HeaderActions />
      </Header>

      <Main className="space-y-6">
          {isForbidden ? (
            <LaporanForbiddenState reportTitle="Laporan Penjualan" />
          ) : (
          <>
          {/* Header Action Section */}
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                {isAdmin ? 'Laporan Penjualan Kantin' : 'Laporan Penjualan & Keuntungan'}
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Periode: <strong className="text-foreground">{dateFilterLabel}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <LaporanDateFilter
                hidePresets
                initialPreset="TODAY"
                onChange={(params, label) => {
                  setDateFilterParams(params)
                  setDateFilterLabel(label)
                }}
              />
              <LaporanExportButton
                onExportExcel={handleExportExcel}
                onExportPdf={handleExportPdf}
                disabled={isLoading || !ringkasan || !hasExportData}
              />
            </div>
          </div>

          {/* SUMMARY CARDS GRID */}
          <PenjualanSummaryCards isAdmin={isAdmin} ringkasan={ringkasan} />

          {/* TABS VIEW: PER ITEM, PER KATEGORI, PER TITIK, PER PETUGAS, PER KASIR */}
          <Tabs
            value={activeTab}
            onValueChange={(v) =>
              setActiveTab(v as 'item' | 'kategori' | 'titik' | 'petugas' | 'kasir')
            }
            className="space-y-4"
          >
            <TableToolbar
              extraLeft={
                <TabsList className="flex flex-wrap h-auto w-full sm:w-auto">
                  <TabsTrigger value="item" className="gap-2">
                    <Layers className="h-4 w-4" />
                    <span>Per Menu ({items.length})</span>
                  </TabsTrigger>
                  <TabsTrigger value="kategori" className="gap-2">
                    <Tag className="h-4 w-4" />
                    <span>Per Kategori ({kategoris.length})</span>
                  </TabsTrigger>
                  <TabsTrigger value="titik" className="gap-2">
                    <Store className="h-4 w-4" />
                    <span>Per Titik Kasir ({titikList.length})</span>
                  </TabsTrigger>
                  <TabsTrigger value="petugas" className="gap-2">
                    <UserCheck className="h-4 w-4" />
                    <span>Per Petugas ({petugasList.length})</span>
                  </TabsTrigger>
                  <TabsTrigger value="kasir" className="gap-2">
                    <Store className="h-4 w-4" />
                    <span>Per Kasir ({kasirs.length})</span>
                  </TabsTrigger>
                </TabsList>
              }
              searchPlaceholder="Cari data laporan..."
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              filters={
                activeTab === 'item' && !isAdmin
                  ? [
                      {
                        title: 'Urutkan',
                        options: [
                          { label: 'Terlaris', value: 'terlaris' },
                          { label: 'Keuntungan Terbesar', value: 'laba' },
                          { label: 'Persen Untung Tertinggi', value: 'margin' },
                        ],
                        selectedValues: [sortBy],
                        onSelect: (vals) => setSortBy((vals[0] as 'terlaris' | 'laba' | 'margin') || 'terlaris'),
                        isSingleSelect: true,
                      },
                    ]
                  : []
              }
              isFiltered={Boolean(searchQuery || (activeTab === 'item' && !isAdmin && sortBy !== 'terlaris'))}
              onReset={() => {
                setSearchQuery('')
                setSortBy('terlaris')
              }}
            />

            <PenjualanItemTab
              isAdmin={isAdmin}
              isLoading={isLoading}
              filteredItems={filteredItems}
              summaryPenjualanBersih={summaryPenjualanBersih}
              summaryTotalModal={summaryTotalModal}
              summaryLaba={summaryLaba}
              summaryMargin={summaryMargin}
            />

            <PenjualanKategoriTab
              isAdmin={isAdmin}
              isLoading={isLoading}
              filteredKategoris={filteredKategoris}
              kategorisTotalQty={kategoris.reduce((acc, k) => acc + (k.qty || 0), 0)}
              summaryPenjualanBersih={summaryPenjualanBersih}
              summaryTotalModal={summaryTotalModal}
              summaryLaba={summaryLaba}
              summaryMargin={summaryMargin}
            />

            <PenjualanKasirTab
              isLoading={isLoading}
              isKasirError={isKasirError}
              isRetryingKasir={isRetryingKasir}
              filteredKasirs={filteredKasirs}
              onRetryKasir={handleRetryKasir}
            />

            <PenjualanDimensiTab
              tab='titik'
              title='Penjualan per Titik Kasir'
              description='Rekap transaksi, nilai penjualan, dan laba kotor per titik pos kasir.'
              columnLabel='Titik Kasir'
              prefix='Titik #'
              rows={filteredTitik}
              isAdmin={isAdmin}
              isLoading={isLoading}
            />

            <PenjualanDimensiTab
              tab='petugas'
              title='Penjualan per Petugas'
              description='Rekap transaksi, nilai penjualan, dan laba kotor per petugas kasir.'
              columnLabel='Petugas'
              prefix='Petugas #'
              rows={filteredPetugas}
              isAdmin={isAdmin}
              isLoading={isLoading}
            />
          </Tabs>
          </>
          )}
      </Main>
    </>
  )
}

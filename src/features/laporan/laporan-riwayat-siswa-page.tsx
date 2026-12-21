import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { ArrowLeft, Search, User, X } from 'lucide-react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { printHtmlInHiddenIframe } from '@/lib/print-iframe'
import { getErrorMessage } from '@/lib/validation-error'
import {
  LaporanExportButton,
  LaporanForbiddenState,
  isForbiddenError,
} from './components'
import { RiwayatSiswaProfileCard } from './components/riwayat-siswa-profile-card'
import { RiwayatSiswaReceiptDialog } from './components/riwayat-siswa-receipt-dialog'
import { RiwayatSiswaTable } from './components/riwayat-siswa-table'
import { laporanApi } from './api/laporan-api'
import {
  buildRiwayatReceiptHtml,
  exportRiwayatSiswaPdf,
} from './riwayat-siswa-utils'
import {
  type LaporanPerSiswa,
  type ProfilSiswaRiwayat,
  type RiwayatBelanjaSiswaItem,
  type SiswaSaldoDetail,
} from './types'

export function LaporanRiwayatSiswaPage() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { siswaId?: unknown }
  // Nilai awal diambil sekali saat mount; selanjutnya state halaman yang memimpin dan URL disinkronkan lewat router.
  const initialSiswaIdRef = useRef<unknown>(search.siswaId)
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  })

  // Identitas fungsi dijaga stabil agar efek pemuatan data tidak berjalan ulang saat router me-render ulang.
  const syncSiswaIdToUrl = useCallback((siswaId: number | null) => {
    void navigateRef.current({
      to: '/laporan/riwayat-siswa',
      search: siswaId === null ? {} : { siswaId },
      replace: true,
    })
  }, [])

  const [siswaList, setSiswaList] = useState<SiswaSaldoDetail[]>([])
  const [selectedSiswaId, setSelectedSiswaId] = useState<number | null>(null)
  const [searchStudentQuery, setSearchStudentQuery] = useState('')
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const searchContainerRef = useRef<HTMLDivElement>(null)

  const [profil, setProfil] = useState<ProfilSiswaRiwayat | null>(null)
  const [riwayat, setRiwayat] = useState<RiwayatBelanjaSiswaItem[]>([])
  const [laporanPerSiswa, setLaporanPerSiswa] = useState<LaporanPerSiswa | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isForbidden, setIsForbidden] = useState(false)

  // Filters
  const [searchFilter, setSearchFilter] = useState('')
  const [jenisFilter, setJenisFilter] = useState<string>('ALL')

  // Modal Struk Digital
  const [selectedTrxForReceipt, setSelectedTrxForReceipt] =
    useState<RiwayatBelanjaSiswaItem | null>(null)

  // Tutup dropdown saat klik di luar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false)
        const currentStudent = siswaList.find((s) => s.siswaId === selectedSiswaId)
        if (currentStudent) {
          setSearchStudentQuery(
            `${currentStudent.nis || '-'} - ${currentStudent.nama || 'Siswa'} (${currentStudent.kelas || '-'})`
          )
        }
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [siswaList, selectedSiswaId])

  // Load daftar siswa terlebih dahulu
  useEffect(() => {
    let isMounted = true
    const init = async () => {
      try {
        const list = await laporanApi.getSiswaSaldoList()
        if (!isMounted) return
        setSiswaList(list)

        const rawId = Number(initialSiswaIdRef.current)
        const initialId = Number.isInteger(rawId) && rawId > 0 ? rawId : null

        if (initialId) {
          const initialStudent = list.find((s) => s.siswaId === initialId)
          if (initialStudent) {
            setSelectedSiswaId(initialId)
            setSearchStudentQuery(
              `${initialStudent.nis || '-'} - ${initialStudent.nama || 'Siswa'} (${initialStudent.kelas || '-'})`
            )
          } else {
            // Fallback bila siswa tidak termasuk di daftar awal: cek langsung endpoint riwayat siswa
            let resolved = false
            try {
              const fallbackRes = await laporanApi.getRiwayatBelanjaSiswa(initialId)
              if (!isMounted) return
              const hasStudentProfil =
                Boolean(fallbackRes.profil?.nama && fallbackRes.profil.nama !== 'Siswa') ||
                fallbackRes.riwayat.length > 0
              if (hasStudentProfil) {
                resolved = true
                setSelectedSiswaId(initialId)
                setSearchStudentQuery(
                  `${fallbackRes.profil.nis || '-'} - ${fallbackRes.profil.nama || 'Siswa'} (${fallbackRes.profil.kelas || '-'})`
                )
              }
            } catch {
              if (!isMounted) return
            }

            if (!resolved) {
              setSelectedSiswaId(null)
              setSearchStudentQuery('')
              setProfil(null)
              setRiwayat([])
              setIsLoading(false)
              syncSiswaIdToUrl(null)
              toast.error('Siswa Tidak Ditemukan', {
                description: 'Siswa dengan ID tersebut tidak terdaftar di sekolah ini.',
              })
            }
          }
        } else {
          setSelectedSiswaId(null)
          setSearchStudentQuery('')
          setProfil(null)
          setRiwayat([])
          setIsLoading(false)
        }
      } catch (err: unknown) {
        if (!isMounted) return
        if (isForbiddenError(err)) {
          setIsForbidden(true)
        } else {
          toast.error('Gagal Memuat Daftar Siswa')
        }
        setIsLoading(false)
      }
    }
    void init()
    return () => {
      isMounted = false
    }
  }, [syncSiswaIdToUrl])

  // Sinkronisasi pencarian server saat dropdown terbuka agar siswa di luar daftar awal tetap bisa ditemukan
  useEffect(() => {
    const q = searchStudentQuery.trim()
    if (!isDropdownOpen || !q) return
    const selectedLabel = siswaList.find((s) => s.siswaId === selectedSiswaId)
    if (
      selectedLabel &&
      q === `${selectedLabel.nis || '-'} - ${selectedLabel.nama || 'Siswa'} (${selectedLabel.kelas || '-'})`
    ) {
      return
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const remote = await laporanApi.getSiswaSaldoList(q, 50)
        if (!cancelled && remote.length > 0) {
          setSiswaList((prev) => {
            const existingIds = new Set(prev.map((s) => s.siswaId))
            const additions = remote.filter((s) => !existingIds.has(s.siswaId))
            return additions.length > 0 ? [...prev, ...additions] : prev
          })
        }
      } catch {
        // Pertahankan hasil filter lokal jika pencarian server gagal
      }
    }, 250)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [isDropdownOpen, searchStudentQuery, selectedSiswaId, siswaList])

  // Filter pencarian siswa di search box (null-safe)
  const filteredStudents = useMemo(() => {
    if (!searchStudentQuery.trim()) return siswaList
    const q = searchStudentQuery.toLowerCase().trim()
    return siswaList.filter((s) => {
      const matchNis = (s.nis || '').toLowerCase().includes(q)
      const matchNisn = (s.nisn || '').toLowerCase().includes(q)
      const matchNama = (s.nama || '').toLowerCase().includes(q)
      const matchKelas = (s.kelas || '').toLowerCase().includes(q)
      return matchNis || matchNisn || matchNama || matchKelas
    })
  }, [siswaList, searchStudentQuery])

  const handleSelectStudent = (s: SiswaSaldoDetail) => {
    setSelectedSiswaId(s.siswaId)
    setSearchStudentQuery(`${s.nis || '-'} - ${s.nama || 'Siswa'} (${s.kelas || '-'})`)
    setIsDropdownOpen(false)
    syncSiswaIdToUrl(s.siswaId)
  }

  const handleClearStudent = () => {
    setSelectedSiswaId(null)
    setSearchStudentQuery('')
    setProfil(null)
    setRiwayat([])
    setLaporanPerSiswa(null)
    setIsDropdownOpen(false)
    syncSiswaIdToUrl(null)
  }

  useEffect(() => {
    if (!selectedSiswaId) return
    let isMounted = true
    const fetchRiwayat = async (id: number) => {
      setIsLoading(true)
      try {
        const [res, perSiswaRes] = await Promise.all([
          laporanApi.getRiwayatBelanjaSiswa(id),
          laporanApi.getPerSiswa(id).catch(() => null),
        ])
        if (!isMounted) return
        setLaporanPerSiswa(perSiswaRes)
        const currentStudent = siswaList.find((s) => s.siswaId === id)
        const profilData: ProfilSiswaRiwayat = {
          ...res.profil,
          nis: res.profil.nis && res.profil.nis !== '-' ? res.profil.nis : (currentStudent?.nis || '-'),
          nama: res.profil.nama && res.profil.nama !== 'Siswa' ? res.profil.nama : (currentStudent?.nama || 'Siswa'),
          kelas: res.profil.kelas && res.profil.kelas !== '-' ? res.profil.kelas : (currentStudent?.kelas || '-'),
          saldo: res.profil.saldo ?? (currentStudent?.saldo || 0),
          limitHarian: res.profil.limitHarian ?? (currentStudent?.limitHarian || 0),
          isBlocked: res.profil.isBlocked ?? (currentStudent?.isBlocked || false),
          parentName: res.profil.parentName && res.profil.parentName !== '-' ? res.profil.parentName : (currentStudent?.parentName || '-'),
          parentPhone: res.profil.parentPhone && res.profil.parentPhone !== '-' ? res.profil.parentPhone : (currentStudent?.parentPhone || '-'),
        }
        setProfil(profilData)
        setRiwayat(res.riwayat || [])
      } catch (err: unknown) {
        if (!isMounted) return
        const isNotFound =
          (err as { response?: { status?: number } })?.response?.status === 404 ||
          (err as { status?: number })?.status === 404 ||
          (err instanceof Error && err.message?.includes('404'))

        if (isNotFound) {
          const currentStudent = siswaList.find((s) => s.siswaId === id)
          if (currentStudent) {
            setProfil({
              siswaId: id,
              nis: currentStudent.nis || '-',
              nama: currentStudent.nama || 'Siswa',
              kelas: currentStudent.kelas || '-',
              saldo: currentStudent.saldo || 0,
              belanjaHariIni: currentStudent.belanjaHariIni || 0,
              limitHarian: currentStudent.limitHarian || 0,
              isBlocked: currentStudent.isBlocked || false,
              parentName: currentStudent.parentName || '-',
              parentPhone: currentStudent.parentPhone || '-',
            })
            setRiwayat([])
          } else {
            setSelectedSiswaId(null)
            setSearchStudentQuery('')
            setProfil(null)
            setRiwayat([])
            syncSiswaIdToUrl(null)
            toast.error('Siswa Tidak Ditemukan', {
              description: 'Siswa tidak ditemukan atau bukan milik sekolah ini.',
            })
          }
        } else if (isForbiddenError(err)) {
          setIsForbidden(true)
        } else {
          const msg = err instanceof Error ? err.message : 'Gagal memuat riwayat siswa'
          toast.error('Gagal Memuat Riwayat', { description: msg })
        }
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }
    void fetchRiwayat(selectedSiswaId)
    return () => {
      isMounted = false
    }
  }, [selectedSiswaId, siswaList, syncSiswaIdToUrl])

  // Filter riwayat
  const filteredRiwayat = useMemo(() => {
    return riwayat.filter((trx) => {
      if (jenisFilter !== 'ALL' && trx.jenis !== jenisFilter) {
        return false
      }
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase()
        const matchKeterangan = trx.keterangan.toLowerCase().includes(q)
        const matchRef = trx.referensiId.toLowerCase().includes(q)
        const matchKasir = trx.titikKasir.toLowerCase().includes(q)
        const matchItems =
          trx.items?.some((i) => i.nama.toLowerCase().includes(q)) || false
        return matchKeterangan || matchRef || matchKasir || matchItems
      }
      return true
    })
  }, [riwayat, jenisFilter, searchFilter])

  // Ekspor Excel resmi via backend (GET /api/laporan/ekspor?jenis=PER_SISWA)
  const handleExportExcel = async () => {
    if (!profil) {
      toast.error('Data profil siswa belum siap')
      return
    }

    if (filteredRiwayat.length === 0) {
      toast.info('Tidak ada riwayat transaksi untuk diekspor')
      return
    }

    try {
      await laporanApi.eksporExcel({
        jenis: 'PER_SISWA',
        siswaId: profil.siswaId,
      })

      toast.success('Ekspor Excel Berhasil', {
        description: `Rekening koran siswa ${profil.nama} (.xlsx) berhasil diunduh.`,
      })
    } catch (err: unknown) {
      toast.error('Gagal Ekspor', {
        description: getErrorMessage(err, 'Gagal mengekspor berkas Excel'),
      })
    }
  }

  const handleExportPdf = () => {
    if (!profil) {
      toast.error('Data profil siswa belum siap')
      return
    }

    if (filteredRiwayat.length === 0) {
      toast.info('Tidak ada riwayat transaksi untuk diekspor')
      return
    }

    try {
      exportRiwayatSiswaPdf(profil, filteredRiwayat)
      toast.success('Ekspor PDF Berhasil', {
        description: `Rekening koran siswa ${profil.nama} (.pdf) berhasil diunduh.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor berkas PDF'
      toast.error('Gagal Ekspor PDF', { description: msg })
    }
  }

  const handlePrintReceipt = () => {
    if (!selectedTrxForReceipt || !profil) return
    printHtmlInHiddenIframe(buildRiwayatReceiptHtml(selectedTrxForReceipt, profil))
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb section='Laporan Keuangan' title='Detail Riwayat Siswa' />
        <HeaderActions />
      </Header>

      <Main className="space-y-6">
          {isForbidden ? (
            <LaporanForbiddenState reportTitle="Laporan Riwayat Siswa" />
          ) : (
          <>
          {/* Header Action Section */}
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="icon"
                asChild
                className="h-9 w-9 shrink-0"
                title="Kembali ke Riwayat Transaksi"
              >
                <Link to="/laporan/riwayat-keseluruhan">
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">
                  Detail Riwayat Siswa
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Box Siswa (NIS/NISN/Nama) */}
              <div ref={searchContainerRef} className="relative w-72 sm:w-80">
                <Search className="text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none" />
                <Input
                  type="text"
                  placeholder="Cari & pilih siswa (NIS / Nama)..."
                  value={searchStudentQuery}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    setSearchStudentQuery(e.target.value)
                    setIsDropdownOpen(true)
                  }}
                  onFocus={(e: React.FocusEvent<HTMLInputElement>) => {
                    setIsDropdownOpen(true)
                    e.target.select()
                  }}
                  className="pl-8 pr-8 text-xs h-9"
                />
                {searchStudentQuery && (
                  <button
                    type="button"
                    onClick={handleClearStudent}
                    className="text-muted-foreground hover:text-foreground absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5"
                    title="Kosongkan pilihan siswa"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Dropdown Hasil Pencarian Siswa */}
                {isDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
                    {filteredStudents.length === 0 ? (
                      <div className="p-3 text-center text-xs text-muted-foreground">
                        Siswa tidak ditemukan.
                      </div>
                    ) : (
                      <div className="p-1">
                        {filteredStudents.map((s) => (
                          <button
                            key={s.siswaId}
                            type="button"
                            onClick={() => handleSelectStudent(s)}
                            className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground ${
                              selectedSiswaId === s.siswaId
                                ? 'bg-accent/80 font-semibold'
                                : ''
                            }`}
                          >
                            <div>
                              <p className="font-medium text-foreground">
                                {s.nama}
                              </p>
                              <p className="text-[11px] text-muted-foreground tabular-nums">
                                NIS: {s.nis || '-'} {s.nisn ? `• NISN: ${s.nisn}` : ''} • {s.kelas}
                              </p>
                            </div>
                            <Badge variant="outline" className="rounded-full border border-border bg-muted px-2 py-0 text-[10px] font-medium text-muted-foreground">
                              {s.kelas}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <LaporanExportButton
                  onExportExcel={handleExportExcel}
                  onExportPdf={handleExportPdf}
                  disabled={isLoading || !profil || filteredRiwayat.length === 0}
                />
              </div>
            </div>
          </div>

          {!selectedSiswaId ? (
            <Card className="py-16 text-center">
              <CardContent className="flex flex-col items-center justify-center space-y-4 max-w-md mx-auto">
                <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <User className="h-8 w-8" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold tracking-tight">
                    Pilih Siswa Terlebih Dahulu
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Silakan cari dan pilih siswa pada kolom pencarian di atas untuk melihat ringkasan profil, sisa saldo, batasan jajan, serta riwayat transaksi lengkapnya.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setIsDropdownOpen(true)
                    searchContainerRef.current?.querySelector('input')?.focus()
                  }}
                  className="gap-2 text-xs mt-2"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Buka Pencarian Siswa</span>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* STUDENT PROFILE CARD */}
              {profil && (
                <RiwayatSiswaProfileCard
                  profil={profil}
                  laporanPerSiswa={laporanPerSiswa}
                />
              )}

              {/* TABLE RIWAYAT TRANSAKSI SISWA */}
              <RiwayatSiswaTable
                isLoading={isLoading}
                filteredRiwayat={filteredRiwayat}
                searchFilter={searchFilter}
                jenisFilter={jenisFilter}
                onSearchFilterChange={setSearchFilter}
                onJenisFilterChange={setJenisFilter}
                onResetFilters={() => {
                  setSearchFilter('')
                  setJenisFilter('ALL')
                }}
                onSelectReceipt={setSelectedTrxForReceipt}
              />
            </>
          )}

          {/* DIALOG STRUK DIGITAL KASIR (UNTUK JAWAB KOMPLAIN ORTU) */}
          <RiwayatSiswaReceiptDialog
            trx={selectedTrxForReceipt}
            profil={profil}
            onClose={() => setSelectedTrxForReceipt(null)}
            onPrint={handlePrintReceipt}
          />
          </>
          )}
      </Main>
    </>
  )
}

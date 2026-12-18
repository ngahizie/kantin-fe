import { useState, useEffect, useRef, useCallback } from 'react'
import { type KartuSiswaMock } from '@/types/kantin'
import {
  AlertCircle,
  ArrowRight,
  Loader2,
  CheckCircle2,
  Users,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { siswaApi } from '@/lib/siswa-api'
import { tuApi } from './api/tu-api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Header } from '@/components/layout/header'
import { HeaderActions, HeaderBreadcrumb } from '@/components/layout/header-actions'
import { Main } from '@/components/layout/main'
import { formatDateIso, formatRupiah } from '@/lib/formatters'
import { pengaturanApi } from '@/features/pengaturan/api/pengaturan-api'
import type { PengaturanKantin } from '@/features/pengaturan/types'
import { PrintSlipModal, type TopupSlipData } from './print-slip-modal'
import { StudentSearchCard } from './student-search-card'
import { mapInfoSiswaToKartuSiswa } from './types'
import { useAuthStore } from '@/stores/auth-store'
import {
  generateTopupReferenceId,
  parseSafeTopupNominal,
  sanitizePenyetorName,
  MAX_PENYETOR_LENGTH,
} from './topup-utils'
import { sanitizeTopupErrorMessage } from './topup-error'

const PRESET_NOMINALS = [20000, 50000, 100000, 200000]
const DEFAULT_MAX_SALDO = 1000000
const DEFAULT_MIN_TOPUP = 5000
const DEFAULT_MAX_TOPUP = 500000
const isMockMode = () => import.meta.env.VITE_USE_MOCK === 'true'

export function TopupTunaiPage() {
  const [pengaturan, setPengaturan] = useState<PengaturanKantin | null>(null)
  const [students, setStudents] = useState<KartuSiswaMock[]>([])
  const [isLoadingStudents, setIsLoadingStudents] = useState(true)
  const [selectedStudent, setSelectedStudent] = useState<KartuSiswaMock | null>(
    null
  )
  const [nominal, setNominal] = useState<string>('')
  const [namaPenyetor, setNamaPenyetor] = useState<string>('Orang Tua / Wali')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const isSubmittingRef = useRef(false)
  const pendingRefNoRef = useRef<{ key: string; refNo: string } | null>(null)
  const selectFetchSeqRef = useRef(0)

  const [slipData, setSlipData] = useState<TopupSlipData | null>(null)
  const [isSlipOpen, setIsSlipOpen] = useState(false)

  useEffect(() => {
    let isMounted = true

    // Muat konfigurasi pengaturan kantin sekolah (plafon saldo, min/max topup)
    void pengaturanApi
      .getPengaturan()
      .then((cfg) => {
        if (isMounted && cfg) {
          setPengaturan(cfg)
        }
      })
      .catch(() => {
        if (isMounted) {
          toast.warning('Pengaturan kantin gagal dimuat', {
            description: 'Batas saldo dan nominal top-up sementara memakai nilai bawaan.',
          })
        }
      })

    const loadStudents = async () => {
      setIsLoadingStudents(true)
      let currentList: KartuSiswaMock[] = []
      try {
        const res = await siswaApi.getList({ batas: 50 })
        if (
          isMounted &&
          res.data?.data &&
          Array.isArray(res.data.data)
        ) {
          const mapped = res.data.data.map(mapInfoSiswaToKartuSiswa)
          if (isMockMode()) {
            const { applyStoredSaldoOverrides } = await import('./saldo-storage')
            currentList = applyStoredSaldoOverrides(mapped)
          } else {
            currentList = mapped
          }
          if (isMounted) setStudents(currentList)
        }
      } catch {
        if (isMounted) {
          setStudents([])
        }
      } finally {
        if (isMounted) {
          setIsLoadingStudents(false)
        }
      }

      if (currentList.length === 0) return
    }
    void loadStudents()
    return () => {
      isMounted = false
    }
  }, [])

  // Muat saldo riil & RFID hanya untuk siswa yang dipilih (hindari badai 100 request saat mount)
  const handleSelectStudent = useCallback(async (student: KartuSiswaMock | null) => {
    setSelectedStudent(student)
    if (!student) return

    const seq = ++selectFetchSeqRef.current
    try {
      const [saldoRes, rfidRes] = await Promise.all([
        siswaApi.getSaldo(student.siswa_id).catch(() => null),
        siswaApi.getRfid(student.siswa_id).catch(() => null),
      ])
      if (seq !== selectFetchSeqRef.current) return

      const liveSaldo = saldoRes?.data?.data?.saldo
      const liveRfid = rfidRes?.data?.data?.rfidUid
      let nextSaldo = student.saldo
      if (
        typeof liveSaldo === 'number' &&
        Number.isFinite(liveSaldo) &&
        liveSaldo >= 0
      ) {
        if (isMockMode()) {
          const { saveStoredSaldo } = await import('./saldo-storage')
          saveStoredSaldo(student.siswa_id, liveSaldo)
        }
        nextSaldo = liveSaldo
      }

      const nextRfid = liveRfid || student.uid
      if (nextSaldo === student.saldo && nextRfid === student.uid) return

      const enriched: KartuSiswaMock = {
        ...student,
        saldo: nextSaldo,
        uid: nextRfid,
      }
      setSelectedStudent((prev) =>
        prev?.siswa_id === student.siswa_id ? enriched : prev
      )
      setStudents((prev) =>
        prev.map((s) => (s.siswa_id === student.siswa_id ? enriched : s))
      )
    } catch {
      // Pertahankan data awal siswa jika sinkronisasi saldo/RFID gagal
    }
  }, [])

  // Keep selected student object updated if list changes
  const currentStudent = selectedStudent
    ? students.find((s) => s.siswa_id === selectedStudent.siswa_id) ||
      selectedStudent
    : null

  const minTopup = pengaturan?.minTopup ?? DEFAULT_MIN_TOPUP
  const maksTopup = pengaturan?.maksTopup ?? DEFAULT_MAX_TOPUP
  const batasSaldoSekolah =
    pengaturan?.batasSaldoSiswa ?? DEFAULT_MAX_SALDO

  const nominalNum = parseSafeTopupNominal(nominal)
  const cleanNamaPenyetor = sanitizePenyetorName(namaPenyetor)
  const saldoSaatIni = currentStudent?.saldo || 0
  const saldoBaru = saldoSaatIni + nominalNum
  const isUnderMinTopup = nominalNum > 0 && nominalNum < minTopup
  const isOverMaksTopup = nominalNum > maksTopup
  const isExceedingLimit = saldoBaru > batasSaldoSekolah
  const isStudentBlocked = currentStudent?.is_blocked ?? false

  const isValidSubmit =
    currentStudent !== null &&
    !isStudentBlocked &&
    nominalNum >= minTopup &&
    !isOverMaksTopup &&
    !isExceedingLimit &&
    cleanNamaPenyetor.length > 0 &&
    cleanNamaPenyetor.length <= MAX_PENYETOR_LENGTH

  const handleSelectPreset = (amount: number) => {
    setNominal(amount.toString())
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmittingRef.current || isSubmitting) return
    if (!currentStudent || !isValidSubmit) return

    isSubmittingRef.current = true
    setIsSubmitting(true)
    try {
      let result: TopupSlipData | null = null

      const currentUser = useAuthStore.getState().auth.user
      const rawPetugasId = currentUser?.userId ? Number(currentUser.userId) : NaN
      if (Number.isNaN(rawPetugasId) || rawPetugasId <= 0) {
        toast.error('Sesi Petugas Tidak Valid', {
          description: 'ID petugas tidak ditemukan. Silakan masuk kembali.',
        })
        return
      }

      const petugasNama = currentUser?.nama || 'Petugas TU'
      const petugasId = rawPetugasId

      const safePenyetor = sanitizePenyetorName(namaPenyetor)
      if (!safePenyetor || nominalNum < minTopup) return

      const now = new Date()
      const idempotencyKey = `${currentStudent.siswa_id}:${nominalNum}:${safePenyetor}`
      const refNo =
        pendingRefNoRef.current?.key === idempotencyKey
          ? pendingRefNoRef.current.refNo
          : generateTopupReferenceId(now)
      pendingRefNoRef.current = { key: idempotencyKey, refNo }

      const response = await tuApi.topupSaldo({
        subjekTipe: 'SISWA',
        siswaId: currentStudent.siswa_id,
        nominal: nominalNum,
        penyetor: safePenyetor,
        referensiId: refNo,
      })
      const resData = response.data?.data
      const saldoAwal = resData?.saldoSebelum ?? currentStudent.saldo
      const saldoBaruRes = resData?.saldoSetelah ?? saldoAwal + nominalNum

      result = {
        ref_no: refNo,
        waktu: resData?.waktu || now.toISOString(),
        petugas_nama: petugasNama,
        nama_penyetor: safePenyetor,
        nominal: nominalNum,
        saldo_awal: saldoAwal,
        saldo_baru: saldoBaruRes,
        siswa: {
          siswa_id: currentStudent.siswa_id,
          nis: currentStudent.nis,
          nama: currentStudent.nama,
          kelas: currentStudent.kelas,
          foto_url: currentStudent.foto_url,
        },
      }

      if (result) {
        pendingRefNoRef.current = null
        if (isMockMode()) {
          // Simpan saldo baru & riwayat top-up ke storage lokal hanya pada mode mock
          const { saveStoredSaldo, saveTopupTransaction } = await import('./saldo-storage')
          const resolvedWibDate = formatDateIso(result.waktu)
          saveStoredSaldo(currentStudent.siswa_id, result.saldo_baru)
          saveTopupTransaction({
            id: result.ref_no,
            waktu: result.waktu,
            siswa_nama: currentStudent.nama,
            siswa_info: `${currentStudent.kelas} (NIS: ${currentStudent.nis})`,
            nominal: result.nominal,
            penyetor: result.nama_penyetor,
            referensi_id: result.ref_no,
            tanggal: resolvedWibDate !== '-' ? resolvedWibDate : formatDateIso(now),
            petugas_id: petugasId,
          })
        }

        toast.success(
          `Isi saldo ${formatRupiah(nominalNum)} berhasil!`,
          {
            description: `Saldo baru ${currentStudent.nama}: ${formatRupiah(result.saldo_baru)}`,
          }
        )

        // Update saldo lokal di UI
        setStudents((prev) =>
          prev.map((s) =>
            s.siswa_id === currentStudent!.siswa_id
              ? { ...s, saldo: result!.saldo_baru }
              : s
          )
        )
        setSelectedStudent((prev) =>
          prev ? { ...prev, saldo: result!.saldo_baru } : null
        )

        // Set slip & buka modal
        setSlipData(result)
        setIsSlipOpen(true)

        // Reset nominal
        setNominal('')
      }
    } catch (err: unknown) {
      const message = sanitizeTopupErrorMessage(err)
      toast.error('Pengisian Saldo Gagal', { description: message })
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <>
      <Header fixed>
        <HeaderBreadcrumb section='Layanan TU' title='Isi Saldo Tunai Siswa' />
        <HeaderActions />
      </Header>

      <Main className='space-y-6'>
        {/* Header Title Section */}
        <div>
          <h1 className='text-2xl font-bold tracking-tight text-foreground'>
            Isi Saldo Siswa
          </h1>
        </div>

        {/* Ringkasan Status Header Cards */}
        <div className='grid gap-4 sm:grid-cols-3'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                Total Siswa Terdaftar
              </CardTitle>
              <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-400'>
                <Users className='size-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
                {students.length} Siswa
              </div>
              <p className='mt-1 text-xs text-muted-foreground'>
                Jumlah seluruh siswa terdaftar
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                Status Kartu Siswa
              </CardTitle>
              <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-400'>
                <ShieldCheck className='size-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums'>
                {students.filter((s) => !s.is_blocked).length} Kartu Aktif
              </div>
              <p className='mt-1 text-xs text-muted-foreground'>
                Kartu aktif dan bisa digunakan transaksi
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2 gap-2'>
              <CardTitle className='text-sm font-medium text-muted-foreground min-w-0 truncate'>
                Batas Saldo Maksimal
              </CardTitle>
              <div className='flex size-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-400'>
                <Wallet className='size-4' />
              </div>
            </CardHeader>
            <CardContent>
              <div className='text-2xl font-bold tracking-tight text-foreground tabular-nums'>
                {formatRupiah(batasSaldoSekolah)}
              </div>
              <p className='mt-1 text-xs text-muted-foreground'>
                Batas maksimal saldo yang bisa disimpan
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-12'>
          {/* Left Column: Student Search Card (5 Cols) */}
          <div className='space-y-6 lg:col-span-5'>
            <StudentSearchCard
              students={students}
              selectedStudent={currentStudent}
              onSelectStudent={handleSelectStudent}
              isLoading={isLoadingStudents}
            />
          </div>

          {/* Right Column: Topup Form (7 Cols) */}
          <div className='space-y-6 lg:col-span-7'>
            <Card>
              <CardHeader className='pb-4'>
                <CardTitle className='text-lg font-semibold'>
                  Form Pengisian Saldo Tunai
                </CardTitle>
                <CardDescription className='text-xs'>
                  Pilih nominal cepat atau masukkan jumlah uang yang disetorkan
                </CardDescription>
              </CardHeader>
              <CardContent className='space-y-6'>
                <form onSubmit={handleSubmit} className='space-y-6'>
                  {/* Preset Nominal Buttons */}
                  <div className='space-y-2'>
                    <Label className='text-xs font-semibold tracking-wider text-muted-foreground uppercase'>
                      Pilihan Cepat Nominal
                    </Label>
                    <div className='grid grid-cols-2 gap-2.5 sm:grid-cols-4'>
                      {PRESET_NOMINALS.map((preset) => (
                        <Button
                          key={preset}
                          type='button'
                          variant={
                            nominalNum === preset ? 'default' : 'outline'
                          }
                          className='h-10 text-xs font-semibold tabular-nums sm:text-sm'
                          onClick={() => handleSelectPreset(preset)}
                        >
                          {formatRupiah(preset)}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Input Nominal Bebas */}
                  <div className='space-y-2'>
                    <Label
                      htmlFor='nominal-input'
                      className='text-xs font-semibold tracking-wider text-muted-foreground uppercase'
                    >
                      Jumlah Saldo yang Diisi (Rp)
                    </Label>
                    <div className='relative'>
                      <span className='absolute top-1/2 left-3 -translate-y-1/2 text-sm font-semibold text-muted-foreground'>
                        Rp
                      </span>
                      <Input
                        id='nominal-input'
                        type='text'
                        inputMode='numeric'
                        maxLength={9}
                        placeholder='Masukkan nominal, contoh: 75000'
                        value={nominal}
                        onChange={(e) => setNominal(e.target.value.replace(/\D/g, ''))}
                        className='pl-10 font-mono text-sm font-semibold tabular-nums'
                      />
                    </div>
                  </div>

                  {/* Input Nama Penyetor */}
                  <div className='space-y-2'>
                    <div className='flex items-center justify-between'>
                      <Label
                        htmlFor='penyetor-input'
                        className='text-xs font-semibold tracking-wider text-muted-foreground uppercase'
                      >
                        Nama Penyerah Uang (Orang Tua / Wali / Siswa)
                      </Label>
                      <span className='text-[10px] text-muted-foreground tabular-nums'>
                        {namaPenyetor.length}/{MAX_PENYETOR_LENGTH} karakter
                      </span>
                    </div>
                    <Input
                      id='penyetor-input'
                      type='text'
                      maxLength={MAX_PENYETOR_LENGTH}
                      placeholder='Contoh: Bpk. Hendra (Orang Tua Budi)'
                      value={namaPenyetor}
                      onChange={(e) => setNamaPenyetor(e.target.value.slice(0, MAX_PENYETOR_LENGTH))}
                      required
                    />
                  </div>

                  {/* Balance Preview & Validation Warnings */}
                  {currentStudent && (
                    <div className='space-y-3 pt-2'>
                      <div className='space-y-3 rounded-xl border border-border bg-muted/30 p-4'>
                        <h4 className='text-xs font-bold tracking-wider text-muted-foreground uppercase'>
                          Ringkasan Perubahan Saldo
                        </h4>
                        <div className='space-y-2 text-sm'>
                          <div className='flex justify-between text-muted-foreground'>
                            <span>Saldo saat ini:</span>
                            <span className='font-mono font-medium text-foreground tabular-nums'>
                              {formatRupiah(saldoSaatIni)}
                            </span>
                          </div>
                          <div className='flex justify-between font-medium text-emerald-600 dark:text-emerald-400'>
                            <span>Jumlah Isi Saldo (+):</span>
                            <span className='font-mono font-bold tabular-nums'>
                              {formatRupiah(nominalNum)}
                            </span>
                          </div>
                          <div className='flex justify-between border-t border-border pt-2 text-base font-bold text-foreground'>
                            <span>Total Saldo Menjadi:</span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                isExceedingLimit
                                  ? 'text-destructive'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {formatRupiah(saldoBaru)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Warning: Below Min Topup */}
                      {isUnderMinTopup && (
                        <Alert variant='destructive'>
                          <AlertCircle className='h-4 w-4' />
                          <AlertTitle className='text-xs font-bold tracking-wide uppercase'>
                            Nominal Kurang dari Batas Minimal!
                          </AlertTitle>
                          <AlertDescription className='mt-1 text-xs leading-relaxed'>
                            Nominal pengisian minimal yang diizinkan adalah{' '}
                            <strong className='tabular-nums'>
                              {formatRupiah(minTopup)}
                            </strong>
                            .
                          </AlertDescription>
                        </Alert>
                      )}

                      {/* Warning: Over Max Topup */}
                      {isOverMaksTopup && (
                        <Alert variant='destructive'>
                          <AlertCircle className='h-4 w-4' />
                          <AlertTitle className='text-xs font-bold tracking-wide uppercase'>
                            Nominal Melebihi Batas Maksimal Top-up!
                          </AlertTitle>
                          <AlertDescription className='mt-1 text-xs leading-relaxed'>
                            Nominal pengisian per transaksi tidak boleh melampaui{' '}
                            <strong className='tabular-nums'>
                              {formatRupiah(maksTopup)}
                            </strong>
                            .
                          </AlertDescription>
                        </Alert>
                      )}

                      {/* Warning: Exceeding Max Balance */}
                      {isExceedingLimit && (
                        <Alert variant='destructive'>
                          <AlertCircle className='h-4 w-4' />
                          <AlertTitle className='text-xs font-bold tracking-wide uppercase'>
                            Melebihi Batas Saldo Maksimal Siswa!
                          </AlertTitle>
                          <AlertDescription className='mt-1 text-xs leading-relaxed'>
                            Saldo baru (
                            <strong className='tabular-nums'>
                              {formatRupiah(saldoBaru)}
                            </strong>
                            ) melampaui batas maksimum yang diizinkan sekolah
                            sebesar{' '}
                            <strong className='tabular-nums'>
                              {formatRupiah(batasSaldoSekolah)}
                            </strong>
                            . Kurangi jumlah pengisian saldo.
                          </AlertDescription>
                        </Alert>
                      )}

                      {/* Warning: Card Blocked */}
                      {isStudentBlocked && (
                        <Alert variant='destructive'>
                          <AlertCircle className='h-4 w-4' />
                          <AlertTitle className='text-xs font-bold tracking-wide uppercase'>
                            Kartu Siswa Diblokir!
                          </AlertTitle>
                          <AlertDescription className='mt-1 text-xs'>
                            Kartu siswa ini dalam status diblokir. Buka blokir
                            terlebih dahulu sebelum mengisi saldo.
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  )}

                  {/* Action Submit Button */}
                  <Button
                    type='submit'
                    disabled={!isValidSubmit || isSubmitting}
                    className='h-10 w-full gap-2 text-sm font-semibold'
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className='h-4 w-4 animate-spin' />
                        Menyimpan Transaksi...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className='h-4 w-4' />
                        Simpan & Cetak Bukti Penerimaan
                        <ArrowRight className='ml-auto h-4 w-4' />
                      </>
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </Main>

      {/* Slip Modal */}
      <PrintSlipModal
        open={isSlipOpen}
        onOpenChange={setIsSlipOpen}
        slipData={slipData}
      />
    </>
  )
}

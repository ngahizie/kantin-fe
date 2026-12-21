import { useState, useEffect, useId, useRef } from 'react'
import { type KartuSiswaMock } from '@/types/kantin'
import {
  ShieldAlert,
  ArrowDownRight,
  ArrowUpRight,
  User,
  FileCheck2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { siswaApi } from '@/lib/siswa-api'
import { saldoRefundApi } from './api/saldo-refund-api'
import { formatRupiah } from '@/lib/formatters'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  mapMutasiKoreksiItem,
  generateSecureReferensiId,
  type JenisKoreksi,
  type ArahMutasi,
  type MutasiKoreksiItem,
  type TransaksiSesiTutupItem,
} from './types'

interface KoreksiMutasiModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialTransaction?: TransaksiSesiTutupItem | null
  initialSiswa?: KartuSiswaMock | null
  students?: KartuSiswaMock[]
  onSuccess?: (created: MutasiKoreksiItem) => void
}

interface FormContentProps {
  initialTransaction?: TransaksiSesiTutupItem | null
  initialSiswa?: KartuSiswaMock | null
  students: KartuSiswaMock[]
  onSuccess?: (created: MutasiKoreksiItem) => void
  onCancel: () => void
}

function KoreksiMutasiFormContent({
  initialTransaction,
  initialSiswa,
  students,
  onSuccess,
  onCancel,
}: FormContentProps) {
  const { auth } = useAuthStore()
  const bendaharaNama = auth.user?.nama || 'Bendahara'

  const [selectedSiswaId, setSelectedSiswaId] = useState<string>(() => {
    if (initialTransaction) return initialTransaction.siswa_id.toString()
    if (initialSiswa) return initialSiswa.siswa_id.toString()
    return students[0]?.siswa_id.toString() || ''
  })

  const [jenisKoreksi, setJenisKoreksi] = useState<JenisKoreksi>(() => {
    if (initialTransaction) return 'PEMBALIK_TRANSAKSI_KASIR'
    return 'SALAH_INPUT_TOPUP'
  })

  const [arah, setArah] = useState<ArahMutasi>(() => {
    if (initialTransaction) return 'KREDIT'
    return 'DEBIT'
  })

  const [nominalStr, setNominalStr] = useState<string>(() => {
    if (initialTransaction) return initialTransaction.total.toString()
    return ''
  })

  const [alasan, setAlasan] = useState<string>(() => {
    if (initialTransaction) {
      return `Pembalik transaksi belanja ${initialTransaction.id} pada sesi #${initialTransaction.sesi_kasir_id} yang sudah ditutup (komplain / salah potong kasir)`
    }
    return ''
  })

  const [referensiId, setReferensiId] = useState<string>(() =>
    generateSecureReferensiId('BA-KOR')
  )

  const [isAgreed, setIsAgreed] = useState<boolean>(false)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const isSubmittingRef = useRef<boolean>(false)

  // Unique IDs for form accessibility
  const referensiInputId = useId()
  const nominalInputId = useId()
  const alasanInputId = useId()
  const agreementCheckboxId = useId()

  // Currently selected student details
  const selectedStudent = students.find(
    (s) => s.siswa_id === Number(selectedSiswaId)
  )

  const siswaNama =
    selectedStudent?.nama ||
    (initialTransaction && Number(selectedSiswaId) === initialTransaction.siswa_id
      ? initialTransaction.siswa_nama
      : '-')
  const siswaInfo =
    selectedStudent
      ? `${selectedStudent.kelas || '-'} (NIS: ${selectedStudent.nis || '-'})`
      : initialTransaction && Number(selectedSiswaId) === initialTransaction.siswa_id
        ? initialTransaction.siswa_info
        : '-'
  const saldoSaatIni = selectedStudent?.saldo || 0

  const parsedNominal = nominalStr.trim() === '' ? NaN : Number(nominalStr)
  const isIntegerNominal = Number.isInteger(parsedNominal) && parsedNominal > 0
  const nominalNum = isIntegerNominal ? parsedNominal : 0
  const saldoSetelah =
    arah === 'DEBIT' ? saldoSaatIni - nominalNum : saldoSaatIni + nominalNum
  const isSaldoMinus = arah === 'DEBIT' && nominalNum > saldoSaatIni

  const isValidSubmit =
    Boolean(selectedSiswaId) &&
    isIntegerNominal &&
    !isSaldoMinus &&
    alasan.trim().length >= 5 &&
    alasan.trim().length <= 255 &&
    referensiId.trim().length > 0 &&
    referensiId.trim().length <= 56 &&
    isAgreed

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || isSubmittingRef.current) return
    if (!isValidSubmit) {
      if (isSaldoMinus) {
        toast.error(
          'Pengurangan saldo ditolak: Saldo siswa tidak boleh menjadi minus!'
        )
      } else if (!isIntegerNominal) {
        toast.error(
          'Nominal koreksi harus berupa bilangan bulat Rupiah lebih dari 0!'
        )
      } else if (alasan.trim().length < 5) {
        toast.error('Alasan penyesuaian saldo minimal 5 karakter!')
      } else if (alasan.trim().length > 255) {
        toast.error('Alasan penyesuaian saldo maksimal 255 karakter!')
      } else if (referensiId.trim().length > 56) {
        toast.error('Nomor Berita Acara maksimal 56 karakter!')
      } else if (!isAgreed) {
        toast.error('Harap centang persetujuan otorisasi Bendahara!')
      }
      return
    }

    isSubmittingRef.current = true
    setIsSubmitting(true)
    try {
      let newKoreksi: MutasiKoreksiItem

      if (initialTransaction) {
        // Pembalik transaksi kasir sesi tertutup (PRD §6.3, §9.2, issue #212)
        // Panggil endpoint resmi transaksi koreksi agar stok dipulihkan dan status transaksi VOID ditegakkan di backend
        const res = await saldoRefundApi.koreksiTransaksiKasir(
          initialTransaction.id,
          {
            alasan: alasan.trim(),
            kodeStruk: String(initialTransaction.id),
          }
        )
        const resData = (res?.data?.data ?? {}) as Record<string, unknown>
        const serverTotal = Number(resData.total)
        const effectiveNominal =
          Number.isFinite(serverTotal) && serverTotal > 0
            ? serverTotal
            : initialTransaction.total
        const serverSiswaId = Number(resData.siswaId)
        const effectiveSiswaId =
          Number.isFinite(serverSiswaId) && serverSiswaId > 0
            ? serverSiswaId
            : initialTransaction.siswa_id
        const effectiveSiswaObj = students.find(
          (s) => s.siswa_id === effectiveSiswaId
        )
        const effectiveSiswaNama =
          effectiveSiswaObj?.nama ||
          initialTransaction.siswa_nama ||
          `Siswa #${effectiveSiswaId}`
        const effectiveSiswaInfo = effectiveSiswaObj
          ? `${effectiveSiswaObj.kelas || '-'} (NIS: ${effectiveSiswaObj.nis || '-'})`
          : initialTransaction.siswa_info || '-'
        const effectiveSaldoSebelum = effectiveSiswaObj?.saldo ?? 0
        const effectiveSaldoSetelah = effectiveSaldoSebelum + effectiveNominal
        const serverRef =
          typeof resData.nomorStruk === 'string' && resData.nomorStruk.trim()
            ? resData.nomorStruk.trim()
            : referensiId.trim()
        const serverWaktu =
          typeof resData.voidAt === 'string' && resData.voidAt.trim()
            ? resData.voidAt
            : new Date().toISOString()

        const fallbackId = `KOR-${serverRef}`
        const fallbackItem: MutasiKoreksiItem = {
          id: fallbackId,
          referensi_id: serverRef,
          referensiId: serverRef,
          waktu: serverWaktu,
          siswa_id: effectiveSiswaId,
          siswaId: effectiveSiswaId,
          siswa_nama: effectiveSiswaNama,
          siswaNama: effectiveSiswaNama,
          siswa_info: effectiveSiswaInfo,
          siswaInfo: effectiveSiswaInfo,
          jenis_koreksi: 'PEMBALIK_TRANSAKSI_KASIR',
          jenisKoreksi: 'PEMBALIK_TRANSAKSI_KASIR',
          arah: 'KREDIT',
          nominal: effectiveNominal,
          saldo_sebelum: effectiveSaldoSebelum,
          saldoSebelum: effectiveSaldoSebelum,
          saldo_setelah: effectiveSaldoSetelah,
          saldoSetelah: effectiveSaldoSetelah,
          alasan: alasan.trim(),
          keterangan: alasan.trim(),
          bendahara_id: auth.user?.userId ? Number(auth.user.userId) : 0,
          bendaharaId: auth.user?.userId ? Number(auth.user.userId) : 0,
          bendahara_nama: bendaharaNama,
          bendaharaNama,
          transaksi_terkait_id: initialTransaction.id,
          transaksiTerkaitId: initialTransaction.id,
          sesi_kasir_id: initialTransaction.sesi_kasir_id,
          sesiKasirId: initialTransaction.sesi_kasir_id,
        }
        newKoreksi = fallbackItem

        toast.success(
          `Transaksi ${initialTransaction.id} berhasil dibalik dan dikoreksi!`
        )
      } else {
        const payload = {
          subjekTipe: 'SISWA' as const,
          siswaId: Number(selectedSiswaId),
          arah,
          nominal: nominalNum,
          alasan: alasan.trim(),
          referensiId: referensiId.trim(),
          jenisKoreksi,
        }

        const res = await saldoRefundApi.createKoreksiSaldo(payload)

        const fallbackId = `KOR-${referensiId.trim()}`
        const rawData =
          (res.data?.data as Record<string, unknown>)?.mutasi ??
          (res.data?.data && typeof res.data.data === 'object' && ('referensiId' in res.data.data || 'referensi_id' in res.data.data)
            ? res.data.data
            : null)

        const fallbackItem: MutasiKoreksiItem = {
          id: fallbackId,
          referensi_id: referensiId.trim(),
          referensiId: referensiId.trim(),
          waktu: new Date().toISOString(),
          siswa_id: Number(selectedSiswaId),
          siswaId: Number(selectedSiswaId),
          siswa_nama: siswaNama,
          siswaNama,
          siswa_info: siswaInfo,
          siswaInfo,
          jenis_koreksi: jenisKoreksi,
          jenisKoreksi,
          arah,
          nominal: nominalNum,
          saldo_sebelum: saldoSaatIni,
          saldoSebelum: saldoSaatIni,
          saldo_setelah: saldoSetelah,
          saldoSetelah,
          alasan: alasan.trim(),
          keterangan: alasan.trim(),
          bendahara_id: auth.user?.userId ? Number(auth.user.userId) : 0,
          bendaharaId: auth.user?.userId ? Number(auth.user.userId) : 0,
          bendahara_nama: bendaharaNama,
          bendaharaNama,
        }

        newKoreksi = rawData
          ? mapMutasiKoreksiItem(
              {
                ...fallbackItem,
                ...(rawData as Record<string, unknown>),
                siswaNama: (rawData as Record<string, unknown>).siswaNama ?? siswaNama,
                siswaInfo: (rawData as Record<string, unknown>).siswaInfo ?? siswaInfo,
                bendaharaNama: (rawData as Record<string, unknown>).bendaharaNama ?? bendaharaNama,
              },
              students
            )
          : fallbackItem

        toast.success(
          `Penyesuaian ${arah === 'DEBIT' ? `Pengurangan Saldo (-${formatRupiah(nominalNum)})` : `Penambahan Saldo (+${formatRupiah(nominalNum)})`} berhasil dicatat!`
        )
      }

      onSuccess?.(newKoreksi)
      onCancel()
    } catch (err: unknown) {
      const errorMsg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message || 'Gagal mengeksekusi koreksi saldo'
      toast.error(errorMsg)
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-4 py-2'>

      {/* Nomor Berita Acara & Jenis Koreksi */}
      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <div className='flex items-center justify-between'>
            <Label htmlFor={referensiInputId} className='text-xs font-semibold'>
              No. Berita Acara / Nomor Rujukan{' '}
              <span className='text-destructive'>*</span>
            </Label>
            <span
              className={`font-mono text-[10px] tabular-nums ${
                referensiId.length > 50
                  ? 'text-destructive font-semibold'
                  : 'text-muted-foreground'
              }`}
            >
              {referensiId.length}/56
            </span>
          </div>
          <Input
            id={referensiInputId}
            value={referensiId}
            onChange={(e) => setReferensiId(e.target.value)}
            placeholder='BA-KOR-YYYYMMDD-XXXX'
            className='font-mono text-xs'
            maxLength={56}
            required
          />
        </div>

        <div className='space-y-1.5'>
          <Label className='text-xs font-semibold'>Jenis Masalah Penyesuaian</Label>
          <Select
            value={jenisKoreksi}
            onValueChange={(val) => setJenisKoreksi(val as JenisKoreksi)}
            disabled={Boolean(initialTransaction)}
          >
            <SelectTrigger className='text-xs'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='SALAH_INPUT_TOPUP' className='text-xs'>
                Koreksi Kelebihan Isi Saldo TU
              </SelectItem>
              <SelectItem value='PEMBALIK_TRANSAKSI_KASIR' className='text-xs'>
                Pengembalian Akibat Salah Potong Kasir
              </SelectItem>
              <SelectItem value='PENYESUAIAN_AUDIT' className='text-xs'>
                Penyesuaian Selisih Catatan Pembukuan
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Pemilihan Siswa Pemilik Saldo */}
      <div className='space-y-3 rounded-xl border border-border bg-muted/30 p-3.5'>
        <div className='flex items-center justify-between'>
          <Label className='text-xs font-semibold'>
            Pilih Siswa Pemilik Saldo:
          </Label>
          <span className='flex items-center gap-1 text-xs text-muted-foreground'>
            <User className='h-3.5 w-3.5' /> Siswa
          </span>
        </div>

        {/* Select Box Siswa */}
        <Select
          value={selectedSiswaId}
          onValueChange={setSelectedSiswaId}
          disabled={Boolean(initialTransaction)}
        >
          <SelectTrigger className='text-xs'>
            <SelectValue placeholder='Pilih Siswa...' />
          </SelectTrigger>
          <SelectContent className='max-h-60'>
            {students.length === 0 ? (
              <SelectItem value='empty' disabled className='text-xs'>
                Belum ada data siswa
              </SelectItem>
            ) : (
              students.map((s) => (
                <SelectItem
                  key={s.siswa_id}
                  value={s.siswa_id.toString()}
                  className='text-xs tabular-nums'
                >
                  {s.nama} — {s.kelas} (Saldo: {formatRupiah(s.saldo)})
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>

        {/* Detail Siswa Card */}
        <div className='flex items-center justify-between rounded-lg border border-border bg-card p-2.5 text-xs'>
          <div>
            <span className='font-semibold text-foreground'>{siswaNama}</span>
            <p className='text-[11px] text-muted-foreground tabular-nums'>{siswaInfo}</p>
          </div>
          <div className='text-right'>
            <span className='block text-[11px] text-muted-foreground'>
              Saldo Berjalan Saat Ini:
            </span>
            <span className='font-mono text-sm font-bold text-foreground tabular-nums'>
              {formatRupiah(saldoSaatIni)}
            </span>
          </div>
        </div>
      </div>

      {Boolean(initialTransaction) && (
        <div className='rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'>
          Mode pembalik transaksi sesi tutup (#{initialTransaction?.id}): siswa,
          jenis koreksi, arah pengembalian, dan nominal dikunci sesuai
          transaksi asal agar sesuai pembukuan backend.
        </div>
      )}

      {/* Arah Mutasi & Nominal Koreksi */}
      <div className='space-y-3'>
        <div className='space-y-1.5'>
          <Label className='text-xs font-semibold'>
            Arah Perubahan Saldo:
          </Label>
          <div className='grid grid-cols-2 gap-3'>
            {(
              [
                {
                  value: 'DEBIT' as const,
                  title: 'Kurangi Saldo Siswa',
                  desc: 'Untuk koreksi kelebihan isi saldo atau transaksi salah.',
                  activeClass:
                    'border-destructive/50 bg-destructive/10 text-destructive font-semibold',
                  Icon: ArrowDownRight,
                  iconClass: 'text-destructive',
                },
                {
                  value: 'KREDIT' as const,
                  title: 'Tambah Saldo Siswa',
                  desc: 'Untuk pengembalian saldo siswa karena kasir salah potong.',
                  activeClass:
                    'border-emerald-500/50 bg-emerald-50/70 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 font-semibold',
                  Icon: ArrowUpRight,
                  iconClass: 'text-emerald-600 dark:text-emerald-400',
                },
              ] as const
            ).map(({ value, title, desc, activeClass, Icon, iconClass }) => (
              <button
                key={value}
                type='button'
                disabled={Boolean(initialTransaction)}
                onClick={() => setArah(value)}
                className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-all select-none disabled:cursor-not-allowed disabled:opacity-60 ${
                  arah === value
                    ? activeClass
                    : 'border-border bg-card hover:bg-muted/40 text-foreground'
                }`}
              >
                <Icon className={`mt-0.5 h-4 w-4 ${iconClass}`} />
                <div>
                  <span className='block text-xs font-bold'>{title}</span>
                  <span className='mt-0.5 block text-[11px] leading-tight text-muted-foreground'>
                    {desc}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className='space-y-1.5'>
          <div className='flex items-center justify-between'>
            <Label htmlFor={nominalInputId} className='text-xs font-semibold'>
              Nominal Koreksi (Rupiah){' '}
              <span className='text-destructive'>*</span>
            </Label>
            <div className='flex items-center gap-1'>
              {[10000, 20000, 50000, 100000].map((amt) => (
                <Button
                  key={amt}
                  type='button'
                  variant='outline'
                  size='sm'
                  disabled={Boolean(initialTransaction)}
                  onClick={() => setNominalStr(amt.toString())}
                  className='h-6 px-2 font-mono text-[10px] tabular-nums'
                >
                  +{amt / 1000}k
                </Button>
              ))}
            </div>
          </div>
          <div className='relative'>
            <span className='absolute top-1/2 left-3 -translate-y-1/2 text-xs font-medium text-muted-foreground'>
              Rp
            </span>
            <Input
              id={nominalInputId}
              type='number'
              min='1'
              step='1'
              value={nominalStr}
              disabled={Boolean(initialTransaction)}
              readOnly={Boolean(initialTransaction)}
              onChange={(e) => setNominalStr(e.target.value)}
              placeholder='0'
              className='pl-9 font-mono text-sm font-semibold tabular-nums'
              required
            />
          </div>
        </div>
      </div>

      {/* Visualisasi Proyeksi Dampak Saldo */}
      <div className='space-y-2 rounded-xl border border-border bg-muted/30 p-3.5'>
        <span className='block text-xs font-semibold text-muted-foreground'>
          Perubahan Saldo:
        </span>
        <div className='flex items-center justify-between font-mono text-xs tabular-nums'>
          <div>
            <span className='block text-[10px] text-muted-foreground'>
              Saldo Awal:
            </span>
            <span className='font-semibold'>
              {formatRupiah(saldoSaatIni)}
            </span>
          </div>
          <div className='text-center'>
            <span className='block text-[10px] text-muted-foreground'>
              Perubahan:
            </span>
            <Badge
              variant='outline'
              className={
                arah === 'DEBIT'
                  ? 'rounded-full border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 tabular-nums dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                  : 'rounded-full border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 tabular-nums dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              }
            >
              {arah === 'DEBIT' ? '-' : '+'}{formatRupiah(nominalNum)}
            </Badge>
          </div>
          <div className='text-right'>
            <span className='block text-[10px] text-muted-foreground'>
              Saldo Akhir:
            </span>
            <span
              className={`text-sm font-bold ${
                isSaldoMinus ? 'text-destructive underline' : 'text-primary'
              }`}
            >
              {formatRupiah(saldoSetelah)}
            </span>
          </div>
        </div>

        {isSaldoMinus && (
          <Alert variant='destructive' className='py-2 text-xs'>
            <ShieldAlert className='h-3.5 w-3.5' />
            <AlertDescription className='text-xs'>
              Pengurangan saldo melebihi saldo saat ini! Saldo
              tidak boleh bernilai minus.
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* Alasan Audit Koreksi (Wajib) */}
      <div className='space-y-1.5'>
        <div className='flex items-center justify-between'>
          <Label htmlFor={alasanInputId} className='text-xs font-semibold'>
            Alasan Penyesuaian Saldo{' '}
            <span className='text-destructive'>* (Wajib Diisi Jelas)</span>
          </Label>
          <span
            className={`font-mono text-[10px] tabular-nums ${
              alasan.length > 240
                ? 'text-destructive font-semibold'
                : 'text-muted-foreground'
            }`}
          >
            {alasan.length}/255
          </span>
        </div>
        <Textarea
          id={alasanInputId}
          rows={2}
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          placeholder='Contoh: Pengembalian saldo karena terpotong dua kali saat kasir ramai'
          className='resize-none text-xs'
          maxLength={255}
          required
        />
        <p className='text-[10px] text-muted-foreground'>
          Keterangan penyesuaian akan tersimpan aman di buku besar sekolah (maks. 255 karakter).
        </p>
      </div>

      {/* Checkbox Persetujuan Bendahara */}
      <div className='flex items-start space-x-2 pt-2'>
        <Checkbox
          id={agreementCheckboxId}
          checked={isAgreed}
          onCheckedChange={(checked) => setIsAgreed(checked === true)}
          className='mt-0.5'
        />
        <Label
          htmlFor={agreementCheckboxId}
          className='cursor-pointer text-xs leading-tight text-muted-foreground'
        >
          Saya ({bendaharaNama}) menyatakan penyesuaian saldo ini telah diverifikasi dan disetujui sesuai aturan sekolah.
        </Label>
      </div>

      <DialogFooter className='gap-2 pt-2 sm:space-x-0'>
        <Button
          type='button'
          variant='outline'
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Batal
        </Button>
        <Button
          type='submit'
          disabled={!isValidSubmit || isSubmitting}
          className='gap-1.5'
        >
          <FileCheck2 className='h-4 w-4' />
          {isSubmitting ? 'Memproses...' : 'Simpan Penyesuaian Saldo'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function KoreksiMutasiModal({
  open,
  onOpenChange,
  initialTransaction,
  initialSiswa,
  students: externalStudents,
  onSuccess,
}: KoreksiMutasiModalProps) {
  const [fetchedStudents, setFetchedStudents] = useState<KartuSiswaMock[]>([])

  useEffect(() => {
    if (!open || (externalStudents && externalStudents.length > 0)) return
    let isMounted = true
    const loadStudents = async () => {
      try {
        const res = await siswaApi.getList({ batas: 50 })
        if (isMounted && Array.isArray(res.data?.data)) {
          const mapped: KartuSiswaMock[] = (
            res.data.data as Record<string, unknown>[]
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
          setFetchedStudents(mapped)
        }
      } catch {
        if (isMounted) setFetchedStudents([])
      }
    }
    void loadStudents()
    return () => {
      isMounted = false
    }
  }, [open, externalStudents])

  const students =
    externalStudents && externalStudents.length > 0
      ? externalStudents
      : fetchedStudents

  const formKey = `${initialTransaction?.id || 'new'}-${initialSiswa?.siswa_id || 'none'}-${students.length}-${open ? 'open' : 'closed'}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-[620px]'>
        <DialogHeader>
          <DialogTitle className='text-lg font-bold text-foreground'>
            Mutasi Koreksi Bendahara
          </DialogTitle>
          <DialogDescription className='text-sm text-muted-foreground'>
            Koreksi salah input top-up tunai atau transaksi pada sesi kasir
            yang sudah ditutup.
          </DialogDescription>
        </DialogHeader>

        {open && (
          <KoreksiMutasiFormContent
            key={formKey}
            initialTransaction={initialTransaction}
            initialSiswa={initialSiswa}
            students={students}
            onSuccess={onSuccess}
            onCancel={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

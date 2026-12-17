import { Phone, User } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { formatRupiah, getInitials } from '@/lib/formatters'
import { isSafeImageUrl } from '@/lib/utils'
import type { LaporanPerSiswa, ProfilSiswaRiwayat } from '../types'

interface RiwayatSiswaProfileCardProps {
  profil: ProfilSiswaRiwayat
  laporanPerSiswa: LaporanPerSiswa | null
}

export function RiwayatSiswaProfileCard({
  profil,
  laporanPerSiswa,
}: RiwayatSiswaProfileCardProps) {
  return (
    <Card>
      <CardContent className='p-6'>
        <div className='flex flex-col gap-6 md:flex-row md:items-center md:justify-between'>
          <div className='flex items-center gap-4'>
            <Avatar className='h-16 w-16 shrink-0 rounded-xl border border-border bg-primary/10 text-primary'>
              {profil.fotoUrl && isSafeImageUrl(profil.fotoUrl) && (
                <AvatarImage
                  src={profil.fotoUrl}
                  alt={profil.nama}
                  className='object-cover'
                />
              )}
              <AvatarFallback className='rounded-xl bg-primary/10 text-primary text-xl font-bold'>
                {getInitials(profil.nama)}
              </AvatarFallback>
            </Avatar>
            <div className='space-y-1'>
              <div className='flex flex-wrap items-center gap-2'>
                <h2 className='text-xl font-bold tracking-tight'>{profil.nama}</h2>
                <Badge
                  variant='outline'
                  className='rounded-full border border-border bg-muted px-2.5 py-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums'
                >
                  NIS: {profil.nis || '-'}
                </Badge>
                <Badge
                  variant='outline'
                  className='rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary'
                >
                  {profil.kelas}
                </Badge>
              </div>
              <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
                <span className='flex items-center gap-1'>
                  <User className='h-3.5 w-3.5' />
                  Wali: <strong className='text-foreground'>{profil.parentName}</strong>
                </span>
                <span className='flex items-center gap-1 tabular-nums'>
                  <Phone className='h-3.5 w-3.5' />
                  {profil.parentPhone}
                </span>
              </div>
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-4 pt-4 md:pt-0'>
            <div className='rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-center'>
              <p className='text-[11px] font-medium text-muted-foreground uppercase'>
                Saldo Terkini
              </p>
              <p className='text-lg font-bold font-mono text-foreground tabular-nums'>
                {formatRupiah(profil.saldo)}
              </p>
            </div>

            <div className='rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-center'>
              <p className='text-[11px] font-medium text-muted-foreground uppercase'>
                Belanja Hari Ini
              </p>
              <p className='text-lg font-bold font-mono text-foreground tabular-nums'>
                {formatRupiah(profil.belanjaHariIni)}
              </p>
            </div>

            <div className='rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-center'>
              <p className='text-[11px] font-medium text-muted-foreground uppercase'>
                Limit Harian
              </p>
              <p className='text-lg font-bold font-mono text-foreground tabular-nums'>
                {formatRupiah(profil.limitHarian)}
              </p>
            </div>
          </div>
        </div>

        {profil.catatanKontrol && (
          <div className='mt-4 rounded-xl border border-border bg-muted/30 p-3 text-xs text-foreground/85'>
            <span>
              <strong className='text-foreground'>Catatan Ortu:</strong> {profil.catatanKontrol}
            </span>
          </div>
        )}

        {laporanPerSiswa?.ringkasan && (
          <div
            data-testid='ringkasan-per-siswa'
            className='mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-border/80 bg-muted/20 p-3 text-xs'
          >
            <div>
              <p className='text-muted-foreground'>
                Belanja Sukses ({laporanPerSiswa.ringkasan.jumlahTransaksiSukses}x)
              </p>
              <p className='font-mono font-semibold text-foreground tabular-nums'>
                {formatRupiah(laporanPerSiswa.ringkasan.nilaiBelanjaSukses)}
              </p>
            </div>
            <div>
              <p className='text-muted-foreground'>Total Top-Up Periode</p>
              <p className='font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums'>
                {formatRupiah(laporanPerSiswa.ringkasan.totalTopup)}
              </p>
            </div>
            <div>
              <p className='text-muted-foreground'>
                Refund / Void ({laporanPerSiswa.ringkasan.jumlahTransaksiVoid}x)
              </p>
              <p className='font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums'>
                {formatRupiah(laporanPerSiswa.ringkasan.nilaiVoid)}
              </p>
            </div>
            {laporanPerSiswa.ringkasan.totalHpp != null && (
              <div>
                <p className='text-muted-foreground'>Total Modal (HPP)</p>
                <p className='font-mono font-semibold text-foreground tabular-nums'>
                  {formatRupiah(laporanPerSiswa.ringkasan.totalHpp)}
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

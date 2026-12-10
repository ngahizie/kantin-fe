import { AxiosError, AxiosHeaders } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { toast } from 'sonner'
import { katalogApi } from '@/features/katalog/api/katalog-api'
import { pengaturanApi } from '@/features/pengaturan/api/pengaturan-api'
import { DEFAULT_PENGATURAN_KANTIN } from '@/features/pengaturan/types'
import { kasirApi, type RekapSesiData, type SesiKasirData } from '../api/kasir-api'
import {
  KANTIN_CLOSE_SESSION_LOCKS_KEY,
  clearCloseSessionLock,
  getCloseSessionLock,
  saveCloseSessionLock,
} from '../close-session-lock'
import { CloseSessionModal } from '../components/close-session-modal'
import { KasirPosPage } from '../kasir-pos-page'

const sampleSesi: SesiKasirData = {
  id: 41,
  titikKasirId: 1,
  titikKasirNama: 'Kasir Kantin Utama',
  tanggal: '2026-11-11',
  status: 'TERBUKA',
  totalBruto: 213000,
  totalVoid: 15000,
  totalBersih: 198000,
  totalTransaksi: 13,
  dibukaAt: '2026-11-11T07:00:00Z',
}

const sampleRekap: RekapSesiData = {
  sesiKasirId: 41,
  jumlahTransaksi: 13,
  jumlahVoid: 2,
  totalBruto: 213000,
  totalVoid: 15000,
  totalBersih: 198000,
}

describe('CloseSessionModal (Blind Count & Anti-Kecurangan Rekonsiliasi)', () => {
  beforeEach(() => {
    window.localStorage.removeItem(KANTIN_CLOSE_SESSION_LOCKS_KEY)
  })

  afterEach(() => {
    clearCloseSessionLock(sampleSesi.id)
    window.localStorage.removeItem(KANTIN_CLOSE_SESSION_LOCKS_KEY)
    vi.restoreAllMocks()
  })

  it('mengizinkan batal pada Langkah 1 sebelum lanjut ke rekapitulasi dan mereset input saat dibuka ulang', async () => {
    const onOpenChange = vi.fn()
    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    await expect
      .element(screen.getByText('Tutup Sesi Kasir Harian'))
      .toBeInTheDocument()
    await expect
      .element(
        screen.getByText(/dikunci dan tidak dapat diubah setelah lanjut ke rekapitulasi/i)
      )
      .toBeInTheDocument()

    const cashInput = screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i)
    await userEvent.fill(cashInput, '100000')
    await expect.element(cashInput).toHaveValue('100.000')

    await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(getCloseSessionLock(sampleSesi)).toBeNull()

    await screen.rerender(
      <CloseSessionModal
        open={false}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )
    await screen.rerender(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    await expect
      .element(screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i))
      .toHaveValue('')
  })

  it('menghapus tombol Ubah dan Kembali serta mengunci nominal saat masuk Langkah 2 Rekapitulasi', async () => {
    const onOpenChange = vi.fn()
    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    const cashInput = screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i)
    await userEvent.fill(cashInput, '100000')
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    await expect
      .element(screen.getByText('Cek Selisih Uang & Tutup Sesi Kasir'))
      .toBeInTheDocument()
    await expect.element(screen.getByText('Transaksi Refund')).toBeInTheDocument()
    await expect.element(screen.getByText(/Transaksi Void/i)).not.toBeInTheDocument()
    await expect.element(screen.getByText('Penjualan Awal')).toBeInTheDocument()
    await expect.element(screen.getByText(/Bruto/i)).not.toBeInTheDocument()
    await expect.element(screen.getByText('Kas tunai seharusnya:')).toBeInTheDocument()
    await expect.element(screen.getByText(/\(Net\)/i)).not.toBeInTheDocument()
    await expect
      .element(
        screen.getByText(/\(Sebelum Refund Rp\s+213\.000 - Refund Rp\s+15\.000\)/)
      )
      .toBeInTheDocument()
    await expect.element(screen.getByText(/- Void Rp/i)).not.toBeInTheDocument()
    await expect.element(screen.getByText('Terkunci')).not.toBeInTheDocument()
    await expect.element(screen.getByText('Rp 100.000')).toBeInTheDocument()
    await expect
      .element(screen.getByText('Rp 198.000', { exact: true }))
      .toBeInTheDocument()

    // Tidak boleh ada tombol kembali, tombol ubah, maupun banner peringatan konfirmasi
    await expect
      .element(screen.getByRole('button', { name: /Ubah/i }))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: /Kembali/i }))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText(/transaksi kasir akan dikunci dan dibukukan ke laporan/i))
      .not.toBeInTheDocument()

    // Fokus berpindah ke textarea catatan di Langkah 2
    const catatanInput = screen.getByLabelText(/Catatan \/ Keterangan Selisih/i)
    expect(document.activeElement).toBe(catatanInput.element())

    // Klik di luar dialog pada Langkah 2 tidak menutup dialog
    document.body.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true })
    )
    await expect
      .element(screen.getByText('Cek Selisih Uang & Tutup Sesi Kasir'))
      .toBeInTheDocument()

    // Lock tersimpan untuk sesi aktif
    const lock = getCloseSessionLock(sampleSesi)
    expect(lock?.cashValue).toBe(100000)
  })

  it('mempertahankan Langkah 2 dan nominal terkunci meskipun dialog ditutup atau dimuat ulang sebelum sesi ditutup', async () => {
    const onOpenChange = vi.fn()
    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    await userEvent.fill(
      screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i),
      '100000'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    await userEvent.fill(
      screen.getByLabelText(/Catatan \/ Keterangan Selisih/i),
      'Kembalian receh kurang'
    )

    // Tutup modal via tombol Close X -> tidak mereset ke Langkah 1
    await userEvent.click(screen.getByRole('button', { name: 'Tutup', exact: true }))
    expect(onOpenChange).toHaveBeenCalledWith(false)

    await screen.rerender(
      <CloseSessionModal
        open={false}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )
    await screen.rerender(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    await expect
      .element(screen.getByText('Cek Selisih Uang & Tutup Sesi Kasir'))
      .toBeInTheDocument()
    await expect.element(screen.getByText('Rp 100.000')).toBeInTheDocument()
    await expect
      .element(screen.getByLabelText(/Catatan \/ Keterangan Selisih/i))
      .toHaveValue('Kembalian receh kurang')

    // Simulasi reload halaman penuh (unmount + render instance baru untuk sesi yang sama)
    await screen.unmount()
    const reloaded = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    await expect
      .element(reloaded.getByText('Cek Selisih Uang & Tutup Sesi Kasir'))
      .toBeInTheDocument()
    await expect.element(reloaded.getByText('Rp 100.000')).toBeInTheDocument()
    await expect
      .element(reloaded.getByRole('button', { name: /Ubah/i }))
      .not.toBeInTheDocument()
    await expect
      .element(reloaded.getByRole('button', { name: /Kembali/i }))
      .not.toBeInTheDocument()
  })

  it('menjaga penguncian Langkah 2 pada komponen bahkan ketika data sesi belum terpasang (sesi null)', async () => {
    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={vi.fn()}
        sesi={null}
        rekap={sampleRekap}
      />
    )

    await userEvent.fill(
      screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i),
      '75000'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    await screen.rerender(
      <CloseSessionModal
        open={false}
        onOpenChange={vi.fn()}
        sesi={null}
        rekap={sampleRekap}
      />
    )
    await screen.rerender(
      <CloseSessionModal
        open={true}
        onOpenChange={vi.fn()}
        sesi={null}
        rekap={sampleRekap}
      />
    )

    await expect
      .element(screen.getByText('Cek Selisih Uang & Tutup Sesi Kasir'))
      .toBeInTheDocument()
    await expect.element(screen.getByText('Rp 75.000')).toBeInTheDocument()
  })

  it('menolak perubahan nominal jika sesi sudah dikunci di tab lain sebelum submit Langkah 1', async () => {
    const infoSpy = vi.spyOn(toast, 'info').mockImplementation(() => 'info-1')
    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={vi.fn()}
        sesi={sampleSesi}
        rekap={sampleRekap}
      />
    )

    // Simulasi tab lain lebih dulu lanjut ke rekapitulasi dengan nominal 100.000
    saveCloseSessionLock(sampleSesi, 100000)

    // Di tab ini kasir mencoba menginput 198.000 agar pas
    await userEvent.fill(
      screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i),
      '198000'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    expect(infoSpy).toHaveBeenCalled()
    await expect.element(screen.getByText('Rp 100.000')).toBeInTheDocument()
    await expect
      .element(screen.getByText(/Kekurangan Kas:\s*-Rp\s+98\.000/))
      .toBeInTheDocument()
  })

  it('mengirim nominal terkunci dan menghapus lock saat Konfirmasi & Tutup Kasir berhasil (termasuk nominal 0)', async () => {
    const tutupSpy = vi.spyOn(kasirApi, 'tutupSesi').mockResolvedValue({
      ...sampleSesi,
      status: 'DITUTUP',
      uangFisik: 0,
      selisih: -198000,
    })
    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
        onSuccess={onSuccess}
      />
    )

    await userEvent.fill(
      screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i),
      '0'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    expect(getCloseSessionLock(sampleSesi)?.cashValue).toBe(0)

    const confirmBtn = screen.getByRole('button', {
      name: /Konfirmasi & Tutup Kasir/i,
    })
    await expect.element(confirmBtn).toBeDisabled()

    await userEvent.fill(
      screen.getByLabelText(/Catatan \/ Keterangan Selisih/i),
      'Semua pembayaran non-tunai hari ini'
    )
    await expect.element(confirmBtn).toBeEnabled()
    await userEvent.click(confirmBtn)

    expect(tutupSpy).toHaveBeenCalledWith(41, {
      uangFisik: 0,
      selisih: -198000,
      catatan: 'Semua pembayaran non-tunai hari ini',
    })
    expect(getCloseSessionLock(sampleSesi)).toBeNull()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(onSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DITUTUP' })
    )

    // Sesi berikutnya dibuka bersih di Langkah 1
    await screen.rerender(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={{ ...sampleSesi, id: 42, tanggal: '2026-11-12' }}
        rekap={{ ...sampleRekap, sesiKasirId: 42 }}
      />
    )

    await expect
      .element(screen.getByText('Tutup Sesi Kasir Harian'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i))
      .toHaveValue('')
  })

  it('menampilkan pesan asli dari backend (bukan Request failed with status code 400) dan menyinkronkan status saat sesi sudah ditutup', async () => {
    const errorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'err-1')
    const axios400 = new AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: {
          code: 400,
          message: 'Sesi kasir sudah ditutup',
        },
      }
    )
    vi.spyOn(kasirApi, 'tutupSesi').mockRejectedValue(axios400)

    const onOpenChange = vi.fn()
    const onSuccess = vi.fn()

    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={onOpenChange}
        sesi={sampleSesi}
        rekap={sampleRekap}
        onSuccess={onSuccess}
      />
    )

    await userEvent.fill(
      screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i),
      '100000'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )
    await userEvent.fill(
      screen.getByLabelText(/Catatan \/ Keterangan Selisih/i),
      'Test tutup ulang'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Konfirmasi & Tutup Kasir/i })
    )

    expect(errorSpy).toHaveBeenCalledWith('Gagal Menutup Sesi', {
      description: 'Sesi kasir sudah ditutup',
    })
    expect(getCloseSessionLock(sampleSesi)).toBeNull()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DITUTUP' })
    )
  })

  it('mengunci tombol Tutup Kasir menjadi Sesi Ditutup langsung setelah konfirmasi pertama dan saat dimuat ulang meski bukaSesi membalas 400 sudah ditutup', async () => {
    await page.viewport(1280, 800)

    vi.spyOn(toast, 'success').mockImplementation(() => 'ok-1')
    vi.spyOn(katalogApi, 'getMenuList').mockResolvedValue([])
    vi.spyOn(katalogApi, 'getKategoriList').mockResolvedValue([])
    vi.spyOn(pengaturanApi, 'getPengaturan').mockResolvedValue({
      ...DEFAULT_PENGATURAN_KANTIN,
      jamTutupOtomatis: '23:59',
    })
    vi.spyOn(pengaturanApi, 'getTitikKasirList').mockResolvedValue([
      {
        id: 1,
        sekolahId: 1,
        nama: 'Kasir Kantin Utama',
        kode: 'KSR-01',
        aktif: true,
        createdAt: '2026-11-11T00:00:00Z',
        updatedAt: '2026-11-11T00:00:00Z',
      },
    ])

    let closedOnBackend = false
    vi.spyOn(kasirApi, 'getSesiAktif').mockImplementation(async () => {
      if (closedOnBackend) {
        return null as unknown as SesiKasirData
      }
      return sampleSesi
    })
    vi.spyOn(kasirApi, 'bukaSesi').mockImplementation(async () => {
      if (closedOnBackend) {
        throw new AxiosError(
          'Request failed with status code 400',
          'ERR_BAD_REQUEST',
          undefined,
          undefined,
          {
            status: 400,
            statusText: 'Bad Request',
            headers: new AxiosHeaders(),
            config: { headers: new AxiosHeaders() },
            data: {
              code: 400,
              message: 'Sesi kasir hari ini sudah ditutup',
            },
          }
        )
      }
      return sampleSesi
    })
    vi.spyOn(kasirApi, 'getRekapSesi').mockResolvedValue(sampleRekap)
    vi.spyOn(kasirApi, 'getRiwayatTransaksiSesi').mockResolvedValue([])
    vi.spyOn(kasirApi, 'tutupSesi').mockImplementation(async () => {
      closedOnBackend = true
      return {
        ...sampleSesi,
        status: 'DITUTUP',
        uangFisik: 100000,
        selisih: -98000,
        catatan: 'Selisih kas',
      }
    })

    const screen = await render(
      <div className='h-[700px] w-full'>
        <KasirPosPage />
      </div>
    )

    const tutupBtn = screen.getByRole('button', { name: /Tutup Kasir/i })
    await expect.element(tutupBtn).toBeEnabled()
    await userEvent.click(tutupBtn)

    await userEvent.fill(
      screen.getByLabelText(/Total Uang Tunai di Laci Kasir/i),
      '100000'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )
    await userEvent.fill(
      screen.getByLabelText(/Catatan \/ Keterangan Selisih/i),
      'Kembalian kurang'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Konfirmasi & Tutup Kasir/i })
    )

    await expect
      .element(screen.getByRole('button', { name: /Sesi Ditutup/i }))
      .toBeDisabled()
    await expect
      .element(screen.getByText(/Sesi kasir hari ini telah ditutup/i))
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: /Lihat Riwayat Sesi/i }))
      .not.toBeInTheDocument()

    // Simulasi muat ulang halaman ketika sesi hari ini sudah ditutup di backend
    await screen.unmount()
    const reloaded = await render(
      <div className='h-[700px] w-full'>
        <KasirPosPage />
      </div>
    )

    await expect
      .element(reloaded.getByRole('button', { name: /Sesi Ditutup/i }))
      .toBeDisabled()
    await expect
      .element(reloaded.getByText(/Sesi kasir hari ini telah ditutup/i))
      .toBeInTheDocument()
  })

  it('menghitung selisih kas terhadap penjualan TUNAI pada sesi campuran (Issue #169 C.2d)', async () => {
    const rekapCampuran: RekapSesiData = {
      sesiKasirId: 41,
      jumlahTransaksi: 2,
      jumlahVoid: 0,
      totalBruto: 24000,
      totalVoid: 0,
      totalBersih: 24000,
      jumlahTunai: 1,
      jumlahSaldo: 1,
      totalTunai: 16000,
      totalSaldo: 8000,
    }

    // 1. Kas fisik diinput Rp16.000 -> selisih Rp0 (Pas)
    const screenPas = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={() => {}}
        sesi={sampleSesi}
        rekap={rekapCampuran}
      />
    )

    const inputPas = screenPas.getByLabelText(/Total Uang Tunai di Laci Kasir/i)
    await userEvent.fill(inputPas, '16000')
    await userEvent.click(
      screenPas.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    await expect
      .element(screenPas.getByText('Kas tunai seharusnya:'))
      .toBeInTheDocument()
    await expect
      .element(screenPas.getByText('Kas Seimbang (Rp 0)'))
      .toBeInTheDocument()
    await expect
      .element(screenPas.getByText(/Tunai Rp\s*16\.000\s*·\s*1\s*transaksi/))
      .toBeInTheDocument()
    await expect
      .element(screenPas.getByText(/Saldo Rp\s*8\.000\s*·\s*1\s*transaksi/))
      .toBeInTheDocument()
    await expect
      .element(screenPas.getByText(/tidak menambah kas fisik/))
      .toBeInTheDocument()

    // Verifikasi lock tersimpan dengan kasSeharusnya = 16000
    const lock = getCloseSessionLock(sampleSesi)
    expect(lock?.cashValue).toBe(16000)
    expect(lock?.kasSeharusnya).toBe(16000)

    await screenPas.unmount()
    clearCloseSessionLock(sampleSesi.id)

    // 2. Kas fisik diinput Rp20.000 -> kelebihan Rp4.000
    const screenLebih = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={() => {}}
        sesi={sampleSesi}
        rekap={rekapCampuran}
      />
    )

    const inputLebih = screenLebih.getByLabelText(/Total Uang Tunai di Laci Kasir/i)
    await userEvent.fill(inputLebih, '20000')
    await userEvent.click(
      screenLebih.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    await expect
      .element(screenLebih.getByText(/Kelebihan Kas:\s*\+Rp\s*4\.000/))
      .toBeInTheDocument()
    await expect
      .element(screenLebih.getByText('Lebih', { exact: true }))
      .toBeInTheDocument()

    await screenLebih.unmount()
    clearCloseSessionLock(sampleSesi.id)

    // 3. Sesi seluruhnya transaksi saldo (tunai Rp0, saldo Rp24.000) dan kas fisik Rp0 -> selisih Rp0
    const rekapHanyaSaldo: RekapSesiData = {
      sesiKasirId: 41,
      jumlahTransaksi: 2,
      jumlahVoid: 0,
      totalBruto: 24000,
      totalVoid: 0,
      totalBersih: 24000,
      jumlahTunai: 0,
      jumlahSaldo: 2,
      totalTunai: 0,
      totalSaldo: 24000,
    }

    const screenSaldo = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={() => {}}
        sesi={sampleSesi}
        rekap={rekapHanyaSaldo}
      />
    )

    const inputSaldo = screenSaldo.getByLabelText(/Total Uang Tunai di Laci Kasir/i)
    await userEvent.fill(inputSaldo, '0')
    await userEvent.click(
      screenSaldo.getByRole('button', { name: /Lanjut ke Rekapitulasi/i })
    )

    await expect
      .element(screenSaldo.getByText('Kas Seimbang (Rp 0)'))
      .toBeInTheDocument()
    await expect
      .element(screenSaldo.getByText(/Tunai Rp\s*0\s*·\s*0\s*transaksi/))
      .toBeInTheDocument()
    await expect
      .element(screenSaldo.getByText(/Saldo Rp\s*24\.000\s*·\s*2\s*transaksi/))
      .toBeInTheDocument()
  })

  it('selalu memprioritaskan rekap/sesi otoritatif terbaru di atas initialLock.kasSeharusnya yang basi di localStorage', async () => {
    const tutupSpy = vi.spyOn(kasirApi, 'tutupSesi').mockResolvedValue({
      ...sampleSesi,
      status: 'DITUTUP',
      uangFisik: 100000,
      selisih: -60000,
    })

    // Simulasikan lock tersimpan lebih awal saat kasSeharusnya baru 50.000
    saveCloseSessionLock(sampleSesi, 100000, '', 50000)

    const liveRekap: RekapSesiData = {
      sesiKasirId: 41,
      jumlahTransaksi: 4,
      jumlahVoid: 0,
      totalBruto: 180000,
      totalVoid: 0,
      totalBersih: 180000,
      jumlahTunai: 3,
      jumlahSaldo: 1,
      totalTunai: 160000,
      totalSaldo: 20000,
    }

    const screen = await render(
      <CloseSessionModal
        open={true}
        onOpenChange={vi.fn()}
        sesi={sampleSesi}
        rekap={liveRekap}
      />
    )

    // Nominal kas fisik tetap terkunci pada 100.000, namun kasSeharusnya & selisih mengikuti rekap terbaru (160.000)
    await expect
      .element(screen.getByText('Cek Selisih Uang & Tutup Sesi Kasir'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('Rp 160.000', { exact: true }))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('Rp 50.000', { exact: true }))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText(/Kekurangan Kas:\s*-Rp\s*60\.000/))
      .toBeInTheDocument()

    await userEvent.fill(
      screen.getByLabelText(/Catatan \/ Keterangan Selisih/i),
      'Ada transaksi tunai tambahan setelah penguncian awal'
    )
    await userEvent.click(
      screen.getByRole('button', { name: /Konfirmasi & Tutup Kasir/i })
    )

    expect(tutupSpy).toHaveBeenCalledWith(41, {
      uangFisik: 100000,
      selisih: -60000,
      catatan: 'Ada transaksi tunai tambahan setelah penguncian awal',
    })
  })
})

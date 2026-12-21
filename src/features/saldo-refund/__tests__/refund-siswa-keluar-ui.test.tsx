import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { toast } from 'sonner'
import apiClient from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth-store'
import { saldoRefundApi } from '../api/saldo-refund-api'
import { RefundSiswaKeluarPage } from '../refund-siswa-keluar-page'

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children?: React.ReactNode }) => <header>{children}</header>,
}))

vi.mock('@/components/layout/header-actions', () => ({
  HeaderBreadcrumb: () => <div data-testid='breadcrumb' />,
  HeaderActions: () => <div data-testid='header-actions' />,
}))

const MOCK_KANDIDAT = {
  siswa_id: 201,
  nis: '23240201',
  nama: 'Rudi Lulus',
  kelas_terakhir: '9A',
  status_siswa: 'LULUS',
  alasan_keluar: 'Lulus',
  tanggal_nonaktif: '2026-06-30',
  rfid_uid: 'UID-201',
  rfid_blocked: false,
  saldo: 50000,
  status_refund: 'PENDING',
  orang_tua_nama: 'Bapak Rudi',
  orang_tua_hp: '081234567890',
}

describe('RefundSiswaKeluarPage Kontrol Akses Peran (REF-01)', () => {
  beforeEach(() => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/api/saldo/refund/kandidat') {
        return { data: { code: 200, status: 'SUCCESS', data: [MOCK_KANDIDAT] } }
      }
      return { data: { code: 200, status: 'SUCCESS', data: [] } }
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    useAuthStore.getState().auth.reset()
  })

  it('menampilkan tombol eksekusi refund & pindah saldo untuk peran bendahara', async () => {
    useAuthStore.getState().auth.setUser({
      userId: '3',
      nama: 'Bendahara Sekolah',
      email: 'bendahara@skoolia.id',
      username: 'bendahara10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    const screen = await render(<RefundSiswaKeluarPage />)

    await expect.element(screen.getByText('Rudi Lulus')).toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: /Kembalikan ke Ortu/i }))
      .toBeInTheDocument()
    expect(screen.container.textContent).not.toContain('Mode Pengawasan (Hanya Baca)')
  })

  it.each([
    {
      roleLabel: 'kepsek',
      roles: ['ROLE_KEPSEK'],
      currentRole: 'kepsek' as const,
    },
    {
      roleLabel: 'tu',
      roles: ['ROLE_TU_SEKOLAH'],
      currentRole: 'tu' as const,
    },
  ])(
    'menyembunyikan tombol eksekusi dan menampilkan mode supervisi read-only untuk peran $roleLabel',
    async ({ roles, currentRole }) => {
      useAuthStore.getState().auth.setUser({
        userId: '6',
        nama: `Pengguna ${currentRole}`,
        email: `${currentRole}@skoolia.id`,
        username: `${currentRole}10`,
        sekolahId: 10,
        sekolahNama: 'PAUD SKOOLIA',
        roles,
        currentRole,
      })

      const screen = await render(<RefundSiswaKeluarPage />)

      await expect.element(screen.getByText('Rudi Lulus')).toBeInTheDocument()
      await expect
        .element(screen.getByText('Mode Pengawasan (Hanya Baca)'))
        .toBeInTheDocument()
      await expect
        .element(screen.getByText('Supervisi (Hanya Baca)'))
        .toBeInTheDocument()
      expect(
        screen.container.querySelector('button')?.textContent ?? ''
      ).not.toContain('Kembalikan ke Ortu')
      await expect
        .element(screen.getByRole('button', { name: /Kembalikan ke Ortu/i }))
        .not.toBeInTheDocument()
    }
  )

  it('menampilkan pesan error spesifik saat upload bukti refund gagal karena 400 atau 429', async () => {
    const toastErrSpy = vi.spyOn(toast, 'error').mockImplementation(() => '')
    useAuthStore.getState().auth.setUser({
      userId: '3',
      nama: 'Bendahara Sekolah',
      email: 'bendahara@skoolia.id',
      username: 'bendahara10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    vi.spyOn(saldoRefundApi, 'uploadBuktiRefund').mockRejectedValueOnce({
      response: {
        status: 429,
        headers: { 'Retry-After': '60' },
        data: { message: 'Terlalu banyak permintaan, coba lagi dalam 60 detik' },
      },
    })

    const screen = await render(<RefundSiswaKeluarPage />)
    await userEvent.click(screen.getByRole('button', { name: /Kembalikan ke Ortu/i }))

    const fileInput = document.querySelector("input[type='file']") as HTMLInputElement
    expect(fileInput).not.toBeNull()
    await userEvent.upload(
      fileInput,
      new File(['dummy-png'], 'bukti.png', { type: 'image/png' })
    )

    await vi.waitFor(() => {
      expect(toastErrSpy).toHaveBeenCalledWith(
        'Terlalu banyak permintaan, coba lagi dalam 60 detik'
      )
    })
  })

  it('mereset form dan agreement saat RefundOrangTuaModal ditutup lalu dibuka ulang untuk siswa yang sama', async () => {
    useAuthStore.getState().auth.setUser({
      userId: '3',
      nama: 'Bendahara Sekolah',
      email: 'bendahara@skoolia.id',
      username: 'bendahara10',
      sekolahId: 10,
      sekolahNama: 'PAUD SKOOLIA',
      roles: ['ROLE_BENDAHARA'],
      currentRole: 'bendahara',
    })

    const screen = await render(<RefundSiswaKeluarPage />)
    await userEvent.click(screen.getByRole('button', { name: /Kembalikan ke Ortu/i }))

    const catatanInput = screen.getByLabelText(/Catatan \/ Berita Acara Refund/i)
    await userEvent.fill(catatanInput, 'Catatan lama yang harus direset')
    const agreementCheckbox = screen.getByRole('checkbox')
    await userEvent.click(agreementCheckbox)

    await expect
      .element(catatanInput)
      .toHaveValue('Catatan lama yang harus direset')
    await expect.element(agreementCheckbox).toBeChecked()

    await userEvent.click(screen.getByRole('button', { name: /^Batal$/i }))
    await expect.element(screen.getByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Kembalikan ke Ortu/i }))

    await expect
      .element(screen.getByLabelText(/Catatan \/ Berita Acara Refund/i))
      .toHaveValue('Pengembalian sisa saldo kelulusan/nonaktif Rudi Lulus')
    await expect.element(screen.getByRole('checkbox')).not.toBeChecked()
    await expect
      .element(screen.getByRole('button', { name: /Proses Refund/i }))
      .toBeDisabled()
  })
})

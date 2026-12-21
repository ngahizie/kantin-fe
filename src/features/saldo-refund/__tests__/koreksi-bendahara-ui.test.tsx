import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import apiClient from '@/lib/api-client'
import { useAuthStore } from '@/stores/auth-store'
import { KoreksiBendaharaPage } from '../koreksi-bendahara-page'

vi.mock('@/components/layout/header', () => ({
  Header: ({ children }: { children?: React.ReactNode }) => (
    <header>{children}</header>
  ),
}))

vi.mock('@/components/layout/header-actions', () => ({
  HeaderBreadcrumb: () => <div data-testid='breadcrumb' />,
  HeaderActions: () => <div data-testid='header-actions' />,
}))

const MOCK_STUDENTS = [
  {
    id: 101,
    nis: '2026001',
    nama: 'Budi Santoso',
    kelas: 'X IPA 1',
    saldo: 50000,
    status: 'AKTIF',
  },
]

const MOCK_SESI_TUTUP_TX = [
  {
    id: 910103,
    waktu: '2026-10-20T09:30:00+07:00',
    sesiKasirId: 1002,
    titikKasirId: 1001,
    titikKasirNama: 'Kasir Kantin Utama',
    petugasId: 4,
    siswaId: 101,
    siswaNama: null,
    kartuUid: 'DA000003',
    total: 16000,
    status: 'SUKSES',
    alasanVoid: null,
    voidAt: null,
    dapatDikoreksi: true,
  },
]

function setRoleUser(
  currentRole: 'bendahara' | 'kepsek',
  roles: string[]
) {
  useAuthStore.getState().auth.setUser({
    userId: '3',
    nama: currentRole === 'bendahara' ? 'Bendahara Sekolah' : 'Kepala Sekolah',
    email: `${currentRole}@skoolia.id`,
    username: `${currentRole}10`,
    sekolahId: 10,
    sekolahNama: 'SMA SKOOLIA',
    roles,
    currentRole,
  })
}

describe('KoreksiBendaharaPage & KoreksiMutasiModal Pembalik Sesi Tutup', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    useAuthStore.getState().auth.reset()
  })

  it('memanggil GET /api/kasir/transaksi/sesi-tutup (bukan /api/kasir/transaksi) dan mengunci form saat Koreksi Pembalik dibuka', async () => {
    setRoleUser('bendahara', ['ROLE_BENDAHARA'])

    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockImplementation(async (url: string) => {
        if (url === '/api/siswa') {
          return { data: { code: 200, status: 'SUCCESS', data: MOCK_STUDENTS } }
        }
        if (url === '/api/saldo/koreksi') {
          return {
            data: {
              code: 200,
              status: 'SUCCESS',
              data: { items: [], total: 0 },
            },
          }
        }
        if (url === '/api/kasir/transaksi/sesi-tutup') {
          return {
            data: {
              code: 200,
              status: 'SUCCESS',
              data: { items: MOCK_SESI_TUTUP_TX, total: 1 },
            },
          }
        }
        return { data: { code: 200, status: 'SUCCESS', data: { items: [] } } }
      })

    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue({
        data: {
          code: 200,
          status: 'SUCCESS',
          data: {
            id: 910103,
            nomorStruk: 'STRUK-910103',
            siswaId: 101,
            total: 16000,
            status: 'VOID',
            voidAt: '2026-10-20T10:15:00+07:00',
          },
        },
      })

    const screen = await render(<KoreksiBendaharaPage />)

    await expect
      .poll(() =>
        getSpy.mock.calls.some(([u]) => u === '/api/kasir/transaksi/sesi-tutup')
      )
      .toBe(true)

    expect(
      getSpy.mock.calls.some(([u]) => u === '/api/kasir/transaksi')
    ).toBe(false)

    // Pindah ke tab Transaksi Kasir Terdahulu
    const txTab = screen.getByRole('tab', {
      name: /Transaksi Kasir Terdahulu/i,
    })
    await userEvent.click(txTab)

    await expect.element(screen.getByText('Budi Santoso')).toBeInTheDocument()

    // Buka modal Koreksi Pembalik
    const koreksiBtn = screen.getByRole('button', {
      name: /Koreksi Pembalik/i,
    })
    await userEvent.click(koreksiBtn)

    await expect
      .element(
        screen.getByText(/Mode pembalik transaksi sesi tutup \(#910103\)/i)
      )
      .toBeInTheDocument()

    // Field identitas/nominal/arah transaksi asal harus terkunci di mode pembalik
    const debitBtn = screen.getByRole('button', { name: /Kurangi Saldo Siswa/i })
    const kreditBtn = screen.getByRole('button', { name: /Tambah Saldo Siswa/i })
    const preset10kBtn = screen.getByRole('button', { name: '+10k' })
    const nominalInput = screen.getByLabelText(/Nominal Koreksi/i)
    const comboboxes = screen.getByRole('combobox').all()

    await expect.element(debitBtn).toBeDisabled()
    await expect.element(kreditBtn).toBeDisabled()
    await expect.element(preset10kBtn).toBeDisabled()
    await expect.element(nominalInput).toBeDisabled()
    expect(comboboxes.length).toBeGreaterThanOrEqual(2)
    for (const cb of comboboxes) {
      await expect.element(cb).toBeDisabled()
    }

    // Centang persetujuan dan submit pembalik transaksi
    const agreementCheckbox = screen.getByRole('checkbox')
    await userEvent.click(agreementCheckbox)

    const submitBtn = screen.getByRole('button', {
      name: /Simpan Penyesuaian Saldo/i,
    })
    await expect.element(submitBtn).toBeEnabled()
    await userEvent.click(submitBtn)

    await expect
      .poll(() =>
        postSpy.mock.calls.some(
          ([url]) => url === '/api/kasir/transaksi/910103/koreksi'
        )
      )
      .toBe(true)

    const koreksiCall = postSpy.mock.calls.find(
      ([url]) => url === '/api/kasir/transaksi/910103/koreksi'
    )
    expect(koreksiCall?.[1]).toEqual({
      alasan: expect.stringContaining('910103'),
      kodeStruk: '910103',
    })
  })

  it('tidak memuat endpoint transaksi kasir untuk peran kepsek (mode supervisi)', async () => {
    setRoleUser('kepsek', ['ROLE_KEPSEK'])

    const getSpy = vi
      .spyOn(apiClient, 'get')
      .mockResolvedValue({
        data: { code: 200, status: 'SUCCESS', data: { items: [], total: 0 } },
      })

    await render(<KoreksiBendaharaPage />)

    await expect
      .poll(() => getSpy.mock.calls.some(([u]) => u === '/api/saldo/koreksi'))
      .toBe(true)

    expect(
      getSpy.mock.calls.some(
        ([u]) =>
          u === '/api/kasir/transaksi/sesi-tutup' || u === '/api/kasir/transaksi'
      )
    ).toBe(false)
  })

  it('menolak nominal desimal pada KoreksiMutasiModal dan mempertahankan tombol submit nonaktif', async () => {
    setRoleUser('bendahara', ['ROLE_BENDAHARA'])

    const postSpy = vi.spyOn(apiClient, 'post')
    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/api/siswa') {
        return { data: { code: 200, status: 'SUCCESS', data: MOCK_STUDENTS } }
      }
      if (url === '/api/saldo/koreksi') {
        return {
          data: {
            code: 200,
            status: 'SUCCESS',
            data: { items: [], total: 0 },
          },
        }
      }
      if (url === '/api/kasir/transaksi/sesi-tutup') {
        return {
          data: {
            code: 200,
            status: 'SUCCESS',
            data: { items: [], total: 0 },
          },
        }
      }
      throw new Error(`Unexpected GET ${url}`)
    })

    const screen = await render(<KoreksiBendaharaPage />)

    await userEvent.click(
      screen.getByRole('button', { name: /Buat Penyesuaian Saldo/i })
    )

    const nominalInput = screen.getByLabelText(/Nominal Koreksi/i)
    await expect.element(nominalInput).toHaveAttribute('step', '1')
    await userEvent.fill(nominalInput, '1000.5')

    const alasanInput = screen.getByLabelText(/Alasan Penyesuaian Saldo/i)
    await userEvent.fill(alasanInput, 'Uji koreksi nominal desimal')

    const agreementCheckbox = screen.getByRole('checkbox')
    await userEvent.click(agreementCheckbox)

    const submitBtn = screen.getByRole('button', {
      name: /Simpan Penyesuaian Saldo/i,
    })
    await expect.element(submitBtn).toBeDisabled()
    expect(postSpy).not.toHaveBeenCalled()

    await userEvent.fill(nominalInput, '1000')
    await expect.element(submitBtn).toBeEnabled()
  })
})

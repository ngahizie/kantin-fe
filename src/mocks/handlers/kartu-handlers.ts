import { formatDateIso, formatRupiah } from '@/lib/formatters'
import type { MutasiKoreksiMock } from '../mock-data'
import type { MockRouteHandler } from '../mock-types'

export const handleKartuRoutes: MockRouteHandler = (ctx, state) => {
  const { url, method, payload, params } = ctx
  const { siswaList, koreksiList, transaksiSesiTutupList } = state

    // --- Kasir: Cek Kartu RFID & Saldo Terkini (GET /api/kasir/kartu/{rfidUid}) ---
    if (url.includes('/api/kasir/kartu/') && method === 'get') {
      const idx = url.indexOf('/api/kasir/kartu/')
      const rawSeg = url.slice(idx + '/api/kasir/kartu/'.length).split('?')[0]
      const uid = decodeURIComponent(rawSeg).trim()
      if (!uid) {
        return { status: 400, data: { message: 'UID kartu tidak boleh kosong' } }
      }
      const siswa = siswaList.find(
        (s) => s.uid.toUpperCase() === uid.toUpperCase()
      )
      if (!siswa) {
        return { status: 404, data: { message: 'Kartu tidak dikenali' } }
      }
      const hasLimit = Boolean(
        siswa.limit_harian_enabled && (siswa.limit_harian ?? 0) > 0
      )
      const limitHarian = hasLimit ? (siswa.limit_harian ?? null) : null
      const sisaLimit =
        limitHarian !== null
          ? Math.max(0, limitHarian - siswa.belanja_hari_ini)
          : null
      const bisaBelanja =
        !siswa.is_blocked &&
        (sisaLimit === null || sisaLimit > 0) &&
        siswa.saldo > 0
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Informasi kartu berhasil dimuat',
          data: {
            nomorKartu: siswa.uid.toUpperCase(),
            subjekTipe: 'SISWA',
            siswaId: siswa.siswa_id,
            nama: siswa.nama,
            kelas: siswa.kelas,
            fotoUrl: siswa.foto_url || null,
            saldo: siswa.saldo,
            belanjaHariIni: siswa.belanja_hari_ini,
            limitHarian,
            sisaLimit,
            diblokir: siswa.is_blocked,
            bisaBelanja,
            waktuCek: new Date().toISOString(),
          },
        },
      }
    }

    // GET /api/kasir/transaksi/sesi-tutup or /api/kasir/transaksi or /api/transaksi/sesi-tutup or /api/v1/kasir/transaksi-lampau
    if (
      (url.includes('/api/kasir/transaksi/sesi-tutup') ||
        url.includes('/api/kasir/transaksi') ||
        url.includes('/api/transaksi/sesi-tutup') ||
        url.includes('/api/v1/kasir/transaksi-lampau')) &&
      method === 'get'
    ) {
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          data: {
            items: transaksiSesiTutupList,
            total: transaksiSesiTutupList.length,
            halaman: 0,
            ukuran: 20,
            totalHalaman: 1,
          },
        },
      }
    }

    // POST /api/saldo/koreksi (Eksekusi Koreksi Saldo / Pembalik Transaksi)
    if (url.includes('/api/saldo/koreksi') && method === 'post') {
      const siswaId = Number(payload.siswaId ?? payload.siswa_id)
      const arah = String(payload.arah || 'DEBIT').toUpperCase() as
        | 'DEBIT'
        | 'KREDIT'
      const nominal = Number(payload.nominal) || 0
      const alasan = String(payload.alasan || '').trim()
      const referensiId = String(
        payload.referensiId ||
          payload.referensi_id ||
          `BA-KOR-${formatDateIso(new Date()).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`
      ).trim()
      const jenisKoreksi = String(
        payload.jenisKoreksi || payload.jenis_koreksi || 'PENYESUAIAN_AUDIT'
      ) as
        | 'SALAH_INPUT_TOPUP'
        | 'PEMBALIK_TRANSAKSI_KASIR'
        | 'PENYESUAIAN_AUDIT'
      const transaksiTerkaitId =
        payload.transaksiTerkaitId || payload.transaksi_terkait_id

      if (!siswaId || nominal <= 0) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message: 'Siswa ID dan nominal koreksi valid (> 0) wajib diisi',
          },
        }
      }

      if (!alasan) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message: 'Alasan koreksi audit wajib diisi (PRD §9.2 & §11.7)',
          },
        }
      }

      if (!referensiId) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message:
              'Nomor Berita Acara / Referensi koreksi wajib diisi untuk integritas audit & idempotency',
          },
        }
      }

      const siswa = siswaList.find((s) => s.siswa_id === siswaId)
      if (!siswa) {
        return {
          status: 404,
          data: {
            code: 404,
            status: 'NOT_FOUND',
            message: 'Siswa tidak ditemukan',
          },
        }
      }
      const siswaNama = siswa.nama
      const siswaInfo = `${siswa.kelas} (NIS: ${siswa.nis})`
      const saldoSebelum = siswa.saldo

      if (arah === 'DEBIT') {
        if (siswa.saldo < nominal) {
          return {
            status: 400,
            data: {
              code: 400,
              status: 'BAD_REQUEST',
              message: `Koreksi DEBIT ditolak: Saldo siswa saat ini (${formatRupiah(siswa.saldo)}) tidak mencukupi untuk dikurangi ${formatRupiah(nominal)} (saldo tidak boleh minus)`,
            },
          }
        }
        siswa.saldo -= nominal
      } else {
        siswa.saldo += nominal
      }
      const saldoSetelah = siswa.saldo

      // Tandai transaksi sesi tutup terkait jika ada
      if (transaksiTerkaitId) {
        const trIdx = transaksiSesiTutupList.findIndex(
          (t) => t.id === String(transaksiTerkaitId)
        )
        if (trIdx !== -1) {
          transaksiSesiTutupList[trIdx].status = 'DIKOREKSI'
          transaksiSesiTutupList[trIdx].koreksi_referensi_id = referensiId
        }
      }

      const newKoreksi: MutasiKoreksiMock = {
        id: `KOR-${Date.now()}`,
        referensi_id: referensiId,
        waktu: new Date().toISOString(),
        siswa_id: siswaId,
        siswa_nama: siswaNama,
        siswa_info: siswaInfo,
        jenis_koreksi: jenisKoreksi,
        arah,
        nominal,
        saldo_sebelum: saldoSebelum,
        saldo_setelah: saldoSetelah,
        alasan,
        bendahara_id: 10,
        bendahara_nama: 'Siti Rahma (Bendahara)',
        transaksi_terkait_id: transaksiTerkaitId
          ? String(transaksiTerkaitId)
          : undefined,
      }

      koreksiList.unshift(newKoreksi)

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Mutasi koreksi bendahara berhasil dicatat di ledger saldo',
          data: {
            siswaId,
            nominal,
            arah,
            saldoSebelum,
            saldoSetelah,
            referensiId,
            alasan,
            mutasi: newKoreksi,
          },
        },
      }
    }

    // --- Kontrol Kartu (Backend-aligned /api/kontrol-kartu/*) ---
    // POST /api/kontrol-kartu/blokir
    if (url.includes('/api/kontrol-kartu/blokir') && method === 'post') {
      const siswaId = Number(payload.siswaId ?? payload.siswa_id)
      const diblokir = Boolean(payload.diblokir)
      const alasan = String(payload.alasan || '')

      const siswa = siswaList.find((s) => s.siswa_id === siswaId)
      if (!siswa) {
        return { status: 404, data: { message: 'Siswa tidak ditemukan' } }
      }
      siswa.is_blocked = diblokir
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: diblokir
            ? 'Kartu siswa berhasil diblokir'
            : 'Kartu siswa berhasil dibuka blokirnya',
          data: { siswaId, diblokir, alasan },
        },
      }
    }

    // PUT /api/kontrol-kartu/limit-harian
    if (url.includes('/api/kontrol-kartu/limit-harian') && method === 'put') {
      const siswaId = Number(payload.siswaId ?? payload.siswa_id)
      const nominal =
        payload.nominal !== null && payload.nominal !== undefined
          ? Number(payload.nominal)
          : null

      const siswa = siswaList.find((s) => s.siswa_id === siswaId)
      if (!siswa) {
        return { status: 404, data: { message: 'Siswa tidak ditemukan' } }
      }

      siswa.limit_harian = nominal || 0
      siswa.limit_harian_enabled = nominal !== null && nominal > 0
      siswa.updated_at = new Date().toISOString()

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Limit harian berhasil diperbarui',
          data: {
            siswaId,
            limitHarian: siswa.limit_harian,
            limitHarianEnabled: siswa.limit_harian_enabled,
          },
        },
      }
    }

    // POST /api/kontrol-kartu/blokir-item
    if (url.includes('/api/kontrol-kartu/blokir-item') && method === 'post') {
      const siswaId = Number(payload.siswaId ?? payload.siswa_id)
      const menuId = payload.menuId ? Number(payload.menuId) : null
      const kategoriId = payload.kategoriId ? Number(payload.kategoriId) : null
      const diblokir = payload.diblokir !== false

      const siswa = siswaList.find((s) => s.siswa_id === siswaId)
      if (siswa) {
        if (!siswa.blocked_items) siswa.blocked_items = []
        if (!siswa.blocked_categories) siswa.blocked_categories = []

        if (menuId) {
          if (diblokir && !siswa.blocked_items.includes(menuId)) {
            siswa.blocked_items.push(menuId)
          } else if (!diblokir) {
            siswa.blocked_items = siswa.blocked_items.filter((id) => id !== menuId)
          }
        }
        if (kategoriId) {
          if (diblokir && !siswa.blocked_categories.includes(kategoriId)) {
            siswa.blocked_categories.push(kategoriId)
          } else if (!diblokir) {
            siswa.blocked_categories = siswa.blocked_categories.filter((id) => id !== kategoriId)
          }
        }
        siswa.updated_at = new Date().toISOString()
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: diblokir
            ? 'Item / Kategori berhasil diblokir'
            : 'Blokir item / kategori berhasil dibuka',
          data: { siswaId, menuId, kategoriId, diblokir },
        },
      }
    }

    // GET /api/kontrol-kartu/bulk?siswaIds=101,102,...
    if (url.includes('/api/kontrol-kartu/bulk') && method === 'get') {
      const urlObj = new URL(url, 'http://localhost')
      const rawIds =
        urlObj.searchParams.get('siswaIds') ||
        (params?.siswaIds as string) ||
        ''
      const idSet = new Set(
        rawIds
          .split(',')
          .map((v) => Number(v.trim()))
          .filter((v) => Number.isFinite(v) && v > 0)
      )
      const matched =
        idSet.size > 0
          ? siswaList.filter((s) => idSet.has(s.siswa_id))
          : siswaList

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          data: matched.map((siswa) => ({
            siswaId: siswa.siswa_id,
            diblokir: siswa.is_blocked,
            adaLimit: Boolean(
              siswa.limit_harian_enabled && (siswa.limit_harian ?? 0) > 0
            ),
            limitHarian: siswa.limit_harian_enabled ? siswa.limit_harian : null,
            menuDiblokir: siswa.blocked_items || [],
            kategoriDiblokir: siswa.blocked_categories || [],
          })),
        },
      }
    }

    // GET /api/kontrol-kartu/{siswaId}
    if (url.includes('/api/kontrol-kartu/') && method === 'get') {
      const match = url.match(/\/api\/kontrol-kartu\/(\d+)/i)
      if (match) {
        const siswaId = Number(match[1])
        const siswa = siswaList.find((s) => s.siswa_id === siswaId)
        if (!siswa) {
          return { status: 404, data: { message: 'Siswa tidak ditemukan' } }
        }
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            data: {
              siswaId,
              diblokir: siswa.is_blocked,
              adaLimit: Boolean(
                siswa.limit_harian_enabled && (siswa.limit_harian ?? 0) > 0
              ),
              limitHarian: siswa.limit_harian_enabled
                ? siswa.limit_harian
                : null,
              menuDiblokir: siswa.blocked_items || [],
              kategoriDiblokir: siswa.blocked_categories || [],
            },
          },
        }
      }
    }


  return null
}

import { getStoredSaldoOverrides, saveStoredSaldo } from '@/features/tu/saldo-storage'
import { formatDateIso, formatRupiah } from '@/lib/formatters'
import type { KartuSiswaMock } from '../mock-data'
import type { MockRouteHandler } from '../mock-types'

export const handleTuSiswaRoutes: MockRouteHandler = (ctx, state) => {
  const { url, method, payload, params } = ctx
  const { siswaList, adminSiswaExtras, siswaNonaktifList, setoranKasList, koreksiList } = state

    // --- 5y. Admin Sekolah: Manajemen Siswa & Kartu RFID Sementara (/api/admin/siswa) ---
    if (url.includes('/api/admin/siswa')) {
      const toAdminSiswaDto = (s: KartuSiswaMock) => {
        const overrides = getStoredSaldoOverrides()
        const extra = adminSiswaExtras.get(s.siswa_id) ?? {
          nisn: null,
          aktif: true,
          nomorKartu: null,
          hubunganOrangTua: s.parent_name ? 'WALI' : null,
        }
        return {
          siswaId: s.siswa_id,
          nis: s.nis,
          nisn: extra.nisn ?? null,
          nama: s.nama,
          kelas: s.kelas || null,
          fotoUrl: s.foto_url || null,
          aktif: extra.aktif,
          saldo: overrides[s.siswa_id] ?? s.saldo,
          rfidUid: s.uid || null,
          nomorKartu: extra.nomorKartu ?? null,
          namaOrangTua: s.parent_name || null,
          teleponOrangTua: s.parent_phone || null,
          hubunganOrangTua: extra.hubunganOrangTua ?? null,
          updatedAt: s.updated_at ?? new Date().toISOString(),
        }
      }

      const idMatch = url.match(/\/api\/admin\/siswa\/(\d+)/)
      const targetId = idMatch ? Number(idMatch[1]) : null
      const body = payload

      if (method === 'get' && !targetId) {
        const q = String(params?.q ?? '').trim().toLowerCase()
        const aktifFilter = params?.aktif
        const punyaKartuFilter = params?.punyaKartu
        const list = siswaList
          .map(toAdminSiswaDto)
          .filter((row) => {
            if (aktifFilter !== undefined && row.aktif !== Boolean(aktifFilter)) {
              return false
            }
            if (punyaKartuFilter !== undefined && Boolean(row.rfidUid) !== Boolean(punyaKartuFilter)) {
              return false
            }
            if (q) {
              return (
                row.nama.toLowerCase().includes(q) ||
                row.nis.toLowerCase().includes(q) ||
                Boolean(row.nisn?.toLowerCase().includes(q)) ||
                Boolean(row.kelas?.toLowerCase().includes(q)) ||
                Boolean(row.rfidUid?.toLowerCase().includes(q))
              )
            }
            return true
          })
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Berhasil mengambil data siswa admin',
            data: list,
          },
        }
      }

      if (method === 'get' && targetId) {
        const found = siswaList.find((s) => s.siswa_id === targetId)
        if (!found) {
          return {
            status: 404,
            data: { code: 404, status: 'ERROR', message: 'Siswa tidak ditemukan' },
          }
        }
        return {
          status: 200,
          data: { code: 200, status: 'SUCCESS', data: toAdminSiswaDto(found) },
        }
      }

      if (method === 'post' && !targetId) {
        const nis = String(body.nis ?? '').trim()
        const nama = String(body.nama ?? '').trim()
        const uid = body.rfidUid ? String(body.rfidUid).trim().toUpperCase() : ''
        if (!nis || !nama) {
          return {
            status: 400,
            data: { code: 400, status: 'ERROR', message: 'NIS dan nama siswa wajib diisi' },
          }
        }
        if (siswaList.some((s) => s.nis.toLowerCase() === nis.toLowerCase())) {
          return {
            status: 409,
            data: { code: 409, status: 'ERROR', message: 'NIS sudah terdaftar pada sekolah ini' },
          }
        }
        if (uid && siswaList.some((s) => s.uid.toUpperCase() === uid)) {
          return {
            status: 409,
            data: { code: 409, status: 'ERROR', message: 'UID RFID sudah terdaftar pada siswa lain' },
          }
        }
        const nextId =
          siswaList.reduce((max, s) => Math.max(max, s.siswa_id), 100) + 1
        const newStudent: KartuSiswaMock = {
          uid,
          siswa_id: nextId,
          nis,
          nama,
          kelas: String(body.kelas ?? '').trim(),
          foto_url: String(body.fotoUrl ?? '').trim(),
          saldo: 0,
          limit_harian: 0,
          limit_harian_enabled: false,
          belanja_hari_ini: 0,
          is_blocked: false,
          blocked_items: [],
          blocked_categories: [],
          parent_name: body.namaOrangTua ? String(body.namaOrangTua).trim() : undefined,
          parent_phone: body.teleponOrangTua ? String(body.teleponOrangTua).trim() : undefined,
          parent_app_registered: false,
          updated_at: new Date().toISOString(),
        }
        siswaList.unshift(newStudent)
        adminSiswaExtras.set(nextId, {
          nisn: body.nisn ? String(body.nisn).trim() : null,
          aktif: true,
          nomorKartu: body.nomorKartu ? String(body.nomorKartu).trim() : null,
          hubunganOrangTua: body.hubunganOrangTua ? String(body.hubunganOrangTua).trim() : null,
        })
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Siswa baru berhasil ditambahkan',
            data: toAdminSiswaDto(newStudent),
          },
        }
      }

      if (method === 'put' && targetId && url.endsWith('/kartu')) {
        const student = siswaList.find((s) => s.siswa_id === targetId)
        if (!student) {
          return {
            status: 404,
            data: { code: 404, status: 'ERROR', message: 'Siswa tidak ditemukan' },
          }
        }
        const extra = adminSiswaExtras.get(targetId) ?? { nisn: null, aktif: true }
        if (body.nonaktifkanKartu) {
          student.uid = ''
          extra.nomorKartu = null
        } else {
          const uid = String(body.rfidUid ?? '').trim().toUpperCase()
          if (!uid) {
            return {
              status: 400,
              data: { code: 400, status: 'ERROR', message: 'UID RFID wajib diisi' },
            }
          }
          if (siswaList.some((s) => s.siswa_id !== targetId && s.uid.toUpperCase() === uid)) {
            return {
              status: 409,
              data: { code: 409, status: 'ERROR', message: 'UID RFID sudah terdaftar pada siswa lain' },
            }
          }
          student.uid = uid
          extra.nomorKartu = body.nomorKartu ? String(body.nomorKartu).trim() : null
        }
        student.updated_at = new Date().toISOString()
        adminSiswaExtras.set(targetId, extra)
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Kartu RFID siswa berhasil diperbarui',
            data: toAdminSiswaDto(student),
          },
        }
      }

      if (method === 'put' && targetId) {
        const student = siswaList.find((s) => s.siswa_id === targetId)
        if (!student) {
          return {
            status: 404,
            data: { code: 404, status: 'ERROR', message: 'Siswa tidak ditemukan' },
          }
        }
        const nis = String(body.nis ?? '').trim()
        const nama = String(body.nama ?? '').trim()
        const uid = body.rfidUid ? String(body.rfidUid).trim().toUpperCase() : ''
        if (siswaList.some((s) => s.siswa_id !== targetId && s.nis.toLowerCase() === nis.toLowerCase())) {
          return {
            status: 409,
            data: { code: 409, status: 'ERROR', message: 'NIS sudah digunakan oleh siswa lain' },
          }
        }
        if (uid && siswaList.some((s) => s.siswa_id !== targetId && s.uid.toUpperCase() === uid)) {
          return {
            status: 409,
            data: { code: 409, status: 'ERROR', message: 'UID RFID sudah terdaftar pada siswa lain' },
          }
        }
        student.nis = nis
        student.nama = nama
        student.kelas = String(body.kelas ?? '').trim()
        student.foto_url = String(body.fotoUrl ?? '').trim()
        student.parent_name = body.namaOrangTua ? String(body.namaOrangTua).trim() : undefined
        student.parent_phone = body.teleponOrangTua ? String(body.teleponOrangTua).trim() : undefined
        if (uid) student.uid = uid
        student.updated_at = new Date().toISOString()

        const prevExtra = adminSiswaExtras.get(targetId) ?? { nisn: null, aktif: true }
        adminSiswaExtras.set(targetId, {
          ...prevExtra,
          nisn: body.nisn ? String(body.nisn).trim() : null,
          nomorKartu: body.nomorKartu ? String(body.nomorKartu).trim() : prevExtra.nomorKartu,
          hubunganOrangTua: body.hubunganOrangTua ? String(body.hubunganOrangTua).trim() : null,
        })
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Data siswa berhasil diperbarui',
            data: toAdminSiswaDto(student),
          },
        }
      }

      if (method === 'patch' && targetId && url.endsWith('/status')) {
        const student = siswaList.find((s) => s.siswa_id === targetId)
        if (!student) {
          return {
            status: 404,
            data: { code: 404, status: 'ERROR', message: 'Siswa tidak ditemukan' },
          }
        }
        const prevExtra = adminSiswaExtras.get(targetId) ?? { nisn: null, aktif: true }
        adminSiswaExtras.set(targetId, {
          ...prevExtra,
          aktif: Boolean(body.aktif),
        })
        student.updated_at = new Date().toISOString()
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: body.aktif ? 'Siswa diaktifkan' : 'Siswa dinonaktifkan',
            data: toAdminSiswaDto(student),
          },
        }
      }
    }

    // --- 5z. TU / Siswa: Lookup RFID UID Siswa (GET /api/siswa/{siswaId}/rfid) ---
    if (url.match(/\/api\/siswa\/\d+\/rfid/) && method === 'get') {
      const match = url.match(/\/api\/siswa\/(\d+)\/rfid/)
      const sId = match ? Number(match[1]) : 0
      const student = siswaList.find((s) => s.siswa_id === sId)
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: student ? 'UID kartu siswa' : 'UID kartu siswa tidak tersedia',
          data: {
            siswaId: sId,
            rfidUid: student?.uid || null,
            ditemukan: Boolean(student?.uid),
          },
        },
      }
    }

    // --- 6. TU: Pencarian Siswa & Kartu Tamu / Kandidat Saldo ---
    if (
      (url.includes('/api/siswa') ||
        url.includes('/api/saldo/refund/kandidat') ||
        url.includes('/api/v1/tu/siswa') ||
        url.includes('/api/tu/siswa')) &&
      method === 'get'
    ) {
      const urlObj = new URL(url, 'http://localhost')
      const isTidakAktif =
        urlObj.searchParams.get('hanyaTidakAktif') === 'true' ||
        params?.hanyaTidakAktif === true ||
        params?.hanyaTidakAktif === 'true'

      if (isTidakAktif) {
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Berhasil mengambil daftar siswa nonaktif',
            data: siswaNonaktifList,
          },
        }
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Berhasil mengambil daftar siswa',
          data: siswaList
            .filter((s) => (adminSiswaExtras.get(s.siswa_id)?.aktif ?? true))
            .map((s) => {
              const overrides = getStoredSaldoOverrides()
              const freshSaldo = overrides[s.siswa_id] ?? s.saldo
              return { ...s, saldo: freshSaldo, siswaId: s.siswa_id }
            }),
        },
      }
    }

    // --- 6b. Saldo: Baca Saldo Berjalan (GET /api/saldo?siswaId=...) ---
    if (
      url.includes('/api/saldo') &&
      !url.includes('/api/saldo/') &&
      method === 'get'
    ) {
      const urlObj = new URL(url, 'http://localhost')
      const siswaIdParam =
        urlObj.searchParams.get('siswaId') || (params?.siswaId as string)
      const siswaId = Number(siswaIdParam)
      const student = siswaList.find((s) => s.siswa_id === siswaId)
      const overrides = getStoredSaldoOverrides()
      const freshSaldo = student
        ? (overrides[student.siswa_id] ?? student.saldo)
        : 0

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Berhasil mengambil saldo siswa',
          data: {
            siswaId: student ? student.siswa_id : siswaId,
            saldo: freshSaldo,
            belanjaHariIni: student ? student.belanja_hari_ini || 0 : 0,
            limitHarian: student ? student.limit_harian : null,
            mutasiTerbaru: [],
          },
        },
      }
    }

    // --- 6c. Saldo: Top-up Tunai Siswa (POST /api/saldo/topup) ---
    if (url.includes('/api/saldo/topup') && method === 'post') {
      const siswaId = Number(payload.siswaId || payload.siswa_id || 0)
      const nominal = Number(payload.nominal || 0)

      const student = siswaList.find((s) => s.siswa_id === siswaId)
      const saldoSebelum = student ? student.saldo : 0
      const saldoSetelah = saldoSebelum + nominal

      if (student) {
        student.saldo = saldoSetelah
        saveStoredSaldo(student.siswa_id, saldoSetelah)
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Top-up tunai berhasil diproses',
          data: {
            siswaId,
            saldoSebelum,
            saldoSetelah,
            nominal,
            waktu: new Date().toISOString(),
            referensiId:
              (payload.referensiId as string) ||
              (payload.referensi_id as string) ||
              `TOPUP-${Date.now()}`,
          },
        },
      }
    }

    // --- 7. TU: Setoran Kas TU Harian ---
    // GET /api/saldo/setoran-tu/rekap, /api/saldo/setoran-tu, /api/v1/tu/setoran, or /api/tu/setoran
    if (
      (url.includes('/api/saldo/setoran-tu') ||
        url.includes('/api/v1/tu/setoran') ||
        url.includes('/api/tu/setoran')) &&
      !url.includes('/konfirmasi') &&
      method === 'get'
    ) {
      const urlObj = new URL(url, 'http://localhost')
      const tanggalParam =
        urlObj.searchParams.get('tanggal') || (params?.tanggal as string)
      const dariParam =
        urlObj.searchParams.get('dari') || (params?.dari as string)
      const sampaiParam =
        urlObj.searchParams.get('sampai') || (params?.sampai as string)
      const petugasIdParam =
        urlObj.searchParams.get('petugasId') || (params?.petugasId as string)
      const statusParam =
        urlObj.searchParams.get('status') || (params?.status as string)

      let filtered = [...setoranKasList]
      if (dariParam || sampaiParam) {
        const dariYmd = dariParam ? dariParam.slice(0, 10) : null
        const sampaiYmd = sampaiParam ? sampaiParam.slice(0, 10) : null
        filtered = filtered.filter((s) => {
          if (dariYmd && s.tanggal < dariYmd) return false
          if (sampaiYmd && s.tanggal >= sampaiYmd) return false
          return true
        })
      } else if (tanggalParam) {
        filtered = filtered.filter((s) => s.tanggal === tanggalParam)
      }
      if (petugasIdParam) {
        filtered = filtered.filter(
          (s) => s.petugas_id === Number(petugasIdParam)
        )
      }
      if (statusParam && statusParam !== 'ALL') {
        filtered = filtered.filter((s) => s.status === statusParam)
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Daftar setoran kas TU berhasil diambil',
          data: filtered,
        },
      }
    }

    // POST /api/saldo/setoran-tu or /api/v1/tu/setoran/konfirmasi or /api/tu/setoran/konfirmasi
    if (
      (url.includes('/api/saldo/setoran-tu') ||
        url.includes('/api/v1/tu/setoran') ||
        url.includes('/api/tu/setoran')) &&
      (url.includes('/konfirmasi') || method === 'post')
    ) {
      const idMatch = url.match(/\/setoran\/([^/]+)\/konfirmasi/)
      const targetId =
        (idMatch ? idMatch[1] : (payload.id as string)) ||
        (payload.setoran_id as string) ||
        (payload.setoranId as string)
      const tanggal = String(payload.tanggal || '')
      const uangFisik =
        Number(
          payload.jumlahDisetor ?? payload.uang_fisik ?? payload.uangFisik
        ) || 0
      const catatan = String(payload.catatan ?? payload.keterangan ?? '').trim()
      const bendaharaNama = String(
        payload.bendahara_nama ?? 'Siti Rahma (Bendahara)'
      )

      let setoranIdx = -1
      if (targetId) {
        setoranIdx = setoranKasList.findIndex((s) => s.id === targetId)
      } else if (tanggal) {
        setoranIdx = setoranKasList.findIndex((s) => s.tanggal === tanggal)
      }

      if (setoranIdx === -1 && setoranKasList.length > 0) {
        setoranIdx = 0
      }

      if (setoranIdx === -1) {
        return {
          status: 404,
          data: {
            code: 404,
            status: 'NOT_FOUND',
            message: `Setoran kas tidak ditemukan`,
          },
        }
      }

      const item = setoranKasList[setoranIdx]
      const selisih = uangFisik - item.total_sistem

      if (selisih !== 0 && !catatan) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message:
              'Terdapat selisih kas fisik! Alasan / Berita acara selisih wajib diisi.',
          },
        }
      }

      setoranKasList[setoranIdx] = {
        ...item,
        uang_fisik: uangFisik,
        selisih,
        status: 'TERKONFIRMASI',
        catatan:
          catatan ||
          (selisih === 0
            ? 'Uang fisik pas sesuai total sistem'
            : `Selisih kas ${selisih < 0 ? 'kurang' : 'lebih'} ${formatRupiah(Math.abs(selisih))}`),
        bendahara_id: 10,
        bendahara_nama: bendaharaNama,
        konfirmasi_pada: new Date().toISOString(),
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Setoran kas TU berhasil dikonfirmasi bendahara',
          data: setoranKasList[setoranIdx],
        },
      }
    }

    // --- 9. Mutasi Koreksi Bendahara ---
    // GET /api/saldo/koreksi (Riwayat Mutasi Koreksi)
    if (
      (url.includes('/api/saldo/koreksi') ||
        url.includes('/api/v1/bendahara/koreksi')) &&
      method === 'get'
    ) {
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Daftar riwayat mutasi koreksi bendahara berhasil dimuat',
          data: koreksiList,
        },
      }
    }

    // --- 7. TU: Topup Tunai Saldo Siswa (/api/v1/tu/topup) ---
    if (url.includes('/api/v1/tu/topup') && method === 'post') {
      const siswaId = Number(payload.siswaId ?? payload.siswa_id)
      const nominal = Number(payload.nominal) || 0
      const penyetor =
        (payload.penyetor as string) ||
        (payload.nama_penyetor as string) ||
        'Orang Tua / Wali'
      const petugasNama =
        (payload.petugas_nama as string) || 'Petugas TU Sekolah'

      const now = new Date()
      const dateCode = formatDateIso(now).replace(/-/g, '')
      const randomSeq = Math.floor(1000 + Math.random() * 9000)
      const referensiId =
        (payload.referensiId as string) || `TU-TOPUP-${dateCode}-${randomSeq}`

      if (!siswaId || nominal <= 0) {
        return {
          status: 400,
          data: { message: 'ID siswa dan nominal top-up valid wajib diisi' },
        }
      }

      if (!referensiId || referensiId.trim() === '') {
        return {
          status: 400,
          data: { message: 'Nomor referensi/bukti wajib diisi' },
        }
      }

      const siswa = siswaList.find((s) => s.siswa_id === siswaId)
      if (!siswa) {
        return { status: 404, data: { message: 'Siswa tidak ditemukan' } }
      }

      if (siswa.is_blocked) {
        return {
          status: 400,
          data: { message: 'Top-up ditolak: Kartu siswa sedang diblokir' },
        }
      }

      const MAX_SALDO = 500000
      if (siswa.saldo + nominal > MAX_SALDO) {
        return {
          status: 400,
          data: {
            message: `Top-up ditolak: Saldo baru (${formatRupiah(siswa.saldo + nominal)}) melebihi batas saldo maksimal sekolah (${formatRupiah(MAX_SALDO)})`,
          },
        }
      }

      const saldoAwal = siswa.saldo
      siswa.saldo += nominal
      const saldoBaru = siswa.saldo

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Top-up berhasil',
          data: {
            mutasi: {
              id: Date.now(),
              sekolahId: 10,
              siswaId: siswa.siswa_id,
              arah: 'KREDIT',
              jenis: 'TOPUP_TUNAI',
              nominal,
              saldoSetelah: saldoBaru,
              idempotencyKey: `TOPUP-TUNAI-${referensiId}`,
              referensiTipe: 'TOPUP',
              referensiId,
              keterangan: `Top-up tunai oleh ${penyetor}`,
              aktorId: 1,
              waktu: now.toISOString(),
              createdAt: now.toISOString(),
            },
            saldoSetelah: saldoBaru,
            idempotentReplay: false,
            // Backward compatibility fields for UI
            ref_no: referensiId,
            waktu: now.toISOString(),
            petugas_nama: petugasNama,
            nama_penyetor: penyetor,
            saldo_awal: saldoAwal,
            saldo_baru: saldoBaru,
            siswa: {
              siswa_id: siswa.siswa_id,
              nis: siswa.nis,
              nama: siswa.nama,
              kelas: siswa.kelas,
              foto_url: siswa.foto_url,
            },
          },
        },
      }
    }

    // --- 9. Refund Saldo Siswa Keluar / Lulus (PRD §9.3) ---
    if (
      (url.includes('/api/v1/tu/siswa/nonaktif') ||
        url.includes('/api/saldo/refund/siswa-nonaktif')) &&
      method === 'get'
    ) {
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Berhasil mengambil daftar siswa nonaktif',
          data: siswaNonaktifList,
        },
      }
    }

    // POST: Refund ke Orang Tua (Tunai / Transfer Bank)
    if (
      url.includes('/api/saldo/refund') &&
      !url.includes('/api/saldo/refund/siswa-nonaktif') &&
      method === 'post'
    ) {
      const siswaId = Number(payload.siswaId ?? payload.siswa_id)
      const metode = (payload.metode as string) || 'TUNAI'
      const namaPenerima = String(
        payload.namaPenerima || payload.nama_penerima || 'Orang Tua / Wali'
      )
      const kontakPenerima = String(
        payload.kontakPenerima || payload.kontak_penerima || ''
      )
      const bank = payload.bank ? String(payload.bank) : undefined
      const noRekening = payload.noRekening
        ? String(payload.noRekening)
        : undefined
      const namaRekening = payload.namaRekening
        ? String(payload.namaRekening)
        : undefined
      const buktiUrl = payload.buktiUrl ? String(payload.buktiUrl) : undefined
      const catatan = String(
        payload.catatan || 'Refund sisa saldo siswa keluar/lulus'
      )

      const target = siswaNonaktifList.find((s) => s.siswa_id === siswaId)
      if (!target) {
        return {
          status: 404,
          data: { message: 'Data siswa nonaktif tidak ditemukan' },
        }
      }

      if (target.saldo <= 0) {
        return {
          status: 400,
          data: { message: 'Siswa tidak memiliki sisa saldo (saldo Rp 0)' },
        }
      }

      const refNo = String(
        payload.referensiId || `REFUND-${Date.now().toString().slice(-6)}`
      )
      const now = new Date().toISOString()
      const nominalRefund = target.saldo

      // Mengosongkan saldo dan memblokir kartu fisik otomatis permanen
      target.saldo = 0
      target.is_card_blocked = true
      target.is_refunded = true
      target.refund_info = {
        tipe: 'REFUND_ORTU',
        metode: metode as 'TUNAI' | 'TRANSFER_BANK',
        nominal: nominalRefund,
        tanggal: now,
        referensi_id: refNo,
        keterangan: catatan,
        bank,
        nomor_rekening: noRekening,
        nama_rekening: namaRekening,
        bukti_url: buktiUrl,
      }

      // Sinkronkan ke daftar siswa aktif jika ada
      const activeMatch = siswaList.find(
        (s) => s.siswa_id === siswaId || s.uid === target.rfid_uid
      )
      if (activeMatch) {
        activeMatch.saldo = 0
        activeMatch.is_blocked = true
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Refund sisa saldo berhasil diproses',
          data: {
            ref_no: refNo,
            siswa_id: target.siswa_id,
            nis: target.nis,
            nama: target.nama,
            kelas_terakhir: target.kelas_terakhir,
            nominal: nominalRefund,
            metode,
            nama_penerima: namaPenerima,
            kontak_penerima: kontakPenerima,
            bank,
            nomor_rekening: noRekening,
            nama_rekening: namaRekening,
            bukti_url: buktiUrl,
            status_kartu_lama: 'DIBLOKIR_PERMANEN',
            saldo_akhir: 0,
            waktu: now,
            petugas_nama: 'Petugas TU / Bendahara',
          },
        },
      }
    }

    // --- 10. Kontrol Siswa atas Nama Orang Tua (PRD §9.6 Admin) ---
    if (url.includes('/api/v1/kontrol-siswa')) {
      const match = url.match(/\/kontrol-siswa\/(\d+)/)
      const targetId = match ? Number(match[1]) : null

      if (method === 'get') {
        if (targetId) {
          const s = siswaList.find((item) => item.siswa_id === targetId)
          if (!s)
            return { status: 404, data: { message: 'Siswa tidak ditemukan' } }
          return {
            status: 200,
            data: {
              code: 200,
              status: 'SUCCESS',
              data: s,
            },
          }
        }
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            data: siswaList.map((s) => ({ ...s, siswaId: s.siswa_id })),
          },
        }
      }

      if (method === 'put' && targetId) {
        const s = siswaList.find((item) => item.siswa_id === targetId)
        if (!s)
          return { status: 404, data: { message: 'Siswa tidak ditemukan' } }

        if (payload.limit_harian !== undefined) {
          s.limit_harian = Number(payload.limit_harian) || 0
        }
        if (payload.limit_harian_enabled !== undefined) {
          s.limit_harian_enabled = Boolean(payload.limit_harian_enabled)
          if (!s.limit_harian_enabled) {
            s.limit_harian = 0
          }
        }
        if (
          payload.blocked_items !== undefined &&
          Array.isArray(payload.blocked_items)
        ) {
          s.blocked_items = payload.blocked_items.map((id) => Number(id))
        }
        if (
          payload.blocked_categories !== undefined &&
          Array.isArray(payload.blocked_categories)
        ) {
          s.blocked_categories = payload.blocked_categories.map((id) =>
            Number(id)
          )
        }
        if (payload.catatan_kontrol !== undefined) {
          s.catatan_kontrol = String(payload.catatan_kontrol)
        }
        s.updated_at = new Date().toISOString()

        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Pengaturan kontrol siswa berhasil diperbarui',
            data: s,
          },
        }
      }
    }


  return null
}

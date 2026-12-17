import type { MutasiKoreksiMock } from '../mock-data'
import type { MockRouteHandler, TransaksiPayload } from '../mock-types'
import { formatDateIso, formatRupiah } from '@/lib/formatters'

export const handleKasirRoutes: MockRouteHandler = (ctx, state) => {
  const { url, method, payload } = ctx
  const { menuList, siswaList, koreksiList, transaksiSesiTutupList, pengaturanKantin, titikKasirList, idempotencyStore, pendingTapStore, recordedTransactions, mockSesiTransactions, currentSesiMock, nextUniqueTrxId, getLiveRekap } = state

    // --- 4a. Kasir: Konfirmasi Manual Pending Tap (PRD §6.1, Issue #220) ---
    if (url.includes('/api/kasir/tap/menunggu') && method === 'get') {
      const list = Array.from(pendingTapStore.values())
        .filter((p) => p.status === 'MENUNGGU')
        .map((p) => {
          const s = siswaList.find(
            (item) => item.uid.toUpperCase() === p.siswaUid.toUpperCase()
          )
          return {
            transaksiId: null,
            pendingId: p.pendingId,
            menungguKonfirmasi: true,
            nama: s?.nama || 'Pembeli',
            kelas: s?.kelas ?? null,
            fotoUrl: s?.foto_url ?? null,
            total: p.total,
            saldoSisa: null,
            namaItem: null,
            metode: 'UID',
          }
        })
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Daftar tap menunggu konfirmasi',
          data: list,
        },
      }
    }

    const konfirmasiTapMatch = url.match(/\/api\/kasir\/tap\/(\d+)\/konfirmasi/)
    if (konfirmasiTapMatch && method === 'post') {
      const pId = Number(konfirmasiTapMatch[1])
      const pending = pendingTapStore.get(pId)
      if (!pending) {
        return {
          status: 404,
          data: { message: 'Permintaan konfirmasi tidak ditemukan' },
        }
      }
      if (pending.status === 'DIKONFIRMASI' && pending.confirmedResponse) {
        return pending.confirmedResponse
      }
      if (pending.status === 'DIBATALKAN') {
        return {
          status: 400,
          data: { message: 'Permintaan konfirmasi sudah dibatalkan' },
        }
      }

      const siswa = siswaList.find(
        (s) => s.uid.toUpperCase() === pending.siswaUid.toUpperCase()
      )
      if (!siswa) {
        return { status: 404, data: { message: 'Kartu tidak dikenal' } }
      }
      if (siswa.saldo < pending.total) {
        const kurang = pending.total - siswa.saldo
        return {
          status: 400,
          data: {
            message: `Saldo kurang ${formatRupiah(kurang)}`,
            kekurangan: kurang,
          },
        }
      }

      siswa.saldo -= pending.total
      siswa.belanja_hari_ini += pending.total
      for (const cartItem of pending.items) {
        const menuItem = menuList.find((m) => m.id === cartItem.menu_id)
        if (menuItem) {
          menuItem.stok -= cartItem.qty
        }
      }

      const trxId = nextUniqueTrxId()
      const nowIso = new Date().toISOString()
      const waktuStruk = nowIso.slice(0, 19) + 'Z'
      const nomorStruk = `TRX-${nowIso.slice(0, 10).replace(/-/g, '')}-${trxId}`
      const targetTitikKasir = titikKasirList.find(
        (tk) => tk.id === pending.titikKasirId
      )
      const titikKasirNama =
        targetTitikKasir?.nama || currentSesiMock.titikKasirNama

      const itemDetails = pending.items.map((it) => {
        const m = menuList.find((menu) => menu.id === it.menu_id)
        const nama = m ? m.nama : `Menu #${it.menu_id}`
        const harga = m ? m.harga_jual : 10000
        return {
          menuId: it.menu_id,
          namaMenu: nama,
          qty: it.qty,
          hargaSatuan: harga,
          subtotal: it.qty * harga,
        }
      })

      recordedTransactions.set(trxId, {
        total: pending.total,
        nomorStruk,
        siswaUid: siswa.uid,
        metodeBayar: 'SALDO',
        uangDiterima: null,
        kembalian: null,
        items: pending.items.map((it) => ({ menuId: it.menu_id, qty: it.qty })),
      })

      mockSesiTransactions.unshift({
        id: trxId,
        transaksiId: trxId,
        nomorReferensi: nomorStruk,
        waktu: waktuStruk,
        pembeliNama: siswa.nama,
        pembeliKelas: siswa.kelas ?? null,
        pembeliNis: siswa.nis ?? null,
        pembeliFotoUrl: siswa.foto_url ?? null,
        kartuUid: pending.kartuUid,
        metodeBayar: 'SALDO',
        uangDiterima: null,
        kembalian: null,
        items: itemDetails,
        total: pending.total,
        status: 'SUKSES',
      })

      const confirmedResp = {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Transaksi dikonfirmasi',
          data: {
            transaksi_id: trxId,
            transaksiId: trxId,
            nomorStruk,
            titikKasir: titikKasirNama,
            total: pending.total,
            metodeBayar: 'SALDO',
            menungguKonfirmasi: false,
            waktu: waktuStruk,
            pembeli: {
              nama: siswa.nama,
              kelas: siswa.kelas ?? null,
              nis: siswa.nis ?? null,
              foto_url: siswa.foto_url ?? null,
              fotoUrl: siswa.foto_url ?? null,
              sisa_saldo: siswa.saldo,
              saldoSisa: siswa.saldo,
            },
          },
        },
      }

      pending.status = 'DIKONFIRMASI'
      pending.confirmedResponse = confirmedResp
      return confirmedResp
    }

    const batalTapMatch = url.match(/\/api\/kasir\/tap\/(\d+)\/batal/)
    if (batalTapMatch && method === 'post') {
      const pId = Number(batalTapMatch[1])
      const pending = pendingTapStore.get(pId)
      if (!pending) {
        return {
          status: 404,
          data: { message: 'Permintaan konfirmasi tidak ditemukan' },
        }
      }
      if (pending.status === 'DIKONFIRMASI') {
        return {
          status: 400,
          data: { message: 'Permintaan sudah dikonfirmasi — tidak dapat dibatalkan' },
        }
      }
      pending.status = 'DIBATALKAN'
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Permintaan konfirmasi dibatalkan',
          data: null,
        },
      }
    }

    // --- 4. Kasir: Transaksi Tap Kartu (Validasi 6 Tahap & Idempotency) ---
    if (
      (url.includes('/api/v1/kasir/transaksi') ||
        url.includes('/api/kasir/tap')) &&
      method === 'post' &&
      !url.includes('/void') &&
      !url.includes('/refund') &&
      !url.includes('/konfirmasi') &&
      !url.includes('/batal')
    ) {
      const trxPayload = payload as TransaksiPayload & {
        rfidUid?: string
        metodeBayar?: string
        metode_bayar?: string
        uangDiterima?: number
        uang_diterima?: number
        namaPembeli?: string
        idempotency_key?: string
        idempotencyKey?: string
        titikKasirId?: number
        izinkanStokMinus?: boolean
        alasanStokMinus?: string
      }
      const metodeRaw = String(
        trxPayload.metodeBayar ?? trxPayload.metode_bayar ?? 'SALDO'
      ).toUpperCase()
      const metodeBayar: 'SALDO' | 'TUNAI' =
        metodeRaw === 'TUNAI' ? 'TUNAI' : 'SALDO'
      const kartuUid = trxPayload.kartu_uid || trxPayload.rfidUid || ''
      const items = (trxPayload.items || []).map((it) => ({
        menu_id:
          it.menu_id ?? (it as unknown as { menuId?: number }).menuId ?? 0,
        qty: it.qty,
      }))
      const idempKey =
        trxPayload.idempotency_key || trxPayload.idempotencyKey || ''

      // Cek Idempotency: Jika request dengan idempotency_key yang sama sudah pernah diproses, kembalikan respons yang sama
      if (idempKey && idempotencyStore.has(idempKey)) {
        return idempotencyStore.get(idempKey)!
      }

      let siswa: (typeof siswaList)[number] | undefined

      if (metodeBayar === 'SALDO') {
        if (!kartuUid) {
          return {
            status: 400,
            data: { message: 'UID kartu tidak boleh kosong' },
          }
        }

        // Validasi 1: Kartu dikenal?
        siswa = siswaList.find(
          (s) => s.uid.toUpperCase() === kartuUid.toUpperCase()
        )

        if (!siswa) {
          return { status: 404, data: { message: 'Kartu tidak dikenal' } }
        }

        // Validasi 2: Kartu diblokir?
        if (siswa.is_blocked) {
          return {
            status: 400,
            data: {
              message: 'Kartu diblokir, hubungi orang tua',
            },
          }
        }
      }

      // Hitung total belanja & cek stok
      let totalBelanja = 0
      for (const cartItem of items) {
        const menuItem = menuList.find((m) => m.id === cartItem.menu_id)
        if (!menuItem) {
          return {
            status: 404,
            data: { message: `Menu ID ${cartItem.menu_id} tidak ditemukan` },
          }
        }

        // Validasi 4: Stok cukup? (C.1: izinkan bila izinkanStokMinus=true)
        if (menuItem.stok < cartItem.qty && trxPayload.izinkanStokMinus !== true) {
          return {
            status: 400,
            data: {
              message: `Stok ${menuItem.nama} tidak cukup (sisa ${menuItem.stok})`,
            },
          }
        }

        // Validasi 3: Item atau Kategori diblokir ortu? (hanya metode Saldo siswa)
        if (metodeBayar === 'SALDO' && siswa) {
          const isItemBlocked = siswa.blocked_items?.includes(menuItem.id)
          const isCategoryBlocked = siswa.blocked_categories?.includes(
            menuItem.kategori_id
          )
          if (isItemBlocked || isCategoryBlocked) {
            const detail = isCategoryBlocked
              ? ` (Kategori ${menuItem.kategori_nama})`
              : ''
            return {
              status: 400,
              data: {
                message: `Item ${menuItem.nama}${detail} diblokir oleh orang tua`,
              },
            }
          }
        }

        totalBelanja += menuItem.harga_jual * cartItem.qty
      }

      let uangDiterima: number | null = null
      let kembalian: number | null = null

      if (metodeBayar === 'TUNAI') {
        const cashVal = Number(
          trxPayload.uangDiterima ?? trxPayload.uang_diterima ?? 0
        )
        if (!Number.isFinite(cashVal) || cashVal < totalBelanja) {
          const kurang = Math.max(0, totalBelanja - (Number.isFinite(cashVal) ? cashVal : 0))
          return {
            status: 409,
            data: {
              message: `Uang tunai kurang ${formatRupiah(kurang)}`,
              kekurangan: kurang,
            },
          }
        }
        uangDiterima = cashVal
        kembalian = cashVal - totalBelanja
      } else if (siswa) {
        // Validasi 5: Limit harian (hanya untuk siswa dengan limit aktif)
        if (
          siswa.limit_harian_enabled !== false &&
          siswa.limit_harian > 0
        ) {
          if (siswa.belanja_hari_ini + totalBelanja > siswa.limit_harian) {
            const sisaLimit = Math.max(
              0,
              siswa.limit_harian - siswa.belanja_hari_ini
            )
            return {
              status: 400,
              data: {
                message: `Melebihi limit harian (sisa ${formatRupiah(sisaLimit)})`,
              },
            }
          }
        }

        // Validasi 6: Saldo cukup?
        const saldoSaatIni = siswa.saldo
        if (saldoSaatIni < totalBelanja) {
          const kurang = totalBelanja - saldoSaatIni
          return {
            status: 400,
            data: {
              message: `Saldo kurang ${formatRupiah(kurang)}`,
              kekurangan: kurang,
            },
          }
        }

        // Konfirmasi Manual (Issue #220): jika aktif, JANGAN potong saldo/stok — kembalikan pendingId
        if (pengaturanKantin.konfirmasi_manual) {
          const pendingId = nextUniqueTrxId()
          pendingTapStore.set(pendingId, {
            pendingId,
            idempotencyKey: idempKey,
            kartuUid,
            titikKasirId: trxPayload.titikKasirId || 1,
            siswaUid: siswa.uid,
            total: totalBelanja,
            items,
            status: 'MENUNGGU',
          })
          return {
            status: 200,
            data: {
              code: 200,
              status: 'SUCCESS',
              message: 'Tap menunggu konfirmasi petugas',
              data: {
                transaksiId: null,
                pendingId,
                menungguKonfirmasi: true,
                nama: siswa.nama,
                kelas: siswa.kelas ?? null,
                fotoUrl: siswa.foto_url ?? null,
                total: totalBelanja,
                saldoSisa: null,
                namaItem: null,
                metode: 'UID',
              },
            },
          }
        }

        // Sukses metode Saldo: potong saldo siswa
        siswa.saldo -= totalBelanja
        siswa.belanja_hari_ini += totalBelanja
      }

      // Kurangi stok menu
      for (const cartItem of items) {
        const menuItem = menuList.find((m) => m.id === cartItem.menu_id)
        if (menuItem) {
          menuItem.stok -= cartItem.qty
        }
      }

      const trxId = nextUniqueTrxId()
      const nowIso = new Date().toISOString()
      const waktuStruk = nowIso.slice(0, 19) + 'Z'
      const nomorStruk = `TRX-${nowIso.slice(0, 10).replace(/-/g, '')}-${trxId}`
      const targetTitikKasir = titikKasirList.find(
        (tk) => tk.id === (trxPayload.titikKasirId || 1)
      )
      const titikKasirNama =
        targetTitikKasir?.nama || currentSesiMock.titikKasirNama

      const buyerName =
        metodeBayar === 'TUNAI'
          ? trxPayload.namaPembeli?.trim() || 'Tamu (Tunai)'
          : siswa?.nama || 'Pembeli'

      recordedTransactions.set(trxId, {
        total: totalBelanja,
        nomorStruk,
        siswaUid: metodeBayar === 'SALDO' ? siswa?.uid : undefined,
        metodeBayar,
        uangDiterima,
        kembalian,
        items: items.map((it) => ({ menuId: it.menu_id, qty: it.qty })),
      })

      const itemDetails = items.map((it) => {
        const m = menuList.find((menu) => menu.id === it.menu_id)
        const nama = m ? m.nama : `Menu #${it.menu_id}`
        const harga = m ? m.harga_jual : 10000
        return {
          menuId: it.menu_id,
          namaMenu: nama,
          qty: it.qty,
          hargaSatuan: harga,
          subtotal: it.qty * harga,
        }
      })

      mockSesiTransactions.unshift({
        id: trxId,
        transaksiId: trxId,
        nomorReferensi: nomorStruk,
        waktu: waktuStruk,
        pembeliNama: buyerName,
        pembeliKelas: metodeBayar === 'SALDO' ? siswa?.kelas ?? null : null,
        pembeliNis: metodeBayar === 'SALDO' ? siswa?.nis ?? null : null,
        pembeliFotoUrl: metodeBayar === 'SALDO' ? siswa?.foto_url ?? null : null,
        kartuUid: metodeBayar === 'SALDO' ? kartuUid : undefined,
        metodeBayar,
        uangDiterima,
        kembalian,
        items: itemDetails,
        total: totalBelanja,
        status: 'SUKSES',
      })

      const successResponse = {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Transaksi berhasil',
          data: {
            transaksi_id: trxId,
            transaksiId: trxId,
            nomorStruk,
            titikKasir: titikKasirNama,
            total: totalBelanja,
            metodeBayar,
            uangDiterima,
            kembalian,
            waktu: waktuStruk,
            pembeli: {
              nama: buyerName,
              kelas: metodeBayar === 'SALDO' ? siswa?.kelas ?? null : null,
              nis: metodeBayar === 'SALDO' ? siswa?.nis ?? null : null,
              foto_url: metodeBayar === 'SALDO' ? siswa?.foto_url ?? null : null,
              fotoUrl: metodeBayar === 'SALDO' ? siswa?.foto_url ?? null : null,
              sisa_saldo: metodeBayar === 'SALDO' ? siswa?.saldo ?? 0 : null,
              saldoSisa: metodeBayar === 'SALDO' ? siswa?.saldo ?? 0 : null,
            },
          },
        },
      }

      if (idempKey) {
        idempotencyStore.set(idempKey, successResponse)
      }

      return successResponse
    }

    // --- 4b. Kasir: Refund / Void / Koreksi Transaksi (BE #292 & PRD §6.3, §9.2) ---
    const refundMatch = url.match(/\/kasir\/transaksi\/(\d+)\/(?:refund|void|koreksi)/)
    if (refundMatch && method === 'post') {
      const trxId = Number(refundMatch[1])
      const refundPayload =
        (payload as { alasan?: string; kodeStruk?: string }) || {}
      const alasanFinal = (refundPayload.alasan || '').trim()
      const kodeStrukFinal = (refundPayload.kodeStruk || '').trim()

      if (!alasanFinal) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message: 'Alasan koreksi/refund wajib diisi',
          },
        }
      }

      // Check if this is a closed session transaction correction
      const targetSesiTutup = transaksiSesiTutupList.find(
        (t) => String(t.id) === String(trxId)
      )
      if (targetSesiTutup) {
        if (targetSesiTutup.status === 'DIKOREKSI' || targetSesiTutup.status === 'VOID') {
          return {
            status: 400,
            data: {
              code: 400,
              status: 'BAD_REQUEST',
              message: 'Transaksi sudah di-refund atau dikoreksi sebelumnya',
            },
          }
        }

        targetSesiTutup.status = 'DIKOREKSI'
        targetSesiTutup.koreksi_referensi_id = `BA-KOR-${formatDateIso(new Date()).replace(/-/g, '')}-${trxId}`
        targetSesiTutup.dapatDikoreksi = false
        targetSesiTutup.dapat_dikoreksi = false
        targetSesiTutup.alasanVoid = alasanFinal
        targetSesiTutup.alasan_void = alasanFinal

        const targetSiswa = siswaList.find((s) => s.siswa_id === targetSesiTutup.siswa_id)
        const saldoAwal = targetSiswa ? targetSiswa.saldo : 0
        if (targetSiswa) {
          targetSiswa.saldo += targetSesiTutup.total
        }

        const newKoreksiItem: MutasiKoreksiMock = {
          id: `KOR-${Date.now()}`,
          referensi_id: targetSesiTutup.koreksi_referensi_id,
          waktu: new Date().toISOString(),
          siswa_id: targetSesiTutup.siswa_id,
          siswa_nama: targetSesiTutup.siswa_nama,
          siswa_info: targetSesiTutup.siswa_info,
          jenis_koreksi: 'PEMBALIK_TRANSAKSI_KASIR',
          arah: 'KREDIT',
          nominal: targetSesiTutup.total,
          saldo_sebelum: saldoAwal,
          saldo_setelah: targetSiswa ? targetSiswa.saldo : targetSesiTutup.total,
          alasan: alasanFinal,
          bendahara_id: 1,
          bendahara_nama: 'Bendahara',
          transaksi_terkait_id: targetSesiTutup.id,
          sesi_kasir_id: targetSesiTutup.sesi_kasir_id,
        }
        koreksiList.unshift(newKoreksiItem)

        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Transaksi sesi tertutup berhasil dikoreksi',
            data: {
              id: trxId,
              nomorStruk: String(trxId),
              status: 'VOID',
              voidAlasan: alasanFinal,
              total: targetSesiTutup.total,
            },
          },
        }
      }

      if (!kodeStrukFinal) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message: 'Kode struk wajib diisi',
          },
        }
      }

      const trx = recordedTransactions.get(trxId)
      const targetSesiTrx = mockSesiTransactions.find(
        (t) => t.id === trxId || t.transaksiId === trxId
      )

      if (!trx && !targetSesiTrx) {
        return {
          status: 404,
          data: {
            code: 404,
            status: 'NOT_FOUND',
            message: 'Transaksi tidak ditemukan',
          },
        }
      }

      if (targetSesiTrx?.status === 'VOID') {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message: 'Transaksi sudah di-refund',
          },
        }
      }

      const expectedKode = trx?.nomorStruk || targetSesiTrx?.nomorReferensi || ''
      if (
        !expectedKode ||
        expectedKode.trim().toLowerCase() !== kodeStrukFinal.toLowerCase()
      ) {
        return {
          status: 400,
          data: {
            code: 400,
            status: 'BAD_REQUEST',
            message: 'Kode struk tidak cocok dengan transaksi ini (PRD §6.3)',
          },
        }
      }

      if (targetSesiTrx) {
        targetSesiTrx.status = 'VOID'
        targetSesiTrx.voidAlasan = alasanFinal
        targetSesiTrx.voidAt = new Date().toISOString()
        targetSesiTrx.voidOleh = 'Petugas Kasir'
      }

      if (trx) {
        // Refund transaksi TUNAI tidak boleh menambah saldo siswa mana pun (Issue #165)
        if (trx.metodeBayar === 'SALDO' && trx.siswaUid) {
          const targetSiswa = siswaList.find((s) => s.uid === trx.siswaUid)
          if (targetSiswa) {
            targetSiswa.saldo += trx.total
            targetSiswa.belanja_hari_ini = Math.max(
              0,
              targetSiswa.belanja_hari_ini - trx.total
            )
          }
        }

        for (const item of trx.items) {
          const targetMenu = menuList.find((m) => m.id === item.menuId)
          if (targetMenu) {
            targetMenu.stok += item.qty
          }
        }
        recordedTransactions.delete(trxId)
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Transaksi berhasil di-refund',
          data: {
            transaksi_id: trxId,
            transaksiId: trxId,
            status: 'VOID',
            alasan: alasanFinal,
            kodeStruk: expectedKode,
          },
        },
      }
    }

    // --- 5a. Kasir: Riwayat Transaksi Sesi Hari Ini ---
    if (
      (url.includes('/api/kasir/transaksi/sesi') ||
        url.includes('/api/v1/kasir/transaksi')) &&
      method === 'get'
    ) {
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Riwayat transaksi sesi kasir berhasil dimuat',
          data: [...mockSesiTransactions],
        },
      }
    }

    // --- 5b. Kasir: Rekapitulasi Sesi Kasir ---
    if (
      (url.includes('/rekap') && url.includes('/kasir/sesi')) &&
      method === 'get'
    ) {
      const liveRekap = getLiveRekap()
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Rekap sesi kasir berhasil dimuat',
          data: liveRekap,
        },
      }
    }

    // --- 5c. Kasir: Tutup Sesi Kasir Harian ---
    if (
      (url.includes('/tutup') && url.includes('/kasir/sesi')) &&
      method === 'post'
    ) {
      const liveRekap = getLiveRekap()
      currentSesiMock.status = 'DITUTUP'
      currentSesiMock.ditutupAt = new Date().toISOString()
      const kasSeharusnya = liveRekap.totalTunai ?? liveRekap.totalBersih
      const uangFisik = payload.uangFisik != null ? Number(payload.uangFisik) : kasSeharusnya
      const selisih = payload.selisih != null ? Number(payload.selisih) : uangFisik - kasSeharusnya
      const catatan = payload.catatan ? String(payload.catatan) : null

      currentSesiMock.uangFisik = uangFisik
      currentSesiMock.selisih = selisih
      currentSesiMock.catatan = catatan

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Sesi kasir harian ditutup',
          data: {
            ...currentSesiMock,
            totalBruto: liveRekap.totalBruto,
            totalVoid: liveRekap.totalVoid,
            totalBersih: liveRekap.totalBersih,
            totalTransaksi: liveRekap.jumlahTransaksi,
            uangFisik,
            selisih,
            catatan,
          },
        },
      }
    }

    // --- 5d. Kasir: Buka Sesi Kasir ---
    if (
      (url.includes('/buka') && url.includes('/kasir/sesi')) &&
      method === 'post'
    ) {
      const liveRekap = getLiveRekap()
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Sesi kasir dibuka',
          data: {
            ...currentSesiMock,
            totalBruto: liveRekap.totalBruto,
            totalVoid: liveRekap.totalVoid,
            totalBersih: liveRekap.totalBersih,
            totalTransaksi: liveRekap.jumlahTransaksi,
          },
        },
      }
    }

    // --- 5e. Kasir: Sesi Kasir Aktif ---
    if (
      (url.includes('/api/kasir/sesi/aktif') ||
        url.includes('/api/v1/kasir/sesi') ||
        (url.includes('/api/kasir/sesi') && !url.includes('/rekap') && !url.includes('/tutup') && !url.includes('/buka') && !url.includes('/transaksi'))) &&
      method === 'get'
    ) {
      const liveRekap = getLiveRekap()
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          data: {
            ...currentSesiMock,
            sesi_id: currentSesiMock.id,
            titik_kasir: currentSesiMock.titikKasirNama,
            total_transaksi: liveRekap.jumlahTransaksi,
            total_bruto: liveRekap.totalBruto,
            total_void: liveRekap.totalVoid,
            total_bersih: liveRekap.totalBersih,
            totalBruto: liveRekap.totalBruto,
            totalVoid: liveRekap.totalVoid,
            totalBersih: liveRekap.totalBersih,
            totalTransaksi: liveRekap.jumlahTransaksi,
          },
        },
      }
    }


  return null
}

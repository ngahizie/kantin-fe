import { MOCK_KERUGIAN_STOK, type KerugianStokMock } from '../mock-data'
import type { MockRiwayatItem, MockRouteHandler } from '../mock-types'

export const handleStokRoutes: MockRouteHandler = (ctx, state) => {
  const { url, method, payload } = ctx
  const { menuList, kategoriList, kerugianStokList, riwayatStokList } = state

    // --- 8. Stok: Barang Masuk, Pembalik, dan Riwayat ---
    if (url.includes('/api/stok/barang-masuk-pembalik') && method === 'post') {
      const mutasiId = Number(payload.mutasiId)
      const targetMutasi = riwayatStokList.find((r) => r.id === mutasiId)
      if (!targetMutasi) {
        return {
          status: 404,
          data: { message: 'Data barang masuk tidak ditemukan' },
        }
      }

      const sisa = targetMutasi.sisaDapatDibalik ?? targetMutasi.qty
      const qtyBalik = payload.qty ? Math.min(sisa, Number(payload.qty)) : sisa
      if (qtyBalik <= 0 || qtyBalik > sisa) {
        return {
          status: 400,
          data: { message: 'Qty pembalik tidak valid atau melebihi sisa' },
        }
      }

      const alasan = String(payload.alasan || '').trim()
      if (!alasan) {
        return { status: 400, data: { message: 'Alasan pembalik wajib diisi' } }
      }

      const referensiId = String(
        payload.referensiId || `BMP-${Date.now()}`
      ).trim()

      const targetMenu = menuList.find((m) => m.id === targetMutasi.menuId)
      const stokSebelum = targetMenu ? targetMenu.stok : 0
      const stokSesudah = Math.max(0, stokSebelum - qtyBalik)
      if (targetMenu) {
        targetMenu.stok = stokSesudah
      }

      targetMutasi.sudahDibalik = (targetMutasi.sudahDibalik || 0) + qtyBalik
      targetMutasi.sisaDapatDibalik = sisa - qtyBalik
      targetMutasi.dapatDibalik = (targetMutasi.sisaDapatDibalik || 0) > 0

      const now = new Date()
      const newId =
        riwayatStokList.length > 0
          ? Math.max(...riwayatStokList.map((r) => r.id)) + 1
          : 1
      const mutasiPembalik: MockRiwayatItem = {
        id: newId,
        menuId: targetMutasi.menuId,
        menuNama: targetMutasi.menuNama,
        arah: 'KELUAR',
        jenis: 'BARANG_MASUK_PEMBALIK',
        qty: qtyBalik,
        hargaBeliSatuan: targetMutasi.hargaBeliSatuan,
        totalNilai: (targetMutasi.hargaBeliSatuan || 0) * qtyBalik,
        hppSnapshot: targetMutasi.hppSnapshot,
        stokSetelah: stokSesudah,
        referensiTipe: 'BARANG_MASUK_PEMBALIK',
        referensiId,
        alasan,
        mutasiAsalId: targetMutasi.id,
        sudahDibalik: null,
        sisaDapatDibalik: null,
        dapatDibalik: false,
        aktorId: 1,
        waktu: now.toISOString(),
      }
      riwayatStokList.unshift(mutasiPembalik)

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Barang masuk pembalik tercatat',
          data: {
            mutasi: mutasiPembalik,
            stokSetelah: stokSesudah,
            hppSetelah: targetMutasi.hppSnapshot ?? 0,
          },
        },
      }
    }

    if (url.includes('/api/stok/barang-masuk') && method === 'post') {
      const menuId = Number(payload.menuId)
      const qty = Number(payload.qty) || 0
      const hargaBeli = Number(payload.hargaBeliPerUnit) || 0
      const referensiId = String(
        payload.referensiId || `BM-${Date.now()}`
      ).trim()

      if (!menuId || qty <= 0) {
        return { status: 400, data: { message: 'Menu ID dan Qty harus valid' } }
      }

      const targetMenu = menuList.find((m) => m.id === menuId)
      if (!targetMenu) {
        return { status: 404, data: { message: 'Menu tidak ditemukan' } }
      }

      const stokSebelum = targetMenu.stok
      const stokSesudah = stokSebelum + qty
      targetMenu.stok = stokSesudah

      const now = new Date()
      const newId =
        riwayatStokList.length > 0
          ? Math.max(...riwayatStokList.map((r) => r.id)) + 1
          : 1
      const itemMasuk: MockRiwayatItem = {
        id: newId,
        menuId,
        menuNama: targetMenu.nama,
        arah: 'MASUK',
        jenis: 'BARANG_MASUK',
        qty,
        hargaBeliSatuan: hargaBeli,
        totalNilai: qty * hargaBeli,
        hppSnapshot: hargaBeli,
        stokSetelah: stokSesudah,
        referensiTipe: 'BARANG_MASUK',
        referensiId,
        alasan: null,
        mutasiAsalId: null,
        sudahDibalik: 0,
        sisaDapatDibalik: qty,
        dapatDibalik: true,
        aktorId: 1,
        waktu: now.toISOString(),
      }
      riwayatStokList.unshift(itemMasuk)

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Barang masuk tercatat',
          data: {
            mutasi: itemMasuk,
            stokSetelah: stokSesudah,
            hppSetelah: hargaBeli,
          },
        },
      }
    }

    if (url.includes('/api/stok/opname-batch') && method === 'post') {
      const referensiId = String(
        payload.referensiId || `OPN-${Date.now()}`
      ).trim()
      const items =
        (payload.items as Array<{
          menuId: number
          qtyFisik: number
          alasan: string
          rusak?: boolean
        }>) || []

      const hasilItems: Array<{
        menuId: number
        stokSebelum: number
        stokFisik: number
        selisih: number
        jenis: string | null
        mutasiId: number | null
        stokSetelah: number
      }> = []

      let jumlahBerubah = 0
      let jumlahTanpaSelisih = 0
      const now = new Date()

      for (const it of items) {
        const targetMenu = menuList.find((m) => m.id === Number(it.menuId))
        const stokSebelum = targetMenu ? targetMenu.stok : 0
        const stokFisik = Number(it.qtyFisik) || 0
        const selisih = stokFisik - stokSebelum

        if (selisih === 0) {
          jumlahTanpaSelisih++
          hasilItems.push({
            menuId: Number(it.menuId),
            stokSebelum,
            stokFisik,
            selisih: 0,
            jenis: null,
            mutasiId: null,
            stokSetelah: stokSebelum,
          })
          continue
        }

        jumlahBerubah++
        const jenis =
          selisih < 0
            ? it.rusak
              ? 'BARANG_RUSAK'
              : 'OPNAME_KELUAR'
            : 'OPNAME_MASUK'

        const arah = selisih > 0 ? 'MASUK' : 'KELUAR'
        const stokSetelah = stokFisik
        if (targetMenu) {
          targetMenu.stok = stokSetelah
        }

        const newId =
          riwayatStokList.length > 0
            ? Math.max(...riwayatStokList.map((r) => r.id)) + 1
            : 1

        const itemMutasi: MockRiwayatItem = {
          id: newId,
          menuId: Number(it.menuId),
          menuNama: targetMenu ? targetMenu.nama : `Menu #${it.menuId}`,
          arah,
          jenis,
          qty: Math.abs(selisih),
          hargaBeliSatuan: targetMenu
            ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
            : 0,
          totalNilai:
            Math.abs(selisih) *
            (targetMenu
              ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
              : 0),
          hppSnapshot: targetMenu
            ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
            : 0,
          stokSetelah,
          referensiTipe: jenis,
          referensiId,
          alasan: it.alasan,
          mutasiAsalId: null,
          sudahDibalik: null,
          sisaDapatDibalik: null,
          dapatDibalik: false,
          aktorId: 1,
          waktu: now.toISOString(),
        }
        riwayatStokList.unshift(itemMutasi)

        if (selisih < 0) {
          const kat = kategoriList.find(
            (k) => k.id === targetMenu?.kategori_id
          )
          const newKerugianId =
            kerugianStokList.length > 0
              ? Math.max(...kerugianStokList.map((k) => k.id)) + 1
              : 1
          const hpp = targetMenu
            ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
            : 0

          const entriKerugian: KerugianStokMock = {
            id: newKerugianId,
            waktu: now.toISOString(),
            menu_id: Number(it.menuId),
            nama_menu: targetMenu ? targetMenu.nama : `Menu #${it.menuId}`,
            kategori_nama: kat ? kat.nama : 'Umum',
            jenis: it.rusak ? 'BARANG_RUSAK' : 'OPNAME_KELUAR',
            qty: Math.abs(selisih),
            hpp_snapshot: hpp,
            total_nilai: Math.abs(selisih) * hpp,
            alasan: it.alasan || (it.rusak ? 'Barang Rusak' : 'Selisih audit opname'),
            berita_acara_id: referensiId,
            petugas: 'Siti Aminah (Pengelola)',
          }
          kerugianStokList.unshift(entriKerugian)
          MOCK_KERUGIAN_STOK.unshift(entriKerugian)
        }

        hasilItems.push({
          menuId: Number(it.menuId),
          stokSebelum,
          stokFisik,
          selisih,
          jenis,
          mutasiId: newId,
          stokSetelah,
        })
      }

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penyesuaian stok batch tercatat',
          data: {
            referensiId,
            jumlahBerubah,
            jumlahTanpaSelisih,
            items: hasilItems,
          },
        },
      }
    }

    if (
      url.includes('/api/stok/opname') &&
      !url.includes('/opname-batch') &&
      method === 'post'
    ) {
      const menuId = Number(payload.menuId)
      const qtyFisik = Number(payload.qtyFisik) || 0
      const alasan = String(payload.alasan || '').trim()
      const referensiId = String(
        payload.referensiId || `OPN-${Date.now()}`
      ).trim()

      const targetMenu = menuList.find((m) => m.id === menuId)
      const stokSebelum = targetMenu ? targetMenu.stok : 0
      const selisih = qtyFisik - stokSebelum

      if (targetMenu) {
        targetMenu.stok = qtyFisik
      }

      const jenis = selisih < 0 ? 'OPNAME_KELUAR' : 'OPNAME_MASUK'
      const arah = selisih > 0 ? 'MASUK' : 'KELUAR'
      const now = new Date()
      const newId =
        riwayatStokList.length > 0
          ? Math.max(...riwayatStokList.map((r) => r.id)) + 1
          : 1

      let itemMutasi: MockRiwayatItem | null = null
      if (selisih !== 0) {
        itemMutasi = {
          id: newId,
          menuId,
          menuNama: targetMenu ? targetMenu.nama : `Menu #${menuId}`,
          arah,
          jenis,
          qty: Math.abs(selisih),
          hargaBeliSatuan: targetMenu
            ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
            : 0,
          totalNilai:
            Math.abs(selisih) *
            (targetMenu
              ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
              : 0),
          hppSnapshot: targetMenu
            ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
            : 0,
          stokSetelah: qtyFisik,
          referensiTipe: jenis,
          referensiId,
          alasan,
          mutasiAsalId: null,
          sudahDibalik: null,
          sisaDapatDibalik: null,
          dapatDibalik: false,
          aktorId: 1,
          waktu: now.toISOString(),
        }
        riwayatStokList.unshift(itemMutasi)

        if (selisih < 0) {
          const kat = kategoriList.find(
            (k) => k.id === targetMenu?.kategori_id
          )
          const newKerugianId =
            kerugianStokList.length > 0
              ? Math.max(...kerugianStokList.map((k) => k.id)) + 1
              : 1
          const hpp = targetMenu
            ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
            : 0

          const entriKerugian: KerugianStokMock = {
            id: newKerugianId,
            waktu: now.toISOString(),
            menu_id: menuId,
            nama_menu: targetMenu ? targetMenu.nama : `Menu #${menuId}`,
            kategori_nama: kat ? kat.nama : 'Umum',
            jenis: 'OPNAME_KELUAR',
            qty: Math.abs(selisih),
            hpp_snapshot: hpp,
            total_nilai: Math.abs(selisih) * hpp,
            alasan: alasan || 'Selisih audit opname',
            berita_acara_id: referensiId,
            petugas: 'Siti Aminah (Pengelola)',
          }
          kerugianStokList.unshift(entriKerugian)
          MOCK_KERUGIAN_STOK.unshift(entriKerugian)
        }
      }

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penyesuaian stok tercatat',
          data: {
            mutasi: selisih !== 0 ? itemMutasi : null,
            stokSetelah: qtyFisik,
            hppSetelah: targetMenu
              ? targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)
              : 0,
          },
        },
      }
    }

    if (url.includes('/api/stok/riwayat') && method === 'get') {
      const urlObj = new URL(url, 'http://localhost')
      const jenisParam = urlObj.searchParams.get('jenis')
      const menuIdParam = urlObj.searchParams.get('menuId')

      let filtered = [...riwayatStokList]
      if (jenisParam) {
        filtered = filtered.filter((r) => r.jenis === jenisParam)
      }
      if (menuIdParam) {
        filtered = filtered.filter((r) => r.menuId === Number(menuIdParam))
      }
      const dariParam = urlObj.searchParams.get('dari')
      const sampaiParam = urlObj.searchParams.get('sampai')
      if (dariParam) {
        const dariDate = new Date(dariParam).getTime()
        filtered = filtered.filter(
          (r) => new Date(r.waktu).getTime() >= dariDate
        )
      }
      if (sampaiParam) {
        const sampaiDate = new Date(sampaiParam).getTime()
        filtered = filtered.filter(
          (r) => new Date(r.waktu).getTime() <= sampaiDate
        )
      }

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Riwayat mutasi stok berhasil dimuat',
          data: {
            items: filtered,
            total: filtered.length,
            halaman: 0,
            ukuran: 50,
            totalHalaman: 1,
          },
        },
      }
    }

    const stokMenuMatch = url.match(/\/api\/stok\/(\d+)$/)
    if (stokMenuMatch && method === 'get') {
      const menuId = Number(stokMenuMatch[1])
      const targetMenu = menuList.find((m) => m.id === menuId)
      if (targetMenu) {
        return {
          status: 200,
          data: {
            code: 200,
            responseCode: 200,
            status: 'SUCCESS',
            message: 'Data stok menu',
            data: {
              menuId: targetMenu.id,
              stok: targetMenu.stok,
              stokMinimum: targetMenu.stok_minimum,
              hpp: targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7),
              nilaiPersediaan:
                targetMenu.stok *
                (targetMenu.hpp || Math.round(targetMenu.harga_jual * 0.7)),
              menipis: targetMenu.stok <= targetMenu.stok_minimum,
            },
          },
        }
      }
    }


  return null
}

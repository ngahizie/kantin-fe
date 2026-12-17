import type { MockRouteHandler } from '../mock-types'
import { formatDateIso } from '@/lib/formatters'
import { MOCK_RIWAYAT_SISWA } from '../mock-data'

export const handleLaporanRoutes: MockRouteHandler = (ctx, state) => {
  const { url, method, params } = ctx
  const { menuList, kategoriList, siswaList, setoranKasList, titikKasirList, kerugianStokList, riwayatStokList } = state

    if (url.includes('/api/laporan/stok') && method === 'get') {
      const urlObj = new URL(url, 'http://localhost')
      const hanyaMenipis = urlObj.searchParams.get('hanyaMenipis') === 'true'

      let list = menuList.map((m) => {
        const hpp = m.hpp || Math.round(m.harga_jual * 0.7)
        const stok = m.stok
        const stokMin = m.stok_minimum || 0
        const menipis = stok <= stokMin
        return {
          menuId: m.id,
          nama: m.nama,
          namaMenu: m.nama,
          kategoriId: m.kategori_id,
          stok,
          stokBerjalan: stok,
          stokMinimum: stokMin,
          hpp,
          nilaiPersediaan: stok * hpp,
          menipis,
          kodeBarcode: m.kode_barcode ?? null,
        }
      })

      if (hanyaMenipis) {
        list = list.filter((item) => item.menipis)
      }

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Laporan stok dan nilai persediaan berhasil dimuat',
          data: list,
        },
      }
    }

    // ─────────────────────────────────────────────────────────────
    // LAPORAN REKONSILIASI HARIAN & INVARIANT (PRD §9.5, §5)
    // ─────────────────────────────────────────────────────────────
    if (url.includes('/api/laporan/rekonsiliasi') && method === 'get') {
      const urlObj = new URL(url, 'http://localhost')
      const simulasiSelisih =
        params?.simulasiSelisih === true ||
        params?.simulasiSelisih === 'true' ||
        params?.search === 'simulasiSelisih' ||
        urlObj.searchParams.get('simulasiSelisih') === 'true' ||
        urlObj.searchParams.get('search') === 'simulasiSelisih'

      const totalSaldoSiswa = siswaList.reduce((acc, s) => acc + (s.saldo || 0), 0)
      const saldoMengendap = totalSaldoSiswa

      const penjualanBruto = 3420000
      const voidPenjualan = 45000
      const penjualanBersih = penjualanBruto - voidPenjualan // 3.375.000

      const refund = 150000
      // Invariant: Topup - Refund = Saldo Mengendap + Penjualan Bersih
      // Topup = Saldo Mengendap + Penjualan Bersih + Refund
      const topupTarget = saldoMengendap + penjualanBersih + refund
      const topupOnline = Math.round(topupTarget * 0.4)
      const topupTunai = topupTarget - topupOnline

      const topupBersih = topupOnline + topupTunai - refund
      const totalPenggunaan = saldoMengendap + penjualanBersih

      let selisih = topupBersih - totalPenggunaan
      if (simulasiSelisih) {
        selisih = 75000 // Simulasi selisih Rp 75.000 untuk pengujian banner merah
      }

      const totalKreditSemua = topupOnline + topupTunai + voidPenjualan
      const totalDebitSemua = penjualanBruto + refund

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Laporan rekonsiliasi berhasil dimuat',
          data: {
            dari: '2026-10-08T00:00:00+07:00',
            sampai: '2026-10-08T23:59:59+07:00',
            topupOnline,
            topupTunai,
            penjualan: penjualanBruto,
            voidPenjualan,
            penjualanBersih,
            koreksiMasuk: 15000,
            koreksiKeluar: 0,
            refund,
            transfer: 0,
            saldoMengendap,
            saldoSiswa: totalSaldoSiswa,
            totalKreditSemua,
            totalDebitSemua,
            selisih,
            seimbang: selisih === 0,
            totalTopupSemua: topupOnline + topupTunai,
            totalRefundSemua: refund,
            topupBersih,
            totalPenggunaan,
          },
        },
      }
    }

    // ─────────────────────────────────────────────────────────────
    // LAPORAN PENJUALAN & LABA KOTOR (PRD §9.5, BE #291)
    // ─────────────────────────────────────────────────────────────
    if (url.includes('/api/laporan/penjualan/item') && method === 'get') {
      const barisItem = menuList.map((m, idx) => {
        const qty = [42, 38, 25, 20, 18, 15, 12, 10, 8, 6][idx % 10] || 5
        const hpp = m.hpp || Math.round(m.harga_jual * 0.7)
        const total = qty * m.harga_jual
        const modal = qty * hpp
        const laba = total - modal
        const marginPersen =
          total > 0 ? Math.round((laba * 10000) / total) / 100 : 0

        return {
          kunciId: m.id,
          nama: m.nama,
          qty,
          total,
          hargaSatuan: m.harga_jual,
          modal,
          marginPersen,
        }
      })

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penjualan per item berhasil dimuat',
          data: barisItem,
        },
      }
    }

    if (url.includes('/api/laporan/penjualan/kategori') && method === 'get') {
      const barisKategori = kategoriList.map((k) => {
        const menusInKat = menuList.filter((m) => m.kategori_id === k.id)
        const qty = menusInKat.length * 30 || 20
        const total =
          menusInKat.reduce((acc, m) => acc + m.harga_jual * 30, 0) || 350000
        const modal = Math.round(total * 0.68)
        const laba = total - modal
        const marginPersen =
          total > 0 ? Math.round((laba * 10000) / total) / 100 : 0

        return {
          kunciId: k.id,
          nama: k.nama,
          qty,
          total,
          hargaSatuan: null,
          modal,
          marginPersen,
        }
      })

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penjualan per kategori berhasil dimuat',
          data: barisKategori,
        },
      }
    }

    if (url.includes('/api/laporan/penjualan/kasir') && method === 'get') {
      const barisKasir = titikKasirList.map((tk, idx) => {
        const base = idx === 0 ? 2100000 : 1275000
        return {
          titikKasirId: tk.id,
          namaTitikKasir: tk.nama,
          petugas: idx === 0 ? 'Petugas Kasir' : 'Nurul Hidayah',
          jumlahTransaksi: idx === 0 ? 115 : 70,
          penjualanBruto: base + (idx === 0 ? 30000 : 15000),
          nilaiVoid: idx === 0 ? 30000 : 15000,
          penjualanBersih: base,
        }
      })

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penjualan per kasir berhasil dimuat',
          data: barisKasir,
        },
      }
    }

    if (url.includes('/api/laporan/ekspor') && method === 'get') {
      const jenis = String(params?.jenis || 'PENJUALAN')
      const filename = `Laporan_${jenis}_${formatDateIso(new Date())}.xlsx`
      const blob = new Blob([`MOCK_XLSX_${jenis}`], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      return {
        status: 200,
        data: blob,
        headers: {
          'content-disposition': `attachment; filename="${filename}"`,
        },
      }
    }

    if (url.includes('/api/laporan/penjualan/titik') && method === 'get') {
      const barisTitik = titikKasirList.map((tk, idx) => {
        const nilai = idx === 0 ? 2100000 : 1275000
        const hpp = Math.round(nilai * 0.65)
        return {
          kunciId: tk.id,
          nama: tk.nama,
          jumlahTransaksi: idx === 0 ? 115 : 70,
          nilai,
          hpp,
          labaKotor: nilai - hpp,
        }
      })
      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penjualan per titik kasir berhasil dimuat',
          data: barisTitik,
        },
      }
    }

    if (url.includes('/api/laporan/penjualan/petugas') && method === 'get') {
      const barisPetugas = [
        {
          kunciId: 2,
          nama: 'Petugas Kasir 1',
          jumlahTransaksi: 115,
          nilai: 2100000,
          hpp: 1365000,
          labaKotor: 735000,
        },
        {
          kunciId: 7,
          nama: 'Nurul Hidayah',
          jumlahTransaksi: 70,
          nilai: 1275000,
          hpp: 828750,
          labaKotor: 446250,
        },
      ]
      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Penjualan per petugas berhasil dimuat',
          data: barisPetugas,
        },
      }
    }

    if (url.includes('/api/laporan/per-siswa') && method === 'get') {
      const urlObj = new URL(url, 'http://localhost')
      const siswaId = Number(
        urlObj.searchParams.get('siswaId') || params?.siswaId || 101
      )
      const siswaTarget = siswaList.find((s) => s.siswa_id === siswaId) || siswaList[0]
      const sid = siswaTarget?.siswa_id ?? siswaId
      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          data: {
            subjekTipe: 'SISWA',
            siswaId: sid,
            saldo: siswaTarget?.saldo ?? 0,
            periode: `${formatDateIso(new Date())} s/d ${formatDateIso(new Date())}`,
            ringkasan: {
              jumlahTransaksiSukses: 2,
              nilaiBelanjaSukses: 27000,
              jumlahTransaksiVoid: 0,
              nilaiVoid: 0,
              totalTopup: 50000,
              totalHpp: 18500,
            },
            transaksi: [
              {
                id: 9101,
                status: 'SUKSES',
                total: 15000,
                totalHpp: 10000,
                petugasId: 2,
                titikKasirId: 1,
                alasanVoid: null,
                waktu: new Date(Date.now() - 3600000).toISOString(),
              },
              {
                id: 9102,
                status: 'SUKSES',
                total: 12000,
                totalHpp: 8500,
                petugasId: 2,
                titikKasirId: 1,
                alasanVoid: null,
                waktu: new Date(Date.now() - 7200000).toISOString(),
              },
            ],
            mutasiSaldo: [],
          },
        },
      }
    }

    if (url.includes('/api/laporan/setoran-tu') && method === 'get') {
      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          data: setoranKasList.map((s) => ({
            petugasId: s.petugas_id,
            tanggal: s.tanggal,
            totalTopup: s.total_topup_siswa,
            jumlahDisetor: s.uang_fisik ?? 0,
            selisih: s.selisih ?? s.total_topup_siswa - (s.uang_fisik ?? 0),
            referensiId: s.id ?? null,
          })),
        },
      }
    }

    const kartuStokLaporanMatch = url.match(/\/api\/laporan\/kartu-stok\/(\d+)/)
    if (kartuStokLaporanMatch && method === 'get') {
      const menuId = Number(kartuStokLaporanMatch[1])
      const targetMenu = menuList.find((m) => m.id === menuId) || menuList[0]
      const mutasi = riwayatStokList
        .filter((r) => r.menuId === (targetMenu?.id ?? menuId))
        .map((r) => ({
          id: r.id,
          waktu: r.waktu,
          jenis: r.jenis,
          arah: r.arah,
          qty: r.qty,
          stokSetelah: r.stokSetelah,
          hppSnapshot: r.hppSnapshot ?? null,
          hargaBeliSatuan: r.hargaBeliSatuan ?? null,
          referensiId: r.referensiId ?? null,
          alasan: r.alasan ?? null,
          aktorNama: r.aktorNama ?? null,
        }))
      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          data: {
            menuId: targetMenu?.id ?? menuId,
            namaMenu: targetMenu?.nama || `Menu #${menuId}`,
            satuan: targetMenu?.satuan || 'porsi',
            stokSekarang: targetMenu?.stok ?? 0,
            mutasi,
          },
        },
      }
    }

    if (url.includes('/api/laporan/penjualan') && method === 'get') {
      const penjualanBruto = 3375000
      const jumlahRefund = 3
      const nilaiRefund = 45000
      const penjualanBersih = 3375000
      const totalModal = 2180000
      const laba = penjualanBersih - totalModal
      const marginPersen =
        Math.round((laba * 10000) / penjualanBersih) / 100

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Ringkasan penjualan berhasil dimuat',
          data: {
            dari: '2026-10-08T00:00:00+07:00',
            sampai: '2026-10-08T23:59:59+07:00',
            jumlahTransaksi: 185,
            penjualanBruto,
            jumlahRefund,
            nilaiRefund,
            penjualanBersih,
            totalModal,
            laba,
            marginPersen,
          },
        },
      }
    }

    // ─────────────────────────────────────────────────────────────
    // LAPORAN SALDO MENGENDAP & KEWAJIBAN SEKOLAH (PRD §9.5)
    // ─────────────────────────────────────────────────────────────
    if (url.includes('/api/laporan/saldo-mengendap/siswa') && method === 'get') {
      const parsedUrl = new URL(url, 'http://localhost')
      const searchParam = parsedUrl.searchParams.get('search')?.toLowerCase()
      let filtered = siswaList
      if (searchParam) {
        filtered = filtered.filter(
          (s) =>
            s.nama?.toLowerCase().includes(searchParam) ||
            s.nis?.toLowerCase().includes(searchParam) ||
            s.kelas?.toLowerCase().includes(searchParam) ||
            (s.parent_name && s.parent_name.toLowerCase().includes(searchParam))
        )
      }
      const listSiswa = filtered.map((s) => ({
        siswaId: s.siswa_id,
        nis: s.nis,
        nisn: (s as unknown as { nisn?: string }).nisn || s.nis,
        nama: s.nama,
        kelas: s.kelas,
        saldo: s.saldo,
        belanjaHariIni: s.belanja_hari_ini,
        limitHarian: s.limit_harian,
        isBlocked: s.is_blocked,
        parentName: s.parent_name || 'Orang Tua Murid',
        parentPhone: s.parent_phone || '-',
        terakhirTransaksi: s.updated_at || '2026-10-08T11:00:00Z',
      }))

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Daftar saldo siswa berhasil dimuat',
          data: listSiswa,
        },
      }
    }

    if (url.includes('/api/laporan/saldo-mengendap') && method === 'get') {
      const saldoSiswa = siswaList.reduce((acc, s) => acc + (s.saldo || 0), 0)

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Ringkasan saldo mengendap berhasil dimuat',
          data: {
            saldoSiswa,
            total: saldoSiswa,
            jumlahSiswa: siswaList.length,
          },
        },
      }
    }

    // ─────────────────────────────────────────────────────────────
    // LAPORAN RIWAYAT BELANJA PER SISWA (KOMPLAIN ORTU)
    // ─────────────────────────────────────────────────────────────
    const riwayatSiswaMatch = url.match(/\/api\/laporan\/siswa\/(\d+)\/riwayat/)
    if (riwayatSiswaMatch && method === 'get') {
      const sId = Number(riwayatSiswaMatch[1])
      const targetSiswa = siswaList.find((s) => s.siswa_id === sId)
      if (!targetSiswa) {
        return { status: 404, data: { message: `Siswa ${sId} tidak ditemukan` } }
      }
      const riwayatList = MOCK_RIWAYAT_SISWA[sId] || [
        {
          id: `TRX-20261008-${sId}`,
          waktu: '2026-10-08T10:15:00Z',
          jenis: 'BELANJA' as const,
          arah: 'DEBIT' as const,
          nominal: 15000,
          saldo_setelah: targetSiswa.saldo,
          titik_kasir: 'Kasir 1 - Kantin Utama',
          petugas: 'Petugas Kasir',
          referensi_id: `TRX-20261008-${sId}`,
          keterangan: 'Pembelian makan istirahat',
          items: [{ nama: 'Nasi Goreng Ayam', qty: 1, harga: 15000, subtotal: 15000 }],
        },
      ]

      const profil = {
        siswaId: targetSiswa.siswa_id,
        nis: targetSiswa.nis,
        nama: targetSiswa.nama,
        kelas: targetSiswa.kelas,
        fotoUrl: targetSiswa.foto_url,
        saldo: targetSiswa.saldo,
        belanjaHariIni: targetSiswa.belanja_hari_ini,
        limitHarian: targetSiswa.limit_harian,
        isBlocked: targetSiswa.is_blocked,
        parentName: targetSiswa.parent_name || 'Orang Tua Murid',
        parentPhone: targetSiswa.parent_phone || '-',
        catatanKontrol: targetSiswa.catatan_kontrol,
      }

      const formattedRiwayat = riwayatList.map((r) => ({
        id: r.id,
        waktu: r.waktu,
        jenis: r.jenis,
        arah: r.arah,
        nominal: r.nominal,
        saldoSetelah: r.saldo_setelah,
        titikKasir: r.titik_kasir,
        petugas: r.petugas,
        referensiId: r.referensi_id,
        keterangan: r.keterangan,
        items: r.items,
      }))

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Riwayat transaksi siswa berhasil dimuat',
          data: {
            profil,
            riwayat: formattedRiwayat,
          },
        },
      }
    }

    // ─────────────────────────────────────────────────────────────
    // LAPORAN RIWAYAT TRANSAKSI KESELURUHAN (SELURUH SISWA)
    // ─────────────────────────────────────────────────────────────
    if (url.includes('/api/laporan/transaksi-keseluruhan') && method === 'get') {
      const allTrx: Array<Record<string, unknown>> = []
      Object.entries(MOCK_RIWAYAT_SISWA).forEach(([sIdStr, list]) => {
        const sId = Number(sIdStr)
        const st = siswaList.find((s) => s.siswa_id === sId)
        list.forEach((r) => {
          allTrx.push({
            id: r.id,
            waktu: r.waktu,
            jenis: r.jenis,
            arah: r.arah,
            nominal: r.nominal,
            saldoSetelah: r.saldo_setelah,
            titikKasir: r.titik_kasir,
            petugas: r.petugas,
            referensiId: r.referensi_id,
            keterangan: r.keterangan,
            items: r.items,
            siswaId: sId,
            siswaNama: st?.nama || `Siswa #${sId}`,
            siswaNis: st?.nis || `${sId}`,
            siswaKelas: st?.kelas || '7A',
          })
        })
      })

      allTrx.sort(
        (a, b) =>
          new Date(String(b.waktu)).getTime() - new Date(String(a.waktu)).getTime()
      )

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Riwayat transaksi keseluruhan berhasil dimuat',
          data: allTrx,
        },
      }
    }

    // ─────────────────────────────────────────────────────────────
    // LAPORAN KERUGIAN STOK (PRD §9.5)
    // ─────────────────────────────────────────────────────────────
    if (url.includes('/api/laporan/kerugian-stok/ringkasan') && method === 'get') {
      const totalKerugian = kerugianStokList.reduce((acc, k) => acc + k.total_nilai, 0)
      const totalQtyHilang = kerugianStokList.reduce((acc, k) => acc + k.qty, 0)

      const opnameItems = kerugianStokList.filter((k) => k.jenis === 'OPNAME_KELUAR')
      const rusakItems = kerugianStokList.filter((k) => k.jenis === 'BARANG_RUSAK')

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Ringkasan kerugian stok berhasil dimuat',
          data: {
            totalKerugian,
            totalQtyHilang,
            jumlahKejadian: kerugianStokList.length,
            kerugianOpname: opnameItems.reduce((acc, k) => acc + k.total_nilai, 0),
            qtyOpname: opnameItems.reduce((acc, k) => acc + k.qty, 0),
            kerugianBarangRusak: rusakItems.reduce((acc, k) => acc + k.total_nilai, 0),
            qtyBarangRusak: rusakItems.reduce((acc, k) => acc + k.qty, 0),
          },
        },
      }
    }

    if (url.includes('/api/laporan/kerugian-stok') && method === 'get') {
      const reqParams = (params || {}) as Record<string, unknown>
      const halaman = Number(reqParams.halaman ?? 0)
      const ukuran = Number(reqParams.ukuran ?? 200)

      if (!Number.isInteger(halaman) || halaman < 0 || !Number.isInteger(ukuran) || ukuran < 1 || ukuran > 200) {
        return {
          status: 400,
          data: {
            code: 400,
            responseCode: 400,
            status: 'ERROR',
            message: 'Parameter halaman/ukuran di luar rentang (halaman >= 0, ukuran 1..200)',
            data: [],
          },
        }
      }

      const listKerugian = kerugianStokList.map((k) => ({
        id: k.id,
        waktu: k.waktu,
        menuId: k.menu_id,
        namaMenu: k.nama_menu,
        kategoriNama: k.kategori_nama,
        jenis: k.jenis,
        qty: k.qty,
        hppSnapshot: k.hpp_snapshot,
        totalNilai: k.total_nilai,
        alasan: k.alasan,
        beritaAcaraId: k.berita_acara_id,
        petugas: k.petugas,
      }))

      const start = halaman * ukuran
      const pagedKerugian = listKerugian.slice(start, start + ukuran)
      const totalPages = Math.ceil(listKerugian.length / ukuran)

      return {
        status: 200,
        data: {
          code: 200,
          responseCode: 200,
          status: 'SUCCESS',
          message: 'Daftar kerugian stok berhasil dimuat',
          total: listKerugian.length,
          showing: pagedKerugian.length,
          totalPages,
          currentPage: halaman,
          data: pagedKerugian,
        },
      }
    }


  return null
}

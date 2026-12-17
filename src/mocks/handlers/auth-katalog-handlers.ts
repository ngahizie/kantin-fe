import type { MenuItemMock } from '../mock-data'
import type { MockRouteHandler } from '../mock-types'
import { revokedTokens } from '../mock-state'

export const handleAuthKatalogRoutes: MockRouteHandler = (ctx, state) => {
  const { url, method, payload, headers } = ctx
  const { menuList, kategoriList } = state

    // --- 1. Auth Login Staf ---
    if (url.includes('/api/v1/auth/login') && method === 'post') {
      const email = String(
        payload.email || payload.username || ''
      ).toLowerCase()
      const password = String(payload.password || '')

      if (password === 'salah' || password === 'wrong') {
        return {
          status: 401,
          data: {
            code: 401,
            status: 'UNAUTHORIZED',
            message: 'Email atau kata sandi tidak valid',
          },
        }
      }

      let detectedRole = 'admin'
      let roleList = [
        'ROLE_ADMIN',
        'ROLE_PENGELOLA_KANTIN',
        'ROLE_PETUGAS_KANTIN',
        'ROLE_TU_SEKOLAH',
        'ROLE_BENDAHARA',
      ]
      let namaStaf = 'Admin Kantin'

      if (email.includes('kasir')) {
        detectedRole = 'kasir'
        roleList = ['ROLE_PETUGAS_KANTIN']
        namaStaf = 'Petugas Kasir'
      } else if (email.includes('pengelola')) {
        detectedRole = 'pengelola'
        roleList = ['ROLE_PENGELOLA_KANTIN']
        namaStaf = 'Deryl Fabiensyah'
      } else if (email.includes('tu')) {
        detectedRole = 'tu'
        roleList = ['ROLE_TU_SEKOLAH']
        namaStaf = 'Andika Pratama'
      } else if (email.includes('bendahara')) {
        detectedRole = 'bendahara'
        roleList = ['ROLE_BENDAHARA']
        namaStaf = 'Siti Rahma'
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Login berhasil (Mock)',
          data: {
            token: `mock-jwt-token-skoolia-${detectedRole}-2026`,
            user: {
              id: 1,
              nama: namaStaf,
              email: email || 'wibisanabama@gmail.com',
              currentRole: detectedRole,
              roles: roleList,
              sekolah: {
                id: Number(payload.sekolah_id) || 10,
                nama: 'PAUD SKOOLIA',
              },
            },
          },
        },
      }
    }

    // --- 1.1 Auth Cabut Token (Revoke Session) ---
    if ((url.includes('/api/auth/cabut') || url.includes('/auth/cabut')) && method === 'post') {
      const authHeader = String(headers?.Authorization || headers?.authorization || '')
      const token = authHeader.replace(/^Bearer\s+/i, '').trim()
      if (token) {
        revokedTokens.add(token)
      }
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Token dicabut',
        },
      }
    }

    // --- 1.2 Auth Me (Verify Session) ---
    if ((url.includes('/api/auth/me') || url.includes('/auth/me')) && method === 'get') {
      const authHeader = String(headers?.Authorization || headers?.authorization || '')
      const token = authHeader.replace(/^Bearer\s+/i, '').trim()
      if (!token || revokedTokens.has(token)) {
        return {
          status: 401,
          data: {
            code: 401,
            status: 'UNAUTHORIZED',
            message: 'Token telah dicabut atau sesi tidak valid',
          },
        }
      }
      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Operasi berhasil',
          data: {
            userId: '1',
            nama: 'Admin Kantin',
            sekolahId: 10,
            peran: 'ADMIN_SEKOLAH',
            sumber: 'SKOOLIA',
            siswaId: null,
            punyaSekolah: true,
          },
        },
      }
    }

    // --- 2. Katalog Menu (CRUD) ---
    if (url.includes('/katalog/menu')) {
      const idMatch = url.match(/\/katalog\/menu\/(\d+)/)
      const targetId = idMatch ? Number(idMatch[1]) : null

      if (method === 'get') {
        if (targetId) {
          const item = menuList.find((m) => m.id === targetId)
          if (!item)
            return { status: 404, data: { message: 'Menu tidak ditemukan' } }
          const kat = kategoriList.find((k) => k.id === item.kategori_id)
          return {
            status: 200,
            data: {
              code: 200,
              status: 'SUCCESS',
              data: {
                id: item.id,
                kategoriId: item.kategori_id,
                kategori_id: item.kategori_id,
                kategoriNama: kat?.nama || item.kategori_nama || 'Menu',
                kategori_nama: kat?.nama || item.kategori_nama || 'Menu',
                nama: item.nama,
                kodeBarcode: item.kode_barcode ?? null,
                kode_barcode: item.kode_barcode ?? null,
                hargaJual: item.harga_jual,
                harga_jual: item.harga_jual,
                satuan: item.satuan ? item.satuan.toUpperCase() : 'PCS',
                fotoUrl: item.foto_url || null,
                foto_url: item.foto_url || null,
                stokMinimum: item.stok_minimum,
                stok_minimum: item.stok_minimum,
                stokBerjalan: item.stok,
                stok: item.stok,
                aktif: item.is_active,
                is_active: item.is_active,
              },
            },
          }
        }

        // List menu
        const mappedList = menuList.map((m) => {
          const kat = kategoriList.find((k) => k.id === m.kategori_id)
          return {
            id: m.id,
            kategoriId: m.kategori_id,
            kategori_id: m.kategori_id,
            kategoriNama: kat?.nama || m.kategori_nama || 'Menu',
            kategori_nama: kat?.nama || m.kategori_nama || 'Menu',
            nama: m.nama,
            kodeBarcode: m.kode_barcode ?? null,
            kode_barcode: m.kode_barcode ?? null,
            hargaJual: m.harga_jual,
            harga_jual: m.harga_jual,
            satuan: m.satuan ? m.satuan.toUpperCase() : 'PCS',
            fotoUrl: m.foto_url || null,
            foto_url: m.foto_url || null,
            stokMinimum: m.stok_minimum,
            stok_minimum: m.stok_minimum,
            stokBerjalan: m.stok,
            stok: m.stok,
            aktif: m.is_active,
            is_active: m.is_active,
          }
        })
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            data: mappedList,
          },
        }
      }

      if (method === 'post') {
        const rawBarcode =
          payload.kodeBarcode !== undefined
            ? String(payload.kodeBarcode ?? '').trim()
            : ''
        const normalizedBarcode = rawBarcode || null
        if (
          normalizedBarcode &&
          menuList.some((m) => m.kode_barcode === normalizedBarcode)
        ) {
          return {
            status: 409,
            data: {
              code: 409,
              message: `Kode barcode '${normalizedBarcode}' sudah digunakan oleh menu lain`,
            },
          }
        }
        const nextId =
          menuList.length > 0 ? Math.max(...menuList.map((m) => m.id)) + 1 : 1
        const kat = kategoriList.find(
          (k) => k.id === Number(payload.kategoriId)
        )
        const newItem: MenuItemMock = {
          id: nextId,
          nama: String(payload.nama || ''),
          kode_barcode: normalizedBarcode,
          kategori_id: Number(payload.kategoriId) || 1,
          kategori_nama: kat ? kat.nama : 'Umum',
          harga_jual: Number(payload.hargaJual) || 0,
          satuan: String(payload.satuan || 'PCS'),
          stok: 0,
          stok_minimum: Number(payload.stokMinimum) || 0,
          foto_url: payload.fotoUrl ? String(payload.fotoUrl) : undefined,
          is_active: payload.aktif !== false,
          hpp: Math.round((Number(payload.hargaJual) || 0) * 0.7),
        }
        menuList.unshift(newItem)
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Menu berhasil dibuat',
            data: {
              id: newItem.id,
              kategoriId: newItem.kategori_id,
              nama: newItem.nama,
              kodeBarcode: newItem.kode_barcode ?? null,
              hargaJual: newItem.harga_jual,
              satuan: newItem.satuan,
              fotoUrl: newItem.foto_url || null,
              stokMinimum: newItem.stok_minimum,
              stokBerjalan: newItem.stok,
              aktif: newItem.is_active,
            },
          },
        }
      }

      if (method === 'put' && targetId) {
        const idx = menuList.findIndex((m) => m.id === targetId)
        if (idx === -1)
          return { status: 404, data: { message: 'Menu tidak ditemukan' } }
        let nextBarcode = menuList[idx].kode_barcode ?? null
        if (payload.kodeBarcode !== undefined && payload.kodeBarcode !== null) {
          const trimmed = String(payload.kodeBarcode).trim()
          nextBarcode = trimmed || null
          if (
            nextBarcode &&
            menuList.some(
              (m) => m.id !== targetId && m.kode_barcode === nextBarcode
            )
          ) {
            return {
              status: 409,
              data: {
                code: 409,
                message: `Kode barcode '${nextBarcode}' sudah digunakan oleh menu lain`,
              },
            }
          }
        }
        const kat = kategoriList.find(
          (k) => k.id === Number(payload.kategoriId)
        )
        menuList[idx] = {
          ...menuList[idx],
          nama: String(payload.nama || menuList[idx].nama),
          kode_barcode: nextBarcode,
          kategori_id: Number(payload.kategoriId) || menuList[idx].kategori_id,
          kategori_nama: kat ? kat.nama : menuList[idx].kategori_nama,
          harga_jual:
            payload.hargaJual !== undefined
              ? Number(payload.hargaJual)
              : menuList[idx].harga_jual,
          satuan: String(payload.satuan || menuList[idx].satuan),
          stok_minimum:
            payload.stokMinimum !== undefined
              ? Number(payload.stokMinimum)
              : menuList[idx].stok_minimum,
          foto_url:
            payload.fotoUrl !== undefined
              ? String(payload.fotoUrl || '')
              : menuList[idx].foto_url,
          is_active:
            payload.aktif !== undefined
              ? Boolean(payload.aktif)
              : menuList[idx].is_active,
        }
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Menu berhasil diperbarui',
            data: {
              id: menuList[idx].id,
              kategoriId: menuList[idx].kategori_id,
              nama: menuList[idx].nama,
              kodeBarcode: menuList[idx].kode_barcode ?? null,
              hargaJual: menuList[idx].harga_jual,
              satuan: menuList[idx].satuan,
              fotoUrl: menuList[idx].foto_url || null,
              stokMinimum: menuList[idx].stok_minimum,
              stokBerjalan: menuList[idx].stok,
              aktif: menuList[idx].is_active,
            },
          },
        }
      }

      if (method === 'delete' && targetId) {
        const idx = menuList.findIndex((m) => m.id === targetId)
        if (idx === -1)
          return { status: 404, data: { message: 'Menu tidak ditemukan' } }
        const [removed] = menuList.splice(idx, 1)
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Menu dihapus',
            data: {
              id: removed.id,
              kategoriId: removed.kategori_id,
              nama: removed.nama,
              hargaJual: removed.harga_jual,
              satuan: removed.satuan,
              fotoUrl: removed.foto_url || null,
              stokMinimum: removed.stok_minimum,
              stokBerjalan: removed.stok,
              aktif: false,
            },
          },
        }
      }
    }

    // --- 3. Kategori Menu (CRUD) ---
    if (url.includes('/katalog/kategori')) {
      const idMatch = url.match(/\/katalog\/kategori\/(\d+)/)
      const targetId = idMatch ? Number(idMatch[1]) : null

      if (method === 'get') {
        const mappedKategori = kategoriList.map((k) => ({
          id: k.id,
          nama: k.nama,
          urutan: k.id,
          isActive: k.is_active,
          aktif: k.is_active,
          jumlahItem: menuList.filter(
            (m) => m.kategori_id === k.id && m.is_active
          ).length,
        }))
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            data: mappedKategori,
          },
        }
      }

      if (method === 'post') {
        const nextId =
          kategoriList.length > 0
            ? Math.max(...kategoriList.map((k) => k.id)) + 1
            : 1
        const newKat = {
          id: nextId,
          nama: String(payload.nama || ''),
          is_active: true,
          jumlah_item: 0,
        }
        kategoriList.push(newKat)
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Kategori berhasil dibuat',
            data: {
              id: newKat.id,
              nama: newKat.nama,
              urutan: Number(payload.urutan) || newKat.id,
              isActive: true,
              aktif: true,
              jumlahItem: 0,
            },
          },
        }
      }

      if (method === 'put' && targetId) {
        const idx = kategoriList.findIndex((k) => k.id === targetId)
        if (idx === -1)
          return { status: 404, data: { message: 'Kategori tidak ditemukan' } }
        kategoriList[idx] = {
          ...kategoriList[idx],
          nama: String(payload.nama || kategoriList[idx].nama),
          is_active:
            payload.aktif !== undefined
              ? Boolean(payload.aktif)
              : kategoriList[idx].is_active,
        }
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Kategori berhasil diperbarui',
            data: {
              id: kategoriList[idx].id,
              nama: kategoriList[idx].nama,
              urutan: Number(payload.urutan) || kategoriList[idx].id,
              isActive: kategoriList[idx].is_active,
              aktif: kategoriList[idx].is_active,
              jumlahItem: menuList.filter(
                (m) => m.kategori_id === targetId && m.is_active
              ).length,
            },
          },
        }
      }

      if (method === 'delete' && targetId) {
        const idx = kategoriList.findIndex((k) => k.id === targetId)
        if (idx === -1) {
          return { status: 404, data: { message: 'Kategori tidak ditemukan' } }
        }
        // Kategori tidak boleh dihapus selama masih ada menu terkait (aktif maupun nonaktif)
        const relatedUsage = menuList.some((m) => m.kategori_id === targetId)
        if (relatedUsage) {
          return {
            status: 400,
            data: {
              code: 400,
              status: 'BAD_REQUEST',
              message:
                'Kategori tidak dapat dihapus karena masih memiliki menu terkait. Pindahkan atau hapus menu terkait terlebih dahulu.',
            },
          }
        }
        kategoriList.splice(idx, 1)
        return {
          status: 200,
          data: {
            code: 200,
            status: 'SUCCESS',
            message: 'Kategori berhasil dihapus',
          },
        }
      }
    }

    // --- Storage Upload File ---
    if (url.includes('/api/storage/upload') && method === 'post') {
      let previewUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400'
      let fileName = 'foto-produk.jpg'
      let fileSize = 154200

      if (payload instanceof FormData) {
        const file = payload.get('file')
        if (file && typeof file !== 'string') {
          fileName = file.name
          fileSize = file.size
          try {
            previewUrl = URL.createObjectURL(file)
          } catch {
            // Abaikan jika tidak di environment browser DOM
          }
        }
      }

      return {
        status: 200,
        data: {
          code: 200,
          status: 'SUCCESS',
          message: 'Berkas berhasil diunggah',
          data: {
            path: `sekolah-10/menu/${fileName}`,
            url: previewUrl,
            namaAsli: fileName,
            ukuran: fileSize,
          },
        },
      }
    }


  return null
}

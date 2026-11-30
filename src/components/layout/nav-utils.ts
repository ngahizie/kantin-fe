import { type NavGroup, type NavItem, type NavCollapsible, type NavLink } from './types'
import { type UserRole } from '@/stores/use-role-store'

/** Pemetaan URL laporan sidebar ke kode JenisLaporan BE (`kantin-be#466`). */
export const REPORT_URL_TO_JENIS_LAPORAN: Record<string, readonly string[]> = {
  '/laporan/cek-selisih': ['REKONSILIASI'],
  '/laporan/rekonsiliasi': ['REKONSILIASI'],
  '/laporan/penjualan': [
    'PENJUALAN',
    'PENJUALAN_ITEM',
    'PENJUALAN_KATEGORI',
    'PENJUALAN_TITIK',
    'PENJUALAN_PETUGAS',
    'PENJUALAN_KASIR',
  ],
  '/laporan/keuntungan': ['PENJUALAN', 'PENJUALAN_ITEM'],
  '/laporan/saldo-siswa': ['SALDO_MENGENDAP'],
  '/laporan/riwayat-keseluruhan': ['RIWAYAT_TRANSAKSI'],
  '/laporan/pembatalan': ['PEMBATALAN'],
  '/laporan/kerugian-stok': ['KERUGIAN_STOK'],
  '/laporan/riwayat-siswa': ['PER_SISWA'],
}

function isItemAllowedByReports(
  url: unknown,
  allowedReports?: readonly string[] | null
): boolean {
  if (!Array.isArray(allowedReports)) return true
  if (typeof url !== 'string') return true
  const required = REPORT_URL_TO_JENIS_LAPORAN[url]
  if (!required || required.length === 0) return true
  return required.some((kode) => allowedReports.includes(kode))
}

/**
 * Memfilter grup navigasi dan sub-item navbar berdasarkan peran (role) aktif pengguna
 * dan (bila tersedia) daftar `laporanDiizinkan` dari `GET /api/auth/me`.
 * Fail-closed: bila `role` bernilai null/kosong, kembalikan array kosong.
 */
export function filterNavGroupsByRole(
  navGroups: NavGroup[],
  role: UserRole | null | undefined,
  allowedReports?: readonly string[] | null
): NavGroup[] {
  if (!role) return []

  return navGroups
    .filter((group) => {
      if (!group.roles || group.roles.length === 0) return true
      return group.roles.includes(role)
    })
    .map((group) => {
      const filteredItems: NavItem[] = group.items
        .filter((item) => {
          if (item.roles && item.roles.length > 0 && !item.roles.includes(role)) {
            return false
          }
          if (!('items' in item)) {
            return isItemAllowedByReports(item.url, allowedReports)
          }
          return true
        })
        .map((item) => {
          if ('items' in item && Array.isArray(item.items)) {
            const filteredSubItems = item.items.filter((subItem) => {
              if (
                subItem.roles &&
                subItem.roles.length > 0 &&
                !subItem.roles.includes(role)
              ) {
                return false
              }
              return isItemAllowedByReports(subItem.url, allowedReports)
            })
            return {
              ...item,
              items: filteredSubItems,
            } as NavCollapsible
          }
          return item as NavLink
        })
        .filter((item) => {
          if ('items' in item && Array.isArray(item.items)) {
            return item.items.length > 0
          }
          return true
        })

      return {
        ...group,
        items: filteredItems,
      }
    })
    .filter((group) => group.items.length > 0)
}

import {
  getRateLimitMessage,
  getHttpStatus,
  isRateLimitError,
  isTimeoutError,
  SERVICE_UNAVAILABLE_MESSAGE,
  TIMEOUT_ERROR_MESSAGE,
} from '@/lib/validation-error'
import { sanitizeKasirErrorMessage } from './kasir-error'
import type { TapTransaksiData } from './api/kasir-api'
import type { TransactionErrorInfo } from './components/transaction-error-modal'
import type {
  MetodeBayarKasir,
  ReceiptData,
  ReceiptLineItem,
  SesiKasirData,
} from './types'

export type PendingRetryTransaction =
  | {
      type: 'SALDO'
      uid: string
      alasanStokMinus?: string
      idempotencyKey: string
    }
  | {
      type: 'TUNAI'
      uangDiterima: number
      alasanStokMinus?: string
      idempotencyKey: string
    }

export function extractKasirTransactionError(
  err: unknown,
  defaultFallback: string,
  uid?: string
): TransactionErrorInfo {
  const axiosErr = err as {
    response?: {
      status?: number
      data?: { message?: string; kekurangan?: number }
    }
  }
  const status = getHttpStatus(err)
  const isTimeout = isTimeoutError(err)
  const isRateLimited = isRateLimitError(err)
  const isTransient = status === 503 || isTimeout || isRateLimited
  const rawMsg = isTimeout
    ? TIMEOUT_ERROR_MESSAGE
    : isRateLimited
      ? getRateLimitMessage(err)
      : status === 503
        ? axiosErr.response?.data?.message || SERVICE_UNAVAILABLE_MESSAGE
        : axiosErr.response?.data?.message ||
          (err instanceof Error ? err.message : '') ||
          defaultFallback
  const message = sanitizeKasirErrorMessage(
    rawMsg,
    isTransient ? SERVICE_UNAVAILABLE_MESSAGE : defaultFallback
  )
  return {
    message,
    kekurangan: axiosErr.response?.data?.kekurangan,
    status,
    isTransient,
    ...(uid ? { uid } : {}),
  }
}

export function buildKasirReceiptData(params: {
  result: TapTransaksiData
  snapshotItems: ReceiptLineItem[]
  fallbackMetode?: MetodeBayarKasir
  namaKantin?: string
  activeTitikNama?: string | null
  sesi?: SesiKasirData | null
}): ReceiptData {
  const {
    result,
    snapshotItems,
    fallbackMetode = 'SALDO',
    namaKantin,
    activeTitikNama,
    sesi,
  } = params
  const buyer = result.pembeli
  const rawResult = result as TapTransaksiData & {
    nama?: string
    kelas?: string | null
    nis?: string | null
    fotoUrl?: string | null
    saldoSisa?: number | null
    nomorReferensi?: string | null
  }
  const metode = result.metodeBayar ?? fallbackMetode

  return {
    transaksiId: Number(result.transaksiId || result.transaksi_id || 0),
    nomorStruk: result.nomorStruk || rawResult.nomorReferensi || null,
    waktu: result.waktu || new Date().toISOString(),
    namaKantin: namaKantin || 'Kantin Sehat SKOOLIA',
    titikKasir:
      result.titikKasir ||
      activeTitikNama ||
      sesi?.titikKasirNama ||
      null,
    pembeliNama: buyer?.nama || rawResult.nama || 'Pembeli',
    pembeliKelas: buyer?.kelas ?? rawResult.kelas ?? null,
    pembeliNis: buyer?.nis ?? rawResult.nis ?? null,
    pembeliFotoUrl:
      buyer?.fotoUrl || buyer?.foto_url || rawResult.fotoUrl || null,
    metodeBayar: metode,
    uangDiterima: result.uangDiterima ?? null,
    kembalian: result.kembalian ?? null,
    items: snapshotItems,
    namaItemFallback: result.namaItem,
    total: Number(result.total ?? 0),
    saldoSisa:
      metode === 'TUNAI'
        ? null
        : Number(
            buyer?.sisa_saldo ??
              buyer?.saldoSisa ??
              rawResult.saldoSisa ??
              0
          ),
  }
}

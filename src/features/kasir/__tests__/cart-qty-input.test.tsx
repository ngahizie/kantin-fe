import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import type { MenuItem } from '@/features/katalog/types'
import { useCartStore } from '@/stores/use-cart-store'
import { parseCartQtyInput } from '../cash-payment'
import { CartSidebar } from '../components/cart-sidebar'

const rotiBakar: MenuItem = {
  id: 101,
  kategoriId: 1,
  nama: 'Roti Bakar',
  hargaJual: 8000,
  satuan: 'porsi',
  fotoUrl: null,
  stokMinimum: 2,
  stokBerjalan: 50,
  aktif: true,
}

describe('CartQtyInput & parseCartQtyInput (Issue #317)', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('menolak nilai 0, kosong, non-digit, negatif, dan desimal tanpa menggabungkan digit', () => {
    expect(parseCartQtyInput('0')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('   ')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('abc')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('-2')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('1.5')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('1,5')).toMatchObject({ valid: false })
    expect(parseCartQtyInput('05')).toMatchObject({ valid: false })

    expect(parseCartQtyInput('1')).toEqual({ valid: true, qty: 1 })
    expect(parseCartQtyInput('40')).toEqual({ valid: true, qty: 40 })
    expect(parseCartQtyInput('150')).toMatchObject({
      valid: true,
      qty: 99,
      clampedToMax: true,
    })
  })

  it('menjaga tampilan kolom Jumlah dan total tagihan keranjang tetap sinkron untuk semua input tidak valid', async () => {
    useCartStore.getState().addItem(rotiBakar, 1)

    const { getByLabelText, getByText, unmount } = await render(
      <CartSidebar
        onCheckout={vi.fn()}
        onCashCheckout={vi.fn()}
        onManualRfidOpen={vi.fn()}
      />
    )

    const qtyInput = getByLabelText('Jumlah Roti Bakar')
    await expect.element(qtyInput).toHaveAttribute('maxlength', '2')
    await expect.element(qtyInput).toHaveValue('1')

    // Kasus dari Issue #317: 0, kosong, abc, -2, 1.5 -> tampilan dan keranjang tidak boleh divergen
    for (const invalidVal of ['0', '', 'abc', '-2', '1.5']) {
      await qtyInput.fill(invalidVal)
      await expect.element(qtyInput).toHaveValue('1')
      await expect.element(qtyInput).toHaveAttribute('aria-invalid', 'true')
      await expect
        .element(getByText(/Jumlah harus angka bulat 1–99\./))
        .toBeInTheDocument()
      expect(useCartStore.getState().getItemQty(101)).toBe(1)
      expect(useCartStore.getState().totalHarga()).toBe(8000)
    }

    // Input valid 5 menyinkronkan tampilan, store, subtotal, dan menghapus state error
    await qtyInput.fill('5')
    await expect.element(qtyInput).toHaveValue('5')
    await expect.element(qtyInput).toHaveAttribute('aria-invalid', 'false')
    expect(useCartStore.getState().getItemQty(101)).toBe(5)
    expect(useCartStore.getState().totalHarga()).toBe(40000)

    // Blur membersihkan pesan kesalahan tanpa mengubah nilai valid
    await qtyInput.fill('0')
    await expect.element(qtyInput).toHaveValue('5')
    await expect.element(qtyInput).toHaveAttribute('aria-invalid', 'true')
    await userEvent.tab()
    await expect.element(qtyInput).toHaveValue('5')
    await expect.element(qtyInput).toHaveAttribute('aria-invalid', 'false')

    await unmount()
  })
})

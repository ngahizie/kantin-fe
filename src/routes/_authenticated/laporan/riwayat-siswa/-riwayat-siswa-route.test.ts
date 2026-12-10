import { describe, expect, it } from 'vitest'
import { Route } from './index'

describe('Route /laporan/riwayat-siswa validateSearch', () => {
  const validate = (search: Record<string, unknown>) =>
    (
      Route.options.validateSearch as (
        s: Record<string, unknown>
      ) => { siswaId?: number }
    )(search)

  it('meneruskan siswaId bilangan bulat positif, termasuk dari string URL', () => {
    expect(validate({ siswaId: 101 })).toEqual({ siswaId: 101 })
    expect(validate({ siswaId: '101' })).toEqual({ siswaId: 101 })
  })

  it('membuang siswaId yang tidak valid agar URL dinormalisasi router', () => {
    expect(validate({})).toEqual({})
    expect(validate({ siswaId: 'abc' })).toEqual({})
    expect(validate({ siswaId: 0 })).toEqual({})
    expect(validate({ siswaId: -5 })).toEqual({})
    expect(validate({ siswaId: 1.5 })).toEqual({})
    expect(validate({ siswaId: '' })).toEqual({})
  })
})

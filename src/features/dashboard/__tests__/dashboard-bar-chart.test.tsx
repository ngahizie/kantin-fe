import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import {
  DashboardBarChart,
  DashboardChartTooltip,
} from '../components/dashboard-bar-chart'
import {
  CATEGORY_COLORS,
  DASHBOARD_SINGLE_BAR_COLOR,
} from '../dashboard-utils'

const capturedProps = vi.hoisted(() => ({
  barChartProps: null as Record<string, unknown> | null,
  yAxisProps: null as Record<string, unknown> | null,
  bars: [] as Array<Record<string, unknown>>,
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children?: ReactNode }) => (
    <div data-testid='responsive-container'>{children}</div>
  ),
  BarChart: ({
    children,
    ...rest
  }: { children?: ReactNode } & Record<string, unknown>) => {
    capturedProps.barChartProps = rest
    capturedProps.bars = []
    return <div data-testid='bar-chart'>{children}</div>
  },
  Bar: (props: Record<string, unknown>) => {
    capturedProps.bars.push(props)
    return null
  },
  XAxis: () => null,
  YAxis: (props: Record<string, unknown>) => {
    capturedProps.yAxisProps = props
    return null
  },
  CartesianGrid: () => null,
  Tooltip: () => null,
}))

describe('DashboardBarChart & DashboardChartTooltip (Issue #275)', () => {
  it('menerapkan konfigurasi seragam maxBarSize=56, barCategoryGap=16%, radius=[6,6,0,0], dan palet CATEGORY_COLORS', async () => {
    await render(
      <DashboardBarChart
        data={[{ hari: 'Sen', nilai: 50000 }]}
        series={[
          {
            dataKey: 'nilai',
            name: 'Penjualan',
            color: DASHBOARD_SINGLE_BAR_COLOR,
          },
        ]}
        renderTooltip={({ label }) => (
          <DashboardChartTooltip
            label={label}
            rows={[
              {
                label: 'Penjualan',
                color: DASHBOARD_SINGLE_BAR_COLOR,
                value: 'Rp 50.000',
              },
            ]}
            totalLabel='Total'
            totalValue='Rp 50.000'
          />
        )}
      />
    )

    expect(capturedProps.barChartProps?.maxBarSize).toBe(56)
    expect(capturedProps.barChartProps?.barCategoryGap).toBe('16%')
    expect(capturedProps.yAxisProps?.width).toBe(72)
    expect(capturedProps.yAxisProps?.allowDecimals).toBe(false)
    expect(capturedProps.bars).toHaveLength(1)
    expect(capturedProps.bars[0].fill).toBe(CATEGORY_COLORS[0])
    expect(capturedProps.bars[0].radius).toEqual([6, 6, 0, 0])

    const tickFormatter = capturedProps.yAxisProps?.tickFormatter as (
      v: number
    ) => string
    expect(tickFormatter(0)).toBe('Rp 0')
    expect(tickFormatter(4)).toBe('Rp 4')
    expect(tickFormatter(500)).toBe('Rp 500')
    expect(tickFormatter(50_000)).toBe('Rp 50 rb')
    expect(tickFormatter(1_500_000)).toBe('Rp 1,5 jt')
  })

  it('DashboardChartTooltip merender header hari, daftar seri dengan warna, dan baris total', async () => {
    const screen = await render(
      <DashboardChartTooltip
        label='Hari Ini'
        rows={[
          {
            label: 'Penjualan Kantin',
            color: CATEGORY_COLORS[0],
            value: 'Rp 120.000',
          },
          {
            label: 'Top-Up Siswa',
            color: CATEGORY_COLORS[1],
            value: 'Rp 80.000',
          },
        ]}
        totalLabel='Total Aktivitas'
        totalValue='Rp 200.000'
      />
    )

    await expect.element(screen.getByText('Hari Ini')).toBeInTheDocument()
    await expect.element(screen.getByText('Penjualan Kantin')).toBeInTheDocument()
    await expect.element(screen.getByText('Rp 120.000')).toBeInTheDocument()
    await expect.element(screen.getByText('Top-Up Siswa')).toBeInTheDocument()
    await expect.element(screen.getByText('Rp 80.000')).toBeInTheDocument()
    await expect.element(screen.getByText('Total Aktivitas')).toBeInTheDocument()
    await expect.element(screen.getByText('Rp 200.000')).toBeInTheDocument()
  })
})

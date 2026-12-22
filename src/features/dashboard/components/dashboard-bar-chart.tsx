import React from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  CartesianGrid,
} from 'recharts'
import { formatNumber } from '@/lib/formatters'
import { cn } from '@/lib/utils'

interface DashboardChartTooltipRow {
  label: string
  color?: string
  value: string
  valueClassName?: string
}

interface DashboardChartTooltipProps {
  label?: string | number
  rows: DashboardChartTooltipRow[]
  totalLabel?: string
  totalValue?: string
}

export const DashboardChartTooltip: React.FC<DashboardChartTooltipProps> = ({
  label,
  rows,
  totalLabel,
  totalValue,
}) => {
  return (
    <div className='min-w-[200px] rounded-xl border border-border bg-popover/95 p-3 text-xs shadow-lg backdrop-blur-sm'>
      {label !== undefined && label !== null && (
        <p className='mb-2 font-semibold text-foreground'>{label}</p>
      )}
      {rows.map((row) => (
        <div key={row.label} className='flex items-center justify-between gap-6 py-1'>
          <span className='flex items-center gap-2 capitalize text-muted-foreground'>
            {row.color && (
              <span
                className='size-2 shrink-0 rounded-full'
                style={{ backgroundColor: row.color }}
              />
            )}
            {row.label}
          </span>
          <span className={cn('font-semibold text-foreground tabular-nums', row.valueClassName)}>
            {row.value}
          </span>
        </div>
      ))}
      {totalLabel && totalValue !== undefined && (
        <div className='mt-2 flex items-center justify-between gap-6 border-t border-border pt-2 font-semibold text-foreground'>
          <span>{totalLabel}</span>
          <span className='font-bold text-foreground tabular-nums'>{totalValue}</span>
        </div>
      )}
    </div>
  )
}

interface DashboardChartSeries {
  dataKey: string
  name: string
  color: string
  stackId?: string
  shape?: (barProps: unknown) => React.ReactElement | null
}

interface TooltipPayloadEntry<T> {
  name?: string
  value?: unknown
  color?: string
  payload?: T
}

interface DashboardBarChartProps<T extends object> {
  data: T[]
  series: DashboardChartSeries[]
  yAxisFormat?: 'rupiah' | 'integer'
  renderTooltip: (params: {
    label?: string | number
    payload: readonly TooltipPayloadEntry<T>[]
  }) => React.ReactNode
}

function formatRupiahYAxis(value: number): string {
  if (!Number.isFinite(value) || value === 0) return 'Rp 0'
  if (Math.abs(value) >= 1_000_000) {
    return `Rp ${formatNumber(value / 1_000_000, { maximumFractionDigits: 1 })} jt`
  }
  if (Math.abs(value) >= 1_000) {
    return `Rp ${formatNumber(value / 1_000, { maximumFractionDigits: 1 })} rb`
  }
  return `Rp ${formatNumber(value, { maximumFractionDigits: 0 })}`
}

export function DashboardBarChart<T extends object>({
  data,
  series,
  yAxisFormat = 'rupiah',
  renderTooltip,
}: DashboardBarChartProps<T>) {
  return (
    <div className='h-[310px] w-full min-h-[310px] min-w-0'>
      <ResponsiveContainer width='100%' height='100%'>
        <BarChart
          data={data}
          maxBarSize={56}
          barCategoryGap='16%'
          margin={{ top: 14, right: 8, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray='3 3' className='stroke-border' vertical={false} />
          <XAxis
            dataKey='hari'
            stroke='#888888'
            fontSize={11}
            tickLine={false}
            axisLine={false}
            dy={6}
          />
          <YAxis
            width={72}
            stroke='#888888'
            fontSize={11}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            tickFormatter={yAxisFormat === 'rupiah' ? formatRupiahYAxis : undefined}
          />
          <RechartsTooltip
            cursor={{ fill: 'currentColor', opacity: 0.04 }}
            content={({ active, payload, label }) => {
              if (!active || !payload || payload.length === 0) return null
              return renderTooltip({
                label,
                payload: payload as unknown as readonly TooltipPayloadEntry<T>[],
              })
            }}
          />
          {series.map((item) =>
            item.shape ? (
              <Bar
                key={item.dataKey}
                dataKey={item.dataKey}
                name={item.name}
                stackId={item.stackId}
                fill={item.color}
                shape={item.shape as React.ComponentProps<typeof Bar>['shape']}
              />
            ) : (
              <Bar
                key={item.dataKey}
                dataKey={item.dataKey}
                name={item.name}
                stackId={item.stackId}
                fill={item.color}
                radius={[6, 6, 0, 0]}
              />
            )
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

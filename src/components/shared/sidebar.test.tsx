import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import '@/styles/index.css'
import { LayoutProvider } from '@/context/layout-provider'
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Sidebar } from './sidebar'

let mockIsMobile = false
let mockCurrentRole: string | null = 'pengelola'

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mockIsMobile,
}))

vi.mock('@tanstack/react-router', () => ({
  useLocation: () => '/menu',
  Link: ({
    children,
    to,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { to?: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/stores/use-role-store', () => ({
  useRoleStore: () => ({
    currentRole: mockCurrentRole,
    allowedReports: null,
    schoolName: 'PAUD SKOOLIA',
    canteenName: 'Kantin SKOOLIA',
  }),
}))

describe('Sidebar border styling', () => {
  beforeEach(() => {
    mockIsMobile = false
    mockCurrentRole = 'pengelola'
    document.documentElement.classList.remove('dark')
  })

  afterEach(() => {
    document.documentElement.classList.remove('dark')
  })

  it('menampilkan garis tipis pembatas kanan pada desktop sidebar dan bawah pada SidebarHeader sejajar header', async () => {
    const { container } = await render(
      <LayoutProvider>
        <SidebarProvider defaultOpen={true}>
          <Sidebar />
        </SidebarProvider>
      </LayoutProvider>
    )

    const sidebarContainer = container.querySelector('[data-slot="sidebar-container"]')
    const sidebarHeader = container.querySelector('[data-slot="sidebar-header"]')

    expect(sidebarContainer).not.toBeNull()
    expect(sidebarHeader).not.toBeNull()
    expect(sidebarContainer).toHaveClass('has-border')
    expect(sidebarHeader).toHaveClass('has-border', 'h-[65px]')

    const containerLight = getComputedStyle(sidebarContainer!)
    const containerLightRightWidth = containerLight.borderRightWidth
    const containerLightRightStyle = containerLight.borderRightStyle
    const containerLightRightColor = containerLight.borderRightColor

    expect(['1px', '0.666667px']).toContain(containerLightRightWidth)
    expect(containerLightRightStyle).toBe('solid')
    expect(containerLightRightColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(containerLightRightColor).not.toBe('transparent')

    const headerLight = getComputedStyle(sidebarHeader!)
    expect(['1px', '0.666667px']).toContain(headerLight.borderBottomWidth)
    expect(headerLight.borderBottomStyle).toBe('solid')
    expect(headerLight.borderBottomColor).toBe(containerLightRightColor)

    document.documentElement.classList.add('dark')
    const containerDark = getComputedStyle(sidebarContainer!)
    expect(['1px', '0.666667px']).toContain(containerDark.borderRightWidth)
    expect(containerDark.borderRightColor).not.toBe(containerLightRightColor)
    expect(containerDark.borderRightColor).not.toBe('rgba(0, 0, 0, 0)')
  })

  it('menampilkan garis tipis pembatas kanan pada mobile drawer sidebar saat dibuka', async () => {
    mockIsMobile = true
    const { getByRole } = await render(
      <LayoutProvider>
        <SidebarProvider defaultOpen={true}>
          <SidebarTrigger />
          <Sidebar />
        </SidebarProvider>
      </LayoutProvider>
    )

    await userEvent.click(getByRole('button', { name: /toggle sidebar/i }))

    const mobileSheet = document.body.querySelector('[data-mobile="true"]')
    expect(mobileSheet).not.toBeNull()
    expect(mobileSheet).toHaveClass('has-border')

    const mobileStyle = getComputedStyle(mobileSheet!)
    expect(['1px', '0.666667px']).toContain(mobileStyle.borderRightWidth)
    expect(mobileStyle.borderRightStyle).toBe('solid')
    expect(mobileStyle.borderRightColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(mobileStyle.borderRightColor).not.toBe('transparent')
  })

  it('menampilkan skeleton saat peran masih null/belum terhidrasi tanpa membocorkan menu admin (#237)', async () => {
    mockCurrentRole = null
    const screen = await render(
      <LayoutProvider>
        <SidebarProvider defaultOpen={true}>
          <Sidebar />
        </SidebarProvider>
      </LayoutProvider>
    )

    await expect
      .element(screen.getByTestId('sidebar-role-skeleton'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('Pengaturan Kantin'))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText('Data Siswa & Kartu'))
      .not.toBeInTheDocument()
  })

  it('menyembunyikan menu admin dan menu terlarang pada sidebar kepsek (#237)', async () => {
    mockCurrentRole = 'kepsek'
    const screen = await render(
      <LayoutProvider>
        <SidebarProvider defaultOpen={true}>
          <Sidebar />
        </SidebarProvider>
      </LayoutProvider>
    )

    await expect
      .element(screen.getByText('Dashboard Ringkasan'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('Pengaturan Kantin'))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText('Data Siswa & Kartu'))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText('Batasan Jajan Siswa'))
      .not.toBeInTheDocument()
    await expect
      .element(screen.getByText('Manajemen Stok'))
      .not.toBeInTheDocument()
  })

async function assertNoSidebarLabelTruncation(
  screen: Awaited<ReturnType<typeof render>>,
  collapsibleNames: string[]
) {
  for (const name of collapsibleNames) {
    await userEvent.click(screen.getByRole('button', { name: new RegExp(name, 'i') }))
  }

  const labelSpans = Array.from(
    screen.container.querySelectorAll(
      '[data-slot="sidebar-menu-button"] span, [data-slot="sidebar-menu-sub-button"] span'
    )
  ) as HTMLElement[]

  expect(labelSpans.length).toBeGreaterThan(0)
  for (const span of labelSpans) {
    expect(
      getComputedStyle(span).textOverflow,
      `Label "${span.textContent}" memakai text-overflow: ellipsis`
    ).not.toBe('ellipsis')
    expect(
      span.scrollWidth,
      `Label "${span.textContent}" terpotong (${span.scrollWidth} > ${span.clientWidth})`
    ).toBeLessThanOrEqual(span.clientWidth)
  }
}

  it.each([
    {
      role: 'bendahara',
      collapsibles: ['Manajemen Stok', 'Laporan Keuangan'],
    },
    {
      role: 'admin',
      collapsibles: ['Laporan Keuangan', 'Pengaturan Kantin'],
    },
    {
      role: 'pengelola',
      collapsibles: ['Manajemen Stok', 'Laporan Keuangan'],
    },
    {
      role: 'tu',
      collapsibles: ['Laporan Keuangan'],
    },
    {
      role: 'kepsek',
      collapsibles: ['Laporan Keuangan'],
    },
    {
      role: 'kasir',
      collapsibles: [],
    },
  ])(
    'menampilkan seluruh label menu dan header sidebar peran $role utuh tanpa ellipsis (...)',
    async ({ role, collapsibles }) => {
      await page.viewport(1280, 800)
      mockCurrentRole = role
      const screen = await render(
        <LayoutProvider>
          <SidebarProvider defaultOpen={true}>
            <Sidebar />
          </SidebarProvider>
        </LayoutProvider>
      )

      if (role === 'bendahara') {
        await expect
          .element(screen.getByText('Penyesuaian Saldo Bendahara'))
          .toBeVisible()
      }

      await assertNoSidebarLabelTruncation(screen, collapsibles)

      if (role === 'tu') {
        await expect.element(screen.getByText('Riwayat per Siswa')).toBeVisible()
      }
      if (role === 'kepsek') {
        await expect.element(screen.getByText('Riwayat per Siswa')).not.toBeInTheDocument()
      }
    }
  )
})

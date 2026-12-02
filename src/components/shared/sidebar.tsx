import { useMemo } from 'react'
import { UtensilsCrossed, CreditCard } from 'lucide-react'
import {
  Sidebar as ShadcnSidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
} from '@/components/ui/sidebar'
import { CanteenPatternBackground } from '@/components/shared/canteen-decorations'
import { useLayout } from '@/context/layout-provider'
import { useRoleStore } from '@/stores/use-role-store'
import { sidebarData } from '@/components/layout/data/sidebar-data'
import { filterNavGroupsByRole } from '@/components/layout/nav-utils'
import { NavGroup } from '@/components/layout/nav-group'
import { TeamSwitcher } from '@/components/layout/team-switcher'

interface SidebarProps {
  className?: string
}

export function Sidebar({ className }: SidebarProps) {
  const { collapsible, variant } = useLayout()
  const { currentRole, allowedReports, schoolName, canteenName } = useRoleStore()

  // Filter navigasi sidebar dinamis sesuai role yang sedang aktif & laporanDiizinkan
  const filteredNavGroups = useMemo(() => {
    return filterNavGroupsByRole(sidebarData.navGroups, currentRole, allowedReports)
  }, [currentRole, allowedReports])

  const teams = [
    {
      name: canteenName || 'Kantin SKOOLIA',
      logo: sidebarData.teams[0].logo,
      plan: schoolName || 'PAUD SKOOLIA',
    },
  ]

  return (
    <ShadcnSidebar collapsible={collapsible} variant={variant} className={className}>
      <SidebarHeader className='relative h-[65px] justify-center overflow-hidden has-border border-b border-sidebar-border'>
        <CanteenPatternBackground variant='subtle' />
        <div className='relative z-10'>
          <TeamSwitcher teams={teams} />
        </div>
      </SidebarHeader>

      <SidebarContent>
        {!currentRole ? (
          <SidebarGroup data-testid='sidebar-role-skeleton'>
            <SidebarGroupContent>
              <SidebarMenu>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <SidebarMenuItem key={idx}>
                    <SidebarMenuSkeleton showIcon />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : (
          filteredNavGroups.map((props) => (
            <NavGroup key={props.title} {...props} />
          ))
        )}
      </SidebarContent>

      <SidebarFooter className='border-t border-dashed border-sidebar-border/80 px-3 py-2.5 group-data-[collapsible=icon]:hidden print:hidden'>
        <div
          aria-hidden='true'
          className='flex items-center justify-between rounded-lg bg-primary/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground select-none'
        >
          <span className='flex items-center gap-1.5'>
            <UtensilsCrossed className='h-3.5 w-3.5 text-primary/70' />
            <span>Kantin Cashless</span>
          </span>
          <CreditCard className='h-3.5 w-3.5 text-primary/60' />
        </div>
      </SidebarFooter>

      <SidebarRail />
    </ShadcnSidebar>
  )
}

import { useMemo } from 'react'
import {
  Sidebar as ShadcnSidebar,
  SidebarContent,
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

      <SidebarRail />
    </ShadcnSidebar>
  )
}

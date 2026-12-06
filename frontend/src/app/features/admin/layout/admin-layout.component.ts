import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

interface AdminNavItem {
  label: string;
  route: string;
  exact?: boolean;
  visible: () => boolean;
}

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.css'
})
export class AdminLayoutComponent {
  readonly authService = inject(AuthService);
  readonly sidebarOpen = signal(false);

  private readonly allNavItems: ReadonlyArray<AdminNavItem> = [
    { label: 'Overview', route: '/admin', exact: true, visible: () => true },
    {
      label: 'Verification Queue',
      route: '/admin/gov/verification-queue',
      visible: () => this.authService.hasPermission('gov:verify')
    },
    {
      label: 'Gov Jobs',
      route: '/admin/gov/jobs',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Results',
      route: '/admin/gov/results',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Admit Cards',
      route: '/admin/gov/admit-cards',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Answer Keys',
      route: '/admin/gov/answer-keys',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Scholarships',
      route: '/admin/gov/scholarships',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Admissions',
      route: '/admin/gov/admissions',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Exam Calendar',
      route: '/admin/gov/exam-calendars',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Notifications',
      route: '/admin/gov/notifications',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Private Jobs',
      route: '/admin/private-jobs',
      visible: () => this.authService.hasPermission('jobs:read')
    },
    { label: 'Admin Management', route: '/admin/admins', visible: () => this.authService.isOwner() },
    { label: 'Audit Logs', route: '/admin/audit-logs', visible: () => this.authService.isOwner() },
    {
      label: 'Locations',
      route: '/admin/locations',
      visible: () =>
        this.authService.hasPermission('locations:read') ||
        this.authService.hasPermission('locations:write')
    },
    {
      label: 'Categories',
      route: '/admin/categories',
      visible: () =>
        this.authService.hasPermission('taxonomy:read') ||
        this.authService.hasPermission('taxonomy:write')
    },
    {
      label: 'Skills',
      route: '/admin/skills',
      visible: () =>
        this.authService.hasPermission('taxonomy:read') ||
        this.authService.hasPermission('taxonomy:write')
    },
    { label: 'Platform Settings', route: '/admin/settings', visible: () => this.authService.isOwner() }
  ];

  readonly visibleNavItems = computed(() => this.allNavItems.filter((item) => item.visible()));

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }
}

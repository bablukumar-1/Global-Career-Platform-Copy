import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet
} from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AdminOwnerService } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import { PortalCode, SiteContextService } from '../../../core/services/site-context.service';
import { ThemeService } from '../../../core/services/theme.service';

export type AdminNavIconKey =
  | 'overview'
  | 'verify'
  | 'landmark'
  | 'briefcase'
  | 'bell'
  | 'shield'
  | 'users'
  | 'clipboard'
  | 'map-pin'
  | 'folders'
  | 'graduation'
  | 'layers'
  | 'settings';

interface AdminNavItem {
  label: string;
  route: string;
  icon: AdminNavIconKey;
  iconColorClass: string;
  exact?: boolean;
  portal?: PortalCode;
  visible: () => boolean;
}

@Component({
  selector: 'app-admin-layout',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './admin-layout.component.html',
  styleUrl: './admin-layout.component.css'
})
export class AdminLayoutComponent implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);
  readonly adminOwnerService = inject(AdminOwnerService);
  readonly themeService = inject(ThemeService);
  readonly i18n = inject(I18nService);
  private readonly router = inject(Router);
  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly platformId = inject(PLATFORM_ID);

  readonly sidebarOpen = signal(false);
  readonly sidebarCollapsed = signal(false);
  readonly profileMenuOpen = signal(false);
  readonly moreMenuOpen = signal(false);
  readonly currentPageTitle = signal('Overview');

  private routerSub: Subscription | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  private readonly allNavItems: ReadonlyArray<AdminNavItem> = [
    { label: 'Overview', route: '/admin', icon: 'overview', iconColorClass: 'text-indigo-400', exact: true, visible: () => true },
    {
      label: 'Analytics',
      route: '/admin/analytics',
      icon: 'overview',
      iconColorClass: 'text-cyan-400',
      visible: () => this.authService.isOwner() || this.authService.hasPermission('analytics:read')
    },
    {
      label: 'Verification Queue',
      route: '/admin/gov/verification-queue',
      icon: 'verify',
      iconColorClass: 'text-emerald-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:verify')
    },
    {
      label: 'Gov Jobs',
      route: '/admin/gov/jobs',
      icon: 'landmark',
      iconColorClass: 'text-emerald-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Results',
      route: '/admin/gov/results',
      icon: 'landmark',
      iconColorClass: 'text-emerald-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Admit Cards',
      route: '/admin/gov/admit-cards',
      icon: 'landmark',
      iconColorClass: 'text-emerald-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Answer Keys',
      route: '/admin/gov/answer-keys',
      icon: 'landmark',
      iconColorClass: 'text-emerald-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Scholarships',
      route: '/admin/gov/scholarships',
      icon: 'graduation',
      iconColorClass: 'text-cyan-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Admissions',
      route: '/admin/gov/admissions',
      icon: 'graduation',
      iconColorClass: 'text-cyan-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Exam Calendar',
      route: '/admin/gov/exam-calendars',
      icon: 'landmark',
      iconColorClass: 'text-emerald-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Notifications',
      route: '/admin/gov/notifications',
      icon: 'bell',
      iconColorClass: 'text-rose-400',
      portal: 'GOV',
      visible: () => this.authService.hasPermission('gov:read')
    },
    {
      label: 'Private Jobs',
      route: '/admin/private-jobs',
      icon: 'briefcase',
      iconColorClass: 'text-orange-400',
      portal: 'PRIVATE',
      visible: () => this.authService.hasPermission('jobs:read')
    },
    {
      label: 'Freelancing',
      route: '/admin/freelance',
      icon: 'briefcase',
      iconColorClass: 'text-violet-400',
      portal: 'FREELANCE',
      visible: () => this.authService.hasPermission('freelance:read')
    },
    {
      label: 'Career Blog',
      route: '/admin/blog',
      icon: 'clipboard',
      iconColorClass: 'text-sky-400',
      portal: 'BLOG',
      visible: () => this.authService.hasPermission('blog:read')
    },
    {
      label: 'Alerts Console',
      route: '/admin/alerts',
      icon: 'bell',
      iconColorClass: 'text-rose-400',
      visible: () =>
        this.authService.hasPermission('alerts:read') ||
        this.authService.hasPermission('alerts:write') ||
        this.authService.hasPermission('alerts:pin')
    },
    {
      label: 'Admin Management',
      route: '/admin/admins',
      icon: 'shield',
      iconColorClass: 'text-violet-400',
      visible: () => this.authService.isOwner()
    },
    {
      label: 'User Management',
      route: '/admin/users',
      icon: 'users',
      iconColorClass: 'text-blue-400',
      visible: () => this.authService.isOwner() || this.authService.hasPermission('users:read')
    },
    {
      label: 'Audit Logs',
      route: '/admin/audit-logs',
      icon: 'clipboard',
      iconColorClass: 'text-purple-400',
      visible: () => this.authService.isOwner()
    },
    {
      label: 'Support Inquiries',
      route: '/admin/support',
      icon: 'bell',
      iconColorClass: 'text-amber-400',
      visible: () => this.authService.hasRole(['OWNER', 'ADMIN'])
    },
    {
      label: 'Locations',
      route: '/admin/locations',
      icon: 'map-pin',
      iconColorClass: 'text-teal-400',
      visible: () =>
        this.authService.hasPermission('locations:read') ||
        this.authService.hasPermission('locations:write')
    },
    {
      label: 'Categories',
      route: '/admin/categories',
      icon: 'folders',
      iconColorClass: 'text-amber-400',
      visible: () =>
        this.authService.hasPermission('taxonomy:read') ||
        this.authService.hasPermission('taxonomy:write')
    },
    {
      label: 'Skills',
      route: '/admin/skills',
      icon: 'graduation',
      iconColorClass: 'text-cyan-400',
      visible: () =>
        this.authService.hasPermission('taxonomy:read') ||
        this.authService.hasPermission('taxonomy:write')
    },
    {
      label: 'Portal Management',
      route: '/admin/portals',
      icon: 'layers',
      iconColorClass: 'text-sky-400',
      visible: () => this.authService.isOwner()
    },
    {
      label: 'Platform Settings',
      route: '/admin/settings',
      icon: 'settings',
      iconColorClass: 'text-slate-300',
      visible: () => this.authService.isOwner()
    }
  ];

  private readonly topNavPrimaryRoutes: ReadonlyArray<string> = [
    '/admin',
    '/admin/users',
    '/admin/gov/jobs',
    '/admin/private-jobs',
    '/admin/admins',
    '/admin/portals'
  ];

  readonly visibleNavItems = computed(() =>
    this.allNavItems.filter(
      (item) =>
        item.visible() &&
        (!item.portal || this.authService.isOwner() || this.siteContext.isPortalEnabled(item.portal))
    )
  );

  readonly primaryTopNavItems = computed(() =>
    this.visibleNavItems()
      .filter((item) => this.topNavPrimaryRoutes.includes(item.route))
      .slice(0, 5)
  );

  readonly secondaryTopNavItems = computed(() => {
    const primaryRoutes = new Set(this.primaryTopNavItems().map((item) => item.route));
    return this.visibleNavItems().filter((item) => !primaryRoutes.has(item.route));
  });

  constructor() {
    effect(() => {
      if (this.authService.isOwner()) {
        this.loadUnreadCount();
      } else {
        this.adminOwnerService.ownerNotificationUnreadCount.set(0);
      }
    });
  }

  ngOnInit(): void {
    this.updateActiveTitle();
    this.routerSub = this.router.events
      .pipe(filter((ev): ev is NavigationEnd => ev instanceof NavigationEnd))
      .subscribe(() => {
        this.updateActiveTitle();
        this.closeSidebar();
        this.profileMenuOpen.set(false);
        this.moreMenuOpen.set(false);
        if (this.authService.isOwner()) {
          this.loadUnreadCount();
        }
      });

    if (isPlatformBrowser(this.platformId)) {
      this.pollTimer = setInterval(() => {
        if (this.authService.isOwner()) {
          this.loadUnreadCount();
        }
      }, 30000);
    }
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  loadUnreadCount(): void {
    this.adminOwnerService.refreshOwnerNotificationUnreadCount().subscribe({
      error: () => {
        // Non-blocking badge refresh fallback.
      }
    });
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  toggleDesktopCollapse(): void {
    this.sidebarCollapsed.update((v) => !v);
  }

  toggleProfileMenu(): void {
    this.moreMenuOpen.set(false);
    this.profileMenuOpen.update((v) => !v);
  }

  toggleMoreMenu(): void {
    this.profileMenuOpen.set(false);
    this.moreMenuOpen.update((v) => !v);
  }

  closeMoreMenu(): void {
    this.moreMenuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.moreMenuOpen.set(false);
    this.profileMenuOpen.set(false);
  }

  getUserInitials(fullName: string): string {
    const words = (fullName || 'U').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'U';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  onLogout(): void {
    this.profileMenuOpen.set(false);
    this.authService.logout().subscribe({
      next: () => void this.router.navigate(['/auth/login']),
      error: () => void this.router.navigate(['/auth/login'])
    });
  }

  private updateActiveTitle(): void {
    let route = this.activatedRoute;
    while (route.firstChild) {
      route = route.firstChild;
    }
    const dataHeading = route.snapshot.data?.['heading'];
    const rawTitle = route.snapshot.title;
    if (typeof dataHeading === 'string' && dataHeading.trim()) {
      this.currentPageTitle.set(dataHeading);
    } else if (typeof rawTitle === 'string' && rawTitle.trim()) {
      this.currentPageTitle.set(rawTitle.split('—')[0].trim());
    } else {
      this.currentPageTitle.set('Admin Console');
    }
  }
}

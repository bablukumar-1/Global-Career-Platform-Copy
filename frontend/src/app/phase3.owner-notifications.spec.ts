import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { SafeUser } from './core/models/auth.models';
import { AdminOwnerService, OwnerNotificationRecord } from './core/services/admin-owner.service';
import { AuthService } from './core/services/auth.service';
import { ADMIN_ROUTES } from './features/admin/admin.routes';
import { AdminLayoutComponent } from './features/admin/layout/admin-layout.component';
import { OwnerNotificationsComponent } from './features/admin/notifications/owner-notifications.component';

describe('Phase 3 Owner Notification Center & Admin Layout', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let adminOwnerService: AdminOwnerService;

  const ownerUser: SafeUser = {
    id: 'owner-1',
    email: 'owner@example.com',
    fullName: 'Platform Owner',
    phone: null,
    roleCode: 'OWNER',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const adminUser: SafeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    fullName: 'Scoped Admin',
    phone: null,
    roleCode: 'ADMIN',
    delegatedPermissions: ['gov:read'],
    delegatedScope: { portals: ['GOV'], countries: ['IN'] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const sampleNotification: OwnerNotificationRecord = {
    _id: 'notif-1',
    auditLogId: 'audit-1',
    actorId: 'admin-1',
    actorName: 'Scoped Admin',
    actorRole: 'ADMIN',
    action: 'GOV_POST_CREATED',
    portalCode: 'GOV',
    countryCode: 'IN',
    resourceType: 'GovernmentPost',
    resourceId: 'post-1',
    resourceTitle: 'ISRO Scientist 2026',
    targetRoute: '/admin/gov/jobs',
    reason: null,
    beforeSnapshot: null,
    afterSnapshot: { title: 'ISRO Scientist 2026', verificationStatus: 'DRAFT' },
    isRead: false,
    readAt: null,
    occurredAt: new Date().toISOString()
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    adminOwnerService = TestBed.inject(AdminOwnerService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('registers /admin/notifications route guarded for OWNER', () => {
    const adminRoot = ADMIN_ROUTES[0];
    const notifRoute = adminRoot.children?.find((r) => r.path === 'notifications');
    expect(notifRoute).toBeTruthy();
    expect(notifRoute?.canActivate?.length).toBe(1);
  });

  it('shows Notification Bell with unread badge for OWNER and hides it from ADMIN in AdminLayoutComponent', () => {
    authService.currentUser.set(ownerUser);
    const ownerFixture = TestBed.createComponent(AdminLayoutComponent);
    ownerFixture.detectChanges();

    httpMock
      .expectOne('/api/v1/owner/notifications/unread-count')
      .flush({ success: true, data: { unreadCount: 4 } });
    ownerFixture.detectChanges();

    const bellLink = ownerFixture.nativeElement.querySelector(
      'a[aria-label="Owner Notification Center"]'
    ) as HTMLAnchorElement | null;
    expect(bellLink).toBeTruthy();
    expect(bellLink?.getAttribute('href')).toBe('/admin/notifications');
    const badge = ownerFixture.nativeElement.querySelector('[data-testid="owner-bell-badge"]');
    expect(badge?.textContent?.trim()).toBe('4');

    // Every desktop sidebar nav item renders an inline SVG icon (no dot placeholders)
    const navLinks = Array.from(
      ownerFixture.nativeElement.querySelectorAll('aside nav a')
    ) as HTMLAnchorElement[];
    expect(navLinks.length).toBeGreaterThan(0);
    for (const link of navLinks) {
      expect(link.querySelector('svg')).toBeTruthy();
      expect(link.querySelector('.rounded-full.w-1\\.5')).toBeNull();
    }

    // Top horizontal navigation renders brand, primary links with SVG icons, More menu, and Theme toggle
    const topNav = ownerFixture.nativeElement.querySelector(
      'nav[aria-label="Top admin navigation"]'
    ) as HTMLElement | null;
    expect(topNav).toBeTruthy();
    const topNavLinks = Array.from(topNav?.querySelectorAll('a') || []);
    expect(topNavLinks.length).toBeGreaterThan(0);
    for (const link of topNavLinks) {
      expect(link.querySelector('svg')).toBeTruthy();
    }
    expect(ownerFixture.nativeElement.querySelector('[data-testid="admin-theme-toggle"]')).toBeTruthy();
    const moreBtn = ownerFixture.nativeElement.querySelector('[data-testid="top-nav-more-btn"]') as HTMLButtonElement | null;
    expect(moreBtn).toBeTruthy();
    moreBtn?.click();
    ownerFixture.detectChanges();
    expect(ownerFixture.componentInstance.moreMenuOpen()).toBeTrue();
    ownerFixture.componentInstance.closeMoreMenu();

    // Desktop collapse and mobile drawer toggles work cleanly
    ownerFixture.componentInstance.toggleDesktopCollapse();
    expect(ownerFixture.componentInstance.sidebarCollapsed()).toBeTrue();
    ownerFixture.componentInstance.toggleSidebar();
    expect(ownerFixture.componentInstance.sidebarOpen()).toBeTrue();
    ownerFixture.componentInstance.closeSidebar();
    expect(ownerFixture.componentInstance.sidebarOpen()).toBeFalse();
    ownerFixture.destroy();

    // Switch to ADMIN -> Bell must not be rendered, but Dark Mode toggle MUST be rendered
    authService.currentUser.set(adminUser);
    const adminFixture = TestBed.createComponent(AdminLayoutComponent);
    adminFixture.detectChanges();
    expect(
      adminFixture.nativeElement.querySelector('a[aria-label="Owner Notification Center"]')
    ).toBeNull();
    expect(adminFixture.nativeElement.querySelector('[data-testid="admin-theme-toggle"]')).toBeTruthy();
    adminFixture.destroy();
  });

  it('loads OwnerNotificationsComponent, marks single and all as read, and updates unread badge', () => {
    authService.currentUser.set(ownerUser);

    const fixture = TestBed.createComponent(OwnerNotificationsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock
      .expectOne('/api/v1/owner/notifications?view=all&page=1&limit=20')
      .flush({
        success: true,
        data: { items: [sampleNotification], counts: { total: 2, unread: 2 } },
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
      });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="total-alerts-count"]')?.textContent?.trim()
    ).toBe('2');
    expect(
      fixture.nativeElement.querySelector('[data-testid="unread-alerts-count"]')?.textContent?.trim()
    ).toBe('2');
    expect(adminOwnerService.ownerNotificationUnreadCount()).toBe(2);

    // Mark single as read
    component.markAsRead(sampleNotification);
    const readReq = httpMock.expectOne('/api/v1/owner/notifications/notif-1/read');
    expect(readReq.request.method).toBe('PATCH');
    readReq.flush({
      success: true,
      data: { notification: { ...sampleNotification, isRead: true }, unreadCount: 1 }
    });
    httpMock
      .expectOne('/api/v1/owner/notifications?view=all&page=1&limit=20')
      .flush({
        success: true,
        data: {
          items: [{ ...sampleNotification, isRead: true }],
          counts: { total: 2, unread: 1 }
        },
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
      });
    fixture.detectChanges();
    expect(adminOwnerService.ownerNotificationUnreadCount()).toBe(1);

    // Mark All as Read
    component.markAllAsRead();
    const readAllReq = httpMock.expectOne('/api/v1/owner/notifications/read-all');
    expect(readAllReq.request.method).toBe('PATCH');
    readAllReq.flush({ success: true, data: { modifiedCount: 1, unreadCount: 0 } });
    httpMock
      .expectOne('/api/v1/owner/notifications?view=all&page=1&limit=20')
      .flush({
        success: true,
        data: {
          items: [{ ...sampleNotification, isRead: true }],
          counts: { total: 2, unread: 0 }
        },
        meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
      });
    fixture.detectChanges();
    expect(adminOwnerService.ownerNotificationUnreadCount()).toBe(0);
  });
});

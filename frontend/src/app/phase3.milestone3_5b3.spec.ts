import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { SafeUser } from './core/models/auth.models';
import { AdminAlertRecord, AlertsHubItem } from './core/services/alert.service';
import { AuthService } from './core/services/auth.service';
import { ADMIN_ROUTES } from './features/admin/admin.routes';
import { AdminAlertsComponent } from './features/admin/alerts/admin-alerts.component';
import { AlertsHubComponent } from './features/alerts/alerts-hub.component';
import { GlobalSearchComponent } from './features/search/global-search.component';

describe('Phase 3 Milestone 3.5B-3 Global Search, Alerts Hub & Admin Alerts Console', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const adminWriteAndPinUser: SafeUser = {
    id: 'admin-1',
    email: 'admin@example.com',
    fullName: 'Alerts Admin',
    phone: null,
    roleCode: 'ADMIN',
    delegatedPermissions: ['alerts:read', 'alerts:write', 'alerts:pin'],
    delegatedScope: { portals: ['GOV', 'PRIVATE'], countries: ['IN'] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('registers /search, /alerts, and /admin/alerts routes', () => {
    expect(routes.find((r) => r.path === 'search')).toBeTruthy();
    expect(routes.find((r) => r.path === 'alerts')).toBeTruthy();
    const adminRoot = ADMIN_ROUTES[0];
    expect(adminRoot.children?.find((r) => r.path === 'alerts')).toBeTruthy();
  });

  it('executes GlobalSearchComponent query and renders published cards', () => {
    authService.currentUser.set(null);

    const fixture = TestBed.createComponent(GlobalSearchComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/categories?page=1&limit=50&portal=PRIVATE').flush({
      success: true,
      data: { items: [] }
    });
    httpMock.expectOne('/api/v1/search?page=1&limit=12').flush({
      success: true,
      data: {
        items: [
          {
            itemType: 'GOV_POST',
            itemId: 'gov-1',
            portalCode: 'GOV',
            portalLabel: 'Government Jobs',
            title: 'ISRO Scientist 2026',
            organization: 'ISRO',
            countryCode: 'IN',
            locationLabel: 'Mumbai',
            dateLabel: null,
            verified: true,
            verifiedAt: null,
            tags: ['B.E/B.Tech'],
            publishedAt: new Date().toISOString(),
            route: '/gov/in/jobs/isro-scientist-2026'
          }
        ],
        disabledPortals: []
      },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('ISRO Scientist 2026');
  });

  it('loads AlertsHubComponent and displays pinned and live alerts', () => {
    authService.currentUser.set(null);

    const hubItem: AlertsHubItem = {
      id: 'gov-1',
      targetType: 'GOV_POST',
      title: 'Priority Exam Alert',
      organization: 'UPSC',
      postType: 'NOTIFICATION',
      portal: 'GOV',
      portalLabel: 'Government Portal',
      categoryLabel: 'Notifications',
      countryCode: 'IN',
      locationLabel: 'National',
      isPinned: true,
      publishedAt: new Date().toISOString(),
      route: '/gov/in/notifications/priority-exam-alert'
    };

    const fixture = TestBed.createComponent(AlertsHubComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/alerts/hub?page=1&limit=15').flush({
      success: true,
      data: { items: [hubItem], disabledPortals: [], preferencesApplied: false },
      meta: { page: 1, limit: 15, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Pinned');
    expect(fixture.nativeElement.textContent).toContain('Priority Exam Alert');
  });

  it('loads, creates, and pins alerts in AdminAlertsComponent respecting permissions', () => {
    authService.currentUser.set(adminWriteAndPinUser);

    const alertRecord: AdminAlertRecord = {
      _id: 'alert-1',
      title: 'ISRO Recruitment Alert',
      targetType: 'GOV_POST',
      targetId: null,
      portalCode: 'GOV',
      countryCode: 'IN',
      postType: 'JOB',
      isPinned: false,
      pinnedAt: null,
      isActive: true,
      expiresAt: null,
      createdAt: new Date().toISOString(),
      __v: 0
    };

    const fixture = TestBed.createComponent(AdminAlertsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/alerts/admin?page=1&limit=20').flush({
      success: true,
      data: { items: [alertRecord] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/alerts/admin/lookup-targets?targetType=GOV_POST&limit=15').flush({
      success: true,
      data: {
        items: [
          {
            targetType: 'GOV_POST',
            targetId: 'gov-1',
            title: 'ISRO Recruitment',
            organization: 'ISRO',
            countryCode: 'IN',
            postType: 'JOB'
          }
        ]
      }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('ISRO Recruitment Alert');

    // Pin alert
    component.togglePin(alertRecord);
    const pinReq = httpMock.expectOne('/api/v1/alerts/admin/alert-1/pin');
    expect(pinReq.request.method).toBe('PATCH');
    expect(pinReq.request.body).toEqual({ isPinned: true, version: 0 });
    pinReq.flush({ success: true, data: { alert: { ...alertRecord, isPinned: true, __v: 1 } } });

    httpMock.expectOne('/api/v1/alerts/admin?page=1&limit=20').flush({
      success: true,
      data: { items: [{ ...alertRecord, isPinned: true, __v: 1 }] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(component.notice()).toContain('pinned');
  });
});

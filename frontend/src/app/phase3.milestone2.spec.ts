import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { roleGuard } from './core/guards/auth.guard';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { AdminManagementComponent } from './features/admin/admins/admin-management.component';
import { AdminAuditLogsComponent } from './features/admin/audit-logs/admin-audit-logs.component';
import { AdminLayoutComponent } from './features/admin/layout/admin-layout.component';
import { AdminLocationsComponent } from './features/admin/locations/admin-locations.component';

describe('Phase 3 Milestone 2 Admin & Governance UI', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const ownerUser: SafeUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'owner@example.com',
    fullName: 'Platform Owner',
    phone: null,
    roleCode: 'OWNER',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const scopedAdminUser: SafeUser = {
    id: '507f1f77bcf86cd799439012',
    email: 'admin@example.com',
    fullName: 'Scoped Admin',
    phone: null,
    roleCode: 'ADMIN',
    delegatedPermissions: ['locations:read'],
    delegatedScope: { portals: ['GOV'], countries: ['IN'] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const candidateUser: SafeUser = {
    ...scopedAdminUser,
    roleCode: 'CANDIDATE',
    delegatedPermissions: []
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AdminLayoutComponent,
        AdminManagementComponent,
        AdminAuditLogsComponent,
        AdminLocationsComponent
      ],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('roleGuard should allow OWNER and ADMIN, and redirect CANDIDATE', () => {
    const guard = roleGuard(['OWNER', 'ADMIN']);

    authService.setSession('t1', ownerUser);
    expect(
      TestBed.runInInjectionContext(() =>
        guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
      )
    ).toBeTrue();

    authService.setSession('t2', scopedAdminUser);
    expect(
      TestBed.runInInjectionContext(() =>
        guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
      )
    ).toBeTrue();

    authService.setSession('t3', candidateUser);
    const blocked = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    expect(blocked instanceof UrlTree).toBeTrue();
  });

  it('AdminLayoutComponent should render permission-aware navigation for OWNER vs scoped ADMIN', () => {
    authService.setSession('t1', ownerUser);
    const ownerFixture = TestBed.createComponent(AdminLayoutComponent);
    ownerFixture.detectChanges();
    httpMock
      .expectOne('/api/v1/owner/notifications/unread-count')
      .flush({ success: true, data: { unreadCount: 0 } });
    const ownerNav = ownerFixture.componentInstance.visibleNavItems().map((n) => n.label);
    expect(ownerNav).toEqual([
      'Overview',
      'Analytics',
      'Verification Queue',
      'Gov Jobs',
      'Results',
      'Admit Cards',
      'Answer Keys',
      'Scholarships',
      'Admissions',
      'Exam Calendar',
      'Notifications',
      'Private Jobs',
      'Freelancing',
      'Career Blog',
      'Alerts Console',
      'Admin Management',
      'User Management',
      'Audit Logs',
      'Support Inquiries',
      'Locations',
      'Categories',
      'Skills',
      'Portal Management',
      'Platform Settings'
    ]);

    authService.setSession('t2', scopedAdminUser);
    const adminFixture = TestBed.createComponent(AdminLayoutComponent);
    adminFixture.detectChanges();
    const adminNav = adminFixture.componentInstance.visibleNavItems().map((n) => n.label);
    expect(adminNav).toEqual(['Overview', 'Support Inquiries', 'Locations']);
  });

  it('AdminManagementComponent should list Admins and require confirmation before revoking', () => {
    authService.setSession('t1', ownerUser);
    const fixture = TestBed.createComponent(AdminManagementComponent);
    fixture.detectChanges();

    const listReq = httpMock.expectOne('/api/v1/owner/admins');
    listReq.flush({ success: true, data: { admins: [scopedAdminUser] } });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('admin@example.com');

    fixture.componentInstance.requestRevoke(scopedAdminUser.id);
    expect(fixture.componentInstance.confirmRevokeId()).toBe(scopedAdminUser.id);

    fixture.componentInstance.confirmRevoke(scopedAdminUser.id);
    const revokeReq = httpMock.expectOne(`/api/v1/owner/admins/${scopedAdminUser.id}/permissions`);
    expect(revokeReq.request.body).toEqual({ revokeAll: true });
    revokeReq.flush({ success: true, data: { admin: { ...scopedAdminUser, status: 'SUSPENDED' } } });

    const reloadReq = httpMock.expectOne('/api/v1/owner/admins');
    reloadReq.flush({ success: true, data: { admins: [] } });
  });

  it('AdminAuditLogsComponent should load paginated read-only audit logs', () => {
    authService.setSession('t1', ownerUser);
    const fixture = TestBed.createComponent(AdminAuditLogsComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne('/api/v1/owner/audit-logs?page=1&limit=15');
    req.flush({
      success: true,
      data: {
        items: [
          {
            _id: '1',
            actorId: ownerUser.id,
            actorRole: 'OWNER',
            action: 'OWNER_BOOTSTRAPPED',
            resourceType: 'User',
            resourceId: ownerUser.id,
            status: 'SUCCESS',
            createdAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 15, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('OWNER_BOOTSTRAPPED');
    expect(text).not.toContain('Delete');
  });

  it('AdminLocationsComponent should load countries and hierarchy nodes, hiding add-node form for read-only Admin', () => {
    authService.setSession('t2', scopedAdminUser);
    const fixture = TestBed.createComponent(AdminLocationsComponent);
    fixture.detectChanges();

    const countriesReq = httpMock.expectOne('/api/v1/locations/countries');
    countriesReq.flush({
      success: true,
      data: {
        countries: [
          {
            countryCode: 'IN',
            countryName: 'India',
            levels: [{ depth: 1, key: 'state', label: 'State / UT' }]
          }
        ]
      }
    });

    const nodesReq = httpMock.expectOne(
      '/api/v1/locations/IN/nodes?page=1&limit=25&parentId=null&includeInactive=true'
    );
    nodesReq.flush({
      success: true,
      data: {
        items: [
          {
            _id: 'loc1',
            countryCode: 'IN',
            levelKey: 'state',
            levelDepth: 1,
            name: 'Delhi',
            slug: 'delhi',
            code: 'DL',
            parentId: null,
            ancestorIds: [],
            isActive: true,
            __v: 0
          }
        ]
      },
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Delhi');
    expect(fixture.componentInstance.canWrite()).toBeFalse();
  });
});

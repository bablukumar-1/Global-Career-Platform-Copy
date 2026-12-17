import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { AdminOverviewComponent } from './features/admin/overview/admin-overview.component';

describe('Phase 3 Milestone 3.5A-2 Live Platform Overview', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const ownerUser: SafeUser = {
    id: 'owner1',
    email: 'owner@example.com',
    fullName: 'Owner',
    phone: null,
    countryCode: 'IN',
    roleCode: 'OWNER',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminOverviewComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('AdminOverviewComponent fetches and renders live overview metrics for OWNER', () => {
    authService.setSession('tok', ownerUser);
    const fixture = TestBed.createComponent(AdminOverviewComponent);
    fixture.detectChanges();

    const statusReq = httpMock.expectOne('/api/v1/owner/system-status');
    statusReq.flush({
      success: true,
      data: {
        service: 'gljobfinder-api',
        status: 'ok',
        environment: 'test',
        uptimeSeconds: 10,
        timestamp: new Date().toISOString(),
        database: { status: 'connected', connected: true }
      }
    });

    const req = httpMock.expectOne('/api/v1/owner/overview?days=all');
    req.flush({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        windowDays: 'all',
        users: {
          total: 12,
          active: 11,
          suspended: 1,
          byRole: { CANDIDATE: 8, EMPLOYER: 2, ADMIN: 1 },
          byCountry: [{ countryCode: 'IN', count: 10 }]
        },
        govPosts: {
          total: 4,
          activePublished: 2,
          expired: 1,
          pendingVerification: 1,
          byPostType: { JOB: 2, SCHOLARSHIP: 2 },
          byStatus: { PUBLISHED: 2, PENDING_VERIFICATION: 1, EXPIRED: 1 }
        },
        privateJobs: {
          total: 5,
          activePublished: 3,
          expired: 0,
          pendingVerification: 2,
          byStatus: { PUBLISHED: 3, PENDING_REVIEW: 2 }
        },
        applications: {
          submittedInternal: 3,
          externalApplyClicks: 19,
          externalLinksOpened: 6
        },
        portalMetrics: [
          { portal: 'GOV', label: 'Government Jobs & Info', totalListings: 4, activePublished: 2, pendingVerification: 1 },
          { portal: 'PRIVATE', label: 'Global Private Jobs', totalListings: 5, activePublished: 3, pendingVerification: 2 }
        ],
        recentRegistrations: [
          { id: 'u1', fullName: 'New Candidate', email: 'nc@example.com', roleCode: 'CANDIDATE', status: 'ACTIVE', countryCode: 'IN', isEmailVerified: true, createdAt: new Date().toISOString() }
        ],
        recentAuditActivities: [
          { id: 'a1', actorRole: 'OWNER', action: 'USER_SUSPENDED', resourceType: 'User', resourceId: 'u2', status: 'SUCCESS', createdAt: new Date().toISOString() }
        ]
      }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Live Platform Overview');
    expect(text).toContain('External Apply Clicks: 19');
    expect(text).toContain('New Candidate');
    expect(text).toContain('USER_SUSPENDED');
  });

  it('AdminOverviewComponent does not call owner/overview for delegated ADMIN and renders error state on failure for OWNER', () => {
    authService.setSession('tok', { ...ownerUser, roleCode: 'ADMIN', delegatedPermissions: ['gov:read'] });
    const adminFixture = TestBed.createComponent(AdminOverviewComponent);
    adminFixture.detectChanges();
    httpMock.expectNone('/api/v1/owner/overview?days=all');
    httpMock.expectNone('/api/v1/owner/system-status');

    authService.setSession('tok', ownerUser);
    const ownerFixture = TestBed.createComponent(AdminOverviewComponent);
    ownerFixture.detectChanges();
    httpMock
      .expectOne('/api/v1/owner/system-status')
      .flush({ success: false }, { status: 500, statusText: 'Error' });
    httpMock
      .expectOne('/api/v1/owner/overview?days=all')
      .flush({ success: false, error: { message: 'Overview failed' } }, { status: 500, statusText: 'Error' });
    ownerFixture.detectChanges();
    expect((ownerFixture.nativeElement as HTMLElement).textContent).toContain('Overview failed');
  });
});

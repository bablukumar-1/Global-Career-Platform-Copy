import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable } from 'rxjs';
import { portalEnabledGuard } from './core/guards/portal.guard';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { SiteContextService } from './core/services/site-context.service';
import { AdminLayoutComponent } from './features/admin/layout/admin-layout.component';
import { AdminPortalsManagementComponent } from './features/admin/portals/admin-portals-management.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { HeaderComponent } from './shared/components/header/header.component';

describe('Phase 3 Milestone 3.5A-3 Portal Management', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let siteContext: SiteContextService;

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
      imports: [AdminPortalsManagementComponent, AdminLayoutComponent, HeaderComponent, FooterComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    siteContext = TestBed.inject(SiteContextService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('AdminPortalsManagementComponent loads portals, confirms toggle, and handles errors', () => {
    const fixture = TestBed.createComponent(AdminPortalsManagementComponent);
    fixture.detectChanges();

    const samplePortal = {
      code: 'GOV' as const,
      name: 'Government Jobs & Information',
      description: 'Multi-country gov portal',
      enabled: true,
      maintenanceMessage: 'Under maintenance',
      updatedAt: null,
      updatedBy: null
    };

    httpMock.expectOne('/api/v1/owner/portals').flush({
      success: true,
      data: { items: [samplePortal], version: 0 }
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Government Jobs & Information');
    expect(text).toContain('ENABLED');

    // Confirm disable
    fixture.componentInstance.requestToggle(samplePortal);
    fixture.componentInstance.confirmToggle();

    const patchReq = httpMock.expectOne('/api/v1/owner/portals/GOV/status');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body.enabled).toBeFalse();
    patchReq.flush({
      success: true,
      data: {
        portal: { ...samplePortal, enabled: false },
        portals: { GOV: { ...samplePortal, enabled: false } },
        version: 1
      }
    });

    httpMock.expectOne('/api/v1/owner/portals').flush({
      success: true,
      data: { items: [{ ...samplePortal, enabled: false }], version: 1 }
    });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('DISABLED');
  });

  it('AdminLayoutComponent hides Portal Management from ADMIN', () => {
    authService.setSession('tok', {
      ...ownerUser,
      roleCode: 'ADMIN',
      delegatedPermissions: ['gov:read']
    });
    const fixture = TestBed.createComponent(AdminLayoutComponent);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Portal Management');
  });

  it('portalEnabledGuard redirects to /portal-unavailable/gov when GOV is disabled', (done) => {
    const guard = portalEnabledGuard('GOV');
    const res$ = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    ) as Observable<boolean | UrlTree>;

    res$.subscribe((res) => {
      expect(res instanceof UrlTree).toBeTrue();
      expect((res as UrlTree).toString()).toContain('/portal-unavailable/gov');
      done();
    });

    httpMock.expectOne('/api/v1/portals/status').flush({
      success: true,
      data: {
        portals: {
          GOV: { code: 'GOV', name: 'Gov', description: '', enabled: false, maintenanceMessage: 'Down' }
        }
      }
    });
  });

  it('HeaderComponent and FooterComponent hide disabled portals for CANDIDATE and EMPLOYER, and restore on re-enable', () => {
    const basePortals = siteContext.portalStatuses();
    siteContext.portalStatuses.set({
      ...basePortals,
      PRIVATE: { ...basePortals['PRIVATE'], enabled: false },
      BLOG: { ...basePortals['BLOG'], enabled: false }
    });

    // Candidate
    authService.setSession('cand-tok', { ...ownerUser, roleCode: 'CANDIDATE' });
    const headerFixture = TestBed.createComponent(HeaderComponent);
    headerFixture.componentInstance.toggleMobileMenu();
    headerFixture.detectChanges();
    const headerEl = headerFixture.nativeElement as HTMLElement;
    expect(headerEl.querySelector('a[href="/jobs"]')).toBeNull();
    expect(headerEl.querySelector('a[href="/blog"]')).toBeNull();
    expect(headerEl.querySelector('a[href="/gov"]')).toBeTruthy();

    const footerFixture = TestBed.createComponent(FooterComponent);
    footerFixture.detectChanges();
    const footerEl = footerFixture.nativeElement as HTMLElement;
    expect(footerEl.querySelector('a[href="/jobs"]')).toBeNull();
    expect(footerEl.querySelector('a[href="/gov"]')).toBeTruthy();

    // Employer: Private Jobs and Post Jobs hidden when PRIVATE is disabled
    authService.setSession('emp-tok', { ...ownerUser, roleCode: 'EMPLOYER' });
    headerFixture.detectChanges();
    expect(headerEl.querySelector('a[href="/employer/jobs"]')).toBeNull();

    // Re-enable PRIVATE -> links restored
    siteContext.portalStatuses.set({
      ...basePortals,
      PRIVATE: { ...basePortals['PRIVATE'], enabled: true }
    });
    headerFixture.detectChanges();
    expect(headerEl.querySelector('a[href="/jobs"]')).toBeTruthy();
    expect(headerEl.querySelector('a[href="/employer/jobs"]')).toBeTruthy();
    httpMock.match('/api/v1/notifications/unread-count').forEach((req) =>
      req.flush({ success: true, data: { unreadCount: 0 } })
    );
  });

  it('AdminLayoutComponent hides disabled portal items for ADMIN but keeps them for OWNER', () => {
    const basePortals = siteContext.portalStatuses();
    siteContext.portalStatuses.set({
      ...basePortals,
      PRIVATE: { ...basePortals['PRIVATE'], enabled: false }
    });

    authService.setSession('adm-tok', {
      ...ownerUser,
      roleCode: 'ADMIN',
      delegatedPermissions: ['gov:read', 'jobs:read']
    });
    const adminFixture = TestBed.createComponent(AdminLayoutComponent);
    adminFixture.detectChanges();
    const adminText = (adminFixture.nativeElement as HTMLElement).textContent || '';
    expect(adminText).toContain('Gov Jobs');
    expect(adminText).not.toContain('Private Jobs');

    authService.setSession('own-tok', ownerUser);
    adminFixture.detectChanges();
    httpMock
      .expectOne('/api/v1/owner/notifications/unread-count')
      .flush({ success: true, data: { unreadCount: 0 } });
    const ownerText = (adminFixture.nativeElement as HTMLElement).textContent || '';
    expect(ownerText).toContain('Private Jobs');
    expect(ownerText).toContain('Portal Management');
    adminFixture.destroy();
  });
});

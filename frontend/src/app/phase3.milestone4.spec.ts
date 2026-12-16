import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { PrivateJobRecord } from './core/services/jobs.service';
import { AdminJobsManagementComponent } from './features/admin/jobs/admin-jobs-management.component';
import { DashboardApplicationsComponent } from './features/dashboard/applications/dashboard-applications.component';
import { EmployerJobsComponent } from './features/employer/employer-jobs.component';
import { JobsDetailComponent } from './features/jobs/jobs-detail/jobs-detail.component';
import { JobsLandingComponent } from './features/jobs/jobs-landing/jobs-landing.component';
import { RecommendedJobsComponent } from './features/jobs/recommended-jobs/recommended-jobs.component';
import { RichTextEditorComponent } from './shared/components/rich-text-editor/rich-text-editor.component';

describe('Phase 3 Milestone 4 Private Jobs Portal', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const ownerUser: SafeUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'owner@example.com',
    fullName: 'Owner',
    phone: null,
    roleCode: 'OWNER',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const sampleJob: PrivateJobRecord = {
    _id: 'job1',
    title: 'Senior Angular Engineer',
    slug: 'senior-angular-engineer-123abc',
    employerId: 'emp1',
    companyName: 'Acme Tech',
    description: 'Build modern Angular 19 + Tailwind CSS applications.',
    responsibilities: null,
    requirements: null,
    qualifications: null,
    employmentType: 'FULL_TIME',
    workMode: 'REMOTE',
    experienceMinYears: 3,
    experienceMaxYears: 6,
    salaryMin: 120000,
    salaryMax: 160000,
    salaryCurrency: 'USD',
    skillIds: [],
    categoryId: null,
    countryCode: 'US',
    locationIds: [],
    applyMode: 'EXTERNAL',
    externalApplyUrl: 'https://acme.example.com/jobs/1',
    verificationStatus: 'VERIFIED',
    publicationStatus: 'APPROVED',
    rejectionReason: null,
    publishedAt: new Date().toISOString(),
    expiresAt: null,
    applyClickCount: 0,
    __v: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AppComponent,
        JobsLandingComponent,
        JobsDetailComponent,
        RecommendedJobsComponent,
        DashboardApplicationsComponent,
        EmployerJobsComponent,
        AdminJobsManagementComponent,
        RichTextEditorComponent
      ],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.match((req) => req.url.includes('employer-reviews') || req.url.includes('/reviews')).forEach((r) =>
      r.flush({ success: true, data: { items: [], employer: { ratingAverage: 0, ratingCount: 0 } } })
    );
    httpMock.match((req) => req.url.includes('/api/v1/jobs/admin/employers')).forEach((r) =>
      r.flush({ success: true, data: { items: [] }, meta: { page: 1, limit: 20, total: 0, totalPages: 1 } })
    );
    httpMock.verify();
  });

  it('JobsLandingComponent should fetch lookups and render published job cards across all countries by default', () => {
    const fixture = TestBed.createComponent(JobsLandingComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/categories?page=1&limit=50&portal=PRIVATE').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/skills?page=1&limit=50').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/jobs?page=1&limit=12').flush({
      success: true,
      data: { items: [{ ...sampleJob, publicationStatus: 'PUBLISHED' }] },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Senior Angular Engineer');
    expect(el.querySelector('a[href="/jobs/detail/senior-angular-engineer-123abc"]')).toBeTruthy();
  });

  it('AdminJobsManagementComponent should show Publish button for OWNER on APPROVED+VERIFIED job', () => {
    authService.setSession('owner-tok', ownerUser);
    const fixture = TestBed.createComponent(AdminJobsManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/jobs/admin/list?page=1&limit=20').flush({
      success: true,
      data: { items: [sampleJob], statusCounts: { APPROVED: 1 } },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Senior Angular Engineer');
    expect(text).toContain('Publish');
  });

  it('AppComponent should render Private Jobs ticker alert with Private Jobs -> /jobs and detail route', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/portals/status').flush({
      success: true,
      data: { portals: {} }
    });
    httpMock.expectOne('/api/v1/alerts/ticker?limit=15').flush({
      success: true,
      data: {
        items: [
          {
            id: 'pj1',
            title: 'Senior Angular Engineer',
            postType: 'PRIVATE_JOB',
            portal: 'PRIVATE_JOBS',
            portalLabel: 'Private Jobs',
            portalRoute: '/jobs',
            categoryLabel: 'Private Jobs',
            countryCode: 'US',
            locationLabel: 'Remote',
            publishedAt: new Date().toISOString(),
            route: '/jobs/detail/senior-angular-engineer-123abc'
          }
        ]
      }
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/jobs/detail/senior-angular-engineer-123abc"]')).toBeTruthy();
    expect(el.querySelector('a[href="/jobs"]')?.textContent).toContain('Private Jobs');
  });

  it('AdminJobsManagementComponent View Details should load complete job & employer details', () => {
    authService.setSession('owner-tok', ownerUser);
    const fixture = TestBed.createComponent(AdminJobsManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/jobs/admin/list?page=1&limit=20').flush({
      success: true,
      data: { items: [sampleJob], statusCounts: { APPROVED: 1 } },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    fixture.componentInstance.openDetails(sampleJob);
    httpMock.expectOne('/api/v1/jobs/admin/job1').flush({
      success: true,
      data: {
        job: {
          ...sampleJob,
          employerId: {
            _id: 'emp1',
            companyName: 'Acme Tech',
            slug: 'acme-tech',
            description: 'Cloud company',
            website: null,
            companySize: '11-50',
            countryCode: 'US',
            locationId: null,
            logoUrl: null,
            contactEmail: 'hr@acme.example.com',
            contactPhone: null,
            verificationStatus: 'VERIFIED',
            userId: { fullName: 'Jane Emp', email: 'jane@acme.example.com', status: 'ACTIVE', isEmailVerified: true },
            __v: 0
          }
        },
        auditLogs: [],
        canReadAudit: true
      }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Owner Verification Inspection');
    expect(text).toContain('hr@acme.example.com');
    expect(text).toContain('Not Provided');
  });

  it('RichTextEditorComponent should preserve formatting, toggle preview, and sanitize unsafe HTML', () => {
    const fixture = TestBed.createComponent(RichTextEditorComponent);
    fixture.componentInstance.writeValue('<h2>Role</h2><p>Valid <strong>text</strong></p><script>alert(1)</script>');
    fixture.detectChanges();

    const surface = (fixture.nativeElement as HTMLElement).querySelector('[role="textbox"]') as HTMLElement;
    expect(surface.innerHTML).toContain('<h2>Role</h2>');
    expect(surface.innerHTML).not.toContain('<script>');

    fixture.componentInstance.togglePreview();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Live Preview');
  });

  it('JobsDetailComponent should render formatted rich text HTML safely', () => {
    const fixture = TestBed.createComponent(JobsDetailComponent);
    fixture.detectChanges();
    httpMock.expectOne('/api/v1/jobs/detail/').flush(
      { success: false, error: { message: 'Not found' } },
      { status: 404, statusText: 'Not Found' }
    );

    fixture.componentInstance.loadJob('senior-angular-engineer-123abc');

    httpMock.expectOne('/api/v1/jobs/detail/senior-angular-engineer-123abc').flush({
      success: true,
      data: {
        job: {
          ...sampleJob,
          publicationStatus: 'PUBLISHED',
          description: '<h2>Overview</h2><ul><li>Build UI</li></ul><script>alert(1)</script>'
        }
      }
    });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.rich-content h2')?.textContent).toContain('Overview');
    expect(el.querySelector('.rich-content script')).toBeNull();
  });

  it('RecommendedJobsComponent should display match reasons for authenticated seekers', () => {
    authService.setSession('cand-tok', { ...ownerUser, roleCode: 'CANDIDATE' });
    const fixture = TestBed.createComponent(RecommendedJobsComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/skills?page=1&limit=100').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/locations/IN/nodes?page=1&limit=100').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/jobs/seeker/profile').flush({
      success: true,
      data: { profile: null }
    });
    httpMock.expectOne('/api/v1/jobs/recommended?page=1&limit=12').flush({
      success: true,
      data: {
        profileComplete: true,
        items: [
          {
            job: { ...sampleJob, publicationStatus: 'PUBLISHED' },
            matchScore: 50,
            matchReasons: ['Matching skills: Angular', 'Work mode: REMOTE']
          }
        ]
      },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Match Score: 50');
    expect(text).toContain('Matching skills: Angular');
  });

  it('DashboardApplicationsComponent should show APPLICATION_LINK_OPENED for external clicks', () => {
    const fixture = TestBed.createComponent(DashboardApplicationsComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/jobs/applications/mine?page=1&limit=20').flush({
      success: true,
      data: {
        items: [
          {
            _id: 'app1',
            applyMode: 'EXTERNAL',
            status: 'APPLICATION_LINK_OPENED',
            coverNote: null,
            appliedAt: new Date().toISOString(),
            lastActionAt: new Date().toISOString(),
            jobId: {
              _id: 'job1',
              title: 'Senior Angular Engineer',
              slug: 'senior-angular-engineer-123abc',
              companyName: 'Acme Tech',
              countryCode: 'US',
              employmentType: 'FULL_TIME',
              workMode: 'REMOTE',
              publicationStatus: 'PUBLISHED',
              applyMode: 'EXTERNAL',
              externalApplyUrl: 'https://acme.example.com/jobs/1',
              expiresAt: null
            }
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('APPLICATION_LINK_OPENED');
    expect(text).toContain('Senior Angular Engineer');
  });
});

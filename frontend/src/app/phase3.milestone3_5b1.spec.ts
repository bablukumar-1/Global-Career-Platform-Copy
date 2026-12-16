import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { EmployerApplicantRecord, PrivateJobRecord } from './core/services/jobs.service';
import { SiteContextService } from './core/services/site-context.service';
import { EmployerApplicantsComponent } from './features/employer/applicants/employer-applicants.component';
import { EmployerJobsComponent } from './features/employer/employer-jobs.component';
import { JobsDetailComponent } from './features/jobs/jobs-detail/jobs-detail.component';

describe('Phase 3 Milestone 3.5B-1 Employer Applicant Review & Application Mode', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;
  let siteContext: SiteContextService;

  const employerUser: SafeUser = {
    id: 'emp-user-1',
    email: 'employer@example.com',
    fullName: 'Employer Rep',
    phone: null,
    roleCode: 'EMPLOYER',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const candidateUser: SafeUser = {
    id: 'cand-user-1',
    email: 'candidate@example.com',
    fullName: 'Candidate One',
    phone: null,
    roleCode: 'CANDIDATE',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const internalJob: PrivateJobRecord = {
    _id: 'job-internal-1',
    title: 'Full Stack Engineer',
    slug: 'full-stack-engineer-101',
    employerId: 'emp1',
    companyName: 'Acme Tech',
    description: 'Build full stack features.',
    responsibilities: null,
    requirements: null,
    qualifications: null,
    employmentType: 'FULL_TIME',
    workMode: 'REMOTE',
    experienceMinYears: 2,
    experienceMaxYears: 5,
    salaryMin: 90000,
    salaryMax: 130000,
    salaryCurrency: 'USD',
    skillIds: [],
    categoryId: { _id: 'cat1', name: 'Engineering', slug: 'engineering' },
    countryCode: 'US',
    locationIds: [],
    applyMode: 'INTERNAL',
    externalApplyUrl: null,
    verificationStatus: 'VERIFIED',
    publicationStatus: 'PUBLISHED',
    rejectionReason: null,
    publishedAt: new Date().toISOString(),
    expiresAt: null,
    applyClickCount: 0,
    applicantCount: 3,
    auditHistory: [],
    __v: 0
  };

  const sampleApplicant: EmployerApplicantRecord = {
    _id: 'app-1',
    applyMode: 'INTERNAL',
    status: 'SUBMITTED',
    coverNote: 'Excited to contribute to Acme Tech.',
    employerNote: null,
    appliedAt: new Date().toISOString(),
    lastActionAt: new Date().toISOString(),
    reviewedAt: null,
    statusHistory: [
      {
        status: 'SUBMITTED',
        actorRole: 'CANDIDATE',
        at: new Date().toISOString()
      }
    ],
    __v: 0,
    jobId: {
      _id: internalJob._id,
      title: internalJob.title,
      slug: internalJob.slug,
      countryCode: 'US',
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE'
    },
    userId: {
      _id: candidateUser.id,
      fullName: candidateUser.fullName,
      email: candidateUser.email,
      countryCode: 'US',
      isEmailVerified: true
    },
    candidateProfile: {
      qualifications: 'B.S. Computer Science',
      experienceYears: 4,
      preferredCountries: ['US'],
      skillIds: [{ _id: 'skill1', name: 'Angular' }]
    }
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    siteContext = TestBed.inject(SiteContextService);
  });

  afterEach(() => {
    httpMock.match((req) => req.url.includes('/reviews')).forEach((r) =>
      r.flush({ success: true, data: { items: [], employer: { ratingAverage: 0, ratingCount: 0 } } })
    );
    httpMock.match((req) => req.url.includes('/api/v1/jobs/liked/mine')).forEach((r) =>
      r.flush({ success: true, data: { items: [], likedJobIds: [] }, meta: { page: 1, limit: 50, total: 0, totalPages: 1 } })
    );
    httpMock.verify();
  });

  it('registers /employer/applicants route with EMPLOYER role guard', () => {
    const applicantsRoute = routes.find((r) => r.path === 'employer/applicants');
    expect(applicantsRoute).toBeTruthy();
    expect(applicantsRoute?.canActivate?.length).toBe(2);
  });

  it('allows EmployerJobsComponent to select INTERNAL vs EXTERNAL applyMode and reflects PRIVATE portal disabled state', () => {
    authService.currentUser.set(employerUser);
    siteContext.portalStatuses.set({
      GOV: { code: 'GOV', name: 'Government Jobs', description: '', enabled: true, maintenanceMessage: '' },
      PRIVATE: { code: 'PRIVATE', name: 'Global Private Jobs', description: '', enabled: true, maintenanceMessage: '' },
      FREELANCE: { code: 'FREELANCE', name: 'Freelancing', description: '', enabled: true, maintenanceMessage: '' },
      TOOLS: { code: 'TOOLS', name: 'Career Tools', description: '', enabled: true, maintenanceMessage: '' },
      BLOG: { code: 'BLOG', name: 'Career Blog', description: '', enabled: true, maintenanceMessage: '' }
    });

    const fixture = TestBed.createComponent(EmployerJobsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/jobs/employer/overview').flush({
      data: {
        overview: {
          hasProfile: true,
          activeJobs: 1,
          totalJobs: 1,
          pendingReviewJobs: 0,
          draftJobs: 0,
          totalApplicants: 3,
          newApplicants: 1,
          underReviewApplicants: 1,
          shortlistedApplicants: 1,
          hiredApplicants: 0
        }
      }
    });
    httpMock.expectOne('/api/v1/jobs/employer/profile').flush({
      data: {
        employer: {
          _id: 'emp1',
          companyName: 'Acme Tech',
          slug: 'acme-tech',
          description: 'Tech',
          website: null,
          companySize: null,
          countryCode: 'US',
          locationId: null,
          logoUrl: null,
          contactEmail: null,
          contactPhone: null,
          verificationStatus: 'VERIFIED',
          __v: 0
        }
      }
    });
    httpMock.expectOne('/api/v1/jobs/employer/mine?page=1&limit=20').flush({
      data: { items: [internalJob] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Review Applicants');
    expect(fixture.nativeElement.textContent).toContain('Applicants (3)');

    // Default EXTERNAL mode requires externalApplyUrl
    expect(component.jobForm.controls.applyMode.value).toBe('EXTERNAL');
    expect(component.jobForm.controls.externalApplyUrl.hasError('required')).toBeTrue();

    // Switching to INTERNAL clears externalApplyUrl requirement
    component.jobForm.controls.applyMode.setValue('INTERNAL');
    fixture.detectChanges();
    expect(component.jobForm.controls.externalApplyUrl.hasError('required')).toBeFalse();
    expect(component.jobForm.controls.externalApplyUrl.value).toBe('');

    // Disabling PRIVATE portal exposes disabled notice
    siteContext.portalStatuses.update((prev) => ({
      ...prev,
      PRIVATE: { ...prev['PRIVATE'], enabled: false }
    }));
    fixture.detectChanges();
    expect(siteContext.isPortalEnabled('PRIVATE')).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Global Private Jobs is currently disabled');
  });

  it('loads applicants, opens detail modal, and submits status review in EmployerApplicantsComponent', () => {
    authService.currentUser.set(employerUser);
    const route = TestBed.inject(ActivatedRoute);
    spyOn(route.snapshot.queryParamMap, 'get').and.returnValue(null);

    const fixture = TestBed.createComponent(EmployerApplicantsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/jobs/employer/mine?page=1&limit=20').flush({
      data: { items: [internalJob] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/jobs/employer/applicants?page=1&limit=20').flush({
      data: { items: [sampleApplicant] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Candidate One');
    expect(fixture.nativeElement.textContent).toContain('Full Stack Engineer');

    // Open detail modal
    component.openApplicantDetail(sampleApplicant);
    httpMock.expectOne(`/api/v1/jobs/employer/applicants/${sampleApplicant._id}`).flush({
      data: { application: sampleApplicant }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Excited to contribute to Acme Tech.');
    expect(fixture.nativeElement.textContent).toContain('B.S. Computer Science');

    // Submit status update
    component.reviewForm.patchValue({
      status: 'SHORTLISTED',
      employerNote: 'Great Angular portfolio'
    });
    component.submitStatusReview();

    const patchReq = httpMock.expectOne(`/api/v1/jobs/employer/applicants/${sampleApplicant._id}/status`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      status: 'SHORTLISTED',
      employerNote: 'Great Angular portfolio',
      version: 0
    });

    const updatedApplicant: EmployerApplicantRecord = {
      ...sampleApplicant,
      status: 'SHORTLISTED',
      employerNote: 'Great Angular portfolio',
      __v: 1
    };
    patchReq.flush({ data: { application: updatedApplicant } });

    // Refreshes list after save
    httpMock.expectOne('/api/v1/jobs/employer/applicants?page=1&limit=20').flush({
      data: { items: [updatedApplicant] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(component.notice()).toContain('SHORTLISTED');
  });

  it('submits internal job application with optional coverNote from JobsDetailComponent', () => {
    authService.currentUser.set(candidateUser);

    const fixture = TestBed.createComponent(JobsDetailComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/saved-items/ids').flush({
      success: true,
      data: { jobIds: [], govPostIds: [] }
    });
    httpMock.expectOne('/api/v1/jobs/detail/').flush({
      data: { job: internalJob }
    });
    fixture.detectChanges();

    component.coverNote.set('I have 4 years of Angular experience.');
    component.onApplyClick(internalJob);

    const applyReq = httpMock.expectOne(`/api/v1/jobs/detail/${internalJob.slug}/apply`);
    expect(applyReq.request.method).toBe('POST');
    expect(applyReq.request.body).toEqual({ coverNote: 'I have 4 years of Angular experience.' });
    applyReq.flush({
      data: {
        application: {
          _id: 'app-new',
          applyMode: 'INTERNAL',
          status: 'SUBMITTED',
          coverNote: 'I have 4 years of Angular experience.',
          appliedAt: new Date().toISOString(),
          lastActionAt: new Date().toISOString(),
          jobId: null
        }
      }
    });
    fixture.detectChanges();

    expect(component.applyClickMessage()).toContain('Application submitted');
    expect(component.coverNote()).toBe('');
  });
});

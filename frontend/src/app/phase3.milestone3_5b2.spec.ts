import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { GovPostRecord } from './core/services/gov.service';
import { PrivateJobRecord } from './core/services/jobs.service';
import { SavedItemRecord } from './core/services/saved-items.service';
import { DashboardSavedItemsComponent } from './features/dashboard/saved-items/dashboard-saved-items.component';
import { GovDetailComponent } from './features/gov/gov-detail/gov-detail.component';
import { JobsDetailComponent } from './features/jobs/jobs-detail/jobs-detail.component';
import { ListingCardComponent, ListingCardData } from './shared/components/listing-card/listing-card.component';

describe('Phase 3 Milestone 3.5B-2 Saved Jobs & Government Posts', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const candidateUser: SafeUser = {
    id: 'cand-1',
    email: 'cand@example.com',
    fullName: 'Candidate User',
    phone: null,
    roleCode: 'CANDIDATE',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const sampleJob: PrivateJobRecord = {
    _id: 'job-1',
    title: 'Cloud Architect',
    slug: 'cloud-architect',
    employerId: 'emp-1',
    companyName: 'CloudScale',
    description: '<p>Architect multi-region cloud systems.</p>',
    responsibilities: null,
    requirements: null,
    qualifications: null,
    employmentType: 'FULL_TIME',
    workMode: 'REMOTE',
    experienceMinYears: 5,
    experienceMaxYears: 9,
    salaryMin: 140000,
    salaryMax: 180000,
    salaryCurrency: 'USD',
    skillIds: [],
    categoryId: null,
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
    auditHistory: [],
    __v: 0
  };

  const sampleGovPost: GovPostRecord = {
    _id: 'gov-1',
    postType: 'RESULT',
    title: 'UPSC Mains Result 2026',
    slug: 'upsc-mains-result-2026',
    departmentName: 'UPSC',
    countryCode: 'IN',
    isNational: true,
    locationIds: [],
    vacancyCount: null,
    qualification: 'Graduate',
    eligibilityCriteria: null,
    ageLimit: null,
    salaryPayScale: null,
    applicationFee: null,
    applicationStartDate: null,
    lastDate: null,
    examDate: null,
    notificationDate: null,
    officialNotificationUrl: 'https://upsc.gov.in/result',
    officialApplicationUrl: null,
    sourceOrganization: 'UPSC',
    sourceUrl: 'https://upsc.gov.in/result',
    verificationStatus: 'PUBLISHED',
    verifiedAt: new Date().toISOString(),
    verifiedBy: null,
    rejectionReason: null,
    publishedAt: new Date().toISOString(),
    expiresAt: null,
    __v: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.match((req) => req.url.includes('/reviews')).forEach((r) =>
      r.flush({ success: true, data: { items: [], employer: { ratingAverage: 0, ratingCount: 0 } } })
    );
    httpMock.verify();
  });

  it('registers /dashboard/saved-items route with authGuard', () => {
    const savedRoute = routes.find((r) => r.path === 'dashboard/saved-items');
    expect(savedRoute).toBeTruthy();
    expect(savedRoute?.canActivate?.length).toBe(1);
  });

  it('prompts guest to sign in when clicking Save on ListingCardComponent', () => {
    authService.currentUser.set(null);

    const card: ListingCardData = {
      itemType: 'JOB',
      itemId: sampleJob._id,
      title: sampleJob.title,
      organization: sampleJob.companyName,
      portalLabel: 'Private Jobs',
      countryCode: 'US',
      locationLabel: 'Remote',
      route: `/jobs/detail/${sampleJob.slug}`
    };

    const fixture = TestBed.createComponent(ListingCardComponent);
    fixture.componentInstance.item = card;
    fixture.detectChanges();

    fixture.componentInstance.onToggleSave();
    fixture.detectChanges();

    expect(fixture.componentInstance.guestPrompt()).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('sign in');
  });

  it('allows authenticated user to save and unsave a listing from ListingCardComponent', () => {
    authService.currentUser.set(candidateUser);

    const card: ListingCardData = {
      itemType: 'JOB',
      itemId: sampleJob._id,
      title: sampleJob.title,
      organization: sampleJob.companyName,
      portalLabel: 'Private Jobs',
      countryCode: 'US',
      locationLabel: 'Remote',
      route: `/jobs/detail/${sampleJob.slug}`
    };

    const fixture = TestBed.createComponent(ListingCardComponent);
    fixture.componentInstance.item = card;
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/saved-items/ids').flush({
      success: true,
      data: { jobIds: [], govPostIds: [] }
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.isSaved()).toBeFalse();

    // Save
    fixture.componentInstance.onToggleSave();
    const postReq = httpMock.expectOne('/api/v1/saved-items');
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual({ itemType: 'JOB', itemId: sampleJob._id });
    postReq.flush({ success: true, data: { savedItem: { _id: 'saved-1' }, alreadySaved: false } });
    fixture.detectChanges();

    expect(fixture.componentInstance.isSaved()).toBeTrue();

    // Unsave
    fixture.componentInstance.onToggleSave();
    const delReq = httpMock.expectOne(
      `/api/v1/saved-items?itemType=JOB&itemId=${sampleJob._id}`
    );
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush({ success: true, data: { removed: true, id: 'saved-1' } });
    fixture.detectChanges();

    expect(fixture.componentInstance.isSaved()).toBeFalse();
  });

  it('loads, filters, and removes saved items in DashboardSavedItemsComponent', () => {
    authService.currentUser.set(candidateUser);

    const savedRecords: SavedItemRecord[] = [
      {
        _id: 'saved-job-1',
        itemType: 'JOB',
        portalCode: 'PRIVATE',
        savedAt: new Date().toISOString(),
        listing: {
          _id: sampleJob._id,
          title: sampleJob.title,
          slug: sampleJob.slug,
          countryCode: 'US',
          companyName: sampleJob.companyName
        }
      },
      {
        _id: 'saved-gov-1',
        itemType: 'GOV_POST',
        portalCode: 'GOV',
        savedAt: new Date().toISOString(),
        listing: {
          _id: sampleGovPost._id,
          title: sampleGovPost.title,
          slug: sampleGovPost.slug,
          countryCode: 'IN',
          departmentName: sampleGovPost.departmentName,
          postType: 'RESULT'
        }
      }
    ];

    const fixture = TestBed.createComponent(DashboardSavedItemsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/saved-items?page=1&limit=20').flush({
      success: true,
      data: { items: savedRecords, disabledPortals: [] },
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Cloud Architect');
    expect(fixture.nativeElement.textContent).toContain('UPSC Mains Result 2026');

    // Filter to GOV_POST
    component.setFilter('GOV_POST');
    httpMock.expectOne('/api/v1/saved-items?page=1&limit=20&itemType=GOV_POST').flush({
      success: true,
      data: { items: [savedRecords[1]], disabledPortals: [] },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(component.items().length).toBe(1);
    expect(component.getListingRoute(savedRecords[1])).toBe('/gov/in/results/upsc-mains-result-2026');

    // Remove item
    component.removeItem(savedRecords[1]);
    const delReq = httpMock.expectOne('/api/v1/saved-items/saved-gov-1');
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush({ success: true, data: { removed: true } });

    httpMock.expectOne('/api/v1/saved-items?page=1&limit=20&itemType=GOV_POST').flush({
      success: true,
      data: { items: [], disabledPortals: [] },
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
    });
    fixture.detectChanges();

    expect(component.notice()).toContain('Removed');
  });

  it('toggles save on JobsDetailComponent and GovDetailComponent and prompts guests', () => {
    authService.currentUser.set(null);

    const jobDetailFixture = TestBed.createComponent(JobsDetailComponent);
    jobDetailFixture.detectChanges();
    httpMock.expectOne('/api/v1/jobs/detail/').flush({ data: { job: sampleJob } });
    jobDetailFixture.detectChanges();

    jobDetailFixture.componentInstance.onToggleSave(sampleJob._id);
    jobDetailFixture.detectChanges();
    expect(jobDetailFixture.componentInstance.saveGuestPrompt()).toBeTrue();

    const govDetailFixture = TestBed.createComponent(GovDetailComponent);
    govDetailFixture.detectChanges();
    httpMock.expectOne('/api/v1/gov/posts/IN/JOB/').flush({ data: { post: sampleGovPost } });
    govDetailFixture.detectChanges();

    govDetailFixture.componentInstance.onToggleSave(sampleGovPost._id);
    govDetailFixture.detectChanges();
    expect(govDetailFixture.componentInstance.saveGuestPrompt()).toBeTrue();
  });
});

import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { GovPostRecord } from './core/services/gov.service';
import { AdminGovManagementComponent } from './features/admin/gov/admin-gov-management.component';
import { GovDetailComponent } from './features/gov/gov-detail/gov-detail.component';
import { GovLandingComponent } from './features/gov/gov-landing/gov-landing.component';
import { GovListComponent } from './features/gov/gov-list/gov-list.component';

describe('Phase 3 Milestone 3 Government Portal', () => {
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

  const sampleVerifiedPost: GovPostRecord = {
    _id: 'gov1',
    postType: 'JOB',
    title: 'Civil Services Examination 2026',
    slug: 'civil-services-examination-2026',
    departmentName: 'Union Public Service Commission',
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
    officialNotificationUrl: 'https://upsc.gov.in',
    officialApplicationUrl: 'https://upsconline.nic.in',
    sourceOrganization: 'UPSC',
    sourceUrl: 'https://upsc.gov.in',
    verificationStatus: 'VERIFIED',
    verifiedAt: new Date().toISOString(),
    verifiedBy: null,
    rejectionReason: null,
    publishedAt: null,
    expiresAt: null,
    __v: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        GovLandingComponent,
        GovListComponent,
        GovDetailComponent,
        AdminGovManagementComponent
      ],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('GovLandingComponent should render 8 portal modules and empty state when no listings exist', () => {
    const fixture = TestBed.createComponent(GovLandingComponent);
    fixture.detectChanges();

    const tabReq = httpMock.expectOne('/api/v1/gov/posts?page=1&limit=15&countryCode=IN&postType=JOB&sort=latest');
    tabReq.flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 15, total: 0, totalPages: 1 }
    });

    const latestReq = httpMock.expectOne('/api/v1/gov/posts?page=1&limit=6&countryCode=IN&sort=latest');
    latestReq.flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 6, total: 0, totalPages: 1 }
    });

    const deadlineReq = httpMock.expectOne('/api/v1/gov/posts?page=1&limit=4&countryCode=IN&sort=deadline');
    deadlineReq.flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 4, total: 0, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    for (const label of [
      'Government Jobs',
      'Results',
      'Admit Cards',
      'Answer Keys',
      'Scholarships',
      'Admissions',
      'Exam Calendar',
      'Notifications'
    ]) {
      expect(text).toContain(label);
    }
    expect(text).toContain('No verified listings published yet');
  });

  it('GovListComponent should fetch listings and location nodes', () => {
    const fixture = TestBed.createComponent(GovListComponent);
    fixture.detectChanges();

    const locReq = httpMock.expectOne('/api/v1/locations/IN/nodes?page=1&limit=100');
    locReq.flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });

    const postsReq = httpMock.expectOne(
      '/api/v1/gov/posts?page=1&limit=12&countryCode=IN&postType=JOB&sort=latest'
    );
    postsReq.flush({
      success: true,
      data: { items: [{ ...sampleVerifiedPost, verificationStatus: 'PUBLISHED' }] },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Civil Services Examination 2026'
    );
  });

  it('AdminGovManagementComponent should show Publish button for OWNER on VERIFIED listing', () => {
    authService.setSession('owner-tok', ownerUser);
    const fixture = TestBed.createComponent(AdminGovManagementComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne('/api/v1/gov/admin/posts?page=1&limit=20');
    req.flush({
      success: true,
      data: {
        items: [sampleVerifiedPost],
        statusCounts: { VERIFIED: 1 }
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Civil Services Examination 2026');
    expect(text).toContain('Publish');
  });
});

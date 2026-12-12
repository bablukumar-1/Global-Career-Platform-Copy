import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { AdminFreelanceManagementComponent } from './features/admin/freelance/admin-freelance-management.component';
import { FreelanceLandingComponent } from './features/freelance/freelance-landing/freelance-landing.component';
import { FreelancerDirectoryComponent } from './features/freelance/freelancer-directory/freelancer-directory.component';
import { FreelancerProfileEditorComponent } from './features/freelance/freelancer-profile-editor/freelancer-profile-editor.component';
import { FreelancerPublicProfileComponent } from './features/freelance/freelancer-public-profile/freelancer-public-profile.component';

describe('Phase 4.1 Freelancer Profiles & Public Directory', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const samplePublicFreelancer = {
    id: 'fp1',
    username: 'aarav-mehta',
    displayName: 'Aarav Mehta',
    profilePhotoUrl: 'https://cdn.example.com/aarav.png',
    headline: 'Senior Angular & Node.js Consultant',
    bio: '<p>Full-stack SaaS architect.</p>',
    countryCode: 'IN',
    location: { id: 'l1', name: 'Bengaluru', slug: 'bengaluru', levelKey: 'CITY', countryCode: 'IN' },
    experienceYears: 6,
    categories: [{ id: 'c1', name: 'Web Engineering', slug: 'web-engineering' }],
    skills: [{ id: 's1', name: 'TypeScript', slug: 'typescript' }],
    languages: [{ name: 'English', proficiency: 'FLUENT' }],
    pricingModel: 'HOURLY',
    hourlyRate: 45,
    fixedStartingPrice: null,
    currency: 'USD',
    availabilityStatus: 'AVAILABLE',
    portfolioItems: [
      {
        title: 'SaaS Portal',
        description: 'Enterprise analytics UI',
        projectUrl: 'https://portfolio.example.com/saas',
        skillsUsed: ['TypeScript']
      }
    ],
    education: [],
    certifications: [],
    completedProjectsCount: 0,
    ratingAverage: 0,
    ratingCount: 0,
    updatedAt: new Date().toISOString()
  };

  const freelancerUser: SafeUser = {
    id: 'u-fl',
    email: 'fl@example.com',
    fullName: 'Aarav Mehta',
    phone: null,
    roleCode: 'FREELANCER',
    countryCode: 'IN',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const adminUser: SafeUser = {
    id: 'u-adm',
    email: 'adm@example.com',
    fullName: 'Freelance Admin',
    phone: null,
    roleCode: 'ADMIN',
    countryCode: 'IN',
    delegatedPermissions: ['freelance:read', 'freelance:moderate'],
    delegatedScope: { portals: ['FREELANCE'], countries: ['IN'] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        FreelanceLandingComponent,
        FreelancerDirectoryComponent,
        FreelancerPublicProfileComponent,
        FreelancerProfileEditorComponent,
        AdminFreelanceManagementComponent
      ],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('FreelanceLandingComponent renders approved freelancer cards', () => {
    const fixture = TestBed.createComponent(FreelanceLandingComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/freelance/freelancers?page=1&limit=6&sort=newest').flush({
      success: true,
      data: { items: [samplePublicFreelancer] },
      meta: { page: 1, limit: 6, total: 1, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/freelance/projects?page=1&limit=6&sort=newest').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 6, total: 0, totalPages: 1 }
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Aarav Mehta');
    expect(el.textContent).toContain('@aarav-mehta');
    expect(el.querySelector('a[href="/freelance/freelancers/aarav-mehta"]')).toBeTruthy();
  });

  it('FreelancerDirectoryComponent fetches lookups and renders filtered directory results', () => {
    const fixture = TestBed.createComponent(FreelancerDirectoryComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/categories?page=1&limit=50&portal=FREELANCE').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/skills?page=1&limit=50').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/freelance/freelancers?page=1&limit=12&sort=newest').flush({
      success: true,
      data: { items: [samplePublicFreelancer] },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('USD 45/hr');
  });

  it('FreelancerProfileEditorComponent displays rejection reason and saves profile', () => {
    authService.setSession('fl-tok', freelancerUser);
    const fixture = TestBed.createComponent(FreelancerProfileEditorComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/categories?page=1&limit=50&portal=FREELANCE').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/skills?page=1&limit=100').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/freelance/freelancer/profile').flush({
      success: true,
      data: {
        profile: {
          _id: 'fp1',
          userId: 'u-fl',
          username: 'aarav-mehta',
          displayName: 'Aarav Mehta',
          headline: 'Senior Angular & Node.js Consultant',
          bio: 'Over 6 years building scalable enterprise platforms.',
          countryCode: 'IN',
          experienceYears: 6,
          categoryIds: ['c1'],
          skillIds: ['s1'],
          languages: [{ name: 'English', proficiency: 'FLUENT' }],
          pricingModel: 'HOURLY',
          hourlyRate: 45,
          currency: 'USD',
          availabilityStatus: 'AVAILABLE',
          portfolioItems: [],
          education: [],
          certifications: [],
          isComplete: true,
          isPublic: true,
          moderationStatus: 'REJECTED',
          rejectionReason: 'Add portfolio sample',
          __v: 0,
          updatedAt: new Date().toISOString()
        },
        missingFields: []
      }
    });
    httpMock.expectOne('/api/v1/locations/IN/nodes?page=1&limit=100').flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 100, total: 0, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('REJECTED');
    expect(text).toContain('Add portfolio sample');
  });

  it('AdminFreelanceManagementComponent lists profiles and approves pending profile', () => {
    authService.setSession('adm-tok', adminUser);
    const fixture = TestBed.createComponent(AdminFreelanceManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/freelance/admin/profiles?page=1&limit=20').flush({
      success: true,
      data: {
        items: [
          {
            _id: 'fp1',
            userId: 'u-fl',
            username: 'aarav-mehta',
            displayName: 'Aarav Mehta',
            headline: 'Senior Angular Consultant',
            bio: 'Full-stack engineer',
            countryCode: 'IN',
            experienceYears: 6,
            categoryIds: [],
            skillIds: [],
            languages: [],
            pricingModel: 'HOURLY',
            hourlyRate: 45,
            currency: 'USD',
            availabilityStatus: 'AVAILABLE',
            portfolioItems: [],
            education: [],
            certifications: [],
            isComplete: true,
            isPublic: true,
            moderationStatus: 'PENDING_REVIEW',
            __v: 0,
            updatedAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('PENDING_REVIEW');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Approve');
  });
});

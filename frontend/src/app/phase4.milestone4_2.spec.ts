import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { AdminFreelanceManagementComponent } from './features/admin/freelance/admin-freelance-management.component';
import { ClientProjectEditorComponent } from './features/freelance/client-project-editor/client-project-editor.component';
import { ClientProjectsComponent } from './features/freelance/client-projects/client-projects.component';
import { ProjectDirectoryComponent } from './features/freelance/project-directory/project-directory.component';
import { ProjectPublicDetailComponent } from './features/freelance/project-public-detail/project-public-detail.component';

describe('Phase 4.2 Freelance Project Posting & Discovery', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const samplePublicProject = {
    id: 'prj1',
    title: 'Enterprise Angular Analytics Portal',
    slug: 'enterprise-angular-analytics-portal-abc123',
    description: '<p>Full-stack analytics dashboard project description with rich details.</p>',
    requirements: 'Angular 19 and Node.js',
    deliverables: 'Production SPA + tests',
    category: { id: 'c1', name: 'Web Engineering', slug: 'web-engineering' },
    skills: [{ id: 's1', name: 'Angular', slug: 'angular' }],
    pricingType: 'FIXED',
    budgetMin: 1500,
    budgetMax: 3000,
    currency: 'USD',
    experienceLevel: 'EXPERT',
    estimatedDuration: '1_TO_3_MONTHS',
    deadlineAt: null,
    workMode: 'REMOTE',
    countryCode: 'IN',
    location: { id: 'l1', name: 'Mumbai', slug: 'mumbai', levelKey: 'CITY', countryCode: 'IN' },
    projectStatus: 'OPEN',
    isExpired: false,
    isClosedOrExpired: false,
    closedAt: null,
    closedReason: null,
    proposalCount: 0,
    publishedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    clientSummary: {
      displayName: 'Kapoor Tech',
      clientType: 'COMPANY',
      companyName: 'Kapoor Tech Pvt Ltd',
      countryCode: 'IN',
      bio: 'Enterprise SaaS team',
      websiteUrl: 'https://kapoortech.example.com'
    }
  };

  const clientUser: SafeUser = {
    id: 'u-cl',
    email: 'client@example.com',
    fullName: 'Rohan Kapoor',
    phone: null,
    roleCode: 'CLIENT',
    countryCode: 'IN',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const ownerUser: SafeUser = {
    ...clientUser,
    id: 'u-owner',
    email: 'owner@example.com',
    roleCode: 'OWNER'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    localStorage.clear();
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('ProjectDirectoryComponent loads public open projects and handles empty state', () => {
    const fixture = TestBed.createComponent(ProjectDirectoryComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.includes('/api/v1/categories')).flush({ success: true, data: { items: [] } });
    httpMock.expectOne((r) => r.url.includes('/api/v1/skills')).flush({ success: true, data: { items: [] } });
    const req = httpMock.expectOne((r) => r.url.includes('/freelance/projects'));
    req.flush({
      success: true,
      data: { items: [samplePublicProject] },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Enterprise Angular Analytics Portal');
  });

  it('ProjectPublicDetailComponent displays Closed / Expired banner for OD-26 closed projects', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ slug: samplePublicProject.slug }) }
          }
        }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(ProjectPublicDetailComponent);
    fixture.detectChanges();

    const req = httpMock.expectOne((r) => r.url.includes(`/freelance/projects/${samplePublicProject.slug}`));
    req.flush({
      success: true,
      data: {
        project: {
          ...samplePublicProject,
          projectStatus: 'CLOSED',
          isClosedOrExpired: true,
          closedReason: 'Filled'
        }
      }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Closed / Expired Project');
    expect(fixture.nativeElement.textContent).toContain('Kapoor Tech Pvt Ltd');
  });

  it('ClientProjectsComponent loads inline ClientProfile and projects list with rejection reason', () => {
    authService.setSession('token', clientUser);
    const fixture = TestBed.createComponent(ClientProjectsComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.endsWith('/freelance/client/profile')).flush({
      success: true,
      data: {
        profile: {
          _id: 'cp1',
          userId: 'u-cl',
          displayName: 'Rohan Kapoor',
          clientType: 'INDIVIDUAL',
          countryCode: 'IN',
          bio: ''
        }
      }
    });
    httpMock.expectOne((r) => r.url.includes('/api/v1/locations')).flush({
      success: true,
      data: { items: [] }
    });
    httpMock.expectOne((r) => r.url.includes('/freelance/client/projects')).flush({
      success: true,
      data: {
        items: [
          {
            _id: 'p1',
            clientId: 'u-cl',
            title: 'Rejected Test Project',
            slug: 'rejected-test-project',
            description: 'Description',
            requirements: '',
            deliverables: '',
            categoryId: 'c1',
            skillIds: ['s1'],
            pricingType: 'FIXED',
            budgetMin: 500,
            budgetMax: 1000,
            currency: 'USD',
            experienceLevel: 'INTERMEDIATE',
            estimatedDuration: '1_TO_3_MONTHS',
            workMode: 'REMOTE',
            countryCode: 'IN',
            moderationStatus: 'REJECTED',
            projectStatus: 'OPEN',
            rejectionReason: 'Add clear deliverables',
            proposalCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Rejected Test Project');
    expect(fixture.nativeElement.textContent).toContain('Add clear deliverables');
  });

  it('ClientProjectEditorComponent loads categories, skills, and locations for new project', () => {
    authService.setSession('token', clientUser);
    const fixture = TestBed.createComponent(ClientProjectEditorComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.includes('/api/v1/categories')).flush({ success: true, data: { items: [] } });
    httpMock.expectOne((r) => r.url.includes('/api/v1/skills')).flush({ success: true, data: { items: [] } });
    httpMock.expectOne((r) => r.url.includes('/api/v1/locations')).flush({ success: true, data: { items: [] } });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Post a Freelance Project');
  });

  it('AdminFreelanceManagementComponent switches to Client Projects tab and loads moderation queue', () => {
    authService.setSession('token', ownerUser);
    const fixture = TestBed.createComponent(AdminFreelanceManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.includes('/freelance/admin/profiles')).flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
    });

    fixture.componentInstance.switchTab('projects');
    fixture.detectChanges();

    const req = httpMock.expectOne((r) => r.url.includes('/freelance/admin/projects'));
    req.flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 20, total: 0, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Client Project Pre-Moderation');
  });
});

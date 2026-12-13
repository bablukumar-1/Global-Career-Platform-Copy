import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { AdminFreelanceManagementComponent } from './features/admin/freelance/admin-freelance-management.component';
import { FreelancerPublicProfileComponent } from './features/freelance/freelancer-public-profile/freelancer-public-profile.component';
import { ProjectWorkspaceComponent } from './features/freelance/project-workspace/project-workspace.component';

describe('Phase 4.5 Double-Blind Ratings & Reviews', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ProjectWorkspaceComponent,
        FreelancerPublicProfileComponent,
        AdminFreelanceManagementComponent
      ],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ projectId: 'prj45', username: 'fl45' }) },
            paramMap: of(convertToParamMap({ projectId: 'prj45', username: 'fl45' }))
          }
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('ProjectWorkspaceComponent loads double-blind review state on COMPLETED projects', () => {
    authService.setSession('tok', {
      id: 'u-cl1',
      email: 'client@example.com',
      fullName: 'Client',
      phone: null,
      countryCode: 'IN',
      roleCode: 'CLIENT',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });

    const fixture = TestBed.createComponent(ProjectWorkspaceComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/freelance/workspace/prj45').flush({
      success: true,
      data: {
        workspace: {
          id: 'prj45',
          title: 'Completed Build',
          slug: 'completed-build',
          pricingType: 'FIXED',
          budgetMin: 1000,
          budgetMax: 2000,
          currency: 'USD',
          workMode: 'REMOTE',
          countryCode: 'IN',
          projectStatus: 'COMPLETED',
          lifecycleStage: 'ACTIVE',
          isOverdue: false,
          deadlineAt: null,
          startedAt: null,
          completionRequestedAt: null,
          completionNote: null,
          completionDeliverables: [],
          completedAt: new Date().toISOString(),
          cancellationRequestedBy: null,
          cancellationRequestedAt: null,
          cancellationReason: null,
          closedAt: null,
          closedReason: null,
          disputeStatus: 'NONE',
          disputeReason: null,
          disputeOpenedBy: null,
          disputeOpenedAt: null,
          disputeResolutionNote: null,
          disputeResolvedAt: null,
          activityLog: [],
          viewerRole: 'CLIENT',
          matchedCounterparty: null,
          __v: 2
        }
      }
    });

    httpMock.expectOne('/api/v1/freelance/workspace/prj45/reviews').flush({
      success: true,
      data: {
        projectId: 'prj45',
        projectStatus: 'COMPLETED',
        completedAt: new Date().toISOString(),
        revealAt: new Date(Date.now() + 7 * 86400000).toISOString(),
        canSubmit: true,
        canEdit: false,
        myReview: null,
        counterpartyReview: {
          submitted: true,
          blindStatus: 'BLIND_PENDING',
          revealAt: new Date(Date.now() + 7 * 86400000).toISOString()
        }
      }
    });

    fixture.detectChanges();
    const text = fixture.nativeElement.textContent || '';
    expect(text).toContain('Double-Blind Project Review (OD-17)');
    expect(text).toContain('Counterparty submitted their blind review');
  });

  it('FreelancerPublicProfileComponent loads and renders verified published reviews', () => {
    const fixture = TestBed.createComponent(FreelancerPublicProfileComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/freelance/freelancers/fl45').flush({
      success: true,
      data: {
        profile: {
          id: 'p1',
          username: 'fl45',
          displayName: 'Asha Dev',
          photoUrl: null,
          headline: 'Full Stack Developer',
          countryCode: 'IN',
          location: null,
          bio: 'Experienced Angular and Node developer.',
          experienceYears: 5,
          categories: [],
          skills: [],
          languages: [],
          pricingModel: 'HOURLY',
          hourlyRate: 40,
          fixedStartingPrice: null,
          currency: 'USD',
          availabilityStatus: 'AVAILABLE',
          portfolioItems: [],
          education: [],
          certifications: [],
          completedProjectsCount: 3,
          ratingAverage: 5,
          ratingCount: 1,
          isVerified: true
        }
      }
    });

    httpMock.expectOne('/api/v1/freelance/freelancers/fl45/reviews?page=1&limit=10').flush({
      success: true,
      data: {
        ratingAverage: 5,
        ratingCount: 1,
        items: [
          {
            id: 'r1',
            projectId: 'prj45',
            reviewerRole: 'CLIENT',
            revieweeRole: 'FREELANCER',
            reviewerName: 'Verified Client',
            isAnonymous: true,
            isVerified: true,
            rating: 5,
            comment: 'Outstanding engineering quality and clear communication.',
            replyText: 'Thank you!',
            blindStatus: 'PUBLISHED',
            createdAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = fixture.nativeElement.textContent || '';
    expect(text).toContain('Verified Client Reviews (1)');
    expect(text).toContain('Verified Client');
    expect(text).toContain('Outstanding engineering quality');
    expect(text).toContain('Thank you!');
  });
});

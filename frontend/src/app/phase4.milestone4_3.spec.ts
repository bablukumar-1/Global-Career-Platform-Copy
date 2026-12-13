import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { ClientProjectProposalsComponent } from './features/freelance/client-project-proposals/client-project-proposals.component';
import { FreelancerProposalsComponent } from './features/freelance/freelancer-proposals/freelancer-proposals.component';
import { ProjectPublicDetailComponent } from './features/freelance/project-public-detail/project-public-detail.component';

describe('Phase 4.3 Freelance Proposals, Bidding & Acceptance', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const freelancerUser: SafeUser = {
    id: 'u-fl1',
    email: 'fl1@example.com',
    fullName: 'Vikram Singh',
    phone: null,
    roleCode: 'FREELANCER',
    countryCode: 'IN',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const clientUser: SafeUser = {
    ...freelancerUser,
    id: 'u-cl1',
    email: 'cl1@example.com',
    fullName: 'Asha Verma',
    roleCode: 'CLIENT'
  };

  const sampleProject = {
    id: 'prj1',
    title: 'Build Multi-Region API Gateway',
    slug: 'build-multi-region-api-gateway',
    description: '<p>API Gateway project</p>',
    requirements: 'Node.js',
    deliverables: 'Gateway',
    category: { id: 'c1', name: 'Backend', slug: 'backend' },
    skills: [{ id: 's1', name: 'Node.js', slug: 'nodejs' }],
    pricingType: 'FIXED',
    budgetMin: 1000,
    budgetMax: 2500,
    currency: 'USD',
    experienceLevel: 'EXPERT',
    estimatedDuration: '1_TO_3_MONTHS',
    deadlineAt: null,
    workMode: 'REMOTE',
    countryCode: 'IN',
    location: null,
    projectStatus: 'OPEN',
    isExpired: false,
    isClosedOrExpired: false,
    closedAt: null,
    closedReason: null,
    proposalCount: 0,
    publishedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    clientSummary: {
      displayName: 'Asha Verma',
      clientType: 'INDIVIDUAL',
      countryCode: 'IN',
      bio: ''
    }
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

  it('ProjectPublicDetailComponent shows proposal form for approved freelancer and OD-29 out-of-budget warning', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ slug: sampleProject.slug }) }
          }
        }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    authService.setSession('token', freelancerUser);

    const fixture = TestBed.createComponent(ProjectPublicDetailComponent);
    fixture.detectChanges();

    httpMock
      .expectOne((r) => r.url.endsWith('/saved-items/ids'))
      .flush({ success: true, data: { jobIds: [], govPostIds: [], freelanceProjectIds: [] } });
    httpMock
      .expectOne((r) => r.url.includes(`/freelance/projects/${sampleProject.slug}`))
      .flush({ success: true, data: { project: sampleProject } });
    httpMock
      .expectOne((r) => r.url.endsWith('/freelance/freelancer/profile'))
      .flush({
        success: true,
        data: {
          profile: {
            _id: 'fp1',
            userId: 'u-fl1',
            username: 'vikram',
            displayName: 'Vikram Singh',
            moderationStatus: 'APPROVED',
            isComplete: true,
            portfolioItems: []
          },
          missingFields: []
        }
      });

    fixture.componentInstance.proposalForm.patchValue({ proposedAmount: 4000 });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Submit Proposal');
    expect(fixture.nativeElement.textContent).toContain('Note (OD-29)');
  });

  it('FreelancerProposalsComponent renders accepted proposal with matched client contact details (OD-18)', () => {
    authService.setSession('token', freelancerUser);
    const fixture = TestBed.createComponent(FreelancerProposalsComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.includes('/freelance/freelancer/proposals')).flush({
      success: true,
      data: {
        items: [
          {
            id: 'prop1',
            projectId: 'prj1',
            project: {
              id: 'prj1',
              title: 'Build Multi-Region API Gateway',
              slug: 'build-multi-region-api-gateway',
              pricingType: 'FIXED',
              budgetMin: 1000,
              budgetMax: 2500,
              currency: 'USD',
              projectStatus: 'IN_PROGRESS',
              countryCode: 'IN',
              workMode: 'REMOTE'
            },
            status: 'ACCEPTED',
            proposedAmount: 2000,
            currency: 'USD',
            isOutsideProjectBudget: false,
            deliveryDays: 14,
            coverLetter: 'Detailed architecture proposal with automated testing.',
            portfolioReferences: [],
            resubmissionCount: 0,
            canWithdraw: false,
            canRevise: false,
            clientContact: {
              fullName: 'Asha Verma',
              email: 'asha.client@example.com',
              phone: '+919876543210'
            },
            submittedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Accepted! Matched Client Contact Details (OD-18)');
    expect(fixture.nativeElement.textContent).toContain('asha.client@example.com');
  });

  it('ClientProjectProposalsComponent loads inbox and shows accepted freelancer contact details (OD-18)', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'prj1' }) }
          }
        }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    authService.setSession('token', clientUser);

    const fixture = TestBed.createComponent(ClientProjectProposalsComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.includes('/freelance/client/projects/prj1/proposals')).flush({
      success: true,
      data: {
        project: {
          _id: 'prj1',
          title: 'Build Multi-Region API Gateway',
          slug: 'build-multi-region-api-gateway',
          pricingType: 'FIXED',
          budgetMin: 1000,
          budgetMax: 2500,
          currency: 'USD',
          projectStatus: 'IN_PROGRESS',
          acceptedProposalId: 'prop1'
        },
        items: [
          {
            id: 'prop1',
            projectId: 'prj1',
            status: 'ACCEPTED',
            proposedAmount: 2000,
            currency: 'USD',
            deliveryDays: 14,
            coverLetter: 'Detailed architecture proposal with automated testing.',
            portfolioReferences: [],
            resubmissionCount: 0,
            freelancer: {
              id: 'u-fl1',
              username: 'vikram',
              displayName: 'Vikram Singh',
              headline: 'Backend Architect',
              countryCode: 'IN',
              experienceYears: 6,
              currency: 'USD'
            },
            freelancerContact: {
              fullName: 'Vikram Singh',
              email: 'vikram.fl@example.com',
              phone: '+919111111111'
            },
            submittedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Accepted Freelancer Contact Details (OD-18)');
    expect(fixture.nativeElement.textContent).toContain('vikram.fl@example.com');
  });
});

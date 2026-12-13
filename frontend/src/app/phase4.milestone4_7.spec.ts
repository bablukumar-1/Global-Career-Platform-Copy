import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClientDashboardComponent } from './features/freelance/client-dashboard/client-dashboard.component';
import { FreelancerDashboardComponent } from './features/freelance/freelancer-dashboard/freelancer-dashboard.component';

describe('Phase 4.7 Freelancer & Client Overview Dashboards', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FreelancerDashboardComponent, ClientDashboardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('FreelancerDashboardComponent loads overview metrics and active workspaces', () => {
    const fixture = TestBed.createComponent(FreelancerDashboardComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/freelance/freelancer/overview').flush({
      success: true,
      data: {
        profile: {
          username: 'fl47',
          displayName: 'Asha',
          moderationStatus: 'APPROVED',
          isComplete: true,
          isPublic: true,
          completedProjectsCount: 3,
          ratingAverage: 4.9,
          ratingCount: 3
        },
        proposals: { SUBMITTED: 2, SHORTLISTED: 1, ACCEPTED: 1, REJECTED: 0, WITHDRAWN: 0 },
        activeWorkspaces: [
          { id: 'w1', title: 'API Gateway', slug: 'api-gateway', lifecycleStage: 'ACTIVE', deadlineAt: null, isOverdue: false }
        ],
        pendingReviews: []
      }
    });

    fixture.detectChanges();
    const text = fixture.nativeElement.textContent || '';
    expect(text).toContain('Freelancer Dashboard');
    expect(text).toContain('API Gateway');
    expect(text).toContain('4.9 / 5');
  });

  it('ClientDashboardComponent loads project counts and pending reviews', () => {
    const fixture = TestBed.createComponent(ClientDashboardComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/freelance/client/overview').flush({
      success: true,
      data: {
        profile: null,
        projects: {
          byStatus: { OPEN: 2, IN_PROGRESS: 1, COMPLETED: 1, CLOSED: 0, CANCELLED: 0 },
          pendingModeration: 0,
          disputed: 0,
          pendingCompletionConfirm: 1
        },
        activeWorkspaces: [],
        pendingReviews: [{ id: 'p2', title: 'Design Audit', completedAt: new Date().toISOString() }]
      }
    });

    fixture.detectChanges();
    const text = fixture.nativeElement.textContent || '';
    expect(text).toContain('Client Dashboard');
    expect(text).toContain('Design Audit');
  });
});

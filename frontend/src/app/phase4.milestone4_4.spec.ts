import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { AdminFreelanceManagementComponent } from './features/admin/freelance/admin-freelance-management.component';
import { ProjectWorkspaceComponent } from './features/freelance/project-workspace/project-workspace.component';
import { NotificationsCenterComponent } from './features/notifications/notifications-center.component';

describe('Phase 4.4 Project Lifecycle & In-App Notifications', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const clientUser: SafeUser = {
    id: 'u-cl1',
    email: 'client@example.com',
    fullName: 'Rhea Client',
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

  it('ProjectWorkspaceComponent renders active workspace, overdue badge, and matched counterparty (OD-18)', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ projectId: 'prj1' }) }
          }
        }
      ]
    });
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
    authService.setSession('token', clientUser);

    const fixture = TestBed.createComponent(ProjectWorkspaceComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.endsWith('/freelance/workspace/prj1')).flush({
      success: true,
      data: {
        workspace: {
          id: 'prj1',
          title: 'Active Workspace Project',
          slug: 'active-workspace-project',
          pricingType: 'FIXED',
          budgetMin: 1000,
          budgetMax: 2000,
          currency: 'USD',
          workMode: 'REMOTE',
          countryCode: 'IN',
          projectStatus: 'IN_PROGRESS',
          lifecycleStage: 'COMPLETION_REQUESTED',
          isOverdue: true,
          completionDeliverables: [],
          disputeStatus: 'NONE',
          activityLog: [
            {
              type: 'COMPLETION_REQUESTED',
              actorId: 'u-fl1',
              actorRole: 'FREELANCER',
              summary: 'Deliverables ready for review.',
              links: [],
              at: new Date().toISOString()
            }
          ],
          viewerRole: 'CLIENT',
          matchedCounterparty: {
            role: 'FREELANCER',
            fullName: 'Arjun Freelancer',
            email: 'arjun@example.com',
            phone: '+918888888888'
          }
        }
      }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('OVERDUE');
    expect(fixture.nativeElement.textContent).toContain('arjun@example.com');
    expect(fixture.nativeElement.textContent).toContain('Confirm Completion');
  });

  it('NotificationsCenterComponent loads notifications and marks single item as read', () => {
    authService.setSession('token', clientUser);
    const fixture = TestBed.createComponent(NotificationsCenterComponent);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.urlWithParams.includes('/api/v1/notifications?view=all')).flush({
      success: true,
      data: {
        unreadCount: 1,
        items: [
          {
            _id: 'n1',
            userId: 'u-cl1',
            roleScope: 'CLIENT',
            type: 'COMPLETION_REQUESTED',
            title: 'Completion Requested',
            message: 'Freelancer requested completion.',
            actionRoute: '/freelance/workspace/prj1',
            isRead: false,
            createdAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Completion Requested');

    fixture.componentInstance.markRead({
      _id: 'n1',
      userId: 'u-cl1',
      roleScope: 'CLIENT',
      type: 'COMPLETION_REQUESTED',
      title: 'Completion Requested',
      message: 'Freelancer requested completion.',
      isRead: false,
      createdAt: new Date().toISOString()
    });
    httpMock.expectOne('/api/v1/notifications/n1/read').flush({
      success: true,
      data: {
        notification: {
          _id: 'n1',
          userId: 'u-cl1',
          roleScope: 'CLIENT',
          type: 'COMPLETION_REQUESTED',
          title: 'Completion Requested',
          message: 'Freelancer requested completion.',
          isRead: true,
          createdAt: new Date().toISOString()
        }
      }
    });

    fixture.detectChanges();
    expect(fixture.componentInstance.notificationsService.unreadCount()).toBe(0);
  });

  it('AdminFreelanceManagementComponent shows Resolve Dispute button for DISPUTED projects', () => {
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

    httpMock.expectOne((r) => r.url.includes('/freelance/admin/projects')).flush({
      success: true,
      data: {
        items: [
          {
            _id: 'prj-disp',
            clientId: 'u-cl1',
            title: 'Disputed Project',
            slug: 'disputed-project',
            description: 'Desc',
            requirements: '',
            deliverables: '',
            categoryId: 'c1',
            skillIds: ['s1'],
            pricingType: 'FIXED',
            budgetMin: 1000,
            budgetMax: 2000,
            currency: 'USD',
            experienceLevel: 'EXPERT',
            estimatedDuration: '1_TO_3_MONTHS',
            workMode: 'REMOTE',
            countryCode: 'IN',
            moderationStatus: 'APPROVED',
            projectStatus: 'IN_PROGRESS',
            lifecycleStage: 'DISPUTED',
            disputeStatus: 'OPEN',
            disputeReason: 'Scope disagreement',
            proposalCount: 1,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Resolve Dispute');
  });
});

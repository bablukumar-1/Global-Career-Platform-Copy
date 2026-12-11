import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { AdminLayoutComponent } from './features/admin/layout/admin-layout.component';
import { AdminManagementComponent } from './features/admin/admins/admin-management.component';
import { AdminUsersManagementComponent } from './features/admin/users/admin-users-management.component';

describe('Phase 3 Milestone 3.5A-1 Owner User Management', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  const ownerUser: SafeUser = {
    id: 'owner1',
    email: 'owner@example.com',
    fullName: 'Owner',
    phone: null,
    countryCode: null,
    roleCode: 'OWNER',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE'
  };

  const candidateUser: SafeUser = {
    id: 'cand1',
    email: 'cand@example.com',
    fullName: 'Jane Candidate',
    phone: null,
    countryCode: 'IN',
    roleCode: 'CANDIDATE',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: true,
    status: 'ACTIVE',
    version: 0
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminLayoutComponent, AdminUsersManagementComponent, AdminManagementComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('AdminLayoutComponent shows User Management for OWNER and hides it for ADMIN without users:read', () => {
    authService.setSession('tok', ownerUser);
    const ownerFixture = TestBed.createComponent(AdminLayoutComponent);
    ownerFixture.detectChanges();
    httpMock
      .expectOne('/api/v1/owner/notifications/unread-count')
      .flush({ success: true, data: { unreadCount: 0 } });
    expect((ownerFixture.nativeElement as HTMLElement).textContent).toContain('User Management');

    authService.setSession('tok', {
      ...ownerUser,
      roleCode: 'ADMIN',
      delegatedPermissions: ['gov:read']
    });
    const adminFixture = TestBed.createComponent(AdminLayoutComponent);
    adminFixture.detectChanges();
    expect((adminFixture.nativeElement as HTMLElement).textContent).not.toContain('User Management');
  });

  it('AdminUsersManagementComponent lists users, opens details, and suspends with confirmation', () => {
    authService.setSession('tok', ownerUser);
    const fixture = TestBed.createComponent(AdminUsersManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/admin/users?page=1&limit=20').flush({
      success: true,
      data: { items: [ownerUser, candidateUser] },
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Jane Candidate');
    expect(fixture.componentInstance.canManageTarget(ownerUser)).toBeFalse();
    expect(fixture.componentInstance.canManageTarget(candidateUser)).toBeTrue();

    // Open details
    fixture.componentInstance.openDetails(candidateUser);
    httpMock.expectOne('/api/v1/admin/users/cand1').flush({
      success: true,
      data: {
        user: candidateUser,
        linkedProfile: null,
        activeSessionCount: 1,
        auditLogs: [
          {
            _id: 'log1',
            actorRole: 'CANDIDATE',
            action: 'USER_REGISTERED',
            resourceType: 'User',
            resourceId: 'cand1',
            status: 'SUCCESS',
            createdAt: new Date().toISOString()
          }
        ]
      }
    });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('USER_REGISTERED');

    // Suspend confirmation
    fixture.componentInstance.openStatusConfirm(candidateUser, 'SUSPENDED');
    fixture.componentInstance.reasonForm.patchValue({ reason: 'Confirmed policy violation' });
    fixture.componentInstance.confirmStatusUpdate();

    const patchReq = httpMock.expectOne('/api/v1/admin/users/cand1/status');
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({
      success: true,
      data: { user: { ...candidateUser, status: 'SUSPENDED' }, revokedSessionsCount: 1 }
    });

    httpMock.expectOne('/api/v1/admin/users?page=1&limit=20').flush({
      success: true,
      data: { items: [ownerUser, { ...candidateUser, status: 'SUSPENDED' }] },
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 }
    });
    httpMock.expectOne('/api/v1/admin/users/cand1').flush({
      success: true,
      data: {
        user: { ...candidateUser, status: 'SUSPENDED' },
        linkedProfile: null,
        activeSessionCount: 0,
        auditLogs: []
      }
    });
  });

  it('AdminUsersManagementComponent renders error state on API failure', () => {
    authService.setSession('tok', ownerUser);
    const fixture = TestBed.createComponent(AdminUsersManagementComponent);
    fixture.detectChanges();

    httpMock
      .expectOne('/api/v1/admin/users?page=1&limit=20')
      .flush({ success: false, error: { message: 'Access denied' } }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Access denied');
  });

  it('AdminManagementComponent manages Admin permissions (View, Add, Delete with confirmation)', () => {
    const adminUser: SafeUser = {
      ...ownerUser,
      id: 'adm1',
      email: 'adm1@example.com',
      fullName: 'Regional Admin',
      roleCode: 'ADMIN',
      delegatedPermissions: ['users:read'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] },
      version: 0
    };

    const fixture = TestBed.createComponent(AdminManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/owner/admins').flush({
      success: true,
      data: { admins: [adminUser] }
    });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Manage Permissions');

    fixture.componentInstance.openManagePermissions(adminUser);
    httpMock.expectOne('/api/v1/owner/admins/adm1/permissions').flush({
      success: true,
      data: {
        admin: adminUser,
        availablePermissions: ['users:read', 'gov:read'],
        availablePortals: ['GOV', 'PRIVATE'],
        auditLogs: []
      }
    });
    fixture.detectChanges();

    // Add permission
    fixture.componentInstance.addPermissionForm.patchValue({ permission: 'gov:read', reason: 'Add gov' });
    fixture.componentInstance.onAddPermission();
    const grantReq = httpMock.expectOne('/api/v1/owner/admins/adm1/permissions/grant');
    expect(grantReq.request.method).toBe('POST');
    grantReq.flush({
      success: true,
      data: { admin: { ...adminUser, delegatedPermissions: ['users:read', 'gov:read'] } }
    });
    httpMock.expectOne('/api/v1/owner/admins').flush({ success: true, data: { admins: [adminUser] } });
    httpMock.expectOne('/api/v1/owner/admins/adm1/permissions').flush({
      success: true,
      data: {
        admin: { ...adminUser, delegatedPermissions: ['users:read', 'gov:read'] },
        availablePermissions: ['users:read', 'gov:read'],
        availablePortals: ['GOV', 'PRIVATE'],
        auditLogs: []
      }
    });

    // Delete permission with confirmation
    fixture.componentInstance.requestDeletePermission('gov:read');
    fixture.componentInstance.confirmRemovePermission('gov:read');
    const delReq = httpMock.expectOne('/api/v1/owner/admins/adm1/permissions/gov%3Aread');
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush({ success: true, data: { admin: adminUser } });
    httpMock.expectOne('/api/v1/owner/admins').flush({ success: true, data: { admins: [adminUser] } });
    httpMock.expectOne('/api/v1/owner/admins/adm1/permissions').flush({
      success: true,
      data: {
        admin: adminUser,
        availablePermissions: ['users:read', 'gov:read'],
        availablePortals: ['GOV', 'PRIVATE'],
        auditLogs: []
      }
    });
  });
});

import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SafeUser } from '../../../core/models/auth.models';
import {
  AdminOwnerService,
  AdminPermissionsDetail
} from '../../../core/services/admin-owner.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-admin-management',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './admin-management.component.html',
  styleUrl: './admin-management.component.css'
})
export class AdminManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminOwnerService = inject(AdminOwnerService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly showAdminPassword = signal(false);
  readonly admins = signal<SafeUser[]>([]);

  toggleAdminPasswordVisibility(): void {
    this.showAdminPassword.update((v) => !v);
  }
  readonly confirmRevokeId = signal<string | null>(null);

  readonly manageOpen = signal(false);
  readonly manageLoading = signal(false);
  readonly manageError = signal<string | null>(null);
  readonly selectedAdminDetail = signal<AdminPermissionsDetail | null>(null);
  readonly editPermissions = signal<string[]>([]);
  readonly editCountries = signal<string[]>([]);
  readonly editPortals = signal<string[]>([]);
  readonly confirmDeletePermission = signal<string | null>(null);

  readonly availablePermissions = [
    'gov:read',
    'gov:write',
    'gov:verify',
    'gov:delete',
    'jobs:read',
    'jobs:moderate',
    'jobs:delete',
    'users:read',
    'users:suspend',
    'locations:read',
    'locations:write',
    'taxonomy:read',
    'taxonomy:write',
    'alerts:read',
    'alerts:write',
    'alerts:pin',
    'analytics:read',
    'freelance:read',
    'freelance:moderate',
    'freelance:delete',
    'blog:read',
    'blog:write',
    'blog:publish',
    'blog:delete'
  ] as const;

  readonly availablePortals = ['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'BLOG'] as const;

  readonly unassignedPermissions = computed(() => {
    const assigned = new Set(this.selectedAdminDetail()?.admin.delegatedPermissions || []);
    const supported = this.selectedAdminDetail()?.availablePermissions || [...this.availablePermissions];
    return supported.filter((p) => !assigned.has(p));
  });

  readonly createForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    password: ['', [Validators.minLength(8)]],
    permissionsCsv: ['locations:read,taxonomy:read'],
    countriesCsv: ['IN'],
    portalsCsv: ['GOV']
  });

  readonly addPermissionForm = this.fb.nonNullable.group({
    permission: ['', [Validators.required]],
    reason: ['']
  });

  readonly editScopeForm = this.fb.nonNullable.group({
    reason: ['']
  });

  ngOnInit(): void {
    this.loadAdmins();
  }

  loadAdmins(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminOwnerService.listAdmins().subscribe({
      next: (list) => {
        this.admins.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load delegated Admins.');
        this.loading.set(false);
      }
    });
  }

  onCreateAdmin(): void {
    if (this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const raw = this.createForm.getRawValue();
    const parseCsv = (val: string) =>
      val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.adminOwnerService
      .createAdmin({
        email: raw.email,
        fullName: raw.fullName,
        password: raw.password || undefined,
        permissions: parseCsv(raw.permissionsCsv),
        scope: {
          countries: parseCsv(raw.countriesCsv).map((c) => c.toUpperCase()),
          portals: parseCsv(raw.portalsCsv).map((p) => p.toUpperCase())
        }
      })
      .subscribe({
        next: (admin) => {
          this.submitting.set(false);
          this.successMessage.set(`Admin ${admin.email} saved.`);
          this.createForm.reset({
            email: '',
            fullName: '',
            password: '',
            permissionsCsv: 'locations:read,taxonomy:read',
            countriesCsv: 'IN',
            portalsCsv: 'GOV'
          });
          this.loadAdmins();
        },
        error: (err) => {
          this.submitting.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Failed to create/promote Admin.');
        }
      });
  }

  openManagePermissions(admin: SafeUser): void {
    this.manageOpen.set(true);
    this.manageLoading.set(true);
    this.manageError.set(null);
    this.confirmDeletePermission.set(null);

    this.adminOwnerService.getAdminPermissionsDetail(admin.id).subscribe({
      next: (detail) => {
        this.selectedAdminDetail.set(detail);
        this.editPermissions.set([...detail.admin.delegatedPermissions]);
        this.editCountries.set([...detail.admin.delegatedScope.countries]);
        this.editPortals.set([...detail.admin.delegatedScope.portals]);
        const firstUnassigned =
          (detail.availablePermissions || []).find(
            (p) => !detail.admin.delegatedPermissions.includes(p)
          ) || '';
        this.addPermissionForm.reset({ permission: firstUnassigned, reason: '' });
        this.editScopeForm.reset({ reason: '' });
        this.manageLoading.set(false);
      },
      error: (err) => {
        this.manageError.set(err?.error?.error?.message || 'Unable to load Admin permissions.');
        this.manageLoading.set(false);
      }
    });
  }

  closeManagePermissions(): void {
    this.manageOpen.set(false);
    this.selectedAdminDetail.set(null);
    this.manageError.set(null);
    this.confirmDeletePermission.set(null);
  }

  toggleSelection(listSignal: ReturnType<typeof signal<string[]>>, item: string): void {
    listSignal.update((curr) =>
      curr.includes(item) ? curr.filter((x) => x !== item) : [...curr, item]
    );
  }

  onAddPermission(): void {
    const detail = this.selectedAdminDetail();
    if (!detail || this.addPermissionForm.invalid) {
      return;
    }
    const { permission, reason } = this.addPermissionForm.getRawValue();
    this.submitting.set(true);
    this.manageError.set(null);
    this.successMessage.set(null);

    this.adminOwnerService
      .grantAdminPermissions(detail.admin.id, {
        permissions: [permission],
        reason: reason.trim() || undefined
      })
      .subscribe({
        next: (updated) => {
          this.submitting.set(false);
          this.successMessage.set(`Granted permission "${permission}" to ${updated.email}.`);
          this.loadAdmins();
          this.openManagePermissions(updated);
        },
        error: (err) => {
          this.submitting.set(false);
          this.manageError.set(err?.error?.error?.message || 'Failed to grant permission.');
        }
      });
  }

  onSaveEditedPermissions(): void {
    const detail = this.selectedAdminDetail();
    if (!detail) {
      return;
    }
    const { reason } = this.editScopeForm.getRawValue();
    this.submitting.set(true);
    this.manageError.set(null);
    this.successMessage.set(null);

    this.adminOwnerService
      .updateAdminPermissions(detail.admin.id, {
        permissions: this.editPermissions(),
        scope: {
          countries: this.editCountries(),
          portals: this.editPortals()
        },
        reason: reason.trim() || undefined,
        version: detail.admin.version
      })
      .subscribe({
        next: (updated) => {
          this.submitting.set(false);
          this.successMessage.set(`Updated permissions & scopes for ${updated.email}.`);
          this.loadAdmins();
          this.openManagePermissions(updated);
        },
        error: (err) => {
          this.submitting.set(false);
          this.manageError.set(err?.error?.error?.message || 'Failed to update permissions.');
        }
      });
  }

  requestDeletePermission(permission: string): void {
    this.confirmDeletePermission.set(permission);
  }

  cancelDeletePermission(): void {
    this.confirmDeletePermission.set(null);
  }

  confirmRemovePermission(permission: string): void {
    const detail = this.selectedAdminDetail();
    if (!detail) {
      return;
    }
    this.submitting.set(true);
    this.manageError.set(null);
    this.successMessage.set(null);

    this.adminOwnerService.removeAdminPermission(detail.admin.id, permission).subscribe({
      next: (updated) => {
        this.submitting.set(false);
        this.confirmDeletePermission.set(null);
        this.successMessage.set(`Removed permission "${permission}" from ${updated.email}.`);
        this.loadAdmins();
        this.openManagePermissions(updated);
      },
      error: (err) => {
        this.submitting.set(false);
        this.manageError.set(err?.error?.error?.message || 'Failed to remove permission.');
      }
    });
  }

  requestRevoke(adminId: string): void {
    this.confirmRevokeId.set(adminId);
  }

  cancelRevoke(): void {
    this.confirmRevokeId.set(null);
  }

  confirmRevoke(adminId: string): void {
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.adminOwnerService.updateAdminPermissions(adminId, { revokeAll: true }).subscribe({
      next: () => {
        this.submitting.set(false);
        this.confirmRevokeId.set(null);
        this.successMessage.set('Admin access revoked and active sessions terminated.');
        this.loadAdmins();
        if (this.manageOpen() && this.selectedAdminDetail()?.admin.id === adminId) {
          this.closeManagePermissions();
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Failed to revoke Admin.');
      }
    });
  }
}

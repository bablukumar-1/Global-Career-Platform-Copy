import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SafeUser, UserRole } from '../../../core/models/auth.models';
import {
  AdminOwnerService,
  ManagedUserDetail,
  PaginationMeta
} from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-users-management',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-users-management.component.html',
  styleUrl: './admin-users-management.component.css'
})
export class AdminUsersManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminOwnerService = inject(AdminOwnerService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<SafeUser[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly detailOpen = signal(false);
  readonly detailLoading = signal(false);
  readonly detailError = signal<string | null>(null);
  readonly selectedDetail = signal<ManagedUserDetail | null>(null);

  readonly confirmAction = signal<{ user: SafeUser; nextStatus: 'ACTIVE' | 'SUSPENDED' } | null>(
    null
  );
  readonly reasonForm = this.fb.nonNullable.group({
    reason: ['', [Validators.minLength(5), Validators.maxLength(500)]]
  });

  readonly isOwner = computed(() => this.authService.isOwner());
  readonly canSuspend = computed(() => this.authService.hasPermission('users:suspend'));

  readonly availableRoles = computed<UserRole[]>(() =>
    this.isOwner()
      ? ['OWNER', 'ADMIN', 'CANDIDATE', 'EMPLOYER', 'FREELANCER', 'CLIENT']
      : ['CANDIDATE', 'EMPLOYER', 'FREELANCER', 'CLIENT']
  );

  readonly filterForm = this.fb.nonNullable.group({
    q: [''],
    roleCode: [''],
    status: [''],
    countryCode: [''],
    registeredFrom: [''],
    registeredTo: ['']
  });

  ngOnInit(): void {
    this.loadUsers(1);
  }

  loadUsers(page: number): void {
    const raw = this.filterForm.getRawValue();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.adminOwnerService
      .listUsers({
        q: raw.q.trim() || undefined,
        roleCode: raw.roleCode || undefined,
        status: raw.status || undefined,
        countryCode: raw.countryCode || undefined,
        registeredFrom: raw.registeredFrom || undefined,
        registeredTo: raw.registeredTo || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load users.');
          this.loading.set(false);
        }
      });
  }

  resetFilters(): void {
    this.filterForm.reset({
      q: '',
      roleCode: '',
      status: '',
      countryCode: '',
      registeredFrom: '',
      registeredTo: ''
    });
    this.loadUsers(1);
  }

  canManageTarget(user: SafeUser): boolean {
    if (!this.canSuspend()) {
      return false;
    }
    if (user.id === this.authService.currentUser()?.id) {
      return false;
    }
    if (user.roleCode === 'OWNER') {
      return false;
    }
    if (!this.isOwner() && user.roleCode === 'ADMIN') {
      return false;
    }
    return true;
  }

  openDetails(user: SafeUser): void {
    this.detailOpen.set(true);
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.selectedDetail.set(null);

    this.adminOwnerService.getUserDetail(user.id).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailError.set(err?.error?.error?.message || 'Unable to load user details.');
        this.detailLoading.set(false);
      }
    });
  }

  closeDetails(): void {
    this.detailOpen.set(false);
    this.selectedDetail.set(null);
    this.detailError.set(null);
  }

  openStatusConfirm(user: SafeUser, nextStatus: 'ACTIVE' | 'SUSPENDED'): void {
    this.confirmAction.set({ user, nextStatus });
    this.reasonForm.reset({ reason: '' });
  }

  cancelStatusConfirm(): void {
    this.confirmAction.set(null);
  }

  confirmStatusUpdate(): void {
    const action = this.confirmAction();
    if (!action) {
      return;
    }
    const reason = this.reasonForm.controls.reason.value.trim();
    if (action.nextStatus === 'SUSPENDED' && reason.length < 5) {
      this.reasonForm.controls.reason.markAsTouched();
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.adminOwnerService
      .updateUserStatus(action.user.id, {
        status: action.nextStatus,
        reason: reason || undefined,
        version: action.user.version
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.confirmAction.set(null);
          this.successMessage.set(
            `User "${res.user.fullName}" is now ${res.user.status}${res.revokedSessionsCount ? ` (${res.revokedSessionsCount} session(s) revoked)` : ''}.`
          );
          this.loadUsers(this.meta().page);
          if (this.detailOpen() && this.selectedDetail()?.user.id === res.user.id) {
            this.openDetails(res.user);
          }
        },
        error: (err) => {
          this.submitting.set(false);
          this.confirmAction.set(null);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update user status.');
        }
      });
  }

  revokeSessions(user: SafeUser): void {
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.adminOwnerService.revokeUserSessions(user.id).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.successMessage.set(`Revoked ${res.revokedCount} active session(s) for ${user.fullName}.`);
        if (this.detailOpen() && this.selectedDetail()?.user.id === user.id) {
          this.openDetails(user);
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to revoke sessions.');
      }
    });
  }
}

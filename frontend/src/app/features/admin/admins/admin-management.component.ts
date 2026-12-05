import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SafeUser } from '../../../core/models/auth.models';
import { AdminOwnerService } from '../../../core/services/admin-owner.service';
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

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly admins = signal<SafeUser[]>([]);
  readonly confirmRevokeId = signal<string | null>(null);

  readonly availablePermissions = [
    'gov:read',
    'gov:write',
    'gov:verify',
    'jobs:read',
    'jobs:moderate',
    'locations:read',
    'locations:write',
    'taxonomy:read',
    'taxonomy:write',
    'analytics:read'
  ] as const;

  readonly createForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    password: ['', [Validators.minLength(8)]],
    permissionsCsv: ['locations:read,taxonomy:read'],
    countriesCsv: ['IN'],
    portalsCsv: ['GOV']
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
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Failed to revoke Admin.');
      }
    });
  }
}

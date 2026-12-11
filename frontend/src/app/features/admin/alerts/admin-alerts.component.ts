import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  AdminAlertRecord,
  AlertService,
  AlertTargetLookupItem
} from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-alerts',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-alerts.component.html',
  styleUrl: './admin-alerts.component.css'
})
export class AdminAlertsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly alertService = inject(AlertService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly items = signal<AdminAlertRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly filterQ = signal('');
  readonly filterPortal = signal<'GOV' | 'PRIVATE' | ''>('');
  readonly filterCountry = signal('');
  readonly filterPinned = signal<'' | 'true' | 'false'>('');
  readonly filterActive = signal<'' | 'true' | 'false'>('');

  readonly lookupTargets = signal<AlertTargetLookupItem[]>([]);
  readonly saving = signal(false);
  readonly editingAlert = signal<AdminAlertRecord | null>(null);

  readonly createForm = this.fb.nonNullable.group({
    targetType: ['GOV_POST' as 'GOV_POST' | 'JOB', [Validators.required]],
    targetId: ['', [Validators.required]],
    title: ['', [Validators.minLength(3), Validators.maxLength(220)]],
    isActive: [true]
  });

  readonly editForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(220)]],
    isActive: [true]
  });

  ngOnInit(): void {
    if (this.canRead()) {
      this.loadAlerts(1);
    } else {
      this.loading.set(false);
      this.errorMessage.set('You do not have alerts:read permission.');
    }

    if (this.canWrite()) {
      this.loadTargets();
    }
  }

  canRead(): boolean {
    return this.authService.isOwner() || this.authService.hasPermission('alerts:read');
  }

  canWrite(): boolean {
    return this.authService.isOwner() || this.authService.hasPermission('alerts:write');
  }

  canPin(): boolean {
    return this.authService.isOwner() || this.authService.hasPermission('alerts:pin');
  }

  loadAlerts(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.alertService
      .listAdminAlerts({
        q: this.filterQ(),
        portalCode: this.filterPortal(),
        countryCode: this.filterCountry(),
        isPinned: this.filterPinned(),
        isActive: this.filterActive(),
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
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load alerts.');
          this.loading.set(false);
        }
      });
  }

  loadTargets(): void {
    const targetType = this.createForm.controls.targetType.value;
    this.alertService.lookupAdminAlertTargets(targetType).subscribe({
      next: (targets) => {
        this.lookupTargets.set(targets);
        this.createForm.controls.targetId.setValue(targets[0]?.targetId || '');
      },
      error: () => {
        this.lookupTargets.set([]);
      }
    });
  }

  submitCreate(): void {
    if (!this.canWrite() || this.createForm.invalid) {
      this.createForm.markAllAsTouched();
      return;
    }

    const raw = this.createForm.getRawValue();
    this.saving.set(true);
    this.notice.set(null);
    this.errorMessage.set(null);

    this.alertService
      .createAdminAlert({
        targetType: raw.targetType,
        targetId: raw.targetId,
        title: raw.title.trim() || undefined,
        isActive: raw.isActive
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.notice.set(`Alert "${created.title}" created.`);
          this.createForm.patchValue({ title: '' });
          if (this.canRead()) {
            this.loadAlerts(1);
          }
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to create alert.');
        }
      });
  }

  startEdit(alert: AdminAlertRecord): void {
    this.editingAlert.set(alert);
    this.editForm.reset({
      title: alert.title,
      isActive: alert.isActive
    });
  }

  cancelEdit(): void {
    this.editingAlert.set(null);
  }

  submitEdit(): void {
    const current = this.editingAlert();
    if (!current || !this.canWrite() || this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }

    const raw = this.editForm.getRawValue();
    this.saving.set(true);
    this.notice.set(null);

    this.alertService
      .updateAdminAlert(current._id, {
        title: raw.title.trim(),
        isActive: raw.isActive,
        version: current.__v
      })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.editingAlert.set(null);
          this.notice.set(`Alert "${updated.title}" updated.`);
          this.loadAlerts(this.meta().page);
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update alert.');
        }
      });
  }

  toggleStatus(alert: AdminAlertRecord): void {
    if (!this.canWrite()) return;
    this.notice.set(null);
    this.alertService
      .toggleAdminAlertStatus(alert._id, !alert.isActive, alert.__v)
      .subscribe({
        next: (updated) => {
          this.notice.set(
            `Alert "${updated.title}" is now ${updated.isActive ? 'active' : 'inactive'}.`
          );
          this.loadAlerts(this.meta().page);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update alert status.');
        }
      });
  }

  togglePin(alert: AdminAlertRecord): void {
    if (!this.canPin()) return;
    this.notice.set(null);
    this.alertService
      .pinAdminAlert(alert._id, !alert.isPinned, alert.__v)
      .subscribe({
        next: (updated) => {
          this.notice.set(
            `Alert "${updated.title}" ${updated.isPinned ? 'pinned' : 'unpinned'}.`
          );
          this.loadAlerts(this.meta().page);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update pin state.');
        }
      });
  }
}

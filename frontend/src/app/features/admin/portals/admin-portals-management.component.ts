import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  AdminOwnerService,
  OwnerPortalConfig
} from '../../../core/services/admin-owner.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-admin-portals-management',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoadingStateComponent, ErrorStateComponent],
  templateUrl: './admin-portals-management.component.html',
  styleUrl: './admin-portals-management.component.css'
})
export class AdminPortalsManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminOwnerService = inject(AdminOwnerService);
  private readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly portals = signal<OwnerPortalConfig[]>([]);
  readonly version = signal<number | null>(null);

  readonly confirmTarget = signal<{ portal: OwnerPortalConfig; nextEnabled: boolean } | null>(null);
  readonly confirmForm = this.fb.nonNullable.group({
    maintenanceMessage: ['', [Validators.maxLength(300)]],
    reason: ['', [Validators.maxLength(500)]]
  });

  ngOnInit(): void {
    this.loadPortals();
  }

  loadPortals(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.adminOwnerService.getOwnerPortals().subscribe({
      next: (res) => {
        this.portals.set(res.items);
        this.version.set(res.version);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load portal settings.');
        this.loading.set(false);
      }
    });
  }

  requestToggle(portal: OwnerPortalConfig): void {
    const nextEnabled = !portal.enabled;
    this.confirmTarget.set({ portal, nextEnabled });
    this.confirmForm.reset({
      maintenanceMessage: portal.maintenanceMessage || '',
      reason: ''
    });
  }

  cancelToggle(): void {
    this.confirmTarget.set(null);
  }

  confirmToggle(): void {
    const target = this.confirmTarget();
    if (!target) {
      return;
    }

    const raw = this.confirmForm.getRawValue();
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.adminOwnerService
      .updateOwnerPortalStatus(target.portal.code, {
        enabled: target.nextEnabled,
        maintenanceMessage: raw.maintenanceMessage.trim() || undefined,
        reason: raw.reason.trim() || undefined,
        version: this.version()
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.confirmTarget.set(null);
          this.version.set(res.version);
          this.siteContext.portalStatuses.set(res.portals);
          this.successMessage.set(
            `Portal "${res.portal.name}" is now ${res.portal.enabled ? 'ENABLED' : 'DISABLED'}.`
          );
          this.loadPortals();
        },
        error: (err) => {
          this.submitting.set(false);
          this.confirmTarget.set(null);
          this.errorMessage.set(err?.error?.error?.message || 'Failed to update portal status.');
        }
      });
  }
}

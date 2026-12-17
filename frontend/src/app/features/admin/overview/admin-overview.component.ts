import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminOwnerService, OwnerOverviewData } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import { HealthResponse, HealthService } from '../../../core/services/health.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-admin-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, LoadingStateComponent, ErrorStateComponent],
  templateUrl: './admin-overview.component.html',
  styleUrl: './admin-overview.component.css'
})
export class AdminOverviewComponent implements OnInit {
  private readonly adminOwnerService = inject(AdminOwnerService);
  private readonly healthService = inject(HealthService);
  readonly authService = inject(AuthService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly selectedDays = signal<'7' | '30' | '90' | 'all'>('all');
  readonly overview = signal<OwnerOverviewData | null>(null);
  readonly systemStatusLoading = signal(false);
  readonly systemStatus = signal<HealthResponse['data'] | null>(null);
  readonly systemStatusError = signal(false);

  readonly govPostTypes = [
    'JOB',
    'RESULT',
    'ADMIT_CARD',
    'ANSWER_KEY',
    'SCHOLARSHIP',
    'ADMISSION',
    'EXAM_CALENDAR',
    'NOTIFICATION'
  ] as const;

  readonly govStatuses = [
    'DRAFT',
    'PENDING_VERIFICATION',
    'VERIFIED',
    'REJECTED',
    'PUBLISHED',
    'EXPIRED',
    'ARCHIVED'
  ] as const;

  readonly jobStatuses = [
    'DRAFT',
    'PENDING_REVIEW',
    'APPROVED',
    'REJECTED',
    'PUBLISHED',
    'EXPIRED',
    'ARCHIVED'
  ] as const;

  ngOnInit(): void {
    if (this.authService.isOwner()) {
      this.loadOverview();
      this.loadSystemStatus();
    }
  }

  onDaysChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value as '7' | '30' | '90' | 'all';
    this.selectedDays.set(val);
    this.loadOverview();
  }

  loadSystemStatus(): void {
    if (!this.authService.isOwner()) {
      return;
    }
    this.systemStatusLoading.set(true);
    this.systemStatusError.set(false);
    this.healthService.getOwnerSystemStatus().subscribe({
      next: (res) => {
        this.systemStatus.set(res.data);
        this.systemStatusLoading.set(false);
      },
      error: () => {
        this.systemStatus.set(null);
        this.systemStatusError.set(true);
        this.systemStatusLoading.set(false);
      }
    });
  }

  loadOverview(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminOwnerService.getOwnerOverview(this.selectedDays()).subscribe({
      next: (data) => {
        this.overview.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load platform overview.');
        this.loading.set(false);
      }
    });
  }
}

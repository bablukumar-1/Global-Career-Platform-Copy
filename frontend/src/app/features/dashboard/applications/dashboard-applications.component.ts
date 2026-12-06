import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { JobApplicationRecord, JobsService } from '../../../core/services/jobs.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-dashboard-applications',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './dashboard-applications.component.html',
  styleUrl: './dashboard-applications.component.css'
})
export class DashboardApplicationsComponent implements OnInit {
  private readonly jobsService = inject(JobsService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly items = signal<JobApplicationRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  ngOnInit(): void {
    this.loadApplications(1);
  }

  loadApplications(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.jobsService.listMyApplications(page, 20).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.meta.set(res.meta);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load your applications.');
        this.loading.set(false);
      }
    });
  }
}

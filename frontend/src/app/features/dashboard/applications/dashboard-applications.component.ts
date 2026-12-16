import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { I18nService } from '../../../core/services/i18n.service';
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
    FormsModule,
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
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly items = signal<JobApplicationRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly reviewTargetSlug = signal<string | null>(null);
  readonly reviewRating = signal<number>(5);
  readonly reviewComment = signal<string>('');
  readonly reviewSubmitting = signal(false);
  readonly reviewMessage = signal<string | null>(null);
  readonly reviewError = signal<string | null>(null);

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

  openReviewForm(slug: string): void {
    this.reviewTargetSlug.set(slug);
    this.reviewRating.set(5);
    this.reviewComment.set('');
    this.reviewMessage.set(null);
    this.reviewError.set(null);
  }

  submitEmployerReview(): void {
    const slug = this.reviewTargetSlug();
    if (!slug) return;
    const comment = this.reviewComment().trim();
    if (comment.length < 20) {
      this.reviewError.set('Please write at least 20 characters for your employer review.');
      return;
    }
    this.reviewSubmitting.set(true);
    this.reviewError.set(null);
    this.jobsService
      .createEmployerReviewForJob(slug, {
        rating: this.reviewRating(),
        comment
      })
      .subscribe({
        next: () => {
          this.reviewSubmitting.set(false);
          this.reviewTargetSlug.set(null);
          this.reviewComment.set('');
          this.reviewMessage.set('Your verified employer review has been published.');
        },
        error: (err) => {
          this.reviewSubmitting.set(false);
          this.reviewError.set(err?.error?.error?.message || 'Unable to submit employer review.');
        }
      });
  }
}

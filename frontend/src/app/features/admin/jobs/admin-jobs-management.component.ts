import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  AdminJobDetailResponse,
  EmployerProfile,
  EmployerReviewRecord,
  JobPublicationStatus,
  JobsService,
  PrivateJobRecord
} from '../../../core/services/jobs.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-jobs-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-jobs-management.component.html',
  styleUrl: './admin-jobs-management.component.css'
})
export class AdminJobsManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly jobsService = inject(JobsService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<PrivateJobRecord[]>([]);
  readonly statusCounts = signal<Partial<Record<JobPublicationStatus, number>>>({});
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly activeTab = signal<JobPublicationStatus | '' | 'VERIFICATION_QUEUE'>('');

  readonly detailOpen = signal(false);
  readonly detailLoading = signal(false);
  readonly detailError = signal<string | null>(null);
  readonly selectedDetail = signal<AdminJobDetailResponse | null>(null);

  readonly rejectTargetJob = signal<PrivateJobRecord | null>(null);
  readonly rejectForm = this.fb.nonNullable.group({
    reason: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(500)]]
  });

  readonly canModerate = computed(() => this.authService.hasPermission('jobs:moderate'));
  readonly canArchive = computed(() => this.authService.hasPermission('jobs:delete'));
  readonly isOwner = computed(() => this.authService.isOwner());
  readonly employerReviews = signal<EmployerReviewRecord[]>([]);
  readonly reviewModReason = signal('');
  readonly moderatingReviewId = signal<string | null>(null);
  readonly employerQueue = signal<EmployerProfile[]>([]);
  readonly employerStatusFilter = signal<string>('PENDING');
  readonly employerNoteMap = signal<Record<string, string>>({});
  readonly verifyingEmployerId = signal<string | null>(null);

  readonly filterForm = this.fb.nonNullable.group({
    countryCode: [''],
    q: ['']
  });

  ngOnInit(): void {
    this.loadJobs(1);
    this.loadEmployerReviews();
    this.loadEmployers();
  }

  loadEmployers(): void {
    this.jobsService
      .listAdminEmployers?.({
        verificationStatus: this.employerStatusFilter() || undefined,
        page: 1,
        limit: 20
      })
      ?.subscribe({
        next: (res) => this.employerQueue.set(res.items || []),
        error: () => this.employerQueue.set([])
      });
  }

  setEmployerNote(employerId: string, note: string): void {
    this.employerNoteMap.update((m) => ({ ...m, [employerId]: note }));
  }

  verifyEmployer(emp: EmployerProfile, action: 'APPROVE' | 'REJECT' | 'REQUEST_INFO'): void {
    const note = (this.employerNoteMap()[emp._id] || '').trim();
    if ((action === 'REJECT' || action === 'REQUEST_INFO') && note.length < 5) {
      this.errorMessage.set('Please enter a verification note (at least 5 characters) for Reject or Request More Info.');
      return;
    }
    this.verifyingEmployerId.set(emp._id);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.jobsService.verifyAdminEmployer(emp._id, action, note || null).subscribe({
      next: (updated) => {
        this.verifyingEmployerId.set(null);
        this.successMessage.set(`Employer "${updated.companyName}" updated to ${updated.verificationStatus}.`);
        this.loadEmployers();
      },
      error: (err) => {
        this.verifyingEmployerId.set(null);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to update employer verification.');
      }
    });
  }

  selectTab(tab: JobPublicationStatus | '' | 'VERIFICATION_QUEUE'): void {
    this.activeTab.set(tab);
    this.loadJobs(1);
  }

  loadJobs(page: number): void {
    const { countryCode, q } = this.filterForm.getRawValue();
    const tab = this.activeTab();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.jobsService
      .listAdminJobs({
        countryCode: countryCode || undefined,
        publicationStatus: tab === 'VERIFICATION_QUEUE' ? undefined : tab || undefined,
        verificationStatus: tab === 'VERIFICATION_QUEUE' ? 'PENDING' : undefined,
        q: q.trim() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.statusCounts.set(res.statusCounts);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load private jobs.');
          this.loading.set(false);
        }
      });
  }

  openDetails(job: PrivateJobRecord): void {
    this.detailOpen.set(true);
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.selectedDetail.set(null);

    this.jobsService.getAdminJobDetail(job._id).subscribe({
      next: (detail) => {
        this.selectedDetail.set(detail);
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.detailError.set(err?.error?.error?.message || 'Unable to load job details.');
        this.detailLoading.set(false);
      }
    });
  }

  closeDetails(): void {
    this.detailOpen.set(false);
    this.selectedDetail.set(null);
    this.detailError.set(null);
  }

  openRejectPrompt(job: PrivateJobRecord): void {
    this.rejectTargetJob.set(job);
    this.rejectForm.reset({ reason: '' });
  }

  cancelRejectPrompt(): void {
    this.rejectTargetJob.set(null);
  }

  confirmReject(): void {
    if (this.rejectForm.invalid) {
      this.rejectForm.markAllAsTouched();
      return;
    }
    const target = this.rejectTargetJob();
    if (!target) {
      return;
    }
    const reason = this.rejectForm.controls.reason.value.trim();
    this.rejectTargetJob.set(null);
    this.runTransition(target, 'REJECT', reason);
  }

  employerOf(job: PrivateJobRecord): EmployerProfile | null {
    if (!job.employerId || typeof job.employerId === 'string') {
      return null;
    }
    return job.employerId;
  }

  formatLocationHierarchy(job: PrivateJobRecord): string {
    if (!job.locationIds || job.locationIds.length === 0) {
      return 'Not Provided';
    }
    return job.locationIds
      .map((loc) => {
        const ancestors = (loc.ancestorIds || []).map((a) => a.name);
        return [...ancestors, loc.name].join(' > ');
      })
      .join('; ');
  }

  runTransition(
    job: PrivateJobRecord,
    action: 'APPROVE' | 'REJECT' | 'VERIFY_SOURCE' | 'PUBLISH' | 'UNPUBLISH' | 'ARCHIVE',
    note?: string
  ): void {
    if (action === 'REJECT' && !note) {
      this.openRejectPrompt(job);
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.jobsService.transitionAdminJob(job._id, action, note).subscribe({
      next: (updated) => {
        this.submitting.set(false);
        this.successMessage.set(
          `Job "${updated.title}" updated (${updated.publicationStatus} / ${updated.verificationStatus}).`
        );
        this.loadJobs(this.meta().page);
        if (this.detailOpen() && this.selectedDetail()?.job._id === job._id) {
          this.openDetails(updated);
        }
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Action failed.');
      }
    });
  }

  loadEmployerReviews(): void {
    this.jobsService.listAdminEmployerReviews().subscribe({
      next: (items) => this.employerReviews.set(items),
      error: () => this.employerReviews.set([])
    });
  }

  moderateReview(review: EmployerReviewRecord, action: 'HIDE' | 'RESTORE'): void {
    const reason = this.reviewModReason().trim();
    if (reason.length < 10) {
      this.errorMessage.set('Please enter a moderation reason of at least 10 characters.');
      return;
    }
    this.moderatingReviewId.set(review._id);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.jobsService.moderateEmployerReview(review._id, action, reason).subscribe({
      next: () => {
        this.moderatingReviewId.set(null);
        this.reviewModReason.set('');
        this.successMessage.set(`Employer review ${action === 'HIDE' ? 'hidden' : 'restored'}.`);
        this.loadEmployerReviews();
      },
      error: (err) => {
        this.moderatingReviewId.set(null);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to moderate employer review.');
      }
    });
  }
}

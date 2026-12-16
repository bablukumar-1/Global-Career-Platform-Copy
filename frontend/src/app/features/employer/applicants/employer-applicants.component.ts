import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { I18nService } from '../../../core/services/i18n.service';
import {
  EmployerApplicantRecord,
  JobApplicationReviewStatus,
  JobsService,
  PrivateJobRecord
} from '../../../core/services/jobs.service';

@Component({
  selector: 'app-employer-applicants',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, ReactiveFormsModule, RouterLink],
  templateUrl: './employer-applicants.component.html',
  styleUrl: './employer-applicants.component.css'
})
export class EmployerApplicantsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly jobsService = inject(JobsService);
  readonly i18n = inject(I18nService);

  readonly applicants = signal<EmployerApplicantRecord[]>([]);
  readonly employerJobs = signal<PrivateJobRecord[]>([]);
  readonly meta = signal<PaginationMeta | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly selectedJobId = signal<string>('');
  readonly selectedStatus = signal<JobApplicationReviewStatus | ''>('');
  readonly page = signal<number>(1);

  readonly detailLoading = signal(false);
  readonly selectedApplicant = signal<EmployerApplicantRecord | null>(null);
  readonly savingStatus = signal(false);
  readonly modalError = signal<string | null>(null);

  readonly reviewStatuses: Array<{ value: Exclude<JobApplicationReviewStatus, 'SUBMITTED'>; label: string }> = [
    { value: 'UNDER_REVIEW', label: 'Under Review' },
    { value: 'SHORTLISTED', label: 'Shortlisted' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'HIRED', label: 'Hired' }
  ];

  readonly reviewForm = this.fb.nonNullable.group({
    status: ['UNDER_REVIEW' as Exclude<JobApplicationReviewStatus, 'SUBMITTED'>, [Validators.required]],
    employerNote: ['', [Validators.maxLength(1500)]]
  });

  ngOnInit(): void {
    const initialJobId = this.route.snapshot.queryParamMap.get('jobId') ?? '';
    this.selectedJobId.set(initialJobId);
    this.loadEmployerJobs();
    this.loadApplicants(1);
  }

  loadEmployerJobs(): void {
    this.jobsService.listEmployerJobs(1).subscribe({
      next: (res) => this.employerJobs.set(res.items),
      error: () => {
        // Non-blocking: filter dropdown simply remains empty if jobs list fails.
      }
    });
  }

  loadApplicants(targetPage = 1): void {
    this.page.set(targetPage);
    this.loading.set(true);
    this.error.set(null);

    this.jobsService
      .listEmployerApplicants({
        jobId: this.selectedJobId() || undefined,
        status: this.selectedStatus() || undefined,
        page: targetPage,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.applicants.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(err?.error?.error?.message || 'Unable to load applicants.');
          this.loading.set(false);
        }
      });
  }

  onFilterChange(): void {
    this.loadApplicants(1);
  }

  openApplicantDetail(record: EmployerApplicantRecord): void {
    this.selectedApplicant.set(record);
    this.detailLoading.set(true);
    this.modalError.set(null);
    this.notice.set(null);

    const initialReviewStatus: Exclude<JobApplicationReviewStatus, 'SUBMITTED'> =
      record.status === 'SUBMITTED' ? 'UNDER_REVIEW' : record.status;

    this.reviewForm.reset({
      status: initialReviewStatus,
      employerNote: record.employerNote ?? ''
    });

    this.jobsService.getEmployerApplicantDetail(record._id).subscribe({
      next: (detail) => {
        this.selectedApplicant.set(detail);
        const detailStatus: Exclude<JobApplicationReviewStatus, 'SUBMITTED'> =
          detail.status === 'SUBMITTED' ? 'UNDER_REVIEW' : detail.status;
        this.reviewForm.patchValue({
          status: detailStatus,
          employerNote: detail.employerNote ?? ''
        });
        this.detailLoading.set(false);
      },
      error: (err) => {
        this.modalError.set(err?.error?.error?.message || 'Unable to load applicant details.');
        this.detailLoading.set(false);
      }
    });
  }

  closeApplicantDetail(): void {
    this.selectedApplicant.set(null);
    this.modalError.set(null);
  }

  submitStatusReview(): void {
    const current = this.selectedApplicant();
    if (!current || this.reviewForm.invalid) {
      this.reviewForm.markAllAsTouched();
      return;
    }

    this.savingStatus.set(true);
    this.modalError.set(null);
    const raw = this.reviewForm.getRawValue();

    this.jobsService
      .updateEmployerApplicantStatus(current._id, {
        status: raw.status,
        employerNote: raw.employerNote.trim() || null,
        version: current.__v
      })
      .subscribe({
        next: (updated) => {
          this.savingStatus.set(false);
          this.selectedApplicant.set(updated);
          this.notice.set(
            `Application for ${updated.userId?.fullName || 'applicant'} updated to ${this.formatStatusLabel(updated.status)}.`
          );
          this.loadApplicants(this.page());
        },
        error: (err) => {
          this.savingStatus.set(false);
          this.modalError.set(err?.error?.error?.message || 'Unable to update application status.');
        }
      });
  }

  formatStatusLabel(status: string): string {
    return status.replace(/_/g, ' ');
  }

  statusBadgeClass(status: string): string {
    switch (status) {
      case 'SHORTLISTED':
        return 'bg-indigo-100 text-indigo-800';
      case 'HIRED':
        return 'bg-emerald-100 text-emerald-800';
      case 'REJECTED':
        return 'bg-rose-100 text-rose-800';
      case 'UNDER_REVIEW':
        return 'bg-amber-100 text-amber-800';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }
}

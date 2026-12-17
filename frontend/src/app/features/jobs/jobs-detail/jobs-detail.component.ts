import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import {
  JobsService,
  PrivateJobRecord,
  PublicEmployerReviewItem
} from '../../../core/services/jobs.service';
import { LikedJobsService } from '../../../core/services/liked-jobs.service';
import { SavedItemsService } from '../../../core/services/saved-items.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { JobShareMenuComponent } from '../../../shared/components/job-share-menu/job-share-menu.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';
import { RichTextPipe } from '../../../shared/pipes/rich-text.pipe';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-jobs-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent,
    JobShareMenuComponent,
    VerificationBadgeComponent,
    RichTextPipe,
    TranslatePipe
  ],
  templateUrl: './jobs-detail.component.html',
  styleUrl: './jobs-detail.component.css'
})
export class JobsDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly jobsService = inject(JobsService);
  private readonly seoService = inject(SeoService);
  private readonly savedItemsService = inject(SavedItemsService);
  private readonly likedJobsService = inject(LikedJobsService);
  readonly i18n = inject(I18nService);
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly job = signal<PrivateJobRecord | null>(null);
  readonly applyClickMessage = signal<string | null>(null);
  readonly coverNote = signal<string>('');
  readonly screeningAnswersMap = signal<Record<string, string>>({});
  readonly submittingApplication = signal(false);
  readonly saveBusy = signal(false);
  readonly saveGuestPrompt = signal(false);
  readonly saveMessage = signal<string | null>(null);
  readonly likeBusy = signal(false);
  readonly likeGuestPrompt = signal(false);
  readonly likeMessage = signal<string | null>(null);
  readonly applyResumePrompt = signal(false);
  readonly employerReviews = signal<PublicEmployerReviewItem[]>([]);
  readonly employerRatingAverage = signal(0);
  readonly employerRatingCount = signal(0);
  readonly reportingReviewId = signal<string | null>(null);
  readonly reportReason = signal('');
  readonly reportMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.savedItemsService.ensureLoaded();
    this.likedJobsService.ensureLoaded();
    this.route.queryParamMap.subscribe((qp) => {
      this.applyResumePrompt.set(qp.get('intent') === 'apply' && this.authService.isAuthenticated());
    });
    this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug') || '';
      this.loadJob(slug);
    });
  }

  loadJob(slug: string): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.jobsService.getPublicJobDetail(slug).subscribe({
      next: (record) => {
        this.job.set(record);
        this.loading.set(false);
        this.seoService.updateMeta({
          title: `${record.title} at ${record.companyName} — Global Career Platform`,
          description: `${record.employmentType} (${record.workMode}) role at ${record.companyName} in ${record.countryCode}.`,
          canonicalPath: `/jobs/detail/${record.slug}`
        });
        const empId = typeof record.employerId === 'string' ? record.employerId : record.employerId?._id;
        if (empId) {
          this.loadEmployerReviews(empId);
        }
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Job listing not found.');
        this.loading.set(false);
      }
    });
  }

  loadEmployerReviews(employerId: string): void {
    this.jobsService.listPublicEmployerReviews(employerId).subscribe({
      next: (data) => {
        this.employerRatingAverage.set(data.employer?.ratingAverage ?? 0);
        this.employerRatingCount.set(data.employer?.ratingCount ?? 0);
        this.employerReviews.set(data.items ?? []);
      },
      error: () => {
        this.employerReviews.set([]);
      }
    });
  }

  startReportReview(reviewId: string): void {
    this.reportingReviewId.set(reviewId);
    this.reportReason.set('');
    this.reportMessage.set(null);
  }

  submitReportReview(reviewId: string): void {
    const reason = this.reportReason().trim();
    if (reason.length < 10) {
      this.reportMessage.set('Please enter at least 10 characters explaining the report.');
      return;
    }
    this.jobsService.reportEmployerReview(reviewId, reason).subscribe({
      next: () => {
        this.reportingReviewId.set(null);
        this.reportReason.set('');
        this.reportMessage.set('Review reported for moderation.');
      },
      error: (err) => {
        this.reportMessage.set(err?.error?.error?.message || 'Unable to report review.');
      }
    });
  }

  setScreeningAnswer(questionId: string, value: string): void {
    this.screeningAnswersMap.update((prev) => ({ ...prev, [questionId]: value }));
  }

  onApplyClick(record: PrivateJobRecord, event?: Event): void {
    if (!this.authService.isAuthenticated()) {
      event?.preventDefault();
      void this.router.navigate(['/auth/login'], {
        queryParams: {
          returnUrl: `/jobs/detail/${record.slug}`,
          applyJobId: record._id,
          intent: 'apply'
        }
      });
      return;
    }

    if (record.applyMode === 'INTERNAL') {
      if (!this.authService.hasRole(['CANDIDATE'])) {
        this.applyClickMessage.set('Only candidate accounts can submit internal job applications.');
        return;
      }
      const answers = (record.screeningQuestions || [])
        .map((q) => ({
          questionId: q.questionId,
          answer: (this.screeningAnswersMap()[q.questionId] || '').trim()
        }))
        .filter((a) => a.answer.length > 0);
      this.submittingApplication.set(true);
      this.applyClickMessage.set(null);
      this.jobsService.applyInternalJob(record.slug, this.coverNote().trim() || null, answers).subscribe({
        next: () => {
          this.submittingApplication.set(false);
          this.coverNote.set('');
          this.screeningAnswersMap.set({});
          this.applyResumePrompt.set(false);
          this.applyClickMessage.set(
            'Application submitted. You can track it in Dashboard → My Applications.'
          );
        },
        error: (err) => {
          this.submittingApplication.set(false);
          this.applyClickMessage.set(err?.error?.error?.message || 'Unable to submit application.');
        }
      });
      return;
    }

    this.applyResumePrompt.set(false);
    this.jobsService.recordApplyClick(record.slug).subscribe({
      next: (res) => {
        if (res.applicationStatus === 'APPLICATION_LINK_OPENED') {
          this.applyClickMessage.set(
            'External application link opened and recorded in your Applications history (status: APPLICATION_LINK_OPENED).'
          );
        }
      },
      error: () => {}
    });
  }

  isSaved(jobId: string): boolean {
    return this.savedItemsService.isSaved('JOB', jobId);
  }

  isLiked(jobId: string): boolean {
    return this.likedJobsService.isLiked(jobId);
  }

  onToggleLike(jobId: string): void {
    if (this.likeBusy()) return;
    this.likeBusy.set(true);
    this.likeGuestPrompt.set(false);
    this.likeMessage.set(null);

    this.likedJobsService.toggleLike(jobId).subscribe({
      next: (res) => {
        this.likeBusy.set(false);
        if (res.requiresAuth) {
          this.likeGuestPrompt.set(true);
          return;
        }
        this.likeMessage.set(
          res.liked
            ? 'Job liked. View it anytime in Dashboard → Liked Jobs.'
            : 'Job removed from your liked jobs.'
        );
      },
      error: (err) => {
        this.likeBusy.set(false);
        this.likeMessage.set(err?.error?.error?.message || 'Unable to update liked state.');
      }
    });
  }

  onToggleSave(jobId: string): void {
    if (this.saveBusy()) return;
    this.saveBusy.set(true);
    this.saveGuestPrompt.set(false);
    this.saveMessage.set(null);

    this.savedItemsService.toggleSave('JOB', jobId).subscribe({
      next: (res) => {
        this.saveBusy.set(false);
        if (res.requiresAuth) {
          this.saveGuestPrompt.set(true);
          return;
        }
        this.saveMessage.set(
          res.saved
            ? 'Job saved. View it anytime in Dashboard → Saved Items.'
            : 'Job removed from your saved items.'
        );
      },
      error: (err) => {
        this.saveBusy.set(false);
        this.saveMessage.set(err?.error?.error?.message || 'Unable to update saved state.');
      }
    });
  }

  retry(): void {
    const slug = this.route.snapshot.paramMap.get('slug') || '';
    this.loadJob(slug);
  }
}

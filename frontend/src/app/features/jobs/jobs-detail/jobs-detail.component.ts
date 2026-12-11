import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { JobsService, PrivateJobRecord } from '../../../core/services/jobs.service';
import { SavedItemsService } from '../../../core/services/saved-items.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';

@Component({
  selector: 'app-jobs-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent,
    VerificationBadgeComponent
  ],
  templateUrl: './jobs-detail.component.html',
  styleUrl: './jobs-detail.component.css'
})
export class JobsDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly jobsService = inject(JobsService);
  private readonly seoService = inject(SeoService);
  private readonly savedItemsService = inject(SavedItemsService);
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly job = signal<PrivateJobRecord | null>(null);
  readonly applyClickMessage = signal<string | null>(null);
  readonly coverNote = signal<string>('');
  readonly submittingApplication = signal(false);
  readonly saveBusy = signal(false);
  readonly saveGuestPrompt = signal(false);
  readonly saveMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.savedItemsService.ensureLoaded();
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
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Job listing not found.');
        this.loading.set(false);
      }
    });
  }

  onApplyClick(record: PrivateJobRecord): void {
    if (record.applyMode === 'INTERNAL') {
      if (!this.authService.isAuthenticated()) {
        this.applyClickMessage.set('Please sign in with a candidate account to submit an application.');
        return;
      }
      if (!this.authService.hasRole(['CANDIDATE'])) {
        this.applyClickMessage.set('Only candidate accounts can submit internal job applications.');
        return;
      }
      this.submittingApplication.set(true);
      this.applyClickMessage.set(null);
      this.jobsService.applyInternalJob(record.slug, this.coverNote().trim() || null).subscribe({
        next: () => {
          this.submittingApplication.set(false);
          this.coverNote.set('');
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

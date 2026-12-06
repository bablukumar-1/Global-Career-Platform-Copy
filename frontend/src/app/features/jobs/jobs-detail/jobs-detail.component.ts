import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { JobsService, PrivateJobRecord } from '../../../core/services/jobs.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';

@Component({
  selector: 'app-jobs-detail',
  standalone: true,
  imports: [
    CommonModule,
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
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly job = signal<PrivateJobRecord | null>(null);
  readonly applyClickMessage = signal<string | null>(null);

  ngOnInit(): void {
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
        this.applyClickMessage.set('Please sign in to submit an application for this job.');
        return;
      }
      this.jobsService.applyInternalJob(record.slug).subscribe({
        next: () => {
          this.applyClickMessage.set(
            'Application submitted. You can track it in Dashboard → My Applications.'
          );
        },
        error: (err) => {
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

  retry(): void {
    const slug = this.route.snapshot.paramMap.get('slug') || '';
    this.loadJob(slug);
  }
}

import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  EmployerProfile,
  JobEmploymentType,
  JobsService,
  JobWorkMode,
  PrivateJobRecord
} from '../../core/services/jobs.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { RichTextEditorComponent } from '../../shared/components/rich-text-editor/rich-text-editor.component';

@Component({
  selector: 'app-employer-jobs',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    RichTextEditorComponent
  ],
  templateUrl: './employer-jobs.component.html',
  styleUrl: './employer-jobs.component.css'
})
export class EmployerJobsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly jobsService = inject(JobsService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly employer = signal<EmployerProfile | null>(null);
  readonly myJobs = signal<PrivateJobRecord[]>([]);
  readonly editingJob = signal<PrivateJobRecord | null>(null);

  readonly profileForm = this.fb.nonNullable.group({
    companyName: ['', [Validators.required, Validators.minLength(2)]],
    countryCode: ['IN', [Validators.required]],
    website: [''],
    companySize: ['11-50'],
    description: [''],
    contactEmail: ['']
  });

  readonly jobForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(3)]],
    description: ['', [Validators.required, Validators.minLength(20)]],
    responsibilities: [''],
    requirements: [''],
    qualifications: [''],
    additionalInfo: [''],
    employmentType: ['FULL_TIME' as JobEmploymentType, [Validators.required]],
    workMode: ['HYBRID' as JobWorkMode, [Validators.required]],
    countryCode: ['IN', [Validators.required]],
    experienceMinYears: [0, [Validators.min(0)]],
    salaryMin: [''],
    salaryMax: [''],
    salaryCurrency: ['INR'],
    applyMode: ['EXTERNAL' as 'EXTERNAL' | 'INTERNAL', [Validators.required]],
    externalApplyUrl: ['', [Validators.required, Validators.pattern(/^https?:\/\/.+/i)]],
    submitForReview: [true]
  });

  ngOnInit(): void {
    this.jobForm.controls.applyMode.valueChanges.subscribe((mode) => {
      this.syncApplyUrlValidator(mode);
    });
    this.loadWorkspace();
  }

  private syncApplyUrlValidator(mode: 'EXTERNAL' | 'INTERNAL'): void {
    const ctrl = this.jobForm.controls.externalApplyUrl;
    if (mode === 'EXTERNAL') {
      ctrl.setValidators([Validators.required, Validators.pattern(/^https?:\/\/.+/i)]);
    } else {
      ctrl.setValidators([Validators.pattern(/^https?:\/\/.+/i)]);
    }
    ctrl.updateValueAndValidity({ emitEvent: false });
  }

  loadWorkspace(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.jobsService.getEmployerProfile().subscribe({
      next: (prof) => {
        this.employer.set(prof);
        if (prof) {
          this.profileForm.patchValue({
            companyName: prof.companyName,
            countryCode: prof.countryCode,
            website: prof.website || '',
            companySize: prof.companySize || '11-50',
            description: prof.description || '',
            contactEmail: prof.contactEmail || ''
          });
        }
        this.jobsService.listEmployerJobs(1).subscribe({
          next: (res) => {
            this.myJobs.set(res.items);
            this.loading.set(false);
          },
          error: () => {
            this.loading.set(false);
          }
        });
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load employer workspace.');
        this.loading.set(false);
      }
    });
  }

  onSaveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    const raw = this.profileForm.getRawValue();
    this.saving.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.jobsService
      .saveEmployerProfile({
        companyName: raw.companyName,
        countryCode: raw.countryCode,
        website: raw.website.trim() || null,
        companySize: raw.companySize || null,
        description: raw.description,
        contactEmail: raw.contactEmail.trim() || null,
        version: this.employer()?.__v
      })
      .subscribe({
        next: (prof) => {
          this.employer.set(prof);
          this.saving.set(false);
          this.successMessage.set('Company profile saved.');
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to save company profile.');
        }
      });
  }

  editJob(job: PrivateJobRecord): void {
    this.editingJob.set(job);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.jobForm.patchValue({
      title: job.title,
      description: job.description || '',
      responsibilities: job.responsibilities || '',
      requirements: job.requirements || '',
      qualifications: job.qualifications || '',
      additionalInfo: job.additionalInfo || '',
      employmentType: job.employmentType,
      workMode: job.workMode,
      countryCode: job.countryCode,
      experienceMinYears: job.experienceMinYears ?? 0,
      salaryMin: job.salaryMin !== null ? String(job.salaryMin) : '',
      salaryMax: job.salaryMax !== null ? String(job.salaryMax) : '',
      salaryCurrency: job.salaryCurrency || 'INR',
      applyMode: job.applyMode,
      externalApplyUrl: job.externalApplyUrl || '',
      submitForReview: job.publicationStatus === 'PENDING_REVIEW'
    });
    this.syncApplyUrlValidator(job.applyMode);
  }

  cancelEdit(): void {
    this.editingJob.set(null);
    this.jobForm.reset({
      title: '',
      description: '',
      responsibilities: '',
      requirements: '',
      qualifications: '',
      additionalInfo: '',
      employmentType: 'FULL_TIME',
      workMode: 'HYBRID',
      countryCode: 'IN',
      experienceMinYears: 0,
      salaryMin: '',
      salaryMax: '',
      salaryCurrency: 'INR',
      applyMode: 'EXTERNAL',
      externalApplyUrl: '',
      submitForReview: true
    });
    this.syncApplyUrlValidator('EXTERNAL');
  }

  onCreateJob(): void {
    if (this.jobForm.invalid) {
      this.jobForm.markAllAsTouched();
      return;
    }
    const raw = this.jobForm.getRawValue();
    this.saving.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const payload: Record<string, unknown> = {
      title: raw.title,
      description: raw.description,
      responsibilities: raw.responsibilities || null,
      requirements: raw.requirements || null,
      qualifications: raw.qualifications || null,
      additionalInfo: raw.additionalInfo || null,
      employmentType: raw.employmentType,
      workMode: raw.workMode,
      countryCode: raw.countryCode,
      experienceMinYears: Number(raw.experienceMinYears) || 0,
      salaryMin: raw.salaryMin !== '' ? Number(raw.salaryMin) : null,
      salaryMax: raw.salaryMax !== '' ? Number(raw.salaryMax) : null,
      salaryCurrency: raw.salaryCurrency.trim() || null,
      applyMode: raw.applyMode,
      externalApplyUrl: raw.applyMode === 'EXTERNAL' ? raw.externalApplyUrl.trim() : null,
      submitForReview: raw.submitForReview
    };

    const editing = this.editingJob();
    const request$ = editing
      ? this.jobsService.updateEmployerJob(editing._id, { ...payload, version: editing.__v })
      : this.jobsService.createEmployerJob(payload);

    request$.subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.successMessage.set(
          editing
            ? `Job "${saved.title}" updated (${saved.publicationStatus}).`
            : `Job "${saved.title}" saved as ${saved.publicationStatus}.`
        );
        this.cancelEdit();
        this.loadWorkspace();
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to save job.');
      }
    });
  }

  resubmit(job: PrivateJobRecord): void {
    this.jobsService.resubmitEmployerJob(job._id, job.__v).subscribe({
      next: () => {
        this.successMessage.set(`Job "${job.title}" resubmitted for review.`);
        this.loadWorkspace();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to resubmit job.');
      }
    });
  }

  archive(job: PrivateJobRecord): void {
    this.jobsService.archiveEmployerJob(job._id).subscribe({
      next: () => {
        this.successMessage.set(`Job "${job.title}" archived.`);
        this.loadWorkspace();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to archive job.');
      }
    });
  }
}

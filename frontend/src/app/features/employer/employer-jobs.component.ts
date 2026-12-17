import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  EmployerOverviewMetrics,
  EmployerProfile,
  JobEmploymentType,
  JobScreeningQuestion,
  JobScreeningQuestionType,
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
    FormsModule,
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
  readonly overview = signal<EmployerOverviewMetrics>({
    hasProfile: false,
    activeJobs: 0,
    totalJobs: 0,
    pendingReviewJobs: 0,
    draftJobs: 0,
    totalApplicants: 0,
    newApplicants: 0,
    underReviewApplicants: 0,
    shortlistedApplicants: 0,
    hiredApplicants: 0
  });
  readonly activeSection = signal<'all' | 'post' | 'jobs' | 'profile'>('all');
  readonly myJobs = signal<PrivateJobRecord[]>([]);
  readonly editingJob = signal<PrivateJobRecord | null>(null);
  readonly screeningQuestions = signal<Array<{
    questionId?: string;
    prompt: string;
    type: JobScreeningQuestionType;
    required: boolean;
    optionsText: string;
  }>>([]);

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
    stateRegion: [''],
    city: [''],
    workLocation: [''],
    experienceMinYears: [0, [Validators.min(0), Validators.max(60)]],
    experienceMaxYears: ['', [Validators.min(0), Validators.max(60)]],
    salaryMin: [''],
    salaryMax: [''],
    salaryCurrency: ['INR'],
    salaryPeriod: ['YEARLY' as 'HOURLY' | 'MONTHLY' | 'YEARLY'],
    salaryVisible: [true],
    applyMode: ['EXTERNAL' as 'EXTERNAL' | 'INTERNAL', [Validators.required]],
    externalApplyUrl: ['', [Validators.required, Validators.pattern(/^https?:\/\/.+/i)]],
    sourceName: ['', [Validators.maxLength(160)]],
    sourceUrl: ['', [Validators.pattern(/^https?:\/\/.+/i)]],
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
    this.jobsService.getEmployerOverview?.()?.subscribe({
      next: (metrics) => this.overview.set(metrics),
      error: () => {}
    });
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

  setSection(section: 'all' | 'post' | 'jobs' | 'profile'): void {
    this.activeSection.set(section);
  }

  editJob(job: PrivateJobRecord): void {
    this.editingJob.set(job);
    this.activeSection.set('post');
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
      stateRegion: job.stateRegion || '',
      city: job.city || '',
      workLocation: job.workLocation || '',
      experienceMinYears: job.experienceMinYears ?? 0,
      experienceMaxYears:
        job.experienceMaxYears !== null && job.experienceMaxYears !== undefined
          ? String(job.experienceMaxYears)
          : '',
      salaryMin: job.salaryMin !== null ? String(job.salaryMin) : '',
      salaryMax: job.salaryMax !== null ? String(job.salaryMax) : '',
      salaryCurrency: job.salaryCurrency || 'INR',
      salaryPeriod: job.salaryPeriod || 'YEARLY',
      salaryVisible: job.salaryVisible ?? true,
      applyMode: job.applyMode,
      externalApplyUrl: job.externalApplyUrl || '',
      sourceName: job.sourceName || '',
      sourceUrl: job.sourceUrl || '',
      submitForReview: job.publicationStatus === 'PENDING_REVIEW'
    });
    this.screeningQuestions.set(
      (job.screeningQuestions || []).map((q: JobScreeningQuestion) => ({
        questionId: q.questionId,
        prompt: q.prompt,
        type: q.type,
        required: Boolean(q.required),
        optionsText: (q.options || []).join(', ')
      }))
    );
    this.syncApplyUrlValidator(job.applyMode);
  }

  cancelEdit(): void {
    this.editingJob.set(null);
    this.screeningQuestions.set([]);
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
      experienceMaxYears: '',
      salaryMin: '',
      salaryMax: '',
      salaryCurrency: 'INR',
      applyMode: 'EXTERNAL',
      externalApplyUrl: '',
      sourceName: '',
      sourceUrl: '',
      submitForReview: true
    });
    this.syncApplyUrlValidator('EXTERNAL');
  }

  addScreeningQuestion(): void {
    if (this.screeningQuestions().length >= 5) return;
    this.screeningQuestions.update((list) => [
      ...list,
      { prompt: '', type: 'TEXT', required: false, optionsText: '' }
    ]);
  }

  removeScreeningQuestion(index: number): void {
    this.screeningQuestions.update((list) => list.filter((_, idx) => idx !== index));
  }

  setFresherExperience(): void {
    this.jobForm.patchValue({
      experienceMinYears: 0,
      experienceMaxYears: ''
    });
  }

  experienceRangeInvalid(): boolean {
    const min = Number(this.jobForm.controls.experienceMinYears.value ?? 0);
    const maxRaw = this.jobForm.controls.experienceMaxYears.value;
    if (maxRaw === '' || maxRaw === null || maxRaw === undefined) {
      return false;
    }
    const max = Number(maxRaw);
    return Number.isFinite(min) && Number.isFinite(max) && max < min;
  }

  onCreateJob(): void {
    if (this.jobForm.invalid || this.experienceRangeInvalid()) {
      this.jobForm.markAllAsTouched();
      if (this.experienceRangeInvalid()) {
        this.errorMessage.set('Maximum experience must be greater than or equal to minimum experience.');
      }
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
      stateRegion: raw.stateRegion.trim() || null,
      city: raw.city.trim() || null,
      workLocation: raw.workLocation.trim() || null,
      experienceMinYears: Number(raw.experienceMinYears) || 0,
      experienceMaxYears:
        raw.experienceMaxYears !== '' && raw.experienceMaxYears !== null
          ? Number(raw.experienceMaxYears)
          : null,
      salaryMin: raw.salaryMin !== '' ? Number(raw.salaryMin) : null,
      salaryMax: raw.salaryMax !== '' ? Number(raw.salaryMax) : null,
      salaryCurrency: raw.salaryCurrency.trim() || null,
      salaryPeriod: raw.salaryPeriod || 'YEARLY',
      salaryVisible: Boolean(raw.salaryVisible),
      applyMode: raw.applyMode,
      externalApplyUrl: raw.applyMode === 'EXTERNAL' ? raw.externalApplyUrl.trim() : null,
      sourceName: raw.sourceName.trim() || null,
      sourceUrl: raw.sourceUrl.trim() || null,
      screeningQuestions:
        raw.applyMode === 'INTERNAL'
          ? this.screeningQuestions()
              .filter((q) => q.prompt.trim().length > 0)
              .map((q) => ({
                ...(q.questionId ? { questionId: q.questionId } : {}),
                prompt: q.prompt.trim(),
                type: q.type,
                required: Boolean(q.required),
                options:
                  q.type === 'SINGLE_CHOICE'
                    ? q.optionsText
                        .split(',')
                        .map((o) => o.trim())
                        .filter(Boolean)
                    : []
              }))
          : [],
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

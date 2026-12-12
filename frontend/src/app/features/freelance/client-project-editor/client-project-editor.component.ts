import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { CategoryRecord, SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import {
  FreelanceProjectRecord,
  FreelancerCurrency,
  FreelanceService,
  ProjectEstimatedDuration,
  ProjectExperienceLevel,
  ProjectPricingType,
  ProjectWorkMode
} from '../../../core/services/freelance.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-client-project-editor',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, LoadingStateComponent, ErrorStateComponent],
  templateUrl: './client-project-editor.component.html',
  styleUrl: './client-project-editor.component.css'
})
export class ClientProjectEditorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly freelanceService = inject(FreelanceService);
  private readonly taxonomyService = inject(TaxonomyService);
  private readonly locationService = inject(LocationService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly previewMode = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly projectId = signal<string | null>(null);
  readonly existingProject = signal<FreelanceProjectRecord | null>(null);
  readonly categories = signal<CategoryRecord[]>([]);
  readonly skills = signal<SkillRecord[]>([]);
  readonly locations = signal<LocationNode[]>([]);
  readonly selectedSkillIds = signal<string[]>([]);

  readonly form = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(140)]],
    description: ['', [Validators.required, Validators.minLength(50), Validators.maxLength(8000)]],
    requirements: [''],
    deliverables: [''],
    categoryId: ['', [Validators.required]],
    pricingType: ['FIXED' as ProjectPricingType, [Validators.required]],
    budgetMin: [100, [Validators.required, Validators.min(0)]],
    budgetMax: [500, [Validators.required, Validators.min(0)]],
    currency: ['USD' as FreelancerCurrency, [Validators.required]],
    experienceLevel: ['INTERMEDIATE' as ProjectExperienceLevel, [Validators.required]],
    estimatedDuration: ['1_TO_3_MONTHS' as ProjectEstimatedDuration, [Validators.required]],
    deadlineAt: [''],
    workMode: ['REMOTE' as ProjectWorkMode, [Validators.required]],
    countryCode: ['US', [Validators.required]],
    locationId: ['']
  });

  ngOnInit(): void {
    this.loadTaxonomies();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.projectId.set(id);
      this.loadProject(id);
    } else {
      this.loadLocations('US');
    }
  }

  onCountryChange(code: string): void {
    this.form.patchValue({ locationId: '' });
    this.locations.set([]);
    if (code) {
      this.loadLocations(code);
    }
  }

  toggleSkill(skillId: string): void {
    const current = this.selectedSkillIds();
    if (current.includes(skillId)) {
      this.selectedSkillIds.set(current.filter((id) => id !== skillId));
    } else if (current.length < 15) {
      this.selectedSkillIds.set([...current, skillId]);
    }
  }

  saveProject(submitForReview: boolean): void {
    if (this.form.invalid || this.selectedSkillIds().length === 0) {
      this.form.markAllAsTouched();
      if (this.selectedSkillIds().length === 0) {
        this.errorMessage.set('Please select at least 1 required skill.');
      }
      return;
    }

    const raw = this.form.getRawValue();
    if (Number(raw.budgetMax) < Number(raw.budgetMin)) {
      this.errorMessage.set('Maximum budget must be greater than or equal to minimum budget.');
      return;
    }

    this.saving.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const payload: Record<string, unknown> = {
      title: raw.title.trim(),
      description: raw.description.trim(),
      requirements: raw.requirements.trim(),
      deliverables: raw.deliverables.trim(),
      categoryId: raw.categoryId,
      skillIds: this.selectedSkillIds(),
      pricingType: raw.pricingType,
      budgetMin: Number(raw.budgetMin),
      budgetMax: Number(raw.budgetMax),
      currency: raw.currency,
      experienceLevel: raw.experienceLevel,
      estimatedDuration: raw.estimatedDuration,
      deadlineAt: raw.deadlineAt ? new Date(raw.deadlineAt).toISOString() : null,
      workMode: raw.workMode,
      countryCode: raw.countryCode,
      locationId: raw.locationId || null
    };

    const id = this.projectId();
    if (!id) {
      this.freelanceService
        .createClientProject({ ...payload, submitForReview })
        .subscribe({
          next: () => {
            this.saving.set(false);
            void this.router.navigate(['/client/projects']);
          },
          error: (err) => {
            this.errorMessage.set(err?.error?.error?.message || 'Failed to create project.');
            this.saving.set(false);
          }
        });
      return;
    }

    payload['version'] = this.existingProject()?.__v;
    this.freelanceService.updateClientProject(id, payload).subscribe({
      next: (updated) => {
        this.existingProject.set(updated);
        if (submitForReview && (updated.moderationStatus === 'DRAFT' || updated.moderationStatus === 'REJECTED')) {
          this.freelanceService.submitClientProject(updated._id, updated.__v).subscribe({
            next: () => {
              this.saving.set(false);
              void this.router.navigate(['/client/projects']);
            },
            error: (err) => {
              this.errorMessage.set(err?.error?.error?.message || 'Saved, but submission failed.');
              this.saving.set(false);
            }
          });
        } else {
          this.saving.set(false);
          this.successMessage.set(
            updated.moderationStatus === 'PENDING_REVIEW'
              ? 'Changes saved and submitted for OD-15 moderation.'
              : 'Draft saved.'
          );
        }
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Failed to update project.');
        this.saving.set(false);
      }
    });
  }

  private loadProject(id: string): void {
    this.loading.set(true);
    this.freelanceService.getClientProjectById(id).subscribe({
      next: (p) => {
        this.existingProject.set(p);
        const categoryId = typeof p.categoryId === 'object' ? p.categoryId._id : p.categoryId;
        const locId = typeof p.locationId === 'object' && p.locationId ? p.locationId._id : (p.locationId as string) || '';
        const skillIds = (p.skillIds || []).map((s) => (typeof s === 'object' ? s._id : s));
        this.selectedSkillIds.set(skillIds);

        this.form.patchValue({
          title: p.title,
          description: p.description,
          requirements: p.requirements || '',
          deliverables: p.deliverables || '',
          categoryId,
          pricingType: p.pricingType,
          budgetMin: p.budgetMin,
          budgetMax: p.budgetMax,
          currency: p.currency,
          experienceLevel: p.experienceLevel,
          estimatedDuration: p.estimatedDuration,
          deadlineAt: p.deadlineAt ? new Date(p.deadlineAt).toISOString().slice(0, 10) : '',
          workMode: p.workMode,
          countryCode: p.countryCode,
          locationId: locId
        });
        this.loadLocations(p.countryCode);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load project.');
        this.loading.set(false);
      }
    });
  }

  private loadTaxonomies(): void {
    this.taxonomyService.listCategories({ portal: 'FREELANCE', limit: 50 }).subscribe({
      next: (res) => this.categories.set(res.items),
      error: () => this.categories.set([])
    });
    this.taxonomyService.listSkills({ limit: 50 }).subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => this.skills.set([])
    });
  }

  private loadLocations(code: string): void {
    this.locationService.listNodes(code, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }
}

import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import {
  JobEmploymentType,
  JobsService,
  JobWorkMode,
  RecommendedJobItem
} from '../../../core/services/jobs.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-recommended-jobs',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './recommended-jobs.component.html',
  styleUrl: './recommended-jobs.component.css'
})
export class RecommendedJobsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly jobsService = inject(JobsService);
  private readonly taxonomyService = inject(TaxonomyService);
  private readonly locationService = inject(LocationService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(false);
  readonly savingProfile = signal(false);
  readonly profileEditorOpen = signal(false);
  readonly profileComplete = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<RecommendedJobItem[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });

  readonly skills = signal<SkillRecord[]>([]);
  readonly locations = signal<LocationNode[]>([]);
  readonly selectedSkillIds = signal<string[]>([]);
  readonly selectedCountries = signal<string[]>([]);
  readonly selectedLocationIds = signal<string[]>([]);
  readonly selectedTypes = signal<JobEmploymentType[]>([]);
  readonly selectedModes = signal<JobWorkMode[]>([]);

  readonly employmentTypes: ReadonlyArray<JobEmploymentType> = [
    'FULL_TIME',
    'PART_TIME',
    'CONTRACT',
    'INTERNSHIP'
  ];
  readonly workModes: ReadonlyArray<JobWorkMode> = ['ONSITE', 'HYBRID', 'REMOTE'];

  readonly profileForm = this.fb.nonNullable.group({
    qualifications: [''],
    experienceYears: [''],
    locationCountry: ['IN']
  });

  ngOnInit(): void {
    if (!this.authService.isAuthenticated()) {
      return;
    }
    this.taxonomyService.listSkills({ limit: 100 }).subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => {}
    });
    this.loadLocations('IN');
    this.loadData(1);
  }

  loadLocations(countryCode: string): void {
    if (!countryCode) {
      this.locations.set([]);
      return;
    }
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }

  loadData(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.jobsService.getSeekerProfile().subscribe({
      next: (prof) => {
        if (prof) {
          this.profileForm.patchValue({
            qualifications: prof.qualifications || '',
            experienceYears:
              prof.experienceYears !== null && prof.experienceYears !== undefined
                ? String(prof.experienceYears)
                : ''
          });
          this.selectedSkillIds.set((prof.skillIds || []).map((s) => s._id));
          this.selectedCountries.set(prof.preferredCountries || []);
          this.selectedLocationIds.set((prof.preferredLocationIds || []).map((l) => l._id));
          this.selectedTypes.set(prof.preferredEmploymentTypes || []);
          this.selectedModes.set(prof.preferredWorkModes || []);
        }
      },
      error: () => {}
    });

    this.jobsService.getRecommendedJobs(page, 12).subscribe({
      next: (res) => {
        this.profileComplete.set(res.profileComplete);
        this.items.set(res.items);
        this.meta.set(res.meta);
        if (!res.profileComplete) {
          this.profileEditorOpen.set(true);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load recommendations.');
        this.loading.set(false);
      }
    });
  }

  toggleItem<T>(listSignal: ReturnType<typeof signal<T[]>>, value: T): void {
    listSignal.update((curr) =>
      curr.includes(value) ? curr.filter((x) => x !== value) : [...curr, value]
    );
  }

  onSaveProfile(): void {
    const raw = this.profileForm.getRawValue();
    this.savingProfile.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.jobsService
      .saveSeekerProfile({
        skillIds: this.selectedSkillIds(),
        qualifications: raw.qualifications.trim() || null,
        experienceYears: raw.experienceYears !== '' ? Number(raw.experienceYears) : null,
        preferredCountries: this.selectedCountries(),
        preferredLocationIds: this.selectedLocationIds(),
        preferredEmploymentTypes: this.selectedTypes(),
        preferredWorkModes: this.selectedModes()
      })
      .subscribe({
        next: () => {
          this.savingProfile.set(false);
          this.successMessage.set('Job preferences saved.');
          this.profileEditorOpen.set(false);
          this.loadData(1);
        },
        error: (err) => {
          this.savingProfile.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to save preferences.');
        }
      });
  }
}

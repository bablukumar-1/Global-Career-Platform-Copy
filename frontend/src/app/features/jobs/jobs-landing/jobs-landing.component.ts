import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  JobEmploymentType,
  JobsService,
  JobWorkMode,
  PrivateJobRecord
} from '../../../core/services/jobs.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { CategoryRecord, SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { ListingCardComponent, ListingCardData } from '../../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-jobs-landing',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    ListingCardComponent,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './jobs-landing.component.html',
  styleUrl: './jobs-landing.component.css'
})
export class JobsLandingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly jobsService = inject(JobsService);
  private readonly locationService = inject(LocationService);
  private readonly taxonomyService = inject(TaxonomyService);
  private readonly seoService = inject(SeoService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly cards = signal<ListingCardData[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });
  readonly locations = signal<LocationNode[]>([]);
  readonly categories = signal<CategoryRecord[]>([]);
  readonly skills = signal<SkillRecord[]>([]);

  readonly filterForm = this.fb.nonNullable.group({
    q: [''],
    countryCode: [''],
    locationId: [''],
    categoryId: [''],
    skillId: [''],
    employmentType: ['' as JobEmploymentType | ''],
    workMode: ['' as JobWorkMode | ''],
    experienceYears: [''],
    salaryMin: [''],
    salaryCurrency: ['']
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Global Private Jobs — Global Career Platform',
      description: 'Search verified private-sector opportunities across India, USA, UAE, UK, Russia, and remote roles.',
      canonicalPath: '/jobs'
    });

    this.loadFilterLookups();
    this.loadJobs(1);
  }

  onCountryChange(): void {
    const code = this.filterForm.controls.countryCode.value;
    if (code) {
      this.siteContext.setCountry(code);
      this.filterForm.controls.locationId.setValue('');
      this.loadLocations(code);
    } else {
      this.locations.set([]);
    }
    this.loadJobs(1);
  }

  loadFilterLookups(): void {
    const code = this.filterForm.controls.countryCode.value;
    if (code) {
      this.loadLocations(code);
    }
    this.taxonomyService.listCategories({ portal: 'PRIVATE', limit: 50 }).subscribe({
      next: (res) => this.categories.set(res.items),
      error: () => this.categories.set([])
    });
    this.taxonomyService.listSkills({ limit: 50 }).subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => this.skills.set([])
    });
  }

  loadLocations(countryCode: string): void {
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }

  loadJobs(page: number): void {
    const raw = this.filterForm.getRawValue();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.jobsService
      .listPublicJobs({
        q: raw.q.trim() || undefined,
        countryCode: raw.countryCode || undefined,
        locationId: raw.locationId || undefined,
        categoryId: raw.categoryId || undefined,
        skillIds: raw.skillId || undefined,
        employmentType: raw.employmentType || undefined,
        workMode: raw.workMode || undefined,
        experienceYears: raw.experienceYears !== '' ? Number(raw.experienceYears) : null,
        salaryMin: raw.salaryMin !== '' ? Number(raw.salaryMin) : null,
        salaryCurrency: raw.salaryCurrency.trim() || undefined,
        page,
        limit: 12
      })
      .subscribe({
        next: (res) => {
          this.cards.set(res.items.map((j) => this.toCard(j)));
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load private jobs.');
          this.loading.set(false);
        }
      });
  }

  resetFilters(): void {
    this.filterForm.reset({
      q: '',
      countryCode: this.siteContext.selectedCountryCode(),
      locationId: '',
      categoryId: '',
      skillId: '',
      employmentType: '',
      workMode: '',
      experienceYears: '',
      salaryMin: '',
      salaryCurrency: ''
    });
    this.loadJobs(1);
  }

  private toCard(job: PrivateJobRecord): ListingCardData {
    const loc =
      job.workMode === 'REMOTE'
        ? `Remote (${job.countryCode})`
        : job.locationIds?.map((l) => l.name).join(', ') || job.countryCode;

    const salaryLabel =
      job.salaryMin !== null && job.salaryMin !== undefined
        ? `${job.salaryCurrency || ''} ${job.salaryMin}${job.salaryMax ? '-' + job.salaryMax : '+'}`.trim()
        : undefined;

    const workModeMap: Record<string, string> = {
      REMOTE: 'Remote',
      HYBRID: 'Hybrid',
      ONSITE: 'On-site'
    };
    const employmentTypeMap: Record<string, string> = {
      FULL_TIME: 'Full-time',
      PART_TIME: 'Part-time',
      CONTRACT: 'Contract',
      INTERNSHIP: 'Internship'
    };

    return {
      itemType: 'JOB',
      itemId: job._id,
      title: job.title,
      organization: job.companyName,
      companyLogoUrl:
        typeof job.employerId === 'object' && job.employerId !== null
          ? (job.employerId.logoUrl ?? null)
          : null,
      portalLabel: 'Private Jobs',
      countryCode: job.countryCode,
      locationLabel: loc,
      publishedLabel: job.publishedAt
        ? `Posted ${new Date(job.publishedAt).toLocaleDateString()}`
        : undefined,
      employmentTypeLabel: employmentTypeMap[job.employmentType] || job.employmentType.replace('_', ' '),
      workModeLabel: workModeMap[job.workMode] || job.workMode,
      experienceLabel: `${job.experienceMinYears}${job.experienceMaxYears ? '-' + job.experienceMaxYears : '+'} yrs exp`,
      salaryLabel,
      skills: job.skillIds?.map((s) => s.name) || [],
      verified: job.verificationStatus === 'VERIFIED',
      verifiedAt: null,
      route: `/jobs/detail/${job.slug}`,
      actionLabel: 'View Details / Apply'
    };
  }
}

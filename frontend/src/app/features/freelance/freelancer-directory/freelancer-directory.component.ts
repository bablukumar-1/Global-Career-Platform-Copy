import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  FreelancerCurrency,
  FreelanceService,
  PublicFreelancerRecord
} from '../../../core/services/freelance.service';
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
  selector: 'app-freelancer-directory',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    ListingCardComponent,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './freelancer-directory.component.html',
  styleUrl: './freelancer-directory.component.css'
})
export class FreelancerDirectoryComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly freelanceService = inject(FreelanceService);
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
    minExperience: [''],
    availabilityStatus: ['' as 'AVAILABLE' | 'BUSY' | ''],
    maxRate: [''],
    currency: ['' as FreelancerCurrency | ''],
    sort: ['newest' as 'newest' | 'experience_desc' | 'rate_asc' | 'rate_desc' | 'rating_desc']
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Freelancer Directory — Global Career Platform',
      description: 'Search and filter approved freelance specialists across countries, skills, and categories.',
      canonicalPath: '/freelance/freelancers'
    });

    const q = this.route.snapshot.queryParamMap.get('q') ?? '';
    const countryCode = this.route.snapshot.queryParamMap.get('countryCode') ?? '';
    this.filterForm.patchValue({ q, countryCode });

    if (countryCode) {
      this.loadLocations(countryCode);
    }

    this.taxonomyService.listCategories({ portal: 'FREELANCE', limit: 50 }).subscribe({
      next: (res) => this.categories.set(res.items),
      error: () => this.categories.set([])
    });
    this.taxonomyService.listSkills({ limit: 50 }).subscribe({
      next: (res) => this.skills.set(res.items),
      error: () => this.skills.set([])
    });

    this.loadFreelancers(1);
  }

  onCountryChange(): void {
    const code = this.filterForm.controls.countryCode.value;
    this.filterForm.controls.locationId.setValue('');
    if (code) {
      this.loadLocations(code);
    } else {
      this.locations.set([]);
    }
    this.loadFreelancers(1);
  }

  loadLocations(countryCode: string): void {
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }

  loadFreelancers(page = 1): void {
    const raw = this.filterForm.getRawValue();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listPublicFreelancers({
        q: raw.q.trim() || undefined,
        countryCode: raw.countryCode || undefined,
        locationId: raw.locationId || undefined,
        categoryId: raw.categoryId || undefined,
        skillIds: raw.skillId || undefined,
        minExperience: raw.minExperience !== '' ? Number(raw.minExperience) : null,
        availabilityStatus: raw.availabilityStatus || undefined,
        maxRate: raw.maxRate !== '' ? Number(raw.maxRate) : null,
        currency: raw.currency || undefined,
        sort: raw.sort,
        page,
        limit: 12
      })
      .subscribe({
        next: (res) => {
          this.cards.set(res.items.map((f) => this.toCard(f)));
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load freelancer directory.');
          this.loading.set(false);
        }
      });
  }

  resetFilters(): void {
    this.filterForm.reset({
      q: '',
      countryCode: '',
      locationId: '',
      categoryId: '',
      skillId: '',
      minExperience: '',
      availabilityStatus: '',
      maxRate: '',
      currency: '',
      sort: 'newest'
    });
    this.locations.set([]);
    this.loadFreelancers(1);
  }

  private toCard(f: PublicFreelancerRecord): ListingCardData {
    const rate =
      f.hourlyRate !== null && f.hourlyRate !== undefined
        ? `${f.currency} ${f.hourlyRate}/hr`
        : f.fixedStartingPrice !== null && f.fixedStartingPrice !== undefined
          ? `From ${f.currency} ${f.fixedStartingPrice}`
          : undefined;

    return {
      title: f.displayName,
      organization: f.headline || `@${f.username}`,
      companyLogoUrl: f.profilePhotoUrl ?? null,
      portalLabel: `@${f.username}`,
      countryCode: f.countryCode,
      locationLabel: f.location ? `${f.location.name}, ${f.countryCode}` : f.countryCode,
      workModeLabel: f.availabilityStatus,
      experienceLabel: `${f.experienceYears} yrs exp`,
      salaryLabel: rate,
      skills: f.skills.map((s) => s.name),
      verified: true,
      route: `/freelance/freelancers/${f.username}`,
      actionLabel: 'View Profile'
    };
  }
}

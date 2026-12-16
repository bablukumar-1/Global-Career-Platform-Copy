import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { PaginationMeta } from '../../core/services/admin-owner.service';
import { GOV_SECTIONS, GovPostType } from '../../core/services/gov.service';
import { I18nService } from '../../core/services/i18n.service';
import { JobEmploymentType, JobWorkMode } from '../../core/services/jobs.service';
import { LocationNode, LocationService } from '../../core/services/location.service';
import { SearchService } from '../../core/services/search.service';
import { SeoService } from '../../core/services/seo.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { CategoryRecord, TaxonomyService } from '../../core/services/taxonomy.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListingCardComponent, ListingCardData } from '../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-global-search',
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
  templateUrl: './global-search.component.html',
  styleUrl: './global-search.component.css'
})
export class GlobalSearchComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly searchService = inject(SearchService);
  private readonly locationService = inject(LocationService);
  private readonly taxonomyService = inject(TaxonomyService);
  private readonly seoService = inject(SeoService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly govSections = GOV_SECTIONS;
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly cards = signal<ListingCardData[]>([]);
  readonly disabledPortals = signal<string[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });
  readonly locations = signal<LocationNode[]>([]);
  readonly categories = signal<CategoryRecord[]>([]);

  readonly filterForm = this.fb.nonNullable.group({
    q: [''],
    portal: ['' as 'GOV' | 'PRIVATE' | ''],
    countryCode: [''],
    locationId: [''],
    categoryId: [''],
    postType: ['' as GovPostType | ''],
    employmentType: ['' as JobEmploymentType | ''],
    workMode: ['' as JobWorkMode | '']
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Global Search — Global Career Platform',
      description: 'Search verified Government Posts and Private Jobs across countries.',
      canonicalPath: '/search',
      noIndex: true
    });

    const q = this.route.snapshot.queryParamMap.get('q') ?? '';
    const portal = (this.route.snapshot.queryParamMap.get('portal') as 'GOV' | 'PRIVATE' | '') ?? '';
    const country = this.route.snapshot.queryParamMap.get('countryCode') ?? '';
    this.filterForm.patchValue({ q, portal, countryCode: country });

    this.taxonomyService.listCategories({ portal: 'PRIVATE', limit: 50 }).subscribe({
      next: (res) => this.categories.set(res.items),
      error: () => this.categories.set([])
    });

    if (country) {
      this.loadLocations(country);
    }

    this.runSearch(1);
  }

  onCountryChange(): void {
    const code = this.filterForm.controls.countryCode.value;
    this.filterForm.controls.locationId.setValue('');
    if (code) {
      this.loadLocations(code);
    } else {
      this.locations.set([]);
    }
    this.runSearch(1);
  }

  onPortalChange(): void {
    const portal = this.filterForm.controls.portal.value;
    if (portal === 'GOV') {
      this.filterForm.patchValue({ categoryId: '', employmentType: '', workMode: '' });
    } else if (portal === 'PRIVATE') {
      this.filterForm.patchValue({ postType: '' });
    }
    this.runSearch(1);
  }

  runSearch(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    const raw = this.filterForm.getRawValue();
    this.searchService
      .search({
        q: raw.q,
        portal: raw.portal,
        countryCode: raw.countryCode || undefined,
        locationId: raw.locationId || undefined,
        categoryId: raw.categoryId || undefined,
        postType: raw.postType || undefined,
        employmentType: raw.employmentType || undefined,
        workMode: raw.workMode || undefined,
        page,
        limit: 12
      })
      .subscribe({
        next: (res) => {
          this.cards.set(
            res.items.map((item) => ({
              itemType: item.itemType === 'FREELANCER_PROFILE' ? undefined : item.itemType,
              itemId: item.itemId,
              title: item.title,
              organization: item.organization,
              portalLabel: item.portalLabel,
              countryCode: item.countryCode,
              locationLabel: item.locationLabel,
              dateLabel: item.dateLabel ?? undefined,
              verified: item.verified,
              verifiedAt: item.verifiedAt ? new Date(item.verifiedAt).toLocaleDateString() : null,
              tags: item.tags,
              route: item.route,
              actionLabel: 'View details'
            }))
          );
          this.disabledPortals.set(res.disabledPortals);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to execute global search.');
          this.loading.set(false);
        }
      });
  }

  resetFilters(): void {
    this.filterForm.reset({
      q: '',
      portal: '',
      countryCode: '',
      locationId: '',
      categoryId: '',
      postType: '',
      employmentType: '',
      workMode: ''
    });
    this.locations.set([]);
    this.runSearch(1);
  }

  private loadLocations(countryCode: string): void {
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locations.set(res.items),
      error: () => this.locations.set([])
    });
  }
}

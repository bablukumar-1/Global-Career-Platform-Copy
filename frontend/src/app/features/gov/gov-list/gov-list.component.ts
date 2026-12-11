import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  GOV_SECTIONS,
  GovPostRecord,
  GovSectionMeta,
  GovService
} from '../../../core/services/gov.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { ListingCardComponent, ListingCardData } from '../../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-gov-list',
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
  templateUrl: './gov-list.component.html',
  styleUrl: './gov-list.component.css'
})
export class GovListComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly govService = inject(GovService);
  private readonly locationService = inject(LocationService);
  private readonly seoService = inject(SeoService);
  readonly siteContext = inject(SiteContextService);

  readonly sections = GOV_SECTIONS;
  readonly currentSection = signal<GovSectionMeta>(GOV_SECTIONS[0]);
  readonly locationNodes = signal<LocationNode[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly cards = signal<ListingCardData[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });

  readonly filterForm = this.fb.nonNullable.group({
    q: [''],
    locationId: [''],
    sort: ['latest' as 'latest' | 'deadline']
  });

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const country = params.get('country');
      const sectionSeg = params.get('section') || 'jobs';
      if (country) {
        this.siteContext.setCountry(country);
      }
      const matched = this.govService.getSectionBySegment(sectionSeg) ?? GOV_SECTIONS[0];
      this.currentSection.set(matched);

      const q = this.route.snapshot.queryParamMap.get('q') || '';
      this.filterForm.patchValue({ q, locationId: '' });

      this.updateSeo();
      this.loadLocationsForCountry();
      this.loadPosts(1);
    });
  }

  onCountryChange(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    this.siteContext.setCountry(code);
    void this.router.navigate(['/gov', code.toLowerCase(), this.currentSection().segment]);
  }

  applyFilters(): void {
    this.loadPosts(1);
  }

  loadLocationsForCountry(): void {
    const countryCode = this.siteContext.selectedCountryCode();
    this.locationService.listNodes(countryCode, { limit: 100 }).subscribe({
      next: (res) => this.locationNodes.set(res.items),
      error: () => this.locationNodes.set([])
    });
  }

  loadPosts(page: number): void {
    const { q, locationId, sort } = this.filterForm.getRawValue();
    this.loading.set(true);
    this.errorMessage.set(null);

    this.govService
      .listPublicPosts({
        countryCode: this.siteContext.selectedCountryCode(),
        postType: this.currentSection().postType,
        locationId: locationId || undefined,
        q: q.trim() || undefined,
        sort,
        page,
        limit: 12
      })
      .subscribe({
        next: (res) => {
          this.cards.set(res.items.map((p) => this.toCard(p)));
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load listings.');
          this.loading.set(false);
        }
      });
  }

  private updateSeo(): void {
    const country = this.siteContext.selectedCountry();
    const sec = this.currentSection();
    this.seoService.updateMeta({
      title: `${sec.label} in ${country.name} — Global Career Platform`,
      description: `${sec.description} Verified updates for ${country.name}.`,
      canonicalPath: `/gov/${country.code.toLowerCase()}/${sec.segment}`
    });
  }

  private toCard(post: GovPostRecord): ListingCardData {
    const sec = this.currentSection();
    const locationText = post.isNational
      ? 'National'
      : post.locationIds?.map((l) => l.name).join(', ') || post.countryCode;

    return {
      itemType: 'GOV_POST',
      itemId: post._id,
      title: post.title,
      organization: post.departmentName,
      portalLabel: sec.label,
      countryCode: post.countryCode,
      locationLabel: locationText,
      dateLabel: post.lastDate ? `Last Date: ${new Date(post.lastDate).toLocaleDateString()}` : undefined,
      verified: Boolean(post.verifiedAt),
      verifiedAt: post.verifiedAt ? new Date(post.verifiedAt).toLocaleDateString() : null,
      tags: post.qualification ? [post.qualification] : [],
      route: `/gov/${post.countryCode.toLowerCase()}/${sec.segment}/${post.slug}`,
      actionLabel: 'View details'
    };
  }
}

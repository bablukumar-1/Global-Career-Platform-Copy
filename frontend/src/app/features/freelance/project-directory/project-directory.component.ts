import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { LocationNode, LocationService } from '../../../core/services/location.service';
import { CategoryRecord, SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import {
  FreelanceService,
  FreelancerCurrency,
  ProjectExperienceLevel,
  ProjectPricingType,
  ProjectWorkMode,
  PublicProjectRecord
} from '../../../core/services/freelance.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { ListingCardComponent, ListingCardData } from '../../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-project-directory',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListingCardComponent,
    PaginationComponent
  ],
  templateUrl: './project-directory.component.html',
  styleUrl: './project-directory.component.css'
})
export class ProjectDirectoryComponent implements OnInit {
  private readonly freelanceService = inject(FreelanceService);
  private readonly taxonomyService = inject(TaxonomyService);
  private readonly locationService = inject(LocationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly projects = signal<PublicProjectRecord[]>([]);
  readonly cards = signal<ListingCardData[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });

  readonly categories = signal<CategoryRecord[]>([]);
  readonly skills = signal<SkillRecord[]>([]);
  readonly locations = signal<LocationNode[]>([]);

  readonly q = signal('');
  readonly countryCode = signal('');
  readonly locationId = signal('');
  readonly categoryId = signal('');
  readonly skillId = signal('');
  readonly pricingType = signal<ProjectPricingType | ''>('');
  readonly experienceLevel = signal<ProjectExperienceLevel | ''>('');
  readonly workMode = signal<ProjectWorkMode | ''>('');
  readonly minBudget = signal<number | null>(null);
  readonly maxBudget = signal<number | null>(null);
  readonly currency = signal<FreelancerCurrency | ''>('');
  readonly sort = signal<'newest' | 'budget_desc' | 'budget_asc' | 'deadline_asc'>('newest');

  ngOnInit(): void {
    this.loadTaxonomies();
    const qp = this.route.snapshot.queryParamMap;
    this.q.set(qp.get('q') || '');
    this.countryCode.set(qp.get('countryCode') || '');
    if (this.countryCode()) {
      this.loadLocations(this.countryCode());
    }
    this.loadProjects(Number(qp.get('page')) || 1);
  }

  onCountryChange(code: string): void {
    this.countryCode.set(code);
    this.locationId.set('');
    this.locations.set([]);
    if (code) {
      this.loadLocations(code);
    }
  }

  applyFilters(page = 1): void {
    this.mobileFiltersOpen.set(false);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: this.q().trim() || null,
        countryCode: this.countryCode() || null,
        page: page > 1 ? page : null
      },
      queryParamsHandling: 'merge'
    });
    this.loadProjects(page);
  }

  readonly mobileFiltersOpen = signal(false);
  readonly openGroups = signal<Record<string, boolean>>({
    location: true,
    category: true,
    budget: true,
    attributes: true
  });

  readonly activeFilterChips = computed(() => {
    const chips: Array<{ key: string; label: string }> = [];
    if (this.q().trim()) chips.push({ key: 'q', label: `Search: ${this.q().trim()}` });
    if (this.countryCode()) chips.push({ key: 'countryCode', label: `Country: ${this.countryCode()}` });
    if (this.locationId()) {
      const loc = this.locations().find((l) => l._id === this.locationId());
      chips.push({ key: 'locationId', label: `Location: ${loc?.name || 'Selected'}` });
    }
    if (this.categoryId()) {
      const cat = this.categories().find((c) => c._id === this.categoryId());
      chips.push({ key: 'categoryId', label: `Category: ${cat?.name || 'Selected'}` });
    }
    if (this.skillId()) {
      const sk = this.skills().find((s) => s._id === this.skillId());
      chips.push({ key: 'skillId', label: `Skill: ${sk?.name || 'Selected'}` });
    }
    if (this.pricingType()) {
      chips.push({ key: 'pricingType', label: this.pricingType() === 'HOURLY' ? 'Hourly' : 'Fixed Price' });
    }
    if (this.workMode()) chips.push({ key: 'workMode', label: this.workMode() });
    if (this.experienceLevel()) chips.push({ key: 'experienceLevel', label: `Level: ${this.experienceLevel()}` });
    if (this.currency()) chips.push({ key: 'currency', label: `Currency: ${this.currency()}` });
    if (this.minBudget() !== null) chips.push({ key: 'minBudget', label: `Min: ${this.minBudget()}` });
    if (this.maxBudget() !== null) chips.push({ key: 'maxBudget', label: `Max: ${this.maxBudget()}` });
    return chips;
  });

  toggleGroup(group: string): void {
    this.openGroups.update((curr) => ({ ...curr, [group]: !curr[group] }));
  }

  removeChip(key: string): void {
    if (key === 'q') this.q.set('');
    else if (key === 'countryCode') {
      this.countryCode.set('');
      this.locationId.set('');
      this.locations.set([]);
    } else if (key === 'locationId') this.locationId.set('');
    else if (key === 'categoryId') this.categoryId.set('');
    else if (key === 'skillId') this.skillId.set('');
    else if (key === 'pricingType') this.pricingType.set('');
    else if (key === 'workMode') this.workMode.set('');
    else if (key === 'experienceLevel') this.experienceLevel.set('');
    else if (key === 'currency') this.currency.set('');
    else if (key === 'minBudget') this.minBudget.set(null);
    else if (key === 'maxBudget') this.maxBudget.set(null);
    this.applyFilters(1);
  }

  resetFilters(): void {
    this.q.set('');
    this.countryCode.set('');
    this.locationId.set('');
    this.locations.set([]);
    this.categoryId.set('');
    this.skillId.set('');
    this.pricingType.set('');
    this.experienceLevel.set('');
    this.workMode.set('');
    this.minBudget.set(null);
    this.maxBudget.set(null);
    this.currency.set('');
    this.sort.set('newest');
    this.applyFilters(1);
  }

  loadProjects(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listPublicProjects({
        q: this.q().trim() || undefined,
        countryCode: this.countryCode() || undefined,
        locationId: this.locationId() || undefined,
        categoryId: this.categoryId() || undefined,
        skillIds: this.skillId() || undefined,
        pricingType: this.pricingType(),
        experienceLevel: this.experienceLevel(),
        workMode: this.workMode(),
        minBudget: this.minBudget(),
        maxBudget: this.maxBudget(),
        currency: this.currency(),
        sort: this.sort(),
        page,
        limit: 12
      })
      .subscribe({
        next: (res) => {
          this.projects.set(res.items);
          this.cards.set(res.items.map((item) => this.toCard(item)));
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load freelance projects.');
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

  private toCard(p: PublicProjectRecord): ListingCardData {
    const budgetText = `${p.currency} ${p.budgetMin.toLocaleString()}–${p.budgetMax.toLocaleString()}${p.pricingType === 'HOURLY' ? '/hr' : ''}`;
    return {
      title: p.title,
      organization: p.clientSummary.companyName || p.clientSummary.displayName,
      portalLabel: p.pricingType === 'HOURLY' ? 'Hourly Project' : 'Fixed-Price Project',
      verified: true,
      countryCode: p.countryCode,
      locationLabel: p.location?.name ? `${p.location.name}, ${p.countryCode}` : p.countryCode,
      workModeLabel: p.workMode,
      experienceLabel: p.experienceLevel,
      salaryLabel: budgetText,
      skills: p.skills.slice(0, 4).map((s) => s.name),
      route: `/freelance/projects/${p.slug}`,
      actionLabel: 'View Project'
    };
  }
}

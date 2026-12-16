import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import {
  FreelanceService,
  PublicFreelancerRecord,
  PublicProjectRecord
} from '../../../core/services/freelance.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { ListingCardComponent, ListingCardData } from '../../../shared/components/listing-card/listing-card.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-freelance-landing',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    ListingCardComponent,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './freelance-landing.component.html',
  styleUrl: './freelance-landing.component.css'
})
export class FreelanceLandingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly freelanceService = inject(FreelanceService);
  private readonly seoService = inject(SeoService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly cards = signal<ListingCardData[]>([]);

  readonly projectsLoading = signal(true);
  readonly projectsError = signal<string | null>(null);
  readonly projectCards = signal<ListingCardData[]>([]);

  readonly searchForm = this.fb.nonNullable.group({
    q: [''],
    countryCode: ['']
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Freelancing Marketplace — Global Career Platform',
      description: 'Discover vetted independent freelancers by skills, country, experience, and availability.',
      canonicalPath: '/freelance'
    });
    this.loadFeaturedFreelancers();
    this.loadFeaturedProjects();
  }

  onSearchSubmit(): void {
    const { q, countryCode } = this.searchForm.getRawValue();
    void this.router.navigate(['/freelance/freelancers'], {
      queryParams: {
        q: q.trim() || null,
        countryCode: countryCode || null
      }
    });
  }

  loadFeaturedFreelancers(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService.listPublicFreelancers({ limit: 6, sort: 'newest' }).subscribe({
      next: (res) => {
        this.cards.set(res.items.map((f) => this.toCard(f)));
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load freelancers.');
        this.loading.set(false);
      }
    });
  }

  loadFeaturedProjects(): void {
    this.projectsLoading.set(true);
    this.projectsError.set(null);

    this.freelanceService.listPublicProjects({ limit: 6, sort: 'newest' }).subscribe({
      next: (res) => {
        this.projectCards.set(res.items.map((p) => this.toProjectCard(p)));
        this.projectsLoading.set(false);
      },
      error: (err) => {
        this.projectsError.set(err?.error?.error?.message || 'Unable to load freelance projects.');
        this.projectsLoading.set(false);
      }
    });
  }

  private toProjectCard(p: PublicProjectRecord): ListingCardData {
    const budget = `${p.currency} ${p.budgetMin.toLocaleString()}–${p.budgetMax.toLocaleString()}${p.pricingType === 'HOURLY' ? '/hr' : ''}`;
    return {
      title: p.title,
      organization: p.clientSummary.companyName || p.clientSummary.displayName,
      portalLabel: p.pricingType === 'HOURLY' ? 'Hourly Project' : 'Fixed-Price Project',
      countryCode: p.countryCode,
      locationLabel: p.location ? `${p.location.name}, ${p.countryCode}` : p.countryCode,
      workModeLabel: p.workMode,
      experienceLabel: p.experienceLevel,
      salaryLabel: budget,
      skills: p.skills.map((s) => s.name),
      verified: true,
      route: `/freelance/projects/${p.slug}`,
      actionLabel: 'View Project'
    };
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

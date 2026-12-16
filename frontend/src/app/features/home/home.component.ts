import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GovService } from '../../core/services/gov.service';
import { HealthResponse, HealthService } from '../../core/services/health.service';
import { I18nService } from '../../core/services/i18n.service';
import { JobsService } from '../../core/services/jobs.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ListingCardComponent, ListingCardData } from '../../shared/components/listing-card/listing-card.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, EmptyStateComponent, ListingCardComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly healthService = inject(HealthService);
  private readonly jobsService = inject(JobsService);
  private readonly govService = inject(GovService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly healthLoading = signal(true);
  readonly healthData = signal<HealthResponse['data'] | null>(null);
  readonly healthError = signal(false);

  readonly latestOpportunities = signal<ListingCardData[]>([]);
  readonly opportunitiesLoading = signal(false);

  readonly searchForm = this.fb.nonNullable.group({
    q: [''],
    country: [this.siteContext.selectedCountryCode()],
    portal: ['ALL']
  });

  readonly portals = [
    {
      key: 'GOV',
      title: 'Government Jobs & Exams',
      description:
        'Verified public-sector recruitments, results, admit cards, scholarships, and admissions across countries.',
      route: '/gov',
      badge: 'Official Sources'
    },
    {
      key: 'PRIVATE',
      title: 'Global Private Jobs',
      description:
        'Search full-time, hybrid, and remote opportunities from private employers worldwide.',
      route: '/jobs',
      badge: 'Global Hiring'
    },
    {
      key: 'FREELANCE',
      title: 'Freelancing Marketplace',
      description:
        'Connect with independent specialists or submit proposals for global freelance projects.',
      route: '/freelance',
      badge: 'Projects & Bids'
    },
    {
      key: 'TOOLS',
      title: 'Career Tools',
      description:
        'Build structured resumes, check keyword readiness, and calculate exam eligibility or compensation.',
      route: '/tools',
      badge: 'Free Utilities'
    },
    {
      key: 'BLOG',
      title: 'Career Blog & Guides',
      description:
        'Actionable interview preparation, exam strategies, and global career insights.',
      route: '/blog',
      badge: 'Editorial'
    }
  ] as const;

  ngOnInit(): void {
    this.checkHealth();
    this.loadLatestOpportunities();
  }

  loadLatestOpportunities(): void {
    const collected: ListingCardData[] = [];
    let pending = 0;
    const finalize = () => {
      pending--;
      if (pending <= 0) {
        this.opportunitiesLoading.set(false);
        this.latestOpportunities.set(collected.slice(0, 8));
      }
    };

    if (this.siteContext.isPortalEnabled('PRIVATE')) {
      pending++;
      this.opportunitiesLoading.set(true);
      this.jobsService.listPublicJobs({ page: 1, limit: 4 }).subscribe({
        next: (res) => {
          for (const j of res.items) {
            collected.push({
              itemType: 'JOB',
              itemId: j._id,
              title: j.title,
              organization: j.companyName,
              companyLogoUrl:
                typeof j.employerId === 'object' && j.employerId !== null
                  ? (j.employerId.logoUrl ?? null)
                  : null,
              portalLabel: 'Private Jobs',
              countryCode: j.countryCode,
              locationLabel:
                j.workMode === 'REMOTE'
                  ? `Remote (${j.countryCode})`
                  : j.locationIds?.map((l) => l.name).join(', ') || j.countryCode,
              publishedLabel: j.publishedAt ? `Posted ${new Date(j.publishedAt).toLocaleDateString()}` : undefined,
              employmentTypeLabel: j.employmentType.replace('_', ' '),
              workModeLabel: j.workMode,
              experienceLabel: `${j.experienceMinYears}${j.experienceMaxYears ? '-' + j.experienceMaxYears : '+'} yrs exp`,
              salaryLabel:
                j.salaryMin !== null && j.salaryMin !== undefined
                  ? `${j.salaryCurrency || ''} ${j.salaryMin}${j.salaryMax ? '-' + j.salaryMax : '+'}`.trim()
                  : undefined,
              skills: j.skillIds?.map((s) => s.name) || [],
              verified: j.verificationStatus === 'VERIFIED',
              route: `/jobs/detail/${j.slug}`,
              actionLabel: 'View Details / Apply'
            });
          }
          finalize();
        },
        error: () => finalize()
      });
    }

    if (this.siteContext.isPortalEnabled('GOV')) {
      pending++;
      this.opportunitiesLoading.set(true);
      this.govService.listPublicPosts({ page: 1, limit: 4 }).subscribe({
        next: (res) => {
          for (const g of res.items) {
            collected.push({
              itemType: 'GOV_POST',
              itemId: g._id,
              title: g.title,
              organization: g.departmentName || g.sourceOrganization || 'Government Authority',
              portalLabel: 'Government Jobs',
              countryCode: g.countryCode,
              locationLabel: g.locationIds?.map((l) => l.name).join(', ') || g.countryCode,
              publishedLabel: g.publishedAt ? `Published ${new Date(g.publishedAt).toLocaleDateString()}` : undefined,
              verified: g.verificationStatus === 'VERIFIED',
              route: `/gov/${g.countryCode.toLowerCase()}/${g.postType.toLowerCase().replace('_', '-')}/${g.slug}`,
              actionLabel: 'View Official Notice'
            });
          }
          finalize();
        },
        error: () => finalize()
      });
    }
  }

  checkHealth(): void {
    this.healthLoading.set(true);
    this.healthError.set(false);
    this.healthService.getHealth().subscribe({
      next: (res) => {
        this.healthData.set(res.data);
        this.healthLoading.set(false);
      },
      error: () => {
        this.healthData.set(null);
        this.healthError.set(true);
        this.healthLoading.set(false);
      }
    });
  }

  onSearchSubmit(): void {
    const { q, country, portal } = this.searchForm.getRawValue();
    this.siteContext.setCountry(country);
    void this.router.navigate(['/search'], {
      queryParams: {
        q: q.trim() || null,
        country,
        portal: portal === 'ALL' ? null : portal
      }
    });
  }

  selectCountry(code: string): void {
    this.siteContext.setCountry(code);
    this.searchForm.controls.country.setValue(code);
  }
}

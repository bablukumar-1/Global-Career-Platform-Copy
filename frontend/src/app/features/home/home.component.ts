import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HealthResponse, HealthService } from '../../core/services/health.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ListingCardData } from '../../shared/components/listing-card/listing-card.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, EmptyStateComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly healthService = inject(HealthService);
  readonly siteContext = inject(SiteContextService);

  readonly healthLoading = signal(true);
  readonly healthData = signal<HealthResponse['data'] | null>(null);
  readonly healthError = signal(false);

  /** Real opportunities only — empty until portal listing endpoints are implemented. */
  readonly latestOpportunities: ReadonlyArray<ListingCardData> = [];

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

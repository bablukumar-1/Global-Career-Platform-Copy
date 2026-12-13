import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  AnalyticsPreset,
  AnalyticsQueryFilters,
  AnalyticsService,
  AnalyticsSummaryResponse,
  AnalyticsTrendPoint,
  CountryAnalyticsResponse,
  SearchAnalyticsResponse
} from '../../../core/services/analytics.service';
import { AuthService } from '../../../core/services/auth.service';

type PortalTab = 'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS_BLOG';

@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-analytics.component.html',
  styleUrl: './admin-analytics.component.css'
})
export class AdminAnalyticsComponent implements OnInit {
  private readonly analyticsService = inject(AnalyticsService);
  readonly authService = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly preset = signal<AnalyticsPreset>('30d');
  readonly customFrom = signal<string>('');
  readonly customTo = signal<string>('');
  readonly selectedPortal = signal<string>('');
  readonly selectedCountry = signal<string>('');

  readonly loading = signal<boolean>(true);
  readonly error = signal<string | null>(null);
  readonly exporting = signal<boolean>(false);

  readonly summary = signal<AnalyticsSummaryResponse | null>(null);
  readonly trends = signal<AnalyticsTrendPoint[]>([]);
  readonly countries = signal<CountryAnalyticsResponse | null>(null);
  readonly searches = signal<SearchAnalyticsResponse | null>(null);

  readonly activePortalTab = signal<PortalTab>('GOV');
  readonly portalTabLoading = signal<boolean>(false);
  readonly portalTabData = signal<Record<string, any> | null>(null);

  readonly availablePortals = computed<string[]>(() => {
    const scope = this.summary()?.scope;
    if (scope && !scope.isOwner && scope.allowedPortals) {
      return scope.allowedPortals;
    }
    return ['GOV', 'PRIVATE', 'FREELANCE', 'TOOLS', 'BLOG', 'GLOBAL'];
  });

  readonly availableCountries = computed<string[]>(() => {
    const scope = this.summary()?.scope;
    if (scope && !scope.isOwner && scope.allowedCountries) {
      return scope.allowedCountries;
    }
    return ['IN', 'US', 'AE', 'GB', 'RU', 'UNKNOWN'];
  });

  readonly allowedPortalTabs = computed<Array<{ id: PortalTab; label: string }>>(() => {
    const portals = this.availablePortals();
    const tabs: Array<{ id: PortalTab; label: string }> = [];
    if (this.authService.isOwner() || portals.includes('GOV')) {
      tabs.push({ id: 'GOV', label: 'Government Jobs' });
    }
    if (this.authService.isOwner() || portals.includes('PRIVATE')) {
      tabs.push({ id: 'PRIVATE', label: 'Private Jobs' });
    }
    if (this.authService.isOwner() || portals.includes('FREELANCE')) {
      tabs.push({ id: 'FREELANCE', label: 'Freelancing' });
    }
    if (this.authService.isOwner() || portals.includes('TOOLS') || portals.includes('BLOG')) {
      tabs.push({ id: 'TOOLS_BLOG', label: 'Tools & Blog' });
    }
    return tabs;
  });

  readonly trendPolylinePoints = computed<string>(() => {
    const pts = this.trends();
    if (pts.length === 0) return '';
    const maxVal = Math.max(1, ...pts.map((p) => p.pageViews));
    const width = 600;
    const height = 160;
    return pts
      .map((p, idx) => {
        const x = pts.length === 1 ? width / 2 : (idx / (pts.length - 1)) * (width - 20) + 10;
        const y = height - 12 - (p.pageViews / maxVal) * (height - 28);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  readonly visitorPolylinePoints = computed<string>(() => {
    const pts = this.trends();
    if (pts.length === 0) return '';
    const maxVal = Math.max(1, ...pts.map((p) => p.pageViews));
    const width = 600;
    const height = 160;
    return pts
      .map((p, idx) => {
        const x = pts.length === 1 ? width / 2 : (idx / (pts.length - 1)) * (width - 20) + 10;
        const y = height - 12 - (p.uniqueVisitorsCount / maxVal) * (height - 28);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  });

  readonly trafficSourceRows = computed(() => {
    const src = this.summary()?.trafficSources;
    if (!src) return [];
    const total = Math.max(
      1,
      src.direct + src.organic_search + src.social + src.referral + src.internal
    );
    return [
      { key: 'direct', label: 'Direct', count: src.direct, pct: Math.round((src.direct / total) * 100) },
      {
        key: 'organic_search',
        label: 'Organic Search',
        count: src.organic_search,
        pct: Math.round((src.organic_search / total) * 100)
      },
      { key: 'social', label: 'Social', count: src.social, pct: Math.round((src.social / total) * 100) },
      { key: 'referral', label: 'Referral', count: src.referral, pct: Math.round((src.referral / total) * 100) },
      { key: 'internal', label: 'Internal', count: src.internal, pct: Math.round((src.internal / total) * 100) }
    ];
  });

  ngOnInit(): void {
    this.loadDashboard();
  }

  private currentFilters(): AnalyticsQueryFilters {
    return {
      preset: this.preset(),
      from: this.preset() === 'custom' ? this.customFrom() : undefined,
      to: this.preset() === 'custom' ? this.customTo() : undefined,
      portalCode: this.selectedPortal() || undefined,
      countryCode: this.selectedCountry() || undefined
    };
  }

  onPresetChange(nextPreset: AnalyticsPreset): void {
    this.preset.set(nextPreset);
    if (nextPreset !== 'custom') {
      this.loadDashboard();
    }
  }

  applyCustomOrFilters(): void {
    if (this.preset() === 'custom' && (!this.customFrom() || !this.customTo())) {
      this.error.set('Please select both From and To dates for a custom range.');
      return;
    }
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading.set(true);
    this.error.set(null);
    const filters = this.currentFilters();

    forkJoin({
      summary: this.analyticsService.getSummary(filters),
      trends: this.analyticsService.getTrends(filters),
      countries: this.analyticsService.getCountries(filters),
      searches: this.analyticsService.getSearches(filters)
    }).subscribe({
      next: ({ summary, trends, countries, searches }) => {
        this.summary.set(summary);
        this.trends.set(trends.series || []);
        this.countries.set(countries);
        this.searches.set(searches);
        this.loading.set(false);

        const tabs = this.allowedPortalTabs();
        if (tabs.length > 0) {
          const currentTab = tabs.some((t) => t.id === this.activePortalTab())
            ? this.activePortalTab()
            : tabs[0].id;
          this.selectPortalTab(currentTab);
        }
      },
      error: (err) => {
        this.error.set(err?.error?.error?.message || 'Unable to load analytics data.');
        this.loading.set(false);
      }
    });
  }

  selectPortalTab(tab: PortalTab): void {
    this.activePortalTab.set(tab);
    this.portalTabLoading.set(true);
    const filters = this.currentFilters();

    const obs =
      tab === 'GOV'
        ? this.analyticsService.getGovPortalAnalytics(filters)
        : tab === 'PRIVATE'
          ? this.analyticsService.getPrivateJobsAnalytics(filters)
          : tab === 'FREELANCE'
            ? this.analyticsService.getFreelanceAnalytics(filters)
            : this.analyticsService.getToolsAndBlogAnalytics(filters);

    obs.subscribe({
      next: (data) => {
        this.portalTabData.set(data);
        this.portalTabLoading.set(false);
      },
      error: () => {
        this.portalTabData.set(null);
        this.portalTabLoading.set(false);
      }
    });
  }

  downloadExport(format: 'csv' | 'json'): void {
    if (!this.authService.isOwner() || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.exporting.set(true);
    this.analyticsService.exportReport(this.currentFilters(), format).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `gcp-analytics.${format}`;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting.set(false);
      },
      error: () => {
        this.error.set('Export failed. Please try again.');
        this.exporting.set(false);
      }
    });
  }

  objectEntries(obj: Record<string, number> | null | undefined): Array<[string, number]> {
    if (!obj) return [];
    return Object.entries(obj);
  }
}

import { CommonModule, DatePipe, isPlatformBrowser } from '@angular/common';
import { Component, HostListener, OnInit, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../core/services/admin-owner.service';
import { AlertService, AlertsHubItem } from '../../core/services/alert.service';
import { AuthService } from '../../core/services/auth.service';
import { GOV_SECTIONS, GovPostType } from '../../core/services/gov.service';
import { I18nService } from '../../core/services/i18n.service';
import { SeoService } from '../../core/services/seo.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-alerts-hub',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './alerts-hub.component.html',
  styleUrl: './alerts-hub.component.css'
})
export class AlertsHubComponent implements OnInit {
  private readonly alertService = inject(AlertService);
  private readonly seoService = inject(SeoService);
  private readonly platformId = inject(PLATFORM_ID);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly govSections = GOV_SECTIONS;
  readonly loading = signal(true);
  readonly loadingMore = signal(false);
  readonly loadMoreError = signal<string | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly items = signal<AlertsHubItem[]>([]);
  readonly disabledPortals = signal<string[]>([]);
  readonly preferencesApplied = signal(false);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 15, total: 0, totalPages: 1 });
  readonly hasMore = computed(() => this.meta().page < this.meta().totalPages);

  readonly selectedPortal = signal<'GOV' | 'PRIVATE' | 'FREELANCE' | ''>('');
  readonly selectedCountry = signal<string>('');
  readonly selectedPostType = signal<GovPostType | 'PRIVATE_JOB' | 'FREELANCE_PROJECT' | ''>('');
  readonly usePreferences = signal(false);

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Official Job Alerts — Global Career Platform',
      description: 'Live alerts across Government Posts and verified Private Jobs.',
      canonicalPath: '/alerts'
    });
    this.loadAlerts(1);
  }

  @HostListener('window:scroll')
  onWindowScroll(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.loading() || this.loadingMore() || !this.hasMore()) return;
    const scrollBottom = window.innerHeight + window.scrollY;
    const docHeight = document.documentElement.scrollHeight;
    if (docHeight - scrollBottom <= 280) {
      this.loadNextBatch();
    }
  }

  loadAlerts(page = 1): void {
    const isFirstPage = page === 1;
    if (isFirstPage) {
      this.loading.set(true);
      this.errorMessage.set(null);
      this.loadMoreError.set(null);
    } else {
      this.loadingMore.set(true);
      this.loadMoreError.set(null);
    }

    this.alertService
      .getHub({
        portal: this.selectedPortal(),
        countryCode: this.selectedCountry(),
        postType: this.selectedPostType(),
        usePreferences: this.usePreferences(),
        page,
        limit: 15
      })
      .subscribe({
        next: (res) => {
          if (isFirstPage) {
            this.items.set(res.items);
            this.loading.set(false);
          } else {
            this.items.update((existing) => {
              const seen = new Set(existing.map((it) => `${it.targetType}:${it.id}`));
              const uniqueNew = res.items.filter((it) => !seen.has(`${it.targetType}:${it.id}`));
              return [...existing, ...uniqueNew];
            });
            this.loadingMore.set(false);
          }
          this.disabledPortals.set(res.disabledPortals);
          this.preferencesApplied.set(res.preferencesApplied);
          this.meta.set(res.meta);
        },
        error: (err) => {
          const msg = err?.error?.error?.message || 'Unable to load alerts.';
          if (isFirstPage) {
            this.errorMessage.set(msg);
            this.loading.set(false);
          } else {
            this.loadMoreError.set(msg);
            this.loadingMore.set(false);
          }
        }
      });
  }

  loadNextBatch(): void {
    if (this.loading() || this.loadingMore() || !this.hasMore()) return;
    this.loadAlerts(this.meta().page + 1);
  }

  resetFilters(): void {
    this.selectedPortal.set('');
    this.selectedCountry.set('');
    this.selectedPostType.set('');
    this.usePreferences.set(false);
    this.loadAlerts(1);
  }
}

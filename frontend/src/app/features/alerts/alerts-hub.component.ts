import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../core/services/admin-owner.service';
import { AlertService, AlertsHubItem } from '../../core/services/alert.service';
import { AuthService } from '../../core/services/auth.service';
import { GOV_SECTIONS, GovPostType } from '../../core/services/gov.service';
import { SeoService } from '../../core/services/seo.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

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
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './alerts-hub.component.html',
  styleUrl: './alerts-hub.component.css'
})
export class AlertsHubComponent implements OnInit {
  private readonly alertService = inject(AlertService);
  private readonly seoService = inject(SeoService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly govSections = GOV_SECTIONS;
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly items = signal<AlertsHubItem[]>([]);
  readonly disabledPortals = signal<string[]>([]);
  readonly preferencesApplied = signal(false);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 15, total: 0, totalPages: 1 });

  readonly selectedPortal = signal<'GOV' | 'PRIVATE' | ''>('');
  readonly selectedCountry = signal<string>('');
  readonly selectedPostType = signal<GovPostType | 'PRIVATE_JOB' | ''>('');
  readonly usePreferences = signal(false);

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Official Job Alerts — Global Career Platform',
      description: 'Live alerts across Government Posts and verified Private Jobs.',
      canonicalPath: '/alerts'
    });
    this.loadAlerts(1);
  }

  loadAlerts(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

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
          this.items.set(res.items);
          this.disabledPortals.set(res.disabledPortals);
          this.preferencesApplied.set(res.preferencesApplied);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load alerts.');
          this.loading.set(false);
        }
      });
  }

  resetFilters(): void {
    this.selectedPortal.set('');
    this.selectedCountry.set('');
    this.selectedPostType.set('');
    this.usePreferences.set(false);
    this.loadAlerts(1);
  }
}

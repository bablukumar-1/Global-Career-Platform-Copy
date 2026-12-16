import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { GOV_SECTIONS } from '../../../core/services/gov.service';
import { I18nService } from '../../../core/services/i18n.service';
import {
  SavedItemRecord,
  SavedItemsService,
  SavedItemType
} from '../../../core/services/saved-items.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-dashboard-saved-items',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './dashboard-saved-items.component.html',
  styleUrl: './dashboard-saved-items.component.css'
})
export class DashboardSavedItemsComponent implements OnInit {
  private readonly savedItemsService = inject(SavedItemsService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly items = signal<SavedItemRecord[]>([]);
  readonly disabledPortals = signal<string[]>([]);
  readonly selectedFilter = signal<SavedItemType | ''>('');
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  ngOnInit(): void {
    this.loadSavedItems(1);
  }

  setFilter(filter: SavedItemType | ''): void {
    this.selectedFilter.set(filter);
    this.loadSavedItems(1);
  }

  loadSavedItems(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.savedItemsService
      .listSavedItems({
        itemType: this.selectedFilter(),
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.disabledPortals.set(res.disabledPortals);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load saved items.');
          this.loading.set(false);
        }
      });
  }

  removeItem(record: SavedItemRecord): void {
    this.notice.set(null);
    this.savedItemsService
      .removeSavedItemById(record._id, record.itemType, record.listing._id)
      .subscribe({
        next: () => {
          this.notice.set(`Removed "${record.listing.title}" from saved items.`);
          this.loadSavedItems(this.meta().page);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to remove saved item.');
        }
      });
  }

  getListingRoute(record: SavedItemRecord): string {
    if (record.itemType === 'JOB') {
      return `/jobs/detail/${record.listing.slug}`;
    }
    if (record.itemType === 'FREELANCE_PROJECT') {
      return `/freelance/projects/${record.listing.slug}`;
    }
    if (record.itemType === 'BLOG_POST') {
      return `/blog/${record.listing.slug}`;
    }
    const section = GOV_SECTIONS.find((s) => s.postType === record.listing.postType) ?? GOV_SECTIONS[0];
    return `/gov/${record.listing.countryCode.toLowerCase()}/${section.segment}/${record.listing.slug}`;
  }

  getTypeLabel(record: SavedItemRecord): string {
    if (record.itemType === 'JOB') {
      return 'Private Job';
    }
    const section = GOV_SECTIONS.find((s) => s.postType === record.listing.postType);
    return section ? `Government · ${section.label}` : 'Government Post';
  }
}

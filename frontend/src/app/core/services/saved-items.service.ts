import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, effect, inject, signal } from '@angular/core';
import { Observable, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';
import { AuthService } from './auth.service';
import { GovPostType } from './gov.service';
import { JobEmploymentType, JobWorkMode } from './jobs.service';

export type SavedItemType = 'JOB' | 'GOV_POST' | 'FREELANCE_PROJECT' | 'BLOG_POST';

export interface SavedListingSummary {
  _id: string;
  title: string;
  slug: string;
  countryCode: string;
  companyName?: string;
  departmentName?: string;
  postType?: GovPostType;
  workMode?: JobWorkMode;
  employmentType?: JobEmploymentType;
  applyMode?: 'EXTERNAL' | 'INTERNAL';
  publishedAt?: string | null;
  expiresAt?: string | null;
}

export interface SavedItemRecord {
  _id: string;
  itemType: SavedItemType;
  portalCode: 'PRIVATE' | 'GOV' | 'FREELANCE' | 'BLOG';
  savedAt: string;
  listing: SavedListingSummary;
}

@Injectable({
  providedIn: 'root'
})
export class SavedItemsService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  readonly savedJobIds = signal<Set<string>>(new Set());
  readonly savedGovPostIds = signal<Set<string>>(new Set());
  readonly savedFreelanceProjectIds = signal<Set<string>>(new Set());
  readonly savedBlogPostIds = signal<Set<string>>(new Set());
  readonly guestPromptMessage = signal<string | null>(null);
  private loadedForUserId: string | null = null;

  constructor() {
    effect(() => {
      const user = this.authService.currentUser();
      if (!user) {
        this.loadedForUserId = null;
        this.savedJobIds.set(new Set());
        this.savedGovPostIds.set(new Set());
        this.savedFreelanceProjectIds.set(new Set());
        this.savedBlogPostIds.set(new Set());
      } else if (this.loadedForUserId !== user.id) {
        this.guestPromptMessage.set(null);
      }
    });
  }

  ensureLoaded(): void {
    const user = this.authService.currentUser();
    if (!user || this.loadedForUserId === user.id) {
      return;
    }

    this.loadedForUserId = user.id;
    this.http
      .get<{
        success: boolean;
        data: {
          jobIds: string[];
          govPostIds: string[];
          freelanceProjectIds?: string[];
          blogPostIds?: string[];
        };
      }>(`${this.apiBaseUrl}/saved-items/ids`)
      .subscribe({
        next: (res) => {
          this.savedJobIds.set(new Set(res.data.jobIds));
          this.savedGovPostIds.set(new Set(res.data.govPostIds));
          this.savedFreelanceProjectIds.set(new Set(res.data.freelanceProjectIds || []));
          this.savedBlogPostIds.set(new Set(res.data.blogPostIds || []));
        },
        error: () => {
          // Allow retry on next interaction if IDs fail to load.
          this.loadedForUserId = null;
        }
      });
  }

  isSaved(itemType: SavedItemType, itemId: string | undefined | null): boolean {
    if (!itemId) return false;
    if (itemType === 'JOB') return this.savedJobIds().has(itemId);
    if (itemType === 'FREELANCE_PROJECT') return this.savedFreelanceProjectIds().has(itemId);
    if (itemType === 'BLOG_POST') return this.savedBlogPostIds().has(itemId);
    return this.savedGovPostIds().has(itemId);
  }

  dismissGuestPrompt(): void {
    this.guestPromptMessage.set(null);
  }

  toggleSave(
    itemType: SavedItemType,
    itemId: string
  ): Observable<{ saved: boolean; requiresAuth?: boolean }> {
    if (!this.authService.isAuthenticated()) {
      this.guestPromptMessage.set('Please sign in to save jobs and government posts.');
      return of({ saved: false, requiresAuth: true });
    }

    this.guestPromptMessage.set(null);

    if (this.isSaved(itemType, itemId)) {
      const params = new HttpParams().set('itemType', itemType).set('itemId', itemId);
      return this.http
        .delete<{ success: boolean; data: { removed: boolean } }>(`${this.apiBaseUrl}/saved-items`, {
          params
        })
        .pipe(
          tap(() => this.updateSet(itemType, itemId, false)),
          map(() => ({ saved: false }))
        );
    }

    return this.http
      .post<{ success: boolean; data: { savedItem: { _id: string } } }>(
        `${this.apiBaseUrl}/saved-items`,
        { itemType, itemId }
      )
      .pipe(
        tap(() => this.updateSet(itemType, itemId, true)),
        map(() => ({ saved: true }))
      );
  }

  listSavedItems(
    options: {
      itemType?: SavedItemType | '';
      page?: number;
      limit?: number;
    } = {}
  ): Observable<{
    items: SavedItemRecord[];
    disabledPortals: string[];
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.itemType) {
      params = params.set('itemType', options.itemType);
    }

    return this.http
      .get<{
        success: boolean;
        data: { items: SavedItemRecord[]; disabledPortals: string[] };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/saved-items`, { params })
      .pipe(
        map((res) => ({
          items: res.data.items,
          disabledPortals: res.data.disabledPortals || [],
          meta: res.meta
        }))
      );
  }

  removeSavedItemById(id: string, itemType: SavedItemType, itemId: string): Observable<void> {
    return this.http
      .delete<{ success: boolean }>(`${this.apiBaseUrl}/saved-items/${id}`)
      .pipe(
        tap(() => this.updateSet(itemType, itemId, false)),
        map(() => undefined)
      );
  }

  private updateSet(itemType: SavedItemType, itemId: string, add: boolean): void {
    const targetSignal =
      itemType === 'JOB'
        ? this.savedJobIds
        : itemType === 'FREELANCE_PROJECT'
          ? this.savedFreelanceProjectIds
          : itemType === 'BLOG_POST'
            ? this.savedBlogPostIds
            : this.savedGovPostIds;
    targetSignal.update((prev) => {
      const next = new Set(prev);
      if (add) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  }
}

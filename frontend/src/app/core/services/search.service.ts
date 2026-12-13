import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';
import { GovPostType } from './gov.service';
import { JobEmploymentType, JobWorkMode } from './jobs.service';
import { SavedItemType } from './saved-items.service';

export interface GlobalSearchResultItem {
  itemType: SavedItemType | 'FREELANCER_PROFILE';
  itemId: string;
  portalCode: 'GOV' | 'PRIVATE' | 'FREELANCE' | 'BLOG';
  portalLabel: string;
  title: string;
  organization: string;
  countryCode: string;
  locationLabel: string;
  dateLabel: string | null;
  verified: boolean;
  verifiedAt: string | null;
  tags: string[];
  publishedAt: string | null;
  route: string;
}

export interface GlobalSearchParams {
  q?: string;
  portal?: 'GOV' | 'PRIVATE' | 'FREELANCE' | 'BLOG' | '';
  countryCode?: string;
  locationId?: string;
  categoryId?: string;
  postType?: GovPostType | '';
  employmentType?: JobEmploymentType | '';
  workMode?: JobWorkMode | '';
  page?: number;
  limit?: number;
}

@Injectable({
  providedIn: 'root'
})
export class SearchService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  search(paramsInput: GlobalSearchParams = {}): Observable<{
    items: GlobalSearchResultItem[];
    disabledPortals: string[];
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('page', paramsInput.page ?? 1)
      .set('limit', paramsInput.limit ?? 12);

    if (paramsInput.q?.trim()) params = params.set('q', paramsInput.q.trim());
    if (paramsInput.portal) params = params.set('portal', paramsInput.portal);
    if (paramsInput.countryCode) params = params.set('countryCode', paramsInput.countryCode);
    if (paramsInput.locationId) params = params.set('locationId', paramsInput.locationId);
    if (paramsInput.categoryId) params = params.set('categoryId', paramsInput.categoryId);
    if (paramsInput.postType) params = params.set('postType', paramsInput.postType);
    if (paramsInput.employmentType) params = params.set('employmentType', paramsInput.employmentType);
    if (paramsInput.workMode) params = params.set('workMode', paramsInput.workMode);

    return this.http
      .get<{
        success: boolean;
        data: { items: GlobalSearchResultItem[]; disabledPortals: string[] };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/search`, { params })
      .pipe(
        map((res) => ({
          items: res.data.items,
          disabledPortals: res.data.disabledPortals || [],
          meta: res.meta
        }))
      );
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export interface HierarchyLevel {
  depth: number;
  key: string;
  label: string;
}

export interface CountryHierarchy {
  countryCode: string;
  countryName: string;
  levels: HierarchyLevel[];
}

export interface LocationNode {
  _id: string;
  countryCode: string;
  levelKey: string;
  levelDepth: number;
  name: string;
  slug: string;
  code: string | null;
  parentId: string | null;
  ancestorIds: string[];
  isActive: boolean;
  __v: number;
}

@Injectable({
  providedIn: 'root'
})
export class LocationService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  listCountries(): Observable<CountryHierarchy[]> {
    return this.http
      .get<{ success: boolean; data: { countries: CountryHierarchy[] } }>(
        `${this.apiBaseUrl}/locations/countries`
      )
      .pipe(map((res) => res.data.countries));
  }

  listNodes(
    countryCode: string,
    options: {
      parentId?: string;
      depth?: number;
      q?: string;
      includeInactive?: boolean;
      page?: number;
      limit?: number;
    } = {}
  ): Observable<{ items: LocationNode[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 25);

    if (options.parentId !== undefined) {
      params = params.set('parentId', options.parentId);
    }
    if (options.depth !== undefined) {
      params = params.set('depth', options.depth);
    }
    if (options.q) {
      params = params.set('q', options.q);
    }
    if (options.includeInactive) {
      params = params.set('includeInactive', 'true');
    }

    return this.http
      .get<{ success: boolean; data: { items: LocationNode[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/locations/${countryCode}/nodes`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  createNode(
    countryCode: string,
    payload: {
      name: string;
      levelKey: string;
      levelDepth: number;
      parentId?: string | null;
      code?: string | null;
      isActive?: boolean;
    }
  ): Observable<LocationNode> {
    return this.http
      .post<{ success: boolean; data: { node: LocationNode } }>(
        `${this.apiBaseUrl}/locations/${countryCode}/nodes`,
        payload
      )
      .pipe(map((res) => res.data.node));
  }
}

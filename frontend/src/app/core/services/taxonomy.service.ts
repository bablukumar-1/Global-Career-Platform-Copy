import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export interface CategoryRecord {
  _id: string;
  name: string;
  slug: string;
  description: string;
  portalScope: string[];
  isActive: boolean;
  __v: number;
}

export interface SkillRecord {
  _id: string;
  name: string;
  normalizedName: string;
  slug: string;
  isActive: boolean;
  __v: number;
}

@Injectable({
  providedIn: 'root'
})
export class TaxonomyService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  listCategories(options: {
    q?: string;
    portal?: string;
    includeInactive?: boolean;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: CategoryRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 50);
    if (options.q) {
      params = params.set('q', options.q);
    }
    if (options.portal) {
      params = params.set('portal', options.portal);
    }
    if (options.includeInactive) {
      params = params.set('includeInactive', 'true');
    }
    return this.http
      .get<{ success: boolean; data: { items: CategoryRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/categories`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  createCategory(payload: {
    name: string;
    description?: string;
    portalScope: string[];
    isActive?: boolean;
  }): Observable<CategoryRecord> {
    return this.http
      .post<{ success: boolean; data: { category: CategoryRecord } }>(
        `${this.apiBaseUrl}/categories`,
        payload
      )
      .pipe(map((res) => res.data.category));
  }

  updateCategory(
    id: string,
    payload: { isActive?: boolean; name?: string; version?: number }
  ): Observable<CategoryRecord> {
    return this.http
      .patch<{ success: boolean; data: { category: CategoryRecord } }>(
        `${this.apiBaseUrl}/categories/${id}`,
        payload
      )
      .pipe(map((res) => res.data.category));
  }

  listSkills(options: {
    q?: string;
    includeInactive?: boolean;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: SkillRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 25);
    if (options.q) {
      params = params.set('q', options.q);
    }
    if (options.includeInactive) {
      params = params.set('includeInactive', 'true');
    }
    return this.http
      .get<{ success: boolean; data: { items: SkillRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/skills`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  createSkill(payload: { name: string; isActive?: boolean }): Observable<SkillRecord> {
    return this.http
      .post<{ success: boolean; data: { skill: SkillRecord } }>(
        `${this.apiBaseUrl}/skills`,
        payload
      )
      .pipe(map((res) => res.data.skill));
  }

  updateSkill(
    id: string,
    payload: { isActive?: boolean; name?: string; version?: number }
  ): Observable<SkillRecord> {
    return this.http
      .patch<{ success: boolean; data: { skill: SkillRecord } }>(
        `${this.apiBaseUrl}/skills/${id}`,
        payload
      )
      .pipe(map((res) => res.data.skill));
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';
import { GovPostType } from './gov.service';

export interface TickerAlertRecord {
  id: string;
  title: string;
  postType: GovPostType;
  portal: string;
  portalLabel: string;
  portalRoute: string;
  categoryLabel: string;
  countryCode: string;
  locationLabel: string;
  publishedAt: string | null;
  route: string;
}

export interface AlertsHubItem {
  id: string;
  targetType: 'GOV_POST' | 'JOB' | 'FREELANCE_PROJECT';
  title: string;
  organization: string;
  postType: GovPostType | 'PRIVATE_JOB' | 'FREELANCE_PROJECT';
  portal: 'GOV' | 'PRIVATE' | 'FREELANCE';
  portalLabel: string;
  categoryLabel: string;
  countryCode: string;
  locationLabel: string;
  isPinned: boolean;
  publishedAt: string | null;
  route: string;
}

export interface AdminAlertRecord {
  _id: string;
  title: string;
  targetType: 'GOV_POST' | 'JOB';
  targetId: {
    _id: string;
    title: string;
    slug: string;
    countryCode: string;
    postType?: string;
    companyName?: string;
    departmentName?: string;
  } | null;
  portalCode: 'GOV' | 'PRIVATE';
  countryCode: string;
  postType: string;
  isPinned: boolean;
  pinnedAt: string | null;
  isActive: boolean;
  expiresAt: string | null;
  createdBy?: { _id: string; fullName: string; roleCode: string } | null;
  createdAt: string;
  __v: number;
}

export interface AlertTargetLookupItem {
  targetType: 'GOV_POST' | 'JOB';
  targetId: string;
  title: string;
  organization: string;
  countryCode: string;
  postType: string;
}

export interface AlertPreferences {
  id?: string;
  countries: string[];
  locationIds: string[];
  locations?: Array<{ _id: string; name: string; levelKey: string; countryCode: string }>;
  postTypes: GovPostType[];
  portals?: Array<'GOV' | 'PRIVATE' | 'FREELANCE'>;
  categoryIds?: string[];
  qualifications: string[];
  keywords: string;
  isActive: boolean;
  digestFrequency?: 'OFF' | 'DAILY' | 'WEEKLY';
  emailDigestConsent?: boolean;
  emailDigestConsentedAt?: string | null;
  digestTimezone?: string;
  digestPreferredHour?: number;
  lastDigestedAt?: string | null;
  version: number;
  updatedAt?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AlertService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  getTicker(limit = 15): Observable<TickerAlertRecord[]> {
    const params = new HttpParams().set('limit', limit);
    return this.http
      .get<{ success: boolean; data: { items: TickerAlertRecord[] } }>(
        `${this.apiBaseUrl}/alerts/ticker`,
        { params }
      )
      .pipe(map((res) => res.data.items));
  }

  getPreferences(): Observable<AlertPreferences> {
    return this.http
      .get<{ success: boolean; data: { preferences: AlertPreferences } }>(
        `${this.apiBaseUrl}/alerts/preferences`
      )
      .pipe(map((res) => res.data.preferences));
  }

  savePreferences(payload: {
    countries: string[];
    locationIds: string[];
    postTypes: GovPostType[];
    portals?: string[];
    qualifications: string[];
    keywords: string;
    isActive: boolean;
    digestFrequency?: 'OFF' | 'IMMEDIATE' | 'DAILY' | 'WEEKLY' | 'NONE';
    emailDigestConsent?: boolean;
    digestTimezone?: string;
    digestPreferredHour?: number;
    version?: number;
  }): Observable<AlertPreferences> {
    return this.http
      .put<{ success: boolean; data: { preferences: AlertPreferences } }>(
        `${this.apiBaseUrl}/alerts/preferences`,
        payload
      )
      .pipe(map((res) => res.data.preferences));
  }

  toggleStatus(isActive: boolean): Observable<AlertPreferences> {
    return this.http
      .patch<{ success: boolean; data: { preferences: AlertPreferences } }>(
        `${this.apiBaseUrl}/alerts/preferences/status`,
        { isActive }
      )
      .pipe(map((res) => res.data.preferences));
  }

  getHub(
    options: {
      portal?: 'GOV' | 'PRIVATE' | 'FREELANCE' | '';
      countryCode?: string;
      postType?: GovPostType | 'PRIVATE_JOB' | 'FREELANCE_PROJECT' | '';
      usePreferences?: boolean;
      page?: number;
      limit?: number;
    } = {}
  ): Observable<{
    items: AlertsHubItem[];
    disabledPortals: string[];
    preferencesApplied: boolean;
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 15);
    if (options.portal) params = params.set('portal', options.portal);
    if (options.countryCode) params = params.set('countryCode', options.countryCode);
    if (options.postType) params = params.set('postType', options.postType);
    if (options.usePreferences) params = params.set('usePreferences', 'true');

    return this.http
      .get<{
        success: boolean;
        data: { items: AlertsHubItem[]; disabledPortals: string[]; preferencesApplied: boolean };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/alerts/hub`, { params })
      .pipe(
        map((res) => ({
          items: res.data.items,
          disabledPortals: res.data.disabledPortals || [],
          preferencesApplied: Boolean(res.data.preferencesApplied),
          meta: res.meta
        }))
      );
  }

  listAdminAlerts(
    options: {
      q?: string;
      portalCode?: 'GOV' | 'PRIVATE' | '';
      countryCode?: string;
      isPinned?: '' | 'true' | 'false';
      isActive?: '' | 'true' | 'false';
      page?: number;
      limit?: number;
    } = {}
  ): Observable<{ items: AdminAlertRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.q?.trim()) params = params.set('q', options.q.trim());
    if (options.portalCode) params = params.set('portalCode', options.portalCode);
    if (options.countryCode) params = params.set('countryCode', options.countryCode);
    if (options.isPinned) params = params.set('isPinned', options.isPinned);
    if (options.isActive) params = params.set('isActive', options.isActive);

    return this.http
      .get<{ success: boolean; data: { items: AdminAlertRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/alerts/admin`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  lookupAdminAlertTargets(
    targetType: 'GOV_POST' | 'JOB',
    q = ''
  ): Observable<AlertTargetLookupItem[]> {
    let params = new HttpParams().set('targetType', targetType).set('limit', 15);
    if (q.trim()) params = params.set('q', q.trim());

    return this.http
      .get<{ success: boolean; data: { items: AlertTargetLookupItem[] } }>(
        `${this.apiBaseUrl}/alerts/admin/lookup-targets`,
        { params }
      )
      .pipe(map((res) => res.data.items));
  }

  createAdminAlert(payload: {
    targetType: 'GOV_POST' | 'JOB';
    targetId: string;
    title?: string;
    isActive?: boolean;
    expiresAt?: string | null;
  }): Observable<AdminAlertRecord> {
    return this.http
      .post<{ success: boolean; data: { alert: AdminAlertRecord } }>(
        `${this.apiBaseUrl}/alerts/admin`,
        payload
      )
      .pipe(map((res) => res.data.alert));
  }

  updateAdminAlert(
    id: string,
    payload: { title?: string; isActive?: boolean; expiresAt?: string | null; version?: number }
  ): Observable<AdminAlertRecord> {
    return this.http
      .patch<{ success: boolean; data: { alert: AdminAlertRecord } }>(
        `${this.apiBaseUrl}/alerts/admin/${id}`,
        payload
      )
      .pipe(map((res) => res.data.alert));
  }

  toggleAdminAlertStatus(id: string, isActive: boolean, version?: number): Observable<AdminAlertRecord> {
    return this.http
      .patch<{ success: boolean; data: { alert: AdminAlertRecord } }>(
        `${this.apiBaseUrl}/alerts/admin/${id}/status`,
        { isActive, version }
      )
      .pipe(map((res) => res.data.alert));
  }

  pinAdminAlert(id: string, isPinned: boolean, version?: number): Observable<AdminAlertRecord> {
    return this.http
      .patch<{ success: boolean; data: { alert: AdminAlertRecord } }>(
        `${this.apiBaseUrl}/alerts/admin/${id}/pin`,
        { isPinned, version }
      )
      .pipe(map((res) => res.data.alert));
  }
}

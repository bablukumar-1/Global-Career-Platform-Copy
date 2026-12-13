import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type AnalyticsPreset = 'today' | '7d' | '30d' | '90d' | 'custom';

export interface AnalyticsQueryFilters {
  preset: AnalyticsPreset;
  from?: string;
  to?: string;
  portalCode?: string;
  countryCode?: string;
  limit?: number;
}

export interface KpiMetric {
  current: number;
  previous: number;
  deltaPct: number;
}

export interface AnalyticsSummaryResponse {
  window: {
    preset: string;
    fromKey: string;
    toKey: string;
    prevFromKey: string;
    prevToKey: string;
    days: number;
  };
  scope: {
    isOwner: boolean;
    allowedPortals: string[] | null;
    allowedCountries: string[] | null;
  };
  kpis: {
    pageViews: KpiMetric;
    uniqueVisitors: KpiMetric;
    sessions: KpiMetric;
    applyClicks: KpiMetric;
    saves: KpiMetric;
    searches: KpiMetric;
    registeredUsers: KpiMetric;
  };
  visitorsBreakdown: {
    newVisitorsCount: number;
    returningVisitorsCount: number;
    authenticatedSessionsCount: number;
    listingViews: number;
    alertClicksCount: number;
    toolUseCount: number;
  };
  trafficSources: Record<'direct' | 'organic_search' | 'social' | 'referral' | 'internal', number>;
  portalBreakdown: Array<{
    portalCode: string;
    pageViews: number;
    uniqueVisitorsCount: number;
    applyClicksCount: number;
  }>;
}

export interface AnalyticsTrendPoint {
  dateKey: string;
  pageViews: number;
  uniqueVisitorsCount: number;
  sessionsCount: number;
  applyClicksCount: number;
  searchCount: number;
  newRegistrations: number;
}

export interface CountryAnalyticsResponse {
  window: { fromKey: string; toKey: string };
  visitorCountries: Array<{
    countryCode: string;
    uniqueVisitorsCount: number;
    sessionsCount: number;
    pageViews: number;
    applyClicksCount: number;
  }>;
  registeredUserCountries: Array<{
    countryCode: string;
    totalUsers: number;
    newRegistrations: number;
  }>;
}

export interface SearchAnalyticsResponse {
  window: { fromKey: string; toKey: string };
  topKeywords: Array<{ keyword: string; count: number; zeroResultCount: number }>;
  zeroResultKeywords: Array<{ keyword: string; count: number; zeroResultCount: number }>;
}

@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/analytics`;

  private buildParams(filters: AnalyticsQueryFilters): HttpParams {
    let params = new HttpParams().set('preset', filters.preset);
    if (filters.preset === 'custom' && filters.from && filters.to) {
      params = params.set('from', filters.from).set('to', filters.to);
    }
    if (filters.portalCode) {
      params = params.set('portalCode', filters.portalCode);
    }
    if (filters.countryCode) {
      params = params.set('countryCode', filters.countryCode);
    }
    if (filters.limit) {
      params = params.set('limit', String(filters.limit));
    }
    return params;
  }

  getSummary(filters: AnalyticsQueryFilters): Observable<AnalyticsSummaryResponse> {
    return this.http
      .get<{ success: true; data: AnalyticsSummaryResponse }>(`${this.baseUrl}/summary`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getTrends(
    filters: AnalyticsQueryFilters
  ): Observable<{ window: { fromKey: string; toKey: string; days: number }; series: AnalyticsTrendPoint[] }> {
    return this.http
      .get<{
        success: true;
        data: { window: { fromKey: string; toKey: string; days: number }; series: AnalyticsTrendPoint[] };
      }>(`${this.baseUrl}/trends`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getCountries(filters: AnalyticsQueryFilters): Observable<CountryAnalyticsResponse> {
    return this.http
      .get<{ success: true; data: CountryAnalyticsResponse }>(`${this.baseUrl}/countries`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getSearches(filters: AnalyticsQueryFilters): Observable<SearchAnalyticsResponse> {
    return this.http
      .get<{ success: true; data: SearchAnalyticsResponse }>(`${this.baseUrl}/searches`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getGovPortalAnalytics(filters: AnalyticsQueryFilters): Observable<Record<string, any>> {
    return this.http
      .get<{ success: true; data: Record<string, any> }>(`${this.baseUrl}/portals/gov`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getPrivateJobsAnalytics(filters: AnalyticsQueryFilters): Observable<Record<string, any>> {
    return this.http
      .get<{ success: true; data: Record<string, any> }>(`${this.baseUrl}/portals/private-jobs`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getFreelanceAnalytics(filters: AnalyticsQueryFilters): Observable<Record<string, any>> {
    return this.http
      .get<{ success: true; data: Record<string, any> }>(`${this.baseUrl}/portals/freelance`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  getToolsAndBlogAnalytics(filters: AnalyticsQueryFilters): Observable<Record<string, any>> {
    return this.http
      .get<{ success: true; data: Record<string, any> }>(`${this.baseUrl}/portals/tools-blog`, {
        params: this.buildParams(filters)
      })
      .pipe(map((r) => r.data));
  }

  exportReport(filters: AnalyticsQueryFilters, format: 'csv' | 'json'): Observable<Blob> {
    const params = this.buildParams(filters).set('format', format);
    return this.http.get(`${this.baseUrl}/export`, {
      params,
      responseType: 'blob'
    });
  }
}

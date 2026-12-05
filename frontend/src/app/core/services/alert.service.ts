import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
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

export interface AlertPreferences {
  id?: string;
  countries: string[];
  locationIds: string[];
  locations?: Array<{ _id: string; name: string; levelKey: string; countryCode: string }>;
  postTypes: GovPostType[];
  qualifications: string[];
  keywords: string;
  isActive: boolean;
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
    qualifications: string[];
    keywords: string;
    isActive: boolean;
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
}

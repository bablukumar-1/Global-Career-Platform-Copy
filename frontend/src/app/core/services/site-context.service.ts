import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export type PortalCode = 'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'BLOG';

export interface PortalPublicStatus {
  code: PortalCode;
  name: string;
  description: string;
  enabled: boolean;
  maintenanceMessage: string;
}

export interface CountryOption {
  code: string;
  name: string;
  hierarchySummary: string;
  defaultLocale: string;
}

export const INITIAL_COUNTRIES: ReadonlyArray<CountryOption> = [
  { code: 'IN', name: 'India', hierarchySummary: 'State → District → City', defaultLocale: 'en-IN' },
  { code: 'US', name: 'USA', hierarchySummary: 'State → County → City', defaultLocale: 'en-US' },
  { code: 'AE', name: 'UAE', hierarchySummary: 'Emirate → City → Area', defaultLocale: 'en-AE' },
  { code: 'GB', name: 'UK', hierarchySummary: 'Region / County → Town / City', defaultLocale: 'en-GB' },
  { code: 'RU', name: 'Russia', hierarchySummary: 'Federal District → Region → City', defaultLocale: 'en-RU' }
];

@Injectable({
  providedIn: 'root'
})
export class SiteContextService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  /** Extensible country list (initially India, USA, UAE, UK, Russia). */
  readonly countries = signal<ReadonlyArray<CountryOption>>(INITIAL_COUNTRIES);

  /** Portal availability statuses (all enabled by default until loaded). */
  readonly portalStatuses = signal<Record<string, PortalPublicStatus>>({
    GOV: { code: 'GOV', name: 'Government Jobs & Information', description: '', enabled: true, maintenanceMessage: '' },
    PRIVATE: { code: 'PRIVATE', name: 'Global Private Jobs', description: '', enabled: true, maintenanceMessage: '' },
    FREELANCE: { code: 'FREELANCE', name: 'Freelancing Marketplace', description: '', enabled: true, maintenanceMessage: '' },
    TOOLS: { code: 'TOOLS', name: 'Career Tools', description: '', enabled: true, maintenanceMessage: '' },
    BLOG: { code: 'BLOG', name: 'Career Blog & Information', description: '', enabled: true, maintenanceMessage: '' }
  });

  /** Currently selected country code for portal discovery & search. */
  readonly selectedCountryCode = signal<string>('IN');

  /** Future multilingual & RTL readiness (English-only in Milestone 1). */
  readonly currentLocale = signal<string>('en');
  readonly textDirection = computed<'ltr' | 'rtl'>(() =>
    this.currentLocale().startsWith('ar') ? 'rtl' : 'ltr'
  );

  readonly selectedCountry = computed<CountryOption>(
    () =>
      this.countries().find((c) => c.code === this.selectedCountryCode()) ??
      this.countries()[0]
  );

  setCountry(countryCode: string): void {
    const normalized = countryCode.trim().toUpperCase();
    if (this.countries().some((c) => c.code === normalized)) {
      this.selectedCountryCode.set(normalized);
    }
  }

  isPortalEnabled(code: PortalCode): boolean {
    return this.portalStatuses()[code]?.enabled ?? true;
  }

  getPortalStatus(code: PortalCode): PortalPublicStatus | undefined {
    return this.portalStatuses()[code];
  }

  fetchPortalStatuses(): Observable<Record<string, PortalPublicStatus>> {
    return this.http
      .get<{ success: boolean; data: { portals: Record<string, PortalPublicStatus> } }>(
        `${this.apiBaseUrl}/portals/status`
      )
      .pipe(
        tap((res) => this.portalStatuses.set(res.data.portals)),
        map((res) => res.data.portals),
        catchError(() => of(this.portalStatuses()))
      );
  }
}

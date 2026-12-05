import { Injectable, computed, signal } from '@angular/core';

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
  /** Extensible country list (initially India, USA, UAE, UK, Russia). */
  readonly countries = signal<ReadonlyArray<CountryOption>>(INITIAL_COUNTRIES);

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
}

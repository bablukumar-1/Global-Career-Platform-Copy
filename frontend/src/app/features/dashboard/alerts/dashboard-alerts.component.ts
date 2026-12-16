import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AlertPreferences, AlertService } from '../../../core/services/alert.service';
import { GOV_SECTIONS, GovPostType } from '../../../core/services/gov.service';
import { I18nService } from '../../../core/services/i18n.service';
import { CountryHierarchy, LocationNode, LocationService } from '../../../core/services/location.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-dashboard-alerts',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './dashboard-alerts.component.html',
  styleUrl: './dashboard-alerts.component.css'
})
export class DashboardAlertsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly alertService = inject(AlertService);
  private readonly locationService = inject(LocationService);
  readonly i18n = inject(I18nService);

  readonly sections = GOV_SECTIONS;
  readonly countries = signal<CountryHierarchy[]>([]);
  readonly availableLocations = signal<LocationNode[]>([]);
  readonly selectedCountries = signal<string[]>([]);
  readonly selectedLocationIds = signal<string[]>([]);
  readonly selectedPostTypes = signal<GovPostType[]>([]);
  readonly selectedPortals = signal<Array<'GOV' | 'PRIVATE' | 'FREELANCE'>>(['GOV', 'PRIVATE']);
  readonly isActive = signal<boolean>(true);
  readonly version = signal<number>(0);

  readonly loading = signal<boolean>(true);
  readonly saving = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    qualificationsCsv: [''],
    keywords: [''],
    emailDigestConsent: [false],
    digestFrequency: ['OFF' as 'OFF' | 'DAILY' | 'WEEKLY'],
    digestTimezone: ['UTC'],
    digestPreferredHour: [8]
  });

  ngOnInit(): void {
    this.loadInitialData();
  }

  loadInitialData(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.locationService.listCountries().subscribe({
      next: (countryList) => {
        this.countries.set(countryList);
        this.alertService.getPreferences().subscribe({
          next: (prefs) => {
            this.applyPreferences(prefs);
            this.loadLocationsForSelectedCountries();
            this.loading.set(false);
          },
          error: (err) => {
            this.errorMessage.set(
              err?.error?.error?.message || 'Unable to load alert preferences.'
            );
            this.loading.set(false);
          }
        });
      },
      error: () => {
        this.errorMessage.set('Unable to load countries.');
        this.loading.set(false);
      }
    });
  }

  toggleCountry(code: string): void {
    this.selectedCountries.update((current) =>
      current.includes(code) ? current.filter((c) => c !== code) : [...current, code]
    );
    this.loadLocationsForSelectedCountries();
  }

  toggleLocation(id: string): void {
    this.selectedLocationIds.update((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );
  }

  togglePostType(postType: GovPostType): void {
    this.selectedPostTypes.update((current) =>
      current.includes(postType) ? current.filter((p) => p !== postType) : [...current, postType]
    );
  }

  togglePortal(portal: 'GOV' | 'PRIVATE' | 'FREELANCE'): void {
    this.selectedPortals.update((current) =>
      current.includes(portal) ? current.filter((p) => p !== portal) : [...current, portal]
    );
  }

  onUnsubscribeDigest(): void {
    this.form.patchValue({
      emailDigestConsent: false,
      digestFrequency: 'OFF'
    });
    this.onSave();
  }

  onToggleActive(): void {
    const nextState = !this.isActive();
    this.saving.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.alertService.toggleStatus(nextState).subscribe({
      next: (prefs) => {
        this.applyPreferences(prefs);
        this.saving.set(false);
        this.successMessage.set(
          prefs.isActive ? 'Job alerts activated.' : 'Job alerts deactivated.'
        );
      },
      error: (err) => {
        this.saving.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to update alert status.');
      }
    });
  }

  onSave(): void {
    const {
      qualificationsCsv,
      keywords,
      emailDigestConsent,
      digestFrequency,
      digestTimezone,
      digestPreferredHour
    } = this.form.getRawValue();
    const qualifications = qualificationsCsv
      .split(',')
      .map((q) => q.trim())
      .filter(Boolean);

    this.saving.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.alertService
      .savePreferences({
        countries: this.selectedCountries(),
        locationIds: this.selectedLocationIds(),
        postTypes: this.selectedPostTypes(),
        portals: this.selectedPortals(),
        qualifications,
        keywords: keywords.trim(),
        isActive: this.isActive(),
        emailDigestConsent,
        digestFrequency: emailDigestConsent ? digestFrequency : 'OFF',
        digestTimezone: digestTimezone.trim() || 'UTC',
        digestPreferredHour: Number(digestPreferredHour) || 8,
        version: this.version()
      })
      .subscribe({
        next: (prefs) => {
          this.applyPreferences(prefs);
          this.saving.set(false);
          this.successMessage.set('Alert preferences saved successfully.');
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to save alert preferences.');
        }
      });
  }

  private applyPreferences(prefs: AlertPreferences): void {
    this.selectedCountries.set(prefs.countries || []);
    this.selectedLocationIds.set(prefs.locationIds || []);
    this.selectedPostTypes.set(prefs.postTypes || []);
    this.selectedPortals.set(prefs.portals || ['GOV', 'PRIVATE']);
    this.isActive.set(Boolean(prefs.isActive));
    this.version.set(prefs.version ?? 0);
    this.form.patchValue({
      qualificationsCsv: (prefs.qualifications || []).join(', '),
      keywords: prefs.keywords || '',
      emailDigestConsent: Boolean(prefs.emailDigestConsent),
      digestFrequency: prefs.digestFrequency || 'OFF',
      digestTimezone: prefs.digestTimezone || 'UTC',
      digestPreferredHour: prefs.digestPreferredHour ?? 8
    });
  }

  private loadLocationsForSelectedCountries(): void {
    const selected = this.selectedCountries();
    if (selected.length === 0) {
      this.availableLocations.set([]);
      return;
    }

    // Fetch active locations for the first selected country (or aggregate cleanly)
    const aggregated: LocationNode[] = [];
    let pending = selected.length;
    for (const code of selected) {
      this.locationService.listNodes(code, { limit: 50 }).subscribe({
        next: (res) => {
          aggregated.push(...res.items);
          pending -= 1;
          if (pending === 0) {
            this.availableLocations.set(aggregated);
            const validIds = new Set(aggregated.map((l) => l._id));
            this.selectedLocationIds.update((ids) => ids.filter((id) => validIds.has(id)));
          }
        },
        error: () => {
          pending -= 1;
          if (pending === 0) {
            this.availableLocations.set(aggregated);
          }
        }
      });
    }
  }
}

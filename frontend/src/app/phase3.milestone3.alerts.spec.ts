import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { DashboardAlertsComponent } from './features/dashboard/alerts/dashboard-alerts.component';

describe('Phase 3 Milestone 3 Ticker & Alert Preferences', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, DashboardAlertsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('AppComponent should load live ticker alerts with dynamic portal labels and detail routes', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/portals/status').flush({
      success: true,
      data: { portals: {} }
    });
    const req = httpMock.expectOne('/api/v1/alerts/ticker?limit=15');
    req.flush({
      success: true,
      data: {
        items: [
          {
            id: 'a1',
            title: 'National Merit Scholarship 2026',
            postType: 'SCHOLARSHIP',
            portal: 'SCHOLARSHIPS',
            portalLabel: 'Scholarships',
            portalRoute: '/gov/in/scholarships',
            categoryLabel: 'Scholarships',
            countryCode: 'IN',
            locationLabel: 'National',
            publishedAt: new Date().toISOString(),
            route: '/gov/in/scholarships/national-merit-scholarship-2026'
          },
          {
            id: 'a2',
            title: 'UPSC Civil Services 2026',
            postType: 'JOB',
            portal: 'GOV',
            portalLabel: 'Gov Portal',
            portalRoute: '/gov/in',
            categoryLabel: 'Government Jobs',
            countryCode: 'IN',
            locationLabel: 'National',
            publishedAt: new Date().toISOString(),
            route: '/gov/in/jobs/upsc-civil-services-2026'
          }
        ]
      }
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const scholarshipLink = el.querySelector(
      'a[href="/gov/in/scholarships/national-merit-scholarship-2026"]'
    );
    const jobLink = el.querySelector('a[href="/gov/in/jobs/upsc-civil-services-2026"]');
    const portalAction = el.querySelector('a[href="/gov/in/scholarships"]');

    expect(scholarshipLink).toBeTruthy();
    expect(jobLink).toBeTruthy();
    expect(portalAction?.textContent).toContain('Scholarships');
  });

  it('AppComponent should handle ticker API failure gracefully without fake alerts or hardcoded Gov link', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/portals/status').flush({
      success: true,
      data: { portals: {} }
    });
    const req = httpMock.expectOne('/api/v1/alerts/ticker?limit=15');
    req.flush({}, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.tickerAlerts().length).toBe(0);
    expect(fixture.componentInstance.tickerError()).toBeTrue();
    expect(el.textContent).toContain('Unable to load live alerts right now');
    expect(el.querySelector('a[href="/alerts"]')?.textContent).toContain('All Alerts');
  });

  it('DashboardAlertsComponent should load, save, and toggle alert preferences', () => {
    const fixture = TestBed.createComponent(DashboardAlertsComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const countriesReq = httpMock.expectOne('/api/v1/locations/countries');
    countriesReq.flush({
      success: true,
      data: {
        countries: [
          {
            countryCode: 'IN',
            countryName: 'India',
            levels: [{ depth: 1, key: 'state', label: 'State' }]
          }
        ]
      }
    });

    const prefsReq = httpMock.expectOne('/api/v1/alerts/preferences');
    prefsReq.flush({
      success: true,
      data: {
        preferences: {
          countries: ['IN'],
          locationIds: [],
          postTypes: ['JOB'],
          qualifications: ['Graduate'],
          keywords: 'UPSC',
          isActive: true,
          version: 0
        }
      }
    });

    const locsReq = httpMock.expectOne('/api/v1/locations/IN/nodes?page=1&limit=50');
    locsReq.flush({
      success: true,
      data: { items: [] },
      meta: { page: 1, limit: 50, total: 0, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(component.selectedCountries()).toEqual(['IN']);

    component.onSave();
    const saveReq = httpMock.expectOne('/api/v1/alerts/preferences');
    expect(saveReq.request.method).toBe('PUT');
    saveReq.flush({
      success: true,
      data: {
        preferences: {
          countries: ['IN'],
          locationIds: [],
          postTypes: ['JOB'],
          qualifications: ['Graduate'],
          keywords: 'UPSC',
          isActive: true,
          version: 1
        }
      }
    });

    component.onToggleActive();
    const toggleReq = httpMock.expectOne('/api/v1/alerts/preferences/status');
    expect(toggleReq.request.method).toBe('PATCH');
    expect(toggleReq.request.body).toEqual({ isActive: false });
    toggleReq.flush({
      success: true,
      data: {
        preferences: {
          countries: ['IN'],
          locationIds: [],
          postTypes: ['JOB'],
          qualifications: ['Graduate'],
          keywords: 'UPSC',
          isActive: false,
          version: 2
        }
      }
    });

    expect(component.isActive()).toBeFalse();
  });
});

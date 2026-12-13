import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AnalyticsTrackerService } from './core/services/analytics-tracker.service';
import { AuthService } from './core/services/auth.service';
import { AdminAnalyticsComponent } from './features/admin/analytics/admin-analytics.component';

describe('Phase 6.3: Analytics Dashboard & Tracker', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should render Analytics KPI cards, separate visitor vs registered tables, and OWNER export controls', () => {
    const authMock = {
      isOwner: () => true,
      hasPermission: () => true
    };

    TestBed.configureTestingModule({
      imports: [AdminAnalyticsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authMock }
      ]
    });

    const fixture = TestBed.createComponent(AdminAnalyticsComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.includes('/analytics/summary')).flush({
      success: true,
      data: {
        window: {
          preset: '30d',
          fromKey: '2026-11-14',
          toKey: '2026-12-13',
          prevFromKey: '2026-10-15',
          prevToKey: '2026-11-13',
          days: 30
        },
        scope: { isOwner: true, allowedPortals: null, allowedCountries: null },
        kpis: {
          pageViews: { current: 120, previous: 100, deltaPct: 20 },
          uniqueVisitors: { current: 45, previous: 40, deltaPct: 12.5 },
          sessions: { current: 60, previous: 50, deltaPct: 20 },
          applyClicks: { current: 14, previous: 10, deltaPct: 40 },
          saves: { current: 9, previous: 5, deltaPct: 80 },
          searches: { current: 30, previous: 25, deltaPct: 20 },
          registeredUsers: { current: 8, previous: 4, deltaPct: 100 }
        },
        visitorsBreakdown: {
          newVisitorsCount: 30,
          returningVisitorsCount: 15,
          authenticatedSessionsCount: 12,
          listingViews: 50,
          alertClicksCount: 5,
          toolUseCount: 7
        },
        trafficSources: {
          direct: 50,
          organic_search: 40,
          social: 15,
          referral: 10,
          internal: 5
        },
        portalBreakdown: []
      }
    });

    httpMock.expectOne((r) => r.url.includes('/analytics/trends')).flush({
      success: true,
      data: {
        window: { fromKey: '2026-11-14', toKey: '2026-12-13', days: 30 },
        series: [
          {
            dateKey: '2026-12-13',
            pageViews: 120,
            uniqueVisitorsCount: 45,
            sessionsCount: 60,
            applyClicksCount: 14,
            searchCount: 30,
            newRegistrations: 8
          }
        ]
      }
    });

    httpMock.expectOne((r) => r.url.includes('/analytics/countries')).flush({
      success: true,
      data: {
        window: { fromKey: '2026-11-14', toKey: '2026-12-13' },
        visitorCountries: [
          { countryCode: 'IN', uniqueVisitorsCount: 30, sessionsCount: 40, pageViews: 80, applyClicksCount: 10 }
        ],
        registeredUserCountries: [{ countryCode: 'US', totalUsers: 5, newRegistrations: 2 }]
      }
    });

    httpMock.expectOne((r) => r.url.includes('/analytics/searches')).flush({
      success: true,
      data: {
        window: { fromKey: '2026-11-14', toKey: '2026-12-13' },
        topKeywords: [{ keyword: 'ssc cgl', count: 12, zeroResultCount: 0 }],
        zeroResultKeywords: [{ keyword: 'quantum clerk', count: 2, zeroResultCount: 2 }]
      }
    });

    httpMock.expectOne((r) => r.url.includes('/analytics/portals/gov')).flush({
      success: true,
      data: { portalCode: 'GOV', traffic: { pageViews: 80, applyClicksCount: 10 }, savesInWindow: 4, listings: { byStatus: { PUBLISHED: 10 } } }
    });

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Analytics & Platform Insights');
    expect(compiled.textContent).toContain('Export CSV');
    expect(compiled.textContent).toContain('Website Visitors by Country');
    expect(compiled.textContent).toContain('Registered Users by Country');
    expect(compiled.textContent).toContain('ssc cgl');
    expect(compiled.textContent).toContain('quantum clerk');

    httpMock.verify();
  });

  it('should hide Export buttons for scoped ADMIN', () => {
    const authMock = {
      isOwner: () => false,
      hasPermission: (perm: string) => perm === 'analytics:read'
    };

    TestBed.configureTestingModule({
      imports: [AdminAnalyticsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authMock }
      ]
    });

    const fixture = TestBed.createComponent(AdminAnalyticsComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    for (const req of httpMock.match(() => true)) {
      req.flush({
        success: true,
        data: {
          window: { preset: '30d', fromKey: '2026-11-14', toKey: '2026-12-13', prevFromKey: '2026-10-15', prevToKey: '2026-11-13', days: 30 },
          scope: { isOwner: false, allowedPortals: ['GOV'], allowedCountries: ['IN'] },
          kpis: {
            pageViews: { current: 0, previous: 0, deltaPct: 0 },
            uniqueVisitors: { current: 0, previous: 0, deltaPct: 0 },
            sessions: { current: 0, previous: 0, deltaPct: 0 },
            applyClicks: { current: 0, previous: 0, deltaPct: 0 },
            saves: { current: 0, previous: 0, deltaPct: 0 },
            searches: { current: 0, previous: 0, deltaPct: 0 },
            registeredUsers: { current: 0, previous: 0, deltaPct: 0 }
          },
          visitorsBreakdown: { newVisitorsCount: 0, returningVisitorsCount: 0, authenticatedSessionsCount: 0, listingViews: 0, alertClicksCount: 0, toolUseCount: 0 },
          trafficSources: { direct: 0, organic_search: 0, social: 0, referral: 0, internal: 0 },
          portalBreakdown: [],
          series: [],
          visitorCountries: [],
          registeredUserCountries: [],
          topKeywords: [],
          zeroResultKeywords: []
        }
      });
    }

    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Export CSV');
  });

  it('should respect DNT: 1 in AnalyticsTrackerService by generating no identifiers and sending no events', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    });
    const tracker = TestBed.inject(AnalyticsTrackerService);
    spyOn(tracker, 'isDoNotTrackEnabled').and.returnValue(true);

    tracker.trackEvent({ eventType: 'PAGE_VIEW', portalCode: 'GOV', routePath: '/gov' });
    expect(localStorage.getItem('gcp_analytics_visitor_id')).toBeNull();
    expect(sessionStorage.getItem('gcp_analytics_session')).toBeNull();
  });
});

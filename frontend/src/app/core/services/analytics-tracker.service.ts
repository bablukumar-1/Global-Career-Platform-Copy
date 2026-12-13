import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, OnDestroy, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SiteContextService } from './site-context.service';

export type AnalyticsEventType =
  | 'PAGE_VIEW'
  | 'LISTING_VIEW'
  | 'APPLY_CLICK'
  | 'ALERT_CLICK'
  | 'SEARCH'
  | 'TOOL_USE'
  | 'RESUME_EXPORT'
  | 'SAVE_ITEM';

export type AnalyticsPortalCode = 'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'BLOG' | 'GLOBAL';

export interface TrackEventOptions {
  eventType: AnalyticsEventType;
  portalCode?: AnalyticsPortalCode;
  routePath?: string;
  targetType?:
    | 'GOV_POST'
    | 'JOB'
    | 'FREELANCE_PROJECT'
    | 'FREELANCER_PROFILE'
    | 'BLOG_POST'
    | 'TOOL'
    | 'ALERT';
  targetId?: string;
  searchKeyword?: string;
  searchResultsCount?: number;
  toolSlug?: string;
}

const VISITOR_STORAGE_KEY = 'gcp_analytics_visitor_id';
const SESSION_STORAGE_KEY = 'gcp_analytics_session';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

@Injectable({
  providedIn: 'root'
})
export class AnalyticsTrackerService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly siteContext = inject(SiteContextService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ingestUrl = `${environment.apiBaseUrl}/analytics/events`;

  private routerSub: Subscription | null = null;
  private initialized = false;
  private isNewVisitorInSession = false;

  /**
   * Starts automatic `PAGE_VIEW` tracking on browser NavigationEnd events.
   * Respects `DNT: 1` by generating/persisting no identifiers and sending no events.
   */
  init(): void {
    if (this.initialized || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.initialized = true;

    if (this.isDoNotTrackEnabled()) {
      return;
    }

    this.trackPageView(this.router.url);

    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.trackPageView(event.urlAfterRedirects || event.url);
      });
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    this.routerSub = null;
  }

  /**
   * Checks browser Do-Not-Track / Global Privacy Control signals (OD-47).
   */
  isDoNotTrackEnabled(): boolean {
    if (!isPlatformBrowser(this.platformId)) {
      return true;
    }
    const nav = navigator as Navigator & {
      msDoNotTrack?: string;
      globalPrivacyControl?: boolean;
    };
    const win = window as Window & { doNotTrack?: string };
    return (
      nav.doNotTrack === '1' ||
      win.doNotTrack === '1' ||
      nav.msDoNotTrack === '1' ||
      nav.globalPrivacyControl === true
    );
  }

  /**
   * Infers `AnalyticsPortalCode` from a frontend route path.
   */
  resolvePortalFromPath(rawUrl: string): AnalyticsPortalCode {
    const path = (rawUrl || '/').split('?')[0].toLowerCase();
    if (path.startsWith('/gov')) return 'GOV';
    if (path.startsWith('/jobs') || path.startsWith('/employer')) return 'PRIVATE';
    if (path.startsWith('/freelance') || path.startsWith('/freelancer') || path.startsWith('/client')) {
      return 'FREELANCE';
    }
    if (path.startsWith('/tools')) return 'TOOLS';
    if (path.startsWith('/blog')) return 'BLOG';
    return 'GLOBAL';
  }

  /**
   * Tracks a route `PAGE_VIEW` (skips `/admin` internal routes).
   */
  trackPageView(rawUrl: string): void {
    const cleanPath = (rawUrl || '/').split('?')[0].split('#')[0];
    if (cleanPath.startsWith('/admin')) {
      return;
    }
    this.trackEvent({
      eventType: 'PAGE_VIEW',
      portalCode: this.resolvePortalFromPath(cleanPath),
      routePath: cleanPath
    });
  }

  /**
   * Tracks an explicit analytics event (`LISTING_VIEW`, `APPLY_CLICK`, `ALERT_CLICK`, `SEARCH`, `TOOL_USE`, `SAVE_ITEM`).
   */
  trackEvent(options: TrackEventOptions): void {
    if (!isPlatformBrowser(this.platformId) || this.isDoNotTrackEnabled()) {
      return;
    }

    const identifiers = this.getOrCreateIdentifiers();
    if (!identifiers) {
      return;
    }

    const activeCountry = this.siteContext.selectedCountry?.()?.code;
    const payload: Record<string, unknown> = {
      eventType: options.eventType,
      portalCode: options.portalCode ?? this.resolvePortalFromPath(this.router.url),
      visitorId: identifiers.visitorId,
      sessionId: identifiers.sessionId,
      isNewVisitor: identifiers.isNewVisitor,
      routePath: (options.routePath ?? this.router.url).split('?')[0].slice(0, 200)
    };

    if (activeCountry && /^[A-Z]{2}$/.test(activeCountry)) {
      payload['activeSiteCountry'] = activeCountry;
    }
    if (options.targetType) {
      payload['targetType'] = options.targetType;
    }
    if (options.targetId) {
      payload['targetId'] = options.targetId;
    }
    if (options.searchKeyword) {
      payload['searchKeyword'] = options.searchKeyword.slice(0, 150);
    }
    if (typeof options.searchResultsCount === 'number') {
      payload['searchResultsCount'] = options.searchResultsCount;
    }
    if (options.toolSlug) {
      payload['toolSlug'] = options.toolSlug;
    }
    if (typeof document !== 'undefined' && document.referrer) {
      payload['referrer'] = document.referrer.slice(0, 500);
    }

    this.sendPayload(payload);
  }

  private getOrCreateIdentifiers(): {
    visitorId: string;
    sessionId: string;
    isNewVisitor: boolean;
  } | null {
    try {
      let visitorId = localStorage.getItem(VISITOR_STORAGE_KEY);
      if (!visitorId) {
        visitorId = this.generateUuid();
        localStorage.setItem(VISITOR_STORAGE_KEY, visitorId);
        this.isNewVisitorInSession = true;
      }

      const now = Date.now();
      let sessionId: string | null = null;
      const rawSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (rawSession) {
        try {
          const parsed = JSON.parse(rawSession) as { id?: string; lastActivityAt?: number };
          if (parsed.id && parsed.lastActivityAt && now - parsed.lastActivityAt <= SESSION_TIMEOUT_MS) {
            sessionId = parsed.id;
          }
        } catch {
          sessionId = null;
        }
      }

      if (!sessionId) {
        sessionId = this.generateUuid();
      }
      sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify({ id: sessionId, lastActivityAt: now })
      );

      return {
        visitorId,
        sessionId,
        isNewVisitor: this.isNewVisitorInSession
      };
    } catch {
      return null;
    }
  }

  private generateUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }

  private sendPayload(payload: Record<string, unknown>): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
        const queued = navigator.sendBeacon(this.ingestUrl, blob);
        if (queued) {
          return;
        }
      }
    } catch {
      // Fall back to HttpClient below
    }

    this.http.post(this.ingestUrl, payload).subscribe({
      error: () => {
        // Non-blocking analytics failure
      }
    });
  }
}

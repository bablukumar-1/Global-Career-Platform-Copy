import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AlertService } from './core/services/alert.service';
import { AnalyticsTrackerService } from './core/services/analytics-tracker.service';
import { SeoService } from './core/services/seo.service';
import { SiteContextService } from './core/services/site-context.service';
import { AlertTickerComponent, AlertTickerItem } from './shared/components/alert-ticker/alert-ticker.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { HeaderComponent } from './shared/components/header/header.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, AlertTickerComponent, HeaderComponent, FooterComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  readonly title = 'Global Career Platform';
  private readonly alertService = inject(AlertService);
  private readonly analyticsTracker = inject(AnalyticsTrackerService);
  private readonly seoService = inject(SeoService);
  private readonly router = inject(Router);
  readonly siteContext = inject(SiteContextService);
  private routerSub: Subscription | null = null;

  readonly tickerAlerts = signal<ReadonlyArray<AlertTickerItem>>([]);
  readonly tickerLoading = signal<boolean>(true);
  readonly tickerError = signal<boolean>(false);

  ngOnInit(): void {
    this.analyticsTracker.init();
    this.applyRouteRobotsPolicy(this.router.url);
    this.routerSub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.applyRouteRobotsPolicy(e.urlAfterRedirects || e.url));
    this.siteContext.fetchPortalStatuses().subscribe();
    this.alertService.getTicker(15).subscribe({
      next: (items) => {
        this.tickerAlerts.set(
          items.map((item) => ({
            id: item.id,
            title: item.title,
            route: item.route,
            portal: item.portal,
            portalLabel: item.portalLabel,
            portalRoute: item.portalRoute,
            categoryLabel: item.categoryLabel,
            countryCode: item.countryCode
          }))
        );
        this.tickerLoading.set(false);
      },
      error: () => {
        this.tickerAlerts.set([]);
        this.tickerError.set(true);
        this.tickerLoading.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.routerSub?.unsubscribe();
    this.routerSub = null;
  }

  private applyRouteRobotsPolicy(rawUrl: string): void {
    const path = (rawUrl || '/').split('?')[0];
    const isNoIndex =
      /^\/(admin|dashboard|employer|freelancer|client|auth|notifications|portal-unavailable|search)(\/|$)/.test(
        path
      );
    this.seoService.setRobots(isNoIndex);
  }
}

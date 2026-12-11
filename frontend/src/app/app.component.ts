import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AlertService } from './core/services/alert.service';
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
export class AppComponent implements OnInit {
  readonly title = 'Global Career Platform';
  private readonly alertService = inject(AlertService);
  readonly siteContext = inject(SiteContextService);

  readonly tickerAlerts = signal<ReadonlyArray<AlertTickerItem>>([]);
  readonly tickerLoading = signal<boolean>(true);
  readonly tickerError = signal<boolean>(false);

  ngOnInit(): void {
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
}

import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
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
export class AppComponent {
  readonly title = 'Global Career Platform';
  readonly siteContext = inject(SiteContextService);

  /** Empty until Owner-published alerts API is implemented in a later milestone. */
  readonly tickerAlerts: ReadonlyArray<AlertTickerItem> = [];
}

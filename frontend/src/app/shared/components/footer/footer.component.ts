import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import { PortalCode, SiteContextService } from '../../../core/services/site-context.service';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './footer.component.html',
  styleUrl: './footer.component.css'
})
export class FooterComponent {
  private readonly authService = inject(AuthService);
  private readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);
  readonly currentYear = new Date().getFullYear();

  private readonly portalLinks: ReadonlyArray<{ i18nKey: string; label: string; path: string; portal: PortalCode }> = [
    { i18nKey: 'nav.gov', label: 'Government Jobs', path: '/gov', portal: 'GOV' },
    { i18nKey: 'nav.jobs', label: 'Private Jobs', path: '/jobs', portal: 'PRIVATE' },
    { i18nKey: 'nav.freelance', label: 'Freelancing', path: '/freelance', portal: 'FREELANCE' },
    { i18nKey: 'nav.tools', label: 'Career Tools', path: '/tools', portal: 'TOOLS' },
    { i18nKey: 'nav.blog', label: 'Career Blog', path: '/blog', portal: 'BLOG' }
  ];

  readonly visiblePortalLinks = computed(() =>
    this.portalLinks
      .filter((item) => this.authService.isOwner() || this.siteContext.isPortalEnabled(item.portal))
      .map((item) => ({ ...item, label: this.i18n.t(item.i18nKey, item.label) }))
  );
}

import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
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
  readonly currentYear = new Date().getFullYear();

  private readonly portalLinks: ReadonlyArray<{ label: string; path: string; portal: PortalCode }> = [
    { label: 'Government Jobs', path: '/gov', portal: 'GOV' },
    { label: 'Private Jobs', path: '/jobs', portal: 'PRIVATE' },
    { label: 'Freelancing', path: '/freelance', portal: 'FREELANCE' },
    { label: 'Career Tools', path: '/tools', portal: 'TOOLS' },
    { label: 'Career Blog', path: '/blog', portal: 'BLOG' }
  ];

  readonly visiblePortalLinks = computed(() =>
    this.portalLinks.filter(
      (item) => this.authService.isOwner() || this.siteContext.isPortalEnabled(item.portal)
    )
  );
}

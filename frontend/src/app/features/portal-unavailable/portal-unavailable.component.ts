import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { PortalCode, SiteContextService } from '../../core/services/site-context.service';

@Component({
  selector: 'app-portal-unavailable',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './portal-unavailable.component.html',
  styleUrl: './portal-unavailable.component.css'
})
export class PortalUnavailableComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly portalName = signal('Portal Unavailable');
  readonly message = signal('This portal is currently disabled by the Platform Owner.');

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const code = (params.get('code') || 'GOV').toUpperCase() as PortalCode;
      const info = this.siteContext.getPortalStatus(code);
      if (info) {
        this.portalName.set(info.name);
        if (info.maintenanceMessage) {
          this.message.set(info.maintenanceMessage);
        }
      }
    });
  }
}

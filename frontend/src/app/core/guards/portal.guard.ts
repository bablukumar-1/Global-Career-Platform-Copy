import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { PortalCode, SiteContextService } from '../services/site-context.service';

/**
 * Checks public portal availability before activating a public portal route.
 * Redirects to `/portal-unavailable/:code` when the Owner has disabled the portal.
 */
export function portalEnabledGuard(portalCode: PortalCode): CanActivateFn {
  return () => {
    const siteContext = inject(SiteContextService);
    const router = inject(Router);

    return siteContext.fetchPortalStatuses().pipe(
      map((portals) =>
        portals[portalCode]?.enabled === false
          ? router.createUrlTree(['/portal-unavailable', portalCode.toLowerCase()])
          : true
      )
    );
  };
}

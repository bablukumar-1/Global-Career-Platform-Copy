import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { UserRole } from '../models/auth.models';
import { AuthService } from '../services/auth.service';

/**
 * UX-only route guard ensuring an authenticated session exists (in memory or via refresh cookie).
 * Actual authorization is always enforced on the backend.
 */
export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }

  return authService.refreshToken().pipe(
    map((token) => (token ? true : router.createUrlTree(['/auth/login'])))
  );
};

/**
 * UX-only route guard preventing authenticated users from revisiting login/register pages.
 */
export const guestGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return router.createUrlTree(['/dashboard']);
  }
  return true;
};

/**
 * UX-only role-aware route guard factory.
 */
export function roleGuard(allowedRoles: UserRole[]): CanActivateFn {
  return () => {
    const authService = inject(AuthService);
    const router = inject(Router);

    if (authService.hasRole(allowedRoles)) {
      return true;
    }
    return router.createUrlTree(['/dashboard']);
  };
}

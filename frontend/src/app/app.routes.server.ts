import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'dashboard/**', renderMode: RenderMode.Client },
  { path: 'employer/**', renderMode: RenderMode.Client },
  { path: 'freelancer/**', renderMode: RenderMode.Client },
  { path: 'client/**', renderMode: RenderMode.Client },
  { path: 'freelance/workspace/:projectId', renderMode: RenderMode.Client },
  { path: 'auth/**', renderMode: RenderMode.Client },
  { path: 'notifications', renderMode: RenderMode.Client },
  { path: 'portal-unavailable/:code', renderMode: RenderMode.Client },
  { path: 'search', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server }
];

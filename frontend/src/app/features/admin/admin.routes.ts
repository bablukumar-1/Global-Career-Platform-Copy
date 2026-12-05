import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/auth.guard';
import { AdminLayoutComponent } from './layout/admin-layout.component';

export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    component: AdminLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./overview/admin-overview.component').then((m) => m.AdminOverviewComponent),
        title: 'Admin Overview — Global Career Platform'
      },
      {
        path: 'admins',
        canActivate: [roleGuard(['OWNER'])],
        loadComponent: () =>
          import('./admins/admin-management.component').then((m) => m.AdminManagementComponent),
        title: 'Admin Management — Global Career Platform'
      },
      {
        path: 'audit-logs',
        canActivate: [roleGuard(['OWNER'])],
        loadComponent: () =>
          import('./audit-logs/admin-audit-logs.component').then(
            (m) => m.AdminAuditLogsComponent
          ),
        title: 'Audit Logs — Global Career Platform'
      },
      {
        path: 'locations',
        loadComponent: () =>
          import('./locations/admin-locations.component').then((m) => m.AdminLocationsComponent),
        title: 'Locations — Global Career Platform'
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./categories/admin-categories.component').then(
            (m) => m.AdminCategoriesComponent
          ),
        title: 'Categories — Global Career Platform'
      },
      {
        path: 'skills',
        loadComponent: () =>
          import('./skills/admin-skills.component').then((m) => m.AdminSkillsComponent),
        title: 'Skills — Global Career Platform'
      },
      {
        path: 'settings',
        canActivate: [roleGuard(['OWNER'])],
        loadComponent: () =>
          import('./settings/admin-settings.component').then((m) => m.AdminSettingsComponent),
        title: 'Platform Settings — Global Career Platform'
      }
    ]
  }
];

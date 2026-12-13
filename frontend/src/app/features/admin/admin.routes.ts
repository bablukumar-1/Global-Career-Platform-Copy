import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/auth.guard';
import { AdminLayoutComponent } from './layout/admin-layout.component';

const loadAdminGov = () =>
  import('./gov/admin-gov-management.component').then((m) => m.AdminGovManagementComponent);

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
        path: 'analytics',
        loadComponent: () =>
          import('./analytics/admin-analytics.component').then((m) => m.AdminAnalyticsComponent),
        title: 'Analytics & Platform Insights — Global Career Platform'
      },
      {
        path: 'gov/verification-queue',
        loadComponent: loadAdminGov,
        data: { heading: 'Source Verification Queue', queueMode: true },
        title: 'Source Verification Queue — Admin'
      },
      {
        path: 'gov/jobs',
        loadComponent: loadAdminGov,
        data: { heading: 'Government Jobs Management', postType: 'JOB' },
        title: 'Government Jobs Management — Admin'
      },
      {
        path: 'gov/results',
        loadComponent: loadAdminGov,
        data: { heading: 'Results Management', postType: 'RESULT' },
        title: 'Results Management — Admin'
      },
      {
        path: 'gov/admit-cards',
        loadComponent: loadAdminGov,
        data: { heading: 'Admit Cards Management', postType: 'ADMIT_CARD' },
        title: 'Admit Cards Management — Admin'
      },
      {
        path: 'gov/answer-keys',
        loadComponent: loadAdminGov,
        data: { heading: 'Answer Keys Management', postType: 'ANSWER_KEY' },
        title: 'Answer Keys Management — Admin'
      },
      {
        path: 'gov/scholarships',
        loadComponent: loadAdminGov,
        data: { heading: 'Scholarships Management', postType: 'SCHOLARSHIP' },
        title: 'Scholarships Management — Admin'
      },
      {
        path: 'gov/admissions',
        loadComponent: loadAdminGov,
        data: { heading: 'Admissions Management', postType: 'ADMISSION' },
        title: 'Admissions Management — Admin'
      },
      {
        path: 'gov/exam-calendars',
        loadComponent: loadAdminGov,
        data: { heading: 'Exam Calendar Management', postType: 'EXAM_CALENDAR' },
        title: 'Exam Calendar Management — Admin'
      },
      {
        path: 'gov/notifications',
        loadComponent: loadAdminGov,
        data: { heading: 'Government Notifications Management', postType: 'NOTIFICATION' },
        title: 'Notifications Management — Admin'
      },
      {
        path: 'private-jobs',
        loadComponent: () =>
          import('./jobs/admin-jobs-management.component').then(
            (m) => m.AdminJobsManagementComponent
          ),
        title: 'Private Jobs Management — Admin'
      },
      {
        path: 'freelance',
        loadComponent: () =>
          import('./freelance/admin-freelance-management.component').then(
            (m) => m.AdminFreelanceManagementComponent
          ),
        title: 'Freelancer Moderation — Admin'
      },
      {
        path: 'blog',
        loadComponent: () =>
          import('./blog/admin-blog-management.component').then(
            (m) => m.AdminBlogManagementComponent
          ),
        title: 'Career Blog CMS — Admin'
      },
      {
        path: 'alerts',
        loadComponent: () =>
          import('./alerts/admin-alerts.component').then((m) => m.AdminAlertsComponent),
        title: 'Alerts Console — Admin'
      },
      {
        path: 'admins',
        canActivate: [roleGuard(['OWNER'])],
        loadComponent: () =>
          import('./admins/admin-management.component').then((m) => m.AdminManagementComponent),
        title: 'Admin Management — Global Career Platform'
      },
      {
        path: 'notifications',
        canActivate: [roleGuard(['OWNER'])],
        loadComponent: () =>
          import('./notifications/owner-notifications.component').then(
            (m) => m.OwnerNotificationsComponent
          ),
        title: 'Owner Notification Center — Global Career Platform'
      },
      {
        path: 'users',
        loadComponent: () =>
          import('./users/admin-users-management.component').then(
            (m) => m.AdminUsersManagementComponent
          ),
        title: 'User Management — Global Career Platform'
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
      },
      {
        path: 'portals',
        canActivate: [roleGuard(['OWNER'])],
        loadComponent: () =>
          import('./portals/admin-portals-management.component').then(
            (m) => m.AdminPortalsManagementComponent
          ),
        title: 'Portal Management — Global Career Platform'
      },
      {
        path: 'support',
        loadComponent: () =>
          import('./support/admin-support.component').then((m) => m.AdminSupportComponent),
        title: 'Support Inquiries — Global Career Platform'
      }
    ]
  }
];

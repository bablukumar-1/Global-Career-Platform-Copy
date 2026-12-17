import { Routes } from '@angular/router';
import { authGuard, guestGuard, roleGuard } from './core/guards/auth.guard';
import { portalEnabledGuard } from './core/guards/portal.guard';
import { HomeComponent } from './features/home/home.component';

const loadPortalFoundation = () =>
  import('./features/portal-foundation/portal-foundation.component').then(
    (m) => m.PortalFoundationComponent
  );

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    title: 'Global Career Platform'
  },
  {
    path: 'gov',
    canActivate: [portalEnabledGuard('GOV')],
    loadChildren: () => import('./features/gov/gov.routes').then((m) => m.GOV_ROUTES),
    title: 'Government Jobs & Information — Global Career Platform'
  },
  {
    path: 'jobs',
    canActivate: [portalEnabledGuard('PRIVATE')],
    loadChildren: () => import('./features/jobs/jobs.routes').then((m) => m.JOBS_ROUTES),
    title: 'Global Private Jobs — Global Career Platform'
  },
  {
    path: 'employers',
    loadComponent: () =>
      import('./features/employer/employer-landing/employer-landing.component').then(
        (m) => m.EmployerLandingComponent
      ),
    title: 'For Employers — Global Career Platform'
  },
  {
    path: 'employer/jobs',
    loadComponent: () =>
      import('./features/employer/employer-jobs.component').then((m) => m.EmployerJobsComponent),
    canActivate: [authGuard, roleGuard(['EMPLOYER'])],
    title: 'Employer Jobs Workspace — Global Career Platform'
  },
  {
    path: 'employer/applicants',
    loadComponent: () =>
      import('./features/employer/applicants/employer-applicants.component').then(
        (m) => m.EmployerApplicantsComponent
      ),
    canActivate: [authGuard, roleGuard(['EMPLOYER'])],
    title: 'Employer Applicant Review — Global Career Platform'
  },
  {
    path: 'freelance',
    canActivate: [portalEnabledGuard('FREELANCE')],
    loadChildren: () =>
      import('./features/freelance/freelance.routes').then((m) => m.FREELANCE_ROUTES),
    title: 'Freelancing — Global Career Platform'
  },
  {
    path: 'freelancer/dashboard',
    loadComponent: () =>
      import('./features/freelance/freelancer-dashboard/freelancer-dashboard.component').then(
        (m) => m.FreelancerDashboardComponent
      ),
    canActivate: [authGuard, roleGuard(['FREELANCER'])],
    title: 'Freelancer Dashboard — Global Career Platform'
  },
  {
    path: 'freelancer/profile',
    loadComponent: () =>
      import('./features/freelance/freelancer-profile-editor/freelancer-profile-editor.component').then(
        (m) => m.FreelancerProfileEditorComponent
      ),
    canActivate: [authGuard, roleGuard(['FREELANCER'])],
    title: 'My Freelancer Profile — Global Career Platform'
  },
  {
    path: 'freelancer/proposals',
    loadComponent: () =>
      import('./features/freelance/freelancer-proposals/freelancer-proposals.component').then(
        (m) => m.FreelancerProposalsComponent
      ),
    canActivate: [authGuard, roleGuard(['FREELANCER'])],
    title: 'My Proposals — Global Career Platform'
  },
  {
    path: 'client/dashboard',
    loadComponent: () =>
      import('./features/freelance/client-dashboard/client-dashboard.component').then(
        (m) => m.ClientDashboardComponent
      ),
    canActivate: [authGuard, roleGuard(['CLIENT'])],
    title: 'Client Dashboard — Global Career Platform'
  },
  {
    path: 'client/projects',
    loadComponent: () =>
      import('./features/freelance/client-projects/client-projects.component').then(
        (m) => m.ClientProjectsComponent
      ),
    canActivate: [authGuard, roleGuard(['CLIENT'])],
    title: 'My Freelance Projects — Global Career Platform'
  },
  {
    path: 'client/projects/new',
    loadComponent: () =>
      import('./features/freelance/client-project-editor/client-project-editor.component').then(
        (m) => m.ClientProjectEditorComponent
      ),
    canActivate: [authGuard, roleGuard(['CLIENT'])],
    title: 'Post Freelance Project — Global Career Platform'
  },
  {
    path: 'client/projects/:id/edit',
    loadComponent: () =>
      import('./features/freelance/client-project-editor/client-project-editor.component').then(
        (m) => m.ClientProjectEditorComponent
      ),
    canActivate: [authGuard, roleGuard(['CLIENT'])],
    title: 'Edit Freelance Project — Global Career Platform'
  },
  {
    path: 'client/projects/:id/proposals',
    loadComponent: () =>
      import('./features/freelance/client-project-proposals/client-project-proposals.component').then(
        (m) => m.ClientProjectProposalsComponent
      ),
    canActivate: [authGuard, roleGuard(['CLIENT'])],
    title: 'Project Proposals — Global Career Platform'
  },
  {
    path: 'freelance/workspace/:projectId',
    loadComponent: () =>
      import('./features/freelance/project-workspace/project-workspace.component').then(
        (m) => m.ProjectWorkspaceComponent
      ),
    canActivate: [authGuard, roleGuard(['CLIENT', 'FREELANCER'])],
    title: 'Project Workspace — Global Career Platform'
  },
  {
    path: 'notifications',
    loadComponent: () =>
      import('./features/notifications/notifications-center.component').then(
        (m) => m.NotificationsCenterComponent
      ),
    canActivate: [authGuard],
    title: 'Notifications — Global Career Platform'
  },
  {
    path: 'tools',
    canActivate: [portalEnabledGuard('TOOLS')],
    loadChildren: () =>
      import('./features/tools/tools.routes').then((m) => m.TOOLS_ROUTES),
    title: 'Career Tools — Global Career Platform'
  },
  {
    path: 'blog',
    canActivate: [portalEnabledGuard('BLOG')],
    loadChildren: () =>
      import('./features/blog/blog.routes').then((m) => m.BLOG_ROUTES),
    title: 'Career Blog — Global Career Platform'
  },
  {
    path: 'portal-unavailable/:code',
    loadComponent: () =>
      import('./features/portal-unavailable/portal-unavailable.component').then(
        (m) => m.PortalUnavailableComponent
      ),
    title: 'Portal Unavailable — Global Career Platform'
  },
  {
    path: 'search',
    loadComponent: () =>
      import('./features/search/global-search.component').then((m) => m.GlobalSearchComponent),
    title: 'Search — Global Career Platform'
  },
  {
    path: 'alerts',
    loadComponent: () =>
      import('./features/alerts/alerts-hub.component').then((m) => m.AlertsHubComponent),
    title: 'Job Alerts — Global Career Platform'
  },
  {
    path: 'about',
    loadComponent: () =>
      import('./features/about/about.component').then((m) => m.AboutComponent),
    title: 'About — Global Career Platform'
  },
  {
    path: 'how-to-find-a-job',
    loadComponent: () =>
      import('./features/how-to-find-job/how-to-find-job.component').then(
        (m) => m.HowToFindJobComponent
      ),
    title: 'How to Find a Job — Global Career Platform'
  },
  {
    path: 'contact',
    loadComponent: () =>
      import('./features/contact/contact.component').then((m) => m.ContactComponent),
    title: 'Contact — Global Career Platform'
  },
  {
    path: 'privacy',
    loadComponent: () =>
      import('./features/legal/legal-page.component').then((m) => m.LegalPageComponent),
    data: { legalType: 'privacy' },
    title: 'Privacy Policy (Draft) — Global Career Platform'
  },
  {
    path: 'terms',
    loadComponent: () =>
      import('./features/legal/legal-page.component').then((m) => m.LegalPageComponent),
    data: { legalType: 'terms' },
    title: 'Terms and Conditions (Draft) — Global Career Platform'
  },
  {
    path: 'disclaimer',
    loadComponent: () =>
      import('./features/legal/legal-page.component').then((m) => m.LegalPageComponent),
    data: { legalType: 'disclaimer' },
    title: 'Official Source Disclaimer (Draft) — Global Career Platform'
  },
  {
    path: 'auth/login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
    canActivate: [guestGuard],
    title: 'Sign In — Global Career Platform'
  },
  {
    path: 'auth/register',
    loadComponent: () =>
      import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
    canActivate: [guestGuard],
    title: 'Create Account — Global Career Platform'
  },
  {
    path: 'auth/forgot-password',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password.component').then(
        (m) => m.ForgotPasswordComponent
      ),
    canActivate: [guestGuard],
    title: 'Forgot Password — Global Career Platform'
  },
  {
    path: 'auth/reset-password',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password.component').then(
        (m) => m.ResetPasswordComponent
      ),
    title: 'Reset Password — Global Career Platform'
  },
  {
    path: 'auth/change-password',
    loadComponent: () =>
      import('./features/auth/change-password/change-password.component').then(
        (m) => m.ChangePasswordComponent
      ),
    canActivate: [authGuard],
    title: 'Change Password — Global Career Platform'
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
    canActivate: [authGuard],
    title: 'Dashboard — Global Career Platform'
  },
  {
    path: 'dashboard/alerts',
    loadComponent: () =>
      import('./features/dashboard/alerts/dashboard-alerts.component').then(
        (m) => m.DashboardAlertsComponent
      ),
    canActivate: [authGuard],
    title: 'Alert Preferences — Global Career Platform'
  },
  {
    path: 'dashboard/applications',
    loadComponent: () =>
      import('./features/dashboard/applications/dashboard-applications.component').then(
        (m) => m.DashboardApplicationsComponent
      ),
    canActivate: [authGuard],
    title: 'My Applications — Global Career Platform'
  },
  {
    path: 'dashboard/saved-items',
    loadComponent: () =>
      import('./features/dashboard/saved-items/dashboard-saved-items.component').then(
        (m) => m.DashboardSavedItemsComponent
      ),
    canActivate: [authGuard],
    title: 'Saved Items — Global Career Platform'
  },
  {
    path: 'dashboard/liked-jobs',
    loadComponent: () =>
      import('./features/dashboard/liked-jobs/dashboard-liked-jobs.component').then(
        (m) => m.DashboardLikedJobsComponent
      ),
    canActivate: [authGuard],
    title: 'Liked Jobs — Global Career Platform'
  },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
    canActivate: [authGuard, roleGuard(['OWNER', 'ADMIN'])],
    title: 'Admin Console — Global Career Platform'
  },
  {
    path: '**',
    redirectTo: ''
  }
];

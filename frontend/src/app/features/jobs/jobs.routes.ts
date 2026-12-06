import { Routes } from '@angular/router';

export const JOBS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./jobs-landing/jobs-landing.component').then((m) => m.JobsLandingComponent),
    title: 'Global Private Jobs — Global Career Platform'
  },
  {
    path: 'recommended',
    loadComponent: () =>
      import('./recommended-jobs/recommended-jobs.component').then(
        (m) => m.RecommendedJobsComponent
      ),
    title: 'Recommended Jobs — Global Career Platform'
  },
  {
    path: 'detail/:slug',
    loadComponent: () =>
      import('./jobs-detail/jobs-detail.component').then((m) => m.JobsDetailComponent),
    title: 'Job Detail — Global Career Platform'
  }
];

import { Routes } from '@angular/router';

export const FREELANCE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./freelance-landing/freelance-landing.component').then(
        (m) => m.FreelanceLandingComponent
      ),
    title: 'Freelancing Marketplace — Global Career Platform'
  },
  {
    path: 'freelancers',
    loadComponent: () =>
      import('./freelancer-directory/freelancer-directory.component').then(
        (m) => m.FreelancerDirectoryComponent
      ),
    title: 'Freelancer Directory — Global Career Platform'
  },
  {
    path: 'freelancers/:username',
    loadComponent: () =>
      import('./freelancer-public-profile/freelancer-public-profile.component').then(
        (m) => m.FreelancerPublicProfileComponent
      ),
    title: 'Freelancer Profile — Global Career Platform'
  }
];

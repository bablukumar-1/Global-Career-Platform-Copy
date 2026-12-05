import { Routes } from '@angular/router';

export const GOV_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./gov-landing/gov-landing.component').then((m) => m.GovLandingComponent),
    title: 'Government Jobs & Information — Global Career Platform'
  },
  {
    path: ':country',
    loadComponent: () =>
      import('./gov-landing/gov-landing.component').then((m) => m.GovLandingComponent),
    title: 'Country Government Portal — Global Career Platform'
  },
  {
    path: ':country/:section',
    loadComponent: () =>
      import('./gov-list/gov-list.component').then((m) => m.GovListComponent),
    title: 'Government Listings — Global Career Platform'
  },
  {
    path: ':country/:section/:slug',
    loadComponent: () =>
      import('./gov-detail/gov-detail.component').then((m) => m.GovDetailComponent),
    title: 'Government Listing Detail — Global Career Platform'
  }
];

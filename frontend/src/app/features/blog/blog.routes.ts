import { Routes } from '@angular/router';

export const BLOG_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./blog-home/blog-home.component').then((m) => m.BlogHomeComponent),
    title: 'Career Blog & Guides — Global Career Platform'
  },
  {
    path: 'category/:categorySlug',
    loadComponent: () =>
      import('./blog-home/blog-home.component').then((m) => m.BlogHomeComponent),
    title: 'Blog Category — Global Career Platform'
  },
  {
    path: ':slug',
    loadComponent: () =>
      import('./blog-detail/blog-detail.component').then((m) => m.BlogDetailComponent),
    title: 'Article — Career Blog'
  }
];

import { Routes } from '@angular/router';
import { HomeComponent } from './features/home/home.component';

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    title: 'Global Career Platform — Local Foundation'
  },
  {
    path: '**',
    redirectTo: ''
  }
];

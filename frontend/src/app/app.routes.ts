import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { ForgotPasswordComponent } from './features/auth/forgot-password/forgot-password.component';
import { LoginComponent } from './features/auth/login/login.component';
import { RegisterComponent } from './features/auth/register/register.component';
import { ResetPasswordComponent } from './features/auth/reset-password/reset-password.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { HomeComponent } from './features/home/home.component';

export const routes: Routes = [
  {
    path: '',
    component: HomeComponent,
    title: 'Global Career Platform — Foundation'
  },
  {
    path: 'auth/login',
    component: LoginComponent,
    canActivate: [guestGuard],
    title: 'Sign In — Global Career Platform'
  },
  {
    path: 'auth/register',
    component: RegisterComponent,
    canActivate: [guestGuard],
    title: 'Create Account — Global Career Platform'
  },
  {
    path: 'auth/forgot-password',
    component: ForgotPasswordComponent,
    canActivate: [guestGuard],
    title: 'Forgot Password — Global Career Platform'
  },
  {
    path: 'auth/reset-password',
    component: ResetPasswordComponent,
    title: 'Reset Password — Global Career Platform'
  },
  {
    path: 'dashboard',
    component: DashboardComponent,
    canActivate: [authGuard],
    title: 'Dashboard — Global Career Platform'
  },
  {
    path: '**',
    redirectTo: ''
  }
];

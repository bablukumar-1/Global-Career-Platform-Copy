import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { I18nService } from '../../core/services/i18n.service';
import { TranslatePipe } from '../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent {
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  readonly user = this.authService.currentUser;
  readonly passwordUpdated = signal(this.route.snapshot.queryParamMap.get('passwordUpdated') === '1');

  readonly dashboardPages = [
    {
      title: 'Profile & Job Preferences',
      description: 'Update skills, experience, and preferred countries for personalized job matching.',
      route: '/jobs/recommended',
      cta: 'Open Profile & Matches'
    },
    {
      title: 'My Applications',
      description: 'Track internal job submissions, employer review stages, and external apply history.',
      route: '/dashboard/applications',
      cta: 'View Applications'
    },
    {
      title: 'Saved Jobs & Posts',
      description: 'Access bookmarked Private Jobs, Government notifications, and Freelance projects.',
      route: '/dashboard/saved-items',
      cta: 'Open Saved Items'
    },
    {
      title: 'Liked Jobs',
      description: 'Review Private Jobs you have liked separately from your saved list.',
      route: '/dashboard/liked-jobs',
      cta: 'Open Liked Jobs'
    },
    {
      title: 'Resumes',
      description: 'Create up to 5 ATS-friendly resumes, customize templates, and export A4 PDFs.',
      route: '/tools/resume-builder',
      cta: 'Open Resume Builder'
    },
    {
      title: 'Job Alerts',
      description: 'Manage country, category, keyword, and digest notification preferences.',
      route: '/dashboard/alerts',
      cta: 'Manage Alerts'
    },
    {
      title: 'Account Settings',
      description: 'Update your password and review account security status.',
      route: '/auth/change-password',
      cta: 'Security Settings'
    }
  ];

  onLogout(): void {
    this.authService.logout().subscribe();
  }
}

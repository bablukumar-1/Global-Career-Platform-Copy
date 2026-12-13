import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteContextService } from '../../../core/services/site-context.service';

@Component({
  selector: 'app-employer-landing',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './employer-landing.component.html',
  styleUrl: './employer-landing.component.css'
})
export class EmployerLandingComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);
  private readonly seoService = inject(SeoService);

  readonly isEmployer = computed(
    () => this.authService.isAuthenticated() && this.authService.hasRole(['EMPLOYER'])
  );

  readonly openFaqIndex = signal<number | null>(0);

  readonly faqs = [
    {
      q: 'How much does it cost to post a job on Global Career Platform?',
      a: 'Posting private job vacancies, screening questions, and reviewing internal applications is completely free (₹0) with no paid sponsorships or hidden fees.'
    },
    {
      q: 'How do candidates apply — on the platform or on our company website?',
      a: 'You choose per job listing. Select INTERNAL to collect applications and screening answers directly in your Employer Dashboard, or EXTERNAL to direct candidates to your official careers URL.'
    },
    {
      q: 'Why do job postings require Owner/Admin verification before going live?',
      a: 'Every submitted job undergoes source and content verification to protect candidates from fraudulent listings and keep employer trust high.'
    },
    {
      q: 'Can we add screening questions to filter applicants?',
      a: 'Yes. For INTERNAL applications, you can attach up to 5 screening questions (Short Text, Yes/No, or Single Choice) with required or optional rules.'
    },
    {
      q: 'Who can view candidate contact details and screening answers?',
      a: 'Only the owning employer account can access internal applications, candidate profiles, and screening answers for their own jobs.'
    }
  ];

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'For Employers — Post Jobs & Hire Talent | Global Career Platform',
      description:
        'Post verified private job vacancies, screen candidates with custom questions, shortlist applicants, and manage hiring in one zero-cost workspace.',
      canonicalPath: '/employers'
    });
  }

  toggleFaq(index: number): void {
    this.openFaqIndex.update((curr) => (curr === index ? null : index));
  }
}

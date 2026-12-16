import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../../core/services/i18n.service';
import { SeoService } from '../../../core/services/seo.service';

@Component({
  selector: 'app-tools-hub',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './tools-hub.component.html',
  styleUrl: './tools-hub.component.css'
})
export class ToolsHubComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  readonly i18n = inject(I18nService);

  readonly tools = [
    {
      title: 'Structured Resume / CV Builder',
      description: 'Create up to 5 structured resumes, preview ATS-friendly layouts, export JSON backups, and print to PDF.',
      route: '/tools/resume-builder',
      badge: 'Free Account Save'
    },
    {
      title: 'ATS Keyword & Readiness Checker',
      description: 'Compare your resume text against any job description to inspect keyword match score and missing skills.',
      route: '/tools/ats-checker',
      badge: 'Instant Client-Side'
    },
    {
      title: 'Gov Exam Age & Eligibility Calculator',
      description: 'Calculate exact age as of cutoff date with category relaxation presets for public-sector exams.',
      route: '/tools/age-eligibility-calculator',
      badge: 'Multi-Country'
    },
    {
      title: 'Salary & Freelance Rate Calculator',
      description: 'Estimate gross-to-net take-home pay across countries and convert hourly, daily, and annual freelance rates.',
      route: '/tools/salary-calculator',
      badge: 'IN • US • GB • AE • RU'
    }
  ];

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Career Tools — Global Career Platform',
      description: 'Free Resume Builder, ATS Keyword Checker, Exam Age Calculator, and Salary & Freelance Rate Calculator.',
      canonicalPath: '/tools'
    });
  }
}

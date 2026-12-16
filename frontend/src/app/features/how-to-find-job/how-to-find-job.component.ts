import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { SeoService } from '../../core/services/seo.service';

@Component({
  selector: 'app-how-to-find-job',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './how-to-find-job.component.html',
  styleUrl: './how-to-find-job.component.css'
})
export class HowToFindJobComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  readonly i18n = inject(I18nService);

  readonly steps = [
    {
      number: '01',
      title: 'Choose the Right Portal for Your Goal',
      description:
        'Explore verified Government Jobs, Private-Sector Roles, or Freelancing Projects depending on your career path and preferred country.',
      linkLabel: 'Browse Global Search',
      linkRoute: '/search'
    },
    {
      number: '02',
      title: 'Filter by Role, Location, Salary & Work Mode',
      description:
        'Use the What/Where search bar and left filter sidebar to narrow results by skill, experience level, remote/hybrid work mode, and budget.',
      linkLabel: 'Explore Private Jobs',
      linkRoute: '/jobs'
    },
    {
      number: '03',
      title: 'Prepare an ATS-Ready Resume',
      description:
        'Build up to 5 structured resumes, check keyword alignment with our deterministic ATS Checker, and export clean A4 PDFs.',
      linkLabel: 'Open Career Tools',
      linkRoute: '/tools'
    },
    {
      number: '04',
      title: 'Verify Official Sources & Stay Safe',
      description:
        'Always verify Government notifications via the Official Source link and avoid any listing that requests upfront fees or personal financial credentials.',
      linkLabel: 'Check Government Portal',
      linkRoute: '/gov'
    },
    {
      number: '05',
      title: 'Enable Job Alerts & Track Applications',
      description:
        'Follow live alerts or customize your Alert Preferences in your dashboard so you never miss application deadlines or exam dates.',
      linkLabel: 'View Job Alerts',
      linkRoute: '/alerts'
    }
  ];

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'How to Find a Job — Global Career Platform',
      description:
        'Step-by-step guide to discovering verified government jobs, private-sector roles, and freelance projects safely.',
      canonicalPath: '/how-to-find-a-job'
    });
  }
}

import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SeoService } from '../../core/services/seo.service';

export type LegalDocType = 'privacy' | 'terms' | 'disclaimer';

@Component({
  selector: 'app-legal-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './legal-page.component.html',
  styleUrl: './legal-page.component.css'
})
export class LegalPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly seoService = inject(SeoService);

  readonly docType = signal<LegalDocType>('privacy');

  ngOnInit(): void {
    const type = (this.route.snapshot.data['legalType'] as LegalDocType) || 'privacy';
    this.docType.set(type);

    const metaMap: Record<LegalDocType, { title: string; description: string; path: string }> = {
      privacy: {
        title: 'Privacy Policy (Draft) — Global Career Platform',
        description: 'Draft privacy policy covering account data, DNT: 1 respect, and zero raw IP analytics.',
        path: '/privacy'
      },
      terms: {
        title: 'Terms & Conditions (Draft) — Global Career Platform',
        description: 'Draft terms of service for candidates, employers, freelancers, and clients.',
        path: '/terms'
      },
      disclaimer: {
        title: 'Official Source Disclaimer (Draft) — Global Career Platform',
        description: 'Draft disclaimer for government job notifications, scholarships, and admissions.',
        path: '/disclaimer'
      }
    };

    const meta = metaMap[type];
    this.seoService.updateMeta({
      title: meta.title,
      description: meta.description,
      canonicalPath: meta.path,
      noIndex: true
    });
  }
}

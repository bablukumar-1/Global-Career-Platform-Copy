import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GovPostRecord, GovSectionMeta, GovService, GOV_SECTIONS } from '../../../core/services/gov.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';

@Component({
  selector: 'app-gov-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent,
    VerificationBadgeComponent
  ],
  templateUrl: './gov-detail.component.html',
  styleUrl: './gov-detail.component.css'
})
export class GovDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly govService = inject(GovService);
  private readonly seoService = inject(SeoService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly post = signal<GovPostRecord | null>(null);
  readonly section = signal<GovSectionMeta>(GOV_SECTIONS[0]);

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const country = params.get('country') || 'IN';
      const sectionSeg = params.get('section') || 'jobs';
      const slug = params.get('slug') || '';

      const sec = this.govService.getSectionBySegment(sectionSeg) ?? GOV_SECTIONS[0];
      this.section.set(sec);
      this.loadDetail(country, sec, slug);
    });
  }

  loadDetail(country: string, sec: GovSectionMeta, slug: string): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.govService.getPublicPostDetail(country, sec.postType, slug).subscribe({
      next: (record) => {
        this.post.set(record);
        this.loading.set(false);
        this.seoService.updateMeta({
          title: `${record.title} — ${record.departmentName} | Global Career Platform`,
          description: `${sec.label}: ${record.title} by ${record.departmentName}. Official source verified.`,
          canonicalPath: `/gov/${record.countryCode.toLowerCase()}/${sec.segment}/${record.slug}`
        });
      },
      error: (err) => {
        this.errorMessage.set(
          err?.error?.error?.message || 'Listing not found or no longer active.'
        );
        this.loading.set(false);
      }
    });
  }

  retry(): void {
    const p = this.route.snapshot.paramMap;
    this.loadDetail(p.get('country') || 'IN', this.section(), p.get('slug') || '');
  }
}

import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { GovPostRecord, GovSectionMeta, GovService, GOV_SECTIONS } from '../../../core/services/gov.service';
import { I18nService } from '../../../core/services/i18n.service';
import { SavedItemsService } from '../../../core/services/saved-items.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';
import { TranslatePipe } from '../../../shared/pipes/translate.pipe';

@Component({
  selector: 'app-gov-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent,
    VerificationBadgeComponent,
    TranslatePipe
  ],
  templateUrl: './gov-detail.component.html',
  styleUrl: './gov-detail.component.css'
})
export class GovDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly govService = inject(GovService);
  private readonly seoService = inject(SeoService);
  private readonly savedItemsService = inject(SavedItemsService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly post = signal<GovPostRecord | null>(null);
  readonly section = signal<GovSectionMeta>(GOV_SECTIONS[0]);
  readonly saveBusy = signal(false);
  readonly saveGuestPrompt = signal(false);
  readonly saveMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.savedItemsService.ensureLoaded();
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

  isSaved(postId: string): boolean {
    return this.savedItemsService.isSaved('GOV_POST', postId);
  }

  onToggleSave(postId: string): void {
    if (this.saveBusy()) return;
    this.saveBusy.set(true);
    this.saveGuestPrompt.set(false);
    this.saveMessage.set(null);

    this.savedItemsService.toggleSave('GOV_POST', postId).subscribe({
      next: (res) => {
        this.saveBusy.set(false);
        if (res.requiresAuth) {
          this.saveGuestPrompt.set(true);
          return;
        }
        this.saveMessage.set(
          res.saved
            ? 'Government post saved. View it anytime in Dashboard → Saved Items.'
            : 'Government post removed from your saved items.'
        );
      },
      error: (err) => {
        this.saveBusy.set(false);
        this.saveMessage.set(err?.error?.error?.message || 'Unable to update saved state.');
      }
    });
  }

  retry(): void {
    const p = this.route.snapshot.paramMap;
    this.loadDetail(p.get('country') || 'IN', this.section(), p.get('slug') || '');
  }
}

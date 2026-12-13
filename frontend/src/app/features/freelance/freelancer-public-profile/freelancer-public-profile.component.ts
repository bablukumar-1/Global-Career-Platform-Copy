import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  FreelanceService,
  PublicFreelancerRecord,
  PublicReviewRecord
} from '../../../core/services/freelance.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { VerificationBadgeComponent } from '../../../shared/components/verification-badge/verification-badge.component';

@Component({
  selector: 'app-freelancer-public-profile',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent,
    VerificationBadgeComponent
  ],
  templateUrl: './freelancer-public-profile.component.html',
  styleUrl: './freelancer-public-profile.component.css'
})
export class FreelancerPublicProfileComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly freelanceService = inject(FreelanceService);
  private readonly seoService = inject(SeoService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly profile = signal<PublicFreelancerRecord | null>(null);
  readonly photoFailed = signal(false);
  readonly reviews = signal<PublicReviewRecord[]>([]);
  readonly ratingAverage = signal(0);
  readonly ratingCount = signal(0);

  private currentUsername = '';

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      this.currentUsername = params.get('username') || '';
      if (this.currentUsername) {
        this.loadProfile();
      }
    });
  }

  loadProfile(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.photoFailed.set(false);

    this.freelanceService.getPublicFreelancerByUsername(this.currentUsername).subscribe({
      next: (prof) => {
        this.profile.set(prof);
        this.ratingAverage.set(prof.ratingAverage || 0);
        this.ratingCount.set(prof.ratingCount || 0);
        this.loadReviews();
        this.seoService.updateMeta({
          title: `${prof.displayName} (@${prof.username}) — Freelancer Profile`,
          description: prof.headline || `${prof.displayName} freelancer profile on Global Career Platform.`,
          canonicalPath: `/freelance/freelancers/${prof.username}`
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Freelancer profile not found.');
        this.loading.set(false);
      }
    });
  }

  loadReviews(): void {
    this.freelanceService.listPublicFreelancerReviews(this.currentUsername, 1, 10).subscribe({
      next: (res) => {
        this.reviews.set(res.items);
        this.ratingAverage.set(res.ratingAverage);
        this.ratingCount.set(res.ratingCount);
      },
      error: () => {
        this.reviews.set([]);
      }
    });
  }

  getInitials(name: string): string {
    const words = (name || 'FL').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return 'FL';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }
}

import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  AdminReviewRecord,
  FreelanceProjectRecord,
  FreelancerModerationStatus,
  FreelancerProfileRecord,
  FreelanceService,
  ProjectModerationStatus,
  ReviewBlindStatus
} from '../../../core/services/freelance.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-freelance-management',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-freelance-management.component.html',
  styleUrl: './admin-freelance-management.component.css'
})
export class AdminFreelanceManagementComponent implements OnInit {
  private readonly freelanceService = inject(FreelanceService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly activeTab = signal<'profiles' | 'projects' | 'reviews'>('profiles');

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly profiles = signal<FreelancerProfileRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly statusFilter = signal<FreelancerModerationStatus | ''>('');
  readonly countryFilter = signal('');
  readonly searchQuery = signal('');

  readonly selectedProfile = signal<FreelancerProfileRecord | null>(null);
  readonly rejectTarget = signal<FreelancerProfileRecord | null>(null);
  readonly rejectReason = signal('');

  // Phase 4.2: Client Projects Moderation
  readonly projectsLoading = signal(false);
  readonly projects = signal<FreelanceProjectRecord[]>([]);
  readonly projectsMeta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly projectStatusFilter = signal<ProjectModerationStatus | ''>('PENDING_REVIEW');
  readonly projectCountryFilter = signal('');
  readonly projectSearchQuery = signal('');
  readonly selectedProject = signal<FreelanceProjectRecord | null>(null);
  readonly rejectProjectTarget = signal<FreelanceProjectRecord | null>(null);
  readonly rejectProjectReason = signal('');
  readonly deleteProjectTarget = signal<FreelanceProjectRecord | null>(null);
  readonly resolveDisputeTarget = signal<FreelanceProjectRecord | null>(null);
  readonly disputeOutcome = signal<'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'>('IN_PROGRESS');
  readonly disputeResolutionNote = signal('');

  // Phase 4.5: Reviews Moderation
  readonly reviewsLoading = signal(false);
  readonly reviews = signal<AdminReviewRecord[]>([]);
  readonly reviewsMeta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly reviewStatusFilter = signal<ReviewBlindStatus | ''>('');
  readonly reviewFlaggedOnly = signal(false);
  readonly reviewCountryFilter = signal('');
  readonly moderateReviewTarget = signal<{ review: AdminReviewRecord; action: 'HIDE' | 'RESTORE' } | null>(null);
  readonly moderateReviewReason = signal('');

  ngOnInit(): void {
    this.loadProfiles(1);
  }

  switchTab(tab: 'profiles' | 'projects' | 'reviews'): void {
    this.activeTab.set(tab);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    if (tab === 'projects' && this.projects().length === 0) {
      this.loadProjects(1);
    } else if (tab === 'reviews' && this.reviews().length === 0) {
      this.loadReviews(1);
    }
  }

  canModerate(): boolean {
    return this.authService.hasPermission('freelance:moderate');
  }

  canDelete(): boolean {
    return this.authService.hasPermission('freelance:delete');
  }

  loadProfiles(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listAdminProfiles({
        moderationStatus: this.statusFilter(),
        countryCode: this.countryFilter() || undefined,
        q: this.searchQuery().trim() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.profiles.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load freelancer profiles.');
          this.loading.set(false);
        }
      });
  }

  onModerate(
    profile: FreelancerProfileRecord,
    action: 'APPROVE' | 'HIDE' | 'RESTORE'
  ): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .moderateProfile(profile._id, { action, version: profile.__v })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.successMessage.set(`Profile @${profile.username} updated (${action}).`);
          this.selectedProfile.set(null);
          this.loadProfiles(this.meta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Moderation action failed.');
        }
      });
  }

  openRejectModal(profile: FreelancerProfileRecord): void {
    this.rejectTarget.set(profile);
    this.rejectReason.set('');
  }

  confirmReject(): void {
    const target = this.rejectTarget();
    const note = this.rejectReason().trim();
    if (!target || note.length < 5) {
      this.errorMessage.set('Rejection reason must be at least 5 characters.');
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .moderateProfile(target._id, { action: 'REJECT', note, version: target.__v })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.rejectTarget.set(null);
          this.selectedProfile.set(null);
          this.successMessage.set(`Profile @${target.username} rejected.`);
          this.loadProfiles(this.meta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to reject profile.');
        }
      });
  }

  onDelete(profile: FreelancerProfileRecord): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService.deleteProfile(profile._id).subscribe({
      next: () => {
        this.busy.set(false);
        this.selectedProfile.set(null);
        this.successMessage.set(`Profile @${profile.username} soft-deleted.`);
        this.loadProfiles(this.meta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to delete profile.');
      }
    });
  }

  loadProjects(page = 1): void {
    this.projectsLoading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listAdminProjects({
        moderationStatus: this.projectStatusFilter(),
        countryCode: this.projectCountryFilter() || undefined,
        q: this.projectSearchQuery().trim() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.projects.set(res.items);
          this.projectsMeta.set(res.meta);
          this.projectsLoading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load freelance projects.');
          this.projectsLoading.set(false);
        }
      });
  }

  onModerateProject(
    project: FreelanceProjectRecord,
    action: 'APPROVE' | 'HIDE' | 'RESTORE'
  ): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .moderateProject(project._id, { action, version: project.__v })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.selectedProject.set(null);
          this.successMessage.set(`Project "${project.title}" updated (${action}).`);
          this.loadProjects(this.projectsMeta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Project moderation failed.');
        }
      });
  }

  openRejectProjectModal(project: FreelanceProjectRecord): void {
    this.rejectProjectTarget.set(project);
    this.rejectProjectReason.set('');
  }

  confirmRejectProject(): void {
    const target = this.rejectProjectTarget();
    const note = this.rejectProjectReason().trim();
    if (!target || note.length < 5) {
      this.errorMessage.set('Rejection reason must be at least 5 characters.');
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .moderateProject(target._id, { action: 'REJECT', note, version: target.__v })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.rejectProjectTarget.set(null);
          this.selectedProject.set(null);
          this.successMessage.set(`Project "${target.title}" rejected.`);
          this.loadProjects(this.projectsMeta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to reject project.');
        }
      });
  }

  openDeleteProjectModal(project: FreelanceProjectRecord): void {
    this.deleteProjectTarget.set(project);
  }

  confirmDeleteProject(): void {
    const target = this.deleteProjectTarget();
    if (!target) return;

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService.deleteProject(target._id).subscribe({
      next: () => {
        this.busy.set(false);
        this.deleteProjectTarget.set(null);
        this.selectedProject.set(null);
        this.successMessage.set(`Project "${target.title}" soft-deleted.`);
        this.loadProjects(this.projectsMeta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to delete project.');
      }
    });
  }

  openResolveDisputeModal(project: FreelanceProjectRecord): void {
    this.resolveDisputeTarget.set(project);
    this.disputeOutcome.set('IN_PROGRESS');
    this.disputeResolutionNote.set('');
  }

  confirmResolveDispute(): void {
    const target = this.resolveDisputeTarget();
    const note = this.disputeResolutionNote().trim();
    if (!target || note.length < 10) {
      this.errorMessage.set('Dispute resolution note must be at least 10 characters.');
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .resolveDispute(target._id, {
        outcome: this.disputeOutcome(),
        resolutionNote: note,
        version: target.__v
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.resolveDisputeTarget.set(null);
          this.selectedProject.set(null);
          this.successMessage.set(`Dispute resolved for "${target.title}" (${this.disputeOutcome()}).`);
          this.loadProjects(this.projectsMeta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to resolve dispute.');
        }
      });
  }

  loadReviews(page = 1): void {
    this.reviewsLoading.set(true);
    this.errorMessage.set(null);
    this.freelanceService
      .listAdminReviews({
        blindStatus: this.reviewStatusFilter(),
        flaggedOnly: this.reviewFlaggedOnly(),
        countryCode: this.reviewCountryFilter().trim().toUpperCase() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.reviews.set(res.items);
          this.reviewsMeta.set(res.meta);
          this.reviewsLoading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Failed to load freelance reviews.');
          this.reviewsLoading.set(false);
        }
      });
  }

  openModerateReviewModal(review: AdminReviewRecord, action: 'HIDE' | 'RESTORE'): void {
    this.moderateReviewTarget.set({ review, action });
    this.moderateReviewReason.set('');
  }

  confirmModerateReview(): void {
    const target = this.moderateReviewTarget();
    const reason = this.moderateReviewReason().trim();
    if (!target || reason.length < 10) {
      this.errorMessage.set('Moderation reason must be at least 10 characters.');
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);
    this.freelanceService.moderateReview(target.review.id, target.action, reason).subscribe({
      next: () => {
        this.busy.set(false);
        this.moderateReviewTarget.set(null);
        this.successMessage.set(`Review ${target.action === 'HIDE' ? 'hidden' : 'restored'} successfully.`);
        this.loadReviews(this.reviewsMeta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to moderate review.');
      }
    });
  }

  onDeleteReview(review: AdminReviewRecord): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.freelanceService.deleteAdminReview(review.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set('Review soft-deleted and profile rating recalculated.');
        this.loadReviews(this.reviewsMeta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to delete review.');
      }
    });
  }
}

import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  FreelancerProfileRecord,
  FreelancerProposalRecord,
  FreelanceService,
  PublicProjectRecord
} from '../../../core/services/freelance.service';
import { SavedItemsService } from '../../../core/services/saved-items.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-project-public-detail',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './project-public-detail.component.html',
  styleUrl: './project-public-detail.component.css'
})
export class ProjectPublicDetailComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly freelanceService = inject(FreelanceService);
  private readonly seoService = inject(SeoService);
  readonly savedItemsService = inject(SavedItemsService);
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly project = signal<PublicProjectRecord | null>(null);
  readonly freelancerProfile = signal<FreelancerProfileRecord | null>(null);
  readonly freelancerLoaded = signal(false);

  readonly submittingProposal = signal(false);
  readonly proposalError = signal<string | null>(null);
  readonly submittedProposal = signal<FreelancerProposalRecord | null>(null);
  readonly selectedPortfolioIndices = signal<number[]>([]);

  readonly proposalForm = this.fb.nonNullable.group({
    proposedAmount: [100, [Validators.required, Validators.min(0.01)]],
    deliveryDays: [14, [Validators.required, Validators.min(1), Validators.max(365)]],
    coverLetter: ['', [Validators.required, Validators.minLength(50), Validators.maxLength(4000)]]
  });

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') || '';
    this.loadProject(slug);
    if (this.authService.isAuthenticated()) {
      this.savedItemsService.ensureLoaded();
    }
    if (this.authService.hasRole(['FREELANCER'])) {
      this.freelanceService.getOwnProfile().subscribe({
        next: (res) => {
          this.freelancerProfile.set(res.profile);
          this.freelancerLoaded.set(true);
        },
        error: () => {
          this.freelancerLoaded.set(true);
        }
      });
    }
  }

  loadProject(slug = this.route.snapshot.paramMap.get('slug') || ''): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService.getPublicProjectBySlug(slug).subscribe({
      next: (project) => {
        this.project.set(project);
        this.proposalForm.patchValue({ proposedAmount: project.budgetMin || 100 });
        this.seoService.updateMeta({
          title: `${project.title} — Freelance Project`,
          description: `${project.pricingType} project (${project.currency} ${project.budgetMin}–${project.budgetMax}) in ${project.countryCode}.`,
          canonicalPath: `/freelance/projects/${project.slug}`
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Project not found.');
        this.loading.set(false);
      }
    });
  }

  isApprovedFreelancer(): boolean {
    const profile = this.freelancerProfile();
    return Boolean(profile && profile.moderationStatus === 'APPROVED' && profile.isComplete);
  }

  isOutsideProjectBudget(): boolean {
    const proj = this.project();
    if (!proj) return false;
    const amount = Number(this.proposalForm.controls.proposedAmount.value);
    if (!Number.isFinite(amount) || amount <= 0) return false;
    return amount < proj.budgetMin || amount > proj.budgetMax;
  }

  togglePortfolioIndex(idx: number): void {
    const current = this.selectedPortfolioIndices();
    if (current.includes(idx)) {
      this.selectedPortfolioIndices.set(current.filter((i) => i !== idx));
    } else if (current.length < 5) {
      this.selectedPortfolioIndices.set([...current, idx]);
    }
  }

  submitProposal(): void {
    const proj = this.project();
    if (!proj || this.proposalForm.invalid) {
      this.proposalForm.markAllAsTouched();
      return;
    }

    this.submittingProposal.set(true);
    this.proposalError.set(null);
    const val = this.proposalForm.getRawValue();

    this.freelanceService
      .submitProposal(proj.id, {
        proposedAmount: Number(val.proposedAmount),
        deliveryDays: Number(val.deliveryDays),
        coverLetter: val.coverLetter.trim(),
        portfolioIndices: this.selectedPortfolioIndices()
      })
      .subscribe({
        next: (created) => {
          this.submittedProposal.set(created);
          this.project.set({ ...proj, proposalCount: proj.proposalCount + 1 });
          this.submittingProposal.set(false);
        },
        error: (err) => {
          this.proposalError.set(err?.error?.error?.message || 'Unable to submit proposal.');
          this.submittingProposal.set(false);
        }
      });
  }

  toggleSaveProject(projectId: string): void {
    this.savedItemsService.toggleSave('FREELANCE_PROJECT', projectId).subscribe();
  }
}

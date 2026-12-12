import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  FreelancerProposalRecord,
  FreelanceService,
  ProposalStatus
} from '../../../core/services/freelance.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-freelancer-proposals',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './freelancer-proposals.component.html',
  styleUrl: './freelancer-proposals.component.css'
})
export class FreelancerProposalsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly freelanceService = inject(FreelanceService);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly proposals = signal<FreelancerProposalRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly statusFilter = signal<ProposalStatus | ''>('');

  readonly withdrawTarget = signal<FreelancerProposalRecord | null>(null);
  readonly reviseTarget = signal<FreelancerProposalRecord | null>(null);

  readonly reviseForm = this.fb.nonNullable.group({
    proposedAmount: [100, [Validators.required, Validators.min(0.01)]],
    deliveryDays: [14, [Validators.required, Validators.min(1), Validators.max(365)]],
    coverLetter: ['', [Validators.required, Validators.minLength(50), Validators.maxLength(4000)]]
  });

  ngOnInit(): void {
    this.loadProposals(1);
  }

  loadProposals(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listFreelancerProposals({
        status: this.statusFilter(),
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.proposals.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load your proposals.');
          this.loading.set(false);
        }
      });
  }

  confirmWithdraw(): void {
    const target = this.withdrawTarget();
    if (!target) return;

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService.withdrawProposal(target.id, target.__v).subscribe({
      next: () => {
        this.busy.set(false);
        this.withdrawTarget.set(null);
        this.successMessage.set('Proposal withdrawn. You may submit one revised proposal before the project starts.');
        this.loadProposals(this.meta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to withdraw proposal.');
      }
    });
  }

  openReviseModal(proposal: FreelancerProposalRecord): void {
    this.reviseTarget.set(proposal);
    this.reviseForm.patchValue({
      proposedAmount: proposal.proposedAmount,
      deliveryDays: proposal.deliveryDays,
      coverLetter: proposal.coverLetter
    });
  }

  isReviseOutsideBudget(): boolean {
    const target = this.reviseTarget();
    if (!target?.project) return false;
    const val = Number(this.reviseForm.controls.proposedAmount.value);
    if (!Number.isFinite(val) || val <= 0) return false;
    return val < target.project.budgetMin || val > target.project.budgetMax;
  }

  confirmRevise(): void {
    const target = this.reviseTarget();
    if (!target || this.reviseForm.invalid) {
      this.reviseForm.markAllAsTouched();
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    const val = this.reviseForm.getRawValue();

    this.freelanceService
      .reviseProposal(target.id, {
        proposedAmount: Number(val.proposedAmount),
        deliveryDays: Number(val.deliveryDays),
        coverLetter: val.coverLetter.trim(),
        version: target.__v
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.reviseTarget.set(null);
          this.successMessage.set('Revised proposal submitted (1/1 revision used per OD-16).');
          this.loadProposals(this.meta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to revise proposal.');
        }
      });
  }
}

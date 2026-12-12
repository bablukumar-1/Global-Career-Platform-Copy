import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  ClientProposalRecord,
  FreelancerCurrency,
  FreelanceService,
  ProjectLifecycleStatus,
  ProjectPricingType,
  ProposalStatus
} from '../../../core/services/freelance.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-client-project-proposals',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './client-project-proposals.component.html',
  styleUrl: './client-project-proposals.component.css'
})
export class ClientProjectProposalsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly freelanceService = inject(FreelanceService);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly projectId = signal('');
  readonly projectSummary = signal<{
    _id: string;
    title: string;
    slug: string;
    pricingType: ProjectPricingType;
    budgetMin: number;
    budgetMax: number;
    currency: FreelancerCurrency;
    projectStatus: ProjectLifecycleStatus;
    acceptedProposalId?: string | null;
  } | null>(null);

  readonly proposals = signal<ClientProposalRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly statusFilter = signal<ProposalStatus | ''>('');
  readonly sort = signal<'newest' | 'amount_asc' | 'amount_desc' | 'delivery_asc'>('newest');

  readonly acceptTarget = signal<ClientProposalRecord | null>(null);
  readonly rejectTarget = signal<ClientProposalRecord | null>(null);
  readonly actionNote = signal('');

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    this.projectId.set(id);
    this.loadProposals(1);
  }

  loadProposals(page = 1): void {
    const id = this.projectId();
    if (!id) return;
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .listClientProjectProposals(id, {
        status: this.statusFilter(),
        sort: this.sort(),
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.projectSummary.set(res.project);
          this.proposals.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load project proposals.');
          this.loading.set(false);
        }
      });
  }

  shortlist(proposal: ClientProposalRecord): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService.shortlistProposal(proposal.id, { version: proposal.__v }).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set(`Shortlisted proposal from ${proposal.freelancer?.displayName || 'Freelancer'}.`);
        this.loadProposals(this.meta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to shortlist proposal.');
      }
    });
  }

  openRejectModal(proposal: ClientProposalRecord): void {
    this.rejectTarget.set(proposal);
    this.actionNote.set('');
  }

  confirmReject(): void {
    const target = this.rejectTarget();
    if (!target) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .rejectProposal(target.id, { note: this.actionNote().trim(), version: target.__v })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.rejectTarget.set(null);
          this.successMessage.set('Proposal rejected.');
          this.loadProposals(this.meta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to reject proposal.');
        }
      });
  }

  openAcceptModal(proposal: ClientProposalRecord): void {
    this.acceptTarget.set(proposal);
    this.actionNote.set('');
  }

  confirmAccept(): void {
    const target = this.acceptTarget();
    if (!target) return;
    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .acceptProposal(target.id, { note: this.actionNote().trim(), version: target.__v })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.acceptTarget.set(null);
          this.successMessage.set(
            'Proposal accepted! Project moved to IN_PROGRESS and matched freelancer contact info is now visible (OD-18).'
          );
          this.loadProposals(this.meta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to accept proposal.');
        }
      });
  }
}

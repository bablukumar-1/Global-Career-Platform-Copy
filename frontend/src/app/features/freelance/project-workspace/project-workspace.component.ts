import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  FreelanceService,
  ProjectWorkspaceRecord
} from '../../../core/services/freelance.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-project-workspace',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, RouterLink, LoadingStateComponent, ErrorStateComponent],
  templateUrl: './project-workspace.component.html',
  styleUrl: './project-workspace.component.css'
})
export class ProjectWorkspaceComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly freelanceService = inject(FreelanceService);
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly workspace = signal<ProjectWorkspaceRecord | null>(null);

  readonly progressSummary = signal('');
  readonly progressLinkTitle = signal('');
  readonly progressLinkUrl = signal('');

  readonly showCompletionModal = signal(false);
  readonly completionNote = signal('');
  readonly completionLinkTitle = signal('');
  readonly completionLinkUrl = signal('');

  readonly showRejectCompletionModal = signal(false);
  readonly rejectCompletionReason = signal('');

  readonly showExtendDeadlineModal = signal(false);
  readonly newDeadline = signal('');
  readonly extendReason = signal('');

  readonly showCancelModal = signal(false);
  readonly cancelReason = signal('');

  readonly showDisputeModal = signal(false);
  readonly disputeReason = signal('');

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('projectId') || '';
    this.loadWorkspace(id);
  }

  loadWorkspace(projectId = this.route.snapshot.paramMap.get('projectId') || ''): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.freelanceService.getWorkspace(projectId).subscribe({
      next: (ws) => {
        this.workspace.set(ws);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load project workspace.');
        this.loading.set(false);
      }
    });
  }

  isFrozenOrTerminal(): boolean {
    const ws = this.workspace();
    return !ws || ws.projectStatus !== 'IN_PROGRESS' || ws.lifecycleStage === 'DISPUTED';
  }

  canConfirmCancellation(): boolean {
    const ws = this.workspace();
    const myId = this.authService.currentUser()?.id;
    return Boolean(
      ws &&
        ws.projectStatus === 'IN_PROGRESS' &&
        ws.lifecycleStage === 'CANCELLATION_REQUESTED' &&
        ws.cancellationRequestedBy &&
        ws.cancellationRequestedBy !== myId
    );
  }

  submitProgress(): void {
    const ws = this.workspace();
    if (!ws || this.progressSummary().trim().length < 10) {
      this.errorMessage.set('Progress note must be at least 10 characters.');
      return;
    }

    const links =
      this.progressLinkTitle().trim() && this.progressLinkUrl().trim()
        ? [{ title: this.progressLinkTitle().trim(), url: this.progressLinkUrl().trim() }]
        : [];

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.freelanceService
      .postProgress(ws.id, { summary: this.progressSummary().trim(), links, version: ws.__v })
      .subscribe({
        next: (updated) => {
          this.workspace.set(updated);
          this.progressSummary.set('');
          this.progressLinkTitle.set('');
          this.progressLinkUrl.set('');
          this.successMessage.set('Progress update posted.');
          this.busy.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to post progress update.');
          this.busy.set(false);
        }
      });
  }

  submitCompletionRequest(): void {
    const ws = this.workspace();
    if (!ws || this.completionNote().trim().length < 20) {
      this.errorMessage.set('Completion summary must be at least 20 characters.');
      return;
    }

    const deliverables =
      this.completionLinkTitle().trim() && this.completionLinkUrl().trim()
        ? [{ title: this.completionLinkTitle().trim(), url: this.completionLinkUrl().trim() }]
        : [];

    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .requestCompletion(ws.id, { note: this.completionNote().trim(), deliverables, version: ws.__v })
      .subscribe({
        next: (updated) => {
          this.workspace.set(updated);
          this.showCompletionModal.set(false);
          this.completionNote.set('');
          this.successMessage.set('Completion requested. Waiting for Client confirmation (OD-30).');
          this.busy.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to request completion.');
          this.busy.set(false);
        }
      });
  }

  confirmCompletion(): void {
    const ws = this.workspace();
    if (!ws) return;
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService.confirmCompletion(ws.id, ws.__v).subscribe({
      next: (updated) => {
        this.workspace.set(updated);
        this.successMessage.set('Project marked COMPLETED!');
        this.busy.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to confirm completion.');
        this.busy.set(false);
      }
    });
  }

  submitRejectCompletion(): void {
    const ws = this.workspace();
    if (!ws || this.rejectCompletionReason().trim().length < 10) {
      this.errorMessage.set('Rejection reason must be at least 10 characters (OD-31).');
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .rejectCompletion(ws.id, { reason: this.rejectCompletionReason().trim(), version: ws.__v })
      .subscribe({
        next: (updated) => {
          this.workspace.set(updated);
          this.showRejectCompletionModal.set(false);
          this.rejectCompletionReason.set('');
          this.successMessage.set('Completion request returned to ACTIVE IN_PROGRESS.');
          this.busy.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to reject completion.');
          this.busy.set(false);
        }
      });
  }

  submitExtendDeadline(): void {
    const ws = this.workspace();
    if (!ws || !this.newDeadline()) return;
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .extendDeadline(ws.id, {
        deadlineAt: new Date(this.newDeadline()).toISOString(),
        reason: this.extendReason().trim(),
        version: ws.__v
      })
      .subscribe({
        next: (updated) => {
          this.workspace.set(updated);
          this.showExtendDeadlineModal.set(false);
          this.extendReason.set('');
          this.successMessage.set('Deadline extended.');
          this.busy.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to extend deadline.');
          this.busy.set(false);
        }
      });
  }

  submitCancellationRequest(): void {
    const ws = this.workspace();
    if (!ws || this.cancelReason().trim().length < 10) {
      this.errorMessage.set('Cancellation reason must be at least 10 characters.');
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .requestCancellation(ws.id, { reason: this.cancelReason().trim(), version: ws.__v })
      .subscribe({
        next: (updated) => {
          this.workspace.set(updated);
          this.showCancelModal.set(false);
          this.cancelReason.set('');
          this.successMessage.set('Mutual cancellation requested.');
          this.busy.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to request cancellation.');
          this.busy.set(false);
        }
      });
  }

  confirmCancellation(): void {
    const ws = this.workspace();
    if (!ws) return;
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService.confirmCancellation(ws.id, ws.__v).subscribe({
      next: (updated) => {
        this.workspace.set(updated);
        this.successMessage.set('Project cancelled by mutual agreement.');
        this.busy.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to confirm cancellation.');
        this.busy.set(false);
      }
    });
  }

  submitDispute(): void {
    const ws = this.workspace();
    if (!ws || this.disputeReason().trim().length < 10) {
      this.errorMessage.set('Dispute reason must be at least 10 characters.');
      return;
    }
    this.busy.set(true);
    this.errorMessage.set(null);

    this.freelanceService
      .openDispute(ws.id, { reason: this.disputeReason().trim(), version: ws.__v })
      .subscribe({
        next: (updated) => {
          this.workspace.set(updated);
          this.showDisputeModal.set(false);
          this.disputeReason.set('');
          this.successMessage.set('Dispute opened. Lifecycle actions are paused pending Owner/Admin resolution.');
          this.busy.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to open dispute.');
          this.busy.set(false);
        }
      });
  }
}

import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  SupportInquiryRecord,
  SupportInquiryStatus,
  SupportService
} from '../../../core/services/support.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-support',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-support.component.html',
  styleUrl: './admin-support.component.css'
})
export class AdminSupportComponent implements OnInit {
  private readonly supportService = inject(SupportService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<SupportInquiryRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });
  readonly statusFilter = signal<SupportInquiryStatus | ''>('');
  readonly editingId = signal<string | null>(null);
  readonly nextStatus = signal<SupportInquiryStatus>('IN_PROGRESS');
  readonly resolutionNote = signal('');
  readonly saving = signal(false);

  ngOnInit(): void {
    this.loadInquiries(1);
  }

  loadInquiries(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.supportService
      .listAdminInquiries({
        status: this.statusFilter() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load support inquiries.');
          this.loading.set(false);
        }
      });
  }

  startTriage(item: SupportInquiryRecord): void {
    this.editingId.set(item._id);
    this.nextStatus.set(
      item.status === 'OPEN' || item.status === 'NEW' ? 'IN_REVIEW' : item.status
    );
    this.resolutionNote.set(item.resolutionNote || '');
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }

  saveTriage(id: string): void {
    this.saving.set(true);
    const note = this.resolutionNote().trim();
    this.supportService
      .updateAdminInquiry(id, {
        status: this.nextStatus(),
        ...(note.length >= 5 ? { resolutionNote: note } : {})
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.editingId.set(null);
          this.successMessage.set('Support inquiry status updated.');
          this.loadInquiries(this.meta().page);
        },
        error: (err) => {
          this.saving.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update inquiry.');
        }
      });
  }
}

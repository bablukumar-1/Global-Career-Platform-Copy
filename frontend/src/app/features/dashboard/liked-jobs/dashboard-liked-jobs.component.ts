import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { LikedJobRecord, LikedJobsService } from '../../../core/services/liked-jobs.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-dashboard-liked-jobs',
  standalone: true,
  imports: [CommonModule, RouterLink, LoadingStateComponent, EmptyStateComponent, ErrorStateComponent, PaginationComponent],
  templateUrl: './dashboard-liked-jobs.component.html',
  styleUrl: './dashboard-liked-jobs.component.css'
})
export class DashboardLikedJobsComponent implements OnInit {
  private readonly likedJobsService = inject(LikedJobsService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly items = signal<LikedJobRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  ngOnInit(): void {
    this.loadLiked(1);
  }

  loadLiked(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.likedJobsService.listMine(page, 20).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.meta.set(res.meta);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load liked jobs.');
        this.loading.set(false);
      }
    });
  }

  unlike(jobId: string): void {
    this.likedJobsService.toggleLike(jobId).subscribe({
      next: () => this.loadLiked(this.meta().page),
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to remove liked job.');
      }
    });
  }
}

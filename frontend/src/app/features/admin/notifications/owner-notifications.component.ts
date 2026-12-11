import { CommonModule, DatePipe, JsonPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  AdminOwnerService,
  OwnerNotificationRecord,
  PaginationMeta
} from '../../../core/services/admin-owner.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-owner-notifications',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    JsonPipe,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './owner-notifications.component.html',
  styleUrl: './owner-notifications.component.css'
})
export class OwnerNotificationsComponent implements OnInit {
  private readonly adminOwnerService = inject(AdminOwnerService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly items = signal<OwnerNotificationRecord[]>([]);
  readonly counts = signal<{ total: number; unread: number }>({ total: 0, unread: 0 });
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly view = signal<'all' | 'unread'>('all');
  readonly actorRole = signal<'ADMIN' | 'EMPLOYER' | ''>('');
  readonly portalCode = signal<string>('');
  readonly countryCode = signal<string>('');
  readonly actionFilter = signal<string>('');
  readonly q = signal<string>('');
  readonly fromDate = signal<string>('');
  readonly toDate = signal<string>('');

  readonly selectedNotification = signal<OwnerNotificationRecord | null>(null);
  readonly markingAll = signal(false);

  ngOnInit(): void {
    this.loadNotifications(1);
  }

  setView(nextView: 'all' | 'unread'): void {
    this.view.set(nextView);
    this.loadNotifications(1);
  }

  loadNotifications(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.adminOwnerService
      .listOwnerNotifications({
        view: this.view(),
        actorRole: this.actorRole(),
        portalCode: this.portalCode(),
        countryCode: this.countryCode(),
        action: this.actionFilter().trim() || undefined,
        q: this.q(),
        from: this.fromDate() || undefined,
        to: this.toDate() || undefined,
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.counts.set(res.counts);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(
            err?.error?.error?.message || 'Unable to load Owner notifications.'
          );
          this.loading.set(false);
        }
      });
  }

  openDetail(record: OwnerNotificationRecord): void {
    this.selectedNotification.set(record);
    this.adminOwnerService.getOwnerNotificationDetail(record._id).subscribe({
      next: (detail) => this.selectedNotification.set(detail),
      error: () => {
        // Keep summary record open if detail refresh fails.
      }
    });
  }

  closeDetail(): void {
    this.selectedNotification.set(null);
  }

  markAsRead(record: OwnerNotificationRecord): void {
    if (record.isRead) return;
    this.notice.set(null);
    this.adminOwnerService.markOwnerNotificationRead(record._id).subscribe({
      next: (res) => {
        if (this.selectedNotification()?._id === record._id) {
          this.selectedNotification.set(res.notification);
        }
        this.notice.set('Notification marked as read.');
        this.loadNotifications(this.meta().page);
      },
      error: (err) => {
        this.errorMessage.set(
          err?.error?.error?.message || 'Unable to mark notification as read.'
        );
      }
    });
  }

  markAllAsRead(): void {
    if (this.counts().unread === 0 || this.markingAll()) return;
    this.markingAll.set(true);
    this.notice.set(null);
    this.adminOwnerService.markAllOwnerNotificationsRead().subscribe({
      next: () => {
        this.markingAll.set(false);
        this.notice.set('All notifications marked as read.');
        this.loadNotifications(1);
      },
      error: (err) => {
        this.markingAll.set(false);
        this.errorMessage.set(
          err?.error?.error?.message || 'Unable to mark all notifications as read.'
        );
      }
    });
  }

  resetFilters(): void {
    this.actorRole.set('');
    this.portalCode.set('');
    this.countryCode.set('');
    this.actionFilter.set('');
    this.q.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.loadNotifications(1);
  }
}

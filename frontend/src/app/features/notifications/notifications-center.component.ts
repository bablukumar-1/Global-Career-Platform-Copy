import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PaginationMeta } from '../../core/services/admin-owner.service';
import { I18nService } from '../../core/services/i18n.service';
import {
  NotificationsService,
  UserNotificationRecord
} from '../../core/services/notifications.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-notifications-center',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './notifications-center.component.html',
  styleUrl: './notifications-center.component.css'
})
export class NotificationsCenterComponent implements OnInit {
  readonly notificationsService = inject(NotificationsService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly view = signal<'all' | 'unread'>('all');
  readonly items = signal<UserNotificationRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  ngOnInit(): void {
    this.loadNotifications(1);
  }

  switchView(view: 'all' | 'unread'): void {
    this.view.set(view);
    this.loadNotifications(1);
  }

  loadNotifications(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.notificationsService
      .listNotifications({ view: this.view(), page, limit: 20 })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load notifications.');
          this.loading.set(false);
        }
      });
  }

  markRead(item: UserNotificationRecord): void {
    if (item.isRead) return;
    this.busy.set(true);
    this.notificationsService.markRead(item._id).subscribe({
      next: (updated) => {
        this.items.update((list) =>
          this.view() === 'unread'
            ? list.filter((n) => n._id !== updated._id)
            : list.map((n) => (n._id === updated._id ? updated : n))
        );
        this.busy.set(false);
      },
      error: () => {
        this.busy.set(false);
      }
    });
  }

  markAllRead(): void {
    this.busy.set(true);
    this.notificationsService.markAllRead().subscribe({
      next: () => {
        this.busy.set(false);
        this.loadNotifications(this.meta().page);
      },
      error: () => {
        this.busy.set(false);
      }
    });
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export interface UserNotificationRecord {
  _id: string;
  userId: string;
  roleScope: string;
  type: string;
  title: string;
  message: string;
  actionRoute?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/notifications`;

  readonly unreadCount = signal(0);

  refreshUnreadCount(): void {
    this.http
      .get<{ success: boolean; data: { unreadCount: number } }>(`${this.baseUrl}/unread-count`)
      .subscribe({
        next: (res) => this.unreadCount.set(res.data.unreadCount ?? 0),
        error: () => {}
      });
  }

  listNotifications(filters: {
    view?: 'all' | 'unread';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: UserNotificationRecord[]; unreadCount: number; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('view', filters.view ?? 'all')
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);

    return this.http
      .get<{
        success: boolean;
        data: { items: UserNotificationRecord[]; unreadCount: number };
        meta: PaginationMeta;
      }>(this.baseUrl, { params })
      .pipe(
        tap((res) => this.unreadCount.set(res.data.unreadCount ?? 0)),
        map((res) => ({
          items: res.data.items,
          unreadCount: res.data.unreadCount,
          meta: res.meta
        }))
      );
  }

  markRead(id: string): Observable<UserNotificationRecord> {
    return this.http
      .patch<{ success: boolean; data: { notification: UserNotificationRecord } }>(
        `${this.baseUrl}/${id}/read`,
        {}
      )
      .pipe(
        tap(() => this.unreadCount.update((c) => Math.max(0, c - 1))),
        map((res) => res.data.notification)
      );
  }

  markAllRead(): Observable<{ modifiedCount: number }> {
    return this.http
      .patch<{ success: boolean; data: { modifiedCount: number } }>(`${this.baseUrl}/read-all`, {})
      .pipe(
        tap(() => this.unreadCount.set(0)),
        map((res) => res.data)
      );
  }
}

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SafeUser } from '../models/auth.models';

export interface AuditLogEntry {
  _id: string;
  actorId: string | null;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  status: 'SUCCESS' | 'FAILURE';
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PlatformSetting {
  _id: string;
  key: string;
  value: unknown;
  description: string;
  isPublic: boolean;
  __v: number;
  updatedAt: string;
}

export interface ManagedUserDetail {
  user: SafeUser & { lastLoginAt?: string | null; createdAt?: string; updatedAt?: string };
  linkedProfile: Record<string, unknown> | null;
  activeSessionCount: number;
  auditLogs: AuditLogEntry[];
}

export interface AdminPermissionsDetail {
  admin: SafeUser;
  availablePermissions: string[];
  availablePortals: string[];
  auditLogs: AuditLogEntry[];
}

export interface OwnerOverviewData {
  generatedAt: string;
  windowDays: '7' | '30' | '90' | 'all';
  users: {
    total: number;
    active: number;
    suspended: number;
    byRole: Record<string, number>;
    byCountry: Array<{ countryCode: string; count: number }>;
  };
  govPosts: {
    total: number;
    activePublished: number;
    expired: number;
    pendingVerification: number;
    byPostType: Record<string, number>;
    byStatus: Record<string, number>;
  };
  privateJobs: {
    total: number;
    activePublished: number;
    expired: number;
    pendingVerification: number;
    byStatus: Record<string, number>;
  };
  applications: {
    submittedInternal: number;
    externalApplyClicks: number;
    externalLinksOpened: number;
  };
  portalMetrics: Array<{
    portal: string;
    label: string;
    totalListings: number;
    activePublished: number;
    pendingVerification: number;
  }>;
  freelance?: {
    profiles: Record<string, number>;
    projects: {
      total: number;
      disputed: number;
      byModeration: Record<string, number>;
      byStatus: Record<string, number>;
    };
    proposals: Record<string, number>;
    reviews: Record<string, number>;
  };
  toolsAndBlog?: {
    totalResumes: number;
    blogPosts: Record<string, number>;
  };
  recentRegistrations: Array<{
    id: string;
    fullName: string;
    email: string;
    roleCode: string;
    status: string;
    countryCode: string | null;
    isEmailVerified: boolean;
    createdAt: string;
  }>;
  recentAuditActivities: Array<{
    id: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId: string | null;
    status: string;
    createdAt: string;
  }>;
}

export interface OwnerPortalConfig {
  code: 'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'BLOG';
  name: string;
  description: string;
  enabled: boolean;
  maintenanceMessage: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AdminOwnerService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  getOwnerOverview(days: '7' | '30' | '90' | 'all' = 'all'): Observable<OwnerOverviewData> {
    const params = new HttpParams().set('days', days);
    return this.http
      .get<{ success: boolean; data: OwnerOverviewData }>(`${this.apiBaseUrl}/owner/overview`, {
        params
      })
      .pipe(map((res) => res.data));
  }

  getOwnerPortals(): Observable<{ items: OwnerPortalConfig[]; version: number | null }> {
    return this.http
      .get<{ success: boolean; data: { items: OwnerPortalConfig[]; version: number | null } }>(
        `${this.apiBaseUrl}/owner/portals`
      )
      .pipe(map((res) => ({ items: res.data.items, version: res.data.version })));
  }

  updateOwnerPortalStatus(
    code: string,
    payload: { enabled: boolean; maintenanceMessage?: string; reason?: string; version?: number | null }
  ): Observable<{ portal: OwnerPortalConfig; portals: Record<string, OwnerPortalConfig>; version: number }> {
    const body: Record<string, unknown> = { enabled: payload.enabled };
    if (payload.maintenanceMessage) body['maintenanceMessage'] = payload.maintenanceMessage;
    if (payload.reason) body['reason'] = payload.reason;
    if (typeof payload.version === 'number') body['version'] = payload.version;

    return this.http
      .patch<{
        success: boolean;
        data: { portal: OwnerPortalConfig; portals: Record<string, OwnerPortalConfig>; version: number };
      }>(`${this.apiBaseUrl}/owner/portals/${code}/status`, body)
      .pipe(map((res) => res.data));
  }

  listAdmins(): Observable<SafeUser[]> {
    return this.http
      .get<{ success: boolean; data: { admins: SafeUser[] } }>(`${this.apiBaseUrl}/owner/admins`)
      .pipe(map((res) => res.data.admins));
  }

  createAdmin(payload: {
    email: string;
    fullName: string;
    password?: string;
    permissions: string[];
    scope: { portals: string[]; countries: string[] };
  }): Observable<SafeUser> {
    return this.http
      .post<{ success: boolean; data: { admin: SafeUser } }>(
        `${this.apiBaseUrl}/owner/admins`,
        payload
      )
      .pipe(map((res) => res.data.admin));
  }

  updateAdminPermissions(
    adminId: string,
    payload: {
      permissions?: string[];
      scope?: { portals?: string[]; countries?: string[] };
      status?: 'ACTIVE' | 'SUSPENDED';
      revokeAll?: boolean;
      reason?: string;
      version?: number;
    }
  ): Observable<SafeUser> {
    return this.http
      .patch<{ success: boolean; data: { admin: SafeUser } }>(
        `${this.apiBaseUrl}/owner/admins/${adminId}/permissions`,
        payload
      )
      .pipe(map((res) => res.data.admin));
  }

  getAdminPermissionsDetail(adminId: string): Observable<AdminPermissionsDetail> {
    return this.http
      .get<{ success: boolean; data: AdminPermissionsDetail }>(
        `${this.apiBaseUrl}/owner/admins/${adminId}/permissions`
      )
      .pipe(map((res) => res.data));
  }

  grantAdminPermissions(
    adminId: string,
    payload: {
      permissions: string[];
      scope?: { portals?: string[]; countries?: string[] };
      reason?: string;
    }
  ): Observable<SafeUser> {
    return this.http
      .post<{ success: boolean; data: { admin: SafeUser } }>(
        `${this.apiBaseUrl}/owner/admins/${adminId}/permissions/grant`,
        payload
      )
      .pipe(map((res) => res.data.admin));
  }

  removeAdminPermission(
    adminId: string,
    permission: string,
    reason?: string
  ): Observable<SafeUser> {
    return this.http
      .delete<{ success: boolean; data: { admin: SafeUser } }>(
        `${this.apiBaseUrl}/owner/admins/${adminId}/permissions/${encodeURIComponent(permission)}`,
        { body: reason ? { reason } : {} }
      )
      .pipe(map((res) => res.data.admin));
  }

  listAuditLogs(page = 1, limit = 15, action?: string): Observable<{
    items: AuditLogEntry[];
    meta: PaginationMeta;
  }> {
    let params = new HttpParams().set('page', page).set('limit', limit);
    if (action) {
      params = params.set('action', action);
    }
    return this.http
      .get<{ success: boolean; data: { items: AuditLogEntry[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/owner/audit-logs`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  listSettings(): Observable<PlatformSetting[]> {
    return this.http
      .get<{ success: boolean; data: { settings: PlatformSetting[] } }>(
        `${this.apiBaseUrl}/owner/settings`
      )
      .pipe(map((res) => res.data.settings));
  }

  updateSetting(
    key: string,
    payload: { value: unknown; description?: string; isPublic?: boolean; version?: number }
  ): Observable<PlatformSetting> {
    return this.http
      .patch<{ success: boolean; data: { setting: PlatformSetting } }>(
        `${this.apiBaseUrl}/owner/settings/${key}`,
        payload
      )
      .pipe(map((res) => res.data.setting));
  }

  listUsers(options: {
    q?: string;
    roleCode?: string;
    status?: string;
    countryCode?: string;
    registeredFrom?: string;
    registeredTo?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: SafeUser[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.q) params = params.set('q', options.q);
    if (options.roleCode) params = params.set('roleCode', options.roleCode);
    if (options.status) params = params.set('status', options.status);
    if (options.countryCode) params = params.set('countryCode', options.countryCode);
    if (options.registeredFrom) params = params.set('registeredFrom', options.registeredFrom);
    if (options.registeredTo) params = params.set('registeredTo', options.registeredTo);

    return this.http
      .get<{ success: boolean; data: { items: SafeUser[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/admin/users`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getUserDetail(id: string): Observable<ManagedUserDetail> {
    return this.http
      .get<{ success: boolean; data: ManagedUserDetail }>(`${this.apiBaseUrl}/admin/users/${id}`)
      .pipe(map((res) => res.data));
  }

  updateUserStatus(
    id: string,
    payload: { status: 'ACTIVE' | 'SUSPENDED'; reason?: string; version?: number }
  ): Observable<{ user: SafeUser; revokedSessionsCount: number }> {
    return this.http
      .patch<{ success: boolean; data: { user: SafeUser; revokedSessionsCount: number } }>(
        `${this.apiBaseUrl}/admin/users/${id}/status`,
        payload
      )
      .pipe(map((res) => res.data));
  }

  revokeUserSessions(id: string): Observable<{ revokedCount: number }> {
    return this.http
      .post<{ success: boolean; data: { revokedCount: number } }>(
        `${this.apiBaseUrl}/owner/users/${id}/revoke-sessions`,
        {}
      )
      .pipe(map((res) => res.data));
  }

  readonly ownerNotificationUnreadCount = signal<number>(0);

  refreshOwnerNotificationUnreadCount(): Observable<number> {
    return this.http
      .get<{ success: boolean; data: { unreadCount: number } }>(
        `${this.apiBaseUrl}/owner/notifications/unread-count`
      )
      .pipe(
        map((res) => res.data.unreadCount ?? 0),
        tap((count) => this.ownerNotificationUnreadCount.set(count))
      );
  }

  listOwnerNotifications(
    options: {
      view?: 'all' | 'unread';
      actorRole?: 'ADMIN' | 'EMPLOYER' | '';
      portalCode?: string;
      countryCode?: string;
      action?: string;
      q?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Observable<{
    items: OwnerNotificationRecord[];
    counts: { total: number; unread: number };
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('view', options.view ?? 'all')
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.actorRole) params = params.set('actorRole', options.actorRole);
    if (options.portalCode) params = params.set('portalCode', options.portalCode);
    if (options.countryCode) params = params.set('countryCode', options.countryCode);
    if (options.action) params = params.set('action', options.action);
    if (options.q?.trim()) params = params.set('q', options.q.trim());
    if (options.from) params = params.set('from', options.from);
    if (options.to) params = params.set('to', options.to);

    return this.http
      .get<{
        success: boolean;
        data: { items: OwnerNotificationRecord[]; counts: { total: number; unread: number } };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/owner/notifications`, { params })
      .pipe(
        tap((res) => this.ownerNotificationUnreadCount.set(res.data.counts.unread ?? 0)),
        map((res) => ({
          items: res.data.items,
          counts: res.data.counts,
          meta: res.meta
        }))
      );
  }

  getOwnerNotificationDetail(id: string): Observable<OwnerNotificationRecord> {
    return this.http
      .get<{ success: boolean; data: { notification: OwnerNotificationRecord } }>(
        `${this.apiBaseUrl}/owner/notifications/${id}`
      )
      .pipe(map((res) => res.data.notification));
  }

  markOwnerNotificationRead(
    id: string
  ): Observable<{ notification: OwnerNotificationRecord; unreadCount: number }> {
    return this.http
      .patch<{
        success: boolean;
        data: { notification: OwnerNotificationRecord; unreadCount: number };
      }>(`${this.apiBaseUrl}/owner/notifications/${id}/read`, {})
      .pipe(
        map((res) => res.data),
        tap((data) => this.ownerNotificationUnreadCount.set(data.unreadCount ?? 0))
      );
  }

  markAllOwnerNotificationsRead(): Observable<{ modifiedCount: number; unreadCount: number }> {
    return this.http
      .patch<{ success: boolean; data: { modifiedCount: number; unreadCount: number } }>(
        `${this.apiBaseUrl}/owner/notifications/read-all`,
        {}
      )
      .pipe(
        map((res) => res.data),
        tap((data) => this.ownerNotificationUnreadCount.set(data.unreadCount ?? 0))
      );
  }
}

export interface OwnerNotificationRecord {
  _id: string;
  auditLogId: string;
  actorId: string | null;
  actorName: string;
  actorRole: 'ADMIN' | 'EMPLOYER';
  action: string;
  portalCode: string;
  countryCode: string | null;
  resourceType: string;
  resourceId: string | null;
  resourceTitle: string | null;
  targetRoute: string | null;
  reason: string | null;
  beforeSnapshot: Record<string, unknown> | null;
  afterSnapshot: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  occurredAt: string;
}

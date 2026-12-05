import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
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

@Injectable({
  providedIn: 'root'
})
export class AdminOwnerService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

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
    }
  ): Observable<SafeUser> {
    return this.http
      .patch<{ success: boolean; data: { admin: SafeUser } }>(
        `${this.apiBaseUrl}/owner/admins/${adminId}/permissions`,
        payload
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
}

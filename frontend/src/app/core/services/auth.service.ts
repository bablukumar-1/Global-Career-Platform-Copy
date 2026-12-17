import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AuthResponse,
  MessageResponse,
  PublicRegisterRole,
  SafeUser,
  UserRole
} from '../models/auth.models';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  /** Access token stored strictly in memory (never localStorage). */
  private accessTokenMemory: string | null = null;

  /** Single-flight shared refresh observable to prevent concurrent 401 refresh races. */
  private refreshInFlight$: Observable<string | null> | null = null;

  readonly currentUser = signal<SafeUser | null>(null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);
  readonly userRole = computed<UserRole | null>(() => this.currentUser()?.roleCode ?? null);

  getAccessToken(): string | null {
    return this.accessTokenMemory;
  }

  hasRole(roles: UserRole[]): boolean {
    const role = this.userRole();
    return role !== null && roles.includes(role);
  }

  isOwner(): boolean {
    return this.userRole() === 'OWNER';
  }

  hasPermission(permission: string): boolean {
    const user = this.currentUser();
    if (!user) {
      return false;
    }
    if (user.roleCode === 'OWNER') {
      return true;
    }
    if (user.roleCode !== 'ADMIN') {
      return false;
    }
    return user.delegatedPermissions.includes(permission);
  }

  register(payload: {
    email: string;
    password: string;
    fullName: string;
    role: PublicRegisterRole;
    phone?: string;
    countryCode?: string | null;
  }): Observable<{ user: SafeUser; message: string }> {
    return this.http
      .post<{ success: boolean; data: { user: SafeUser; message?: string } }>(
        `${this.apiBaseUrl}/auth/register`,
        payload
      )
      .pipe(
        map((res) => ({
          user: res.data.user,
          message: res.data.message || 'Registration successful. Please sign in.'
        }))
      );
  }

  login(payload: { email: string; password: string }): Observable<SafeUser> {
    return this.http
      .post<AuthResponse>(`${this.apiBaseUrl}/auth/login`, payload, { withCredentials: true })
      .pipe(
        tap((res) => this.setSession(res.data.accessToken, res.data.user)),
        map((res) => res.data.user)
      );
  }

  /**
   * Single-flight refresh token request. Concurrent callers share one HTTP request
   * and receive the same refreshed access token (or null on failure).
   */
  refreshToken(): Observable<string | null> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    this.refreshInFlight$ = this.http
      .post<AuthResponse>(`${this.apiBaseUrl}/auth/refresh`, {}, { withCredentials: true })
      .pipe(
        tap((res) => this.setSession(res.data.accessToken, res.data.user)),
        map((res) => res.data.accessToken),
        catchError(() => {
          this.clearSession();
          return of(null);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay({ bufferSize: 1, refCount: true })
      );

    return this.refreshInFlight$;
  }

  logout(): Observable<void> {
    return this.http
      .post<MessageResponse>(`${this.apiBaseUrl}/auth/logout`, {}, { withCredentials: true })
      .pipe(
        tap(() => {
          this.clearSession();
          void this.router.navigate(['/auth/login']);
        }),
        map(() => undefined),
        catchError(() => {
          this.clearSession();
          void this.router.navigate(['/auth/login']);
          return of(undefined);
        })
      );
  }

  forgotPassword(email: string): Observable<string> {
    return this.http
      .post<MessageResponse>(`${this.apiBaseUrl}/auth/forgot-password`, { email })
      .pipe(map((res) => res.data.message));
  }

  resetPassword(payload: { token: string; newPassword: string }): Observable<string> {
    return this.http
      .post<MessageResponse>(`${this.apiBaseUrl}/auth/reset-password`, payload)
      .pipe(map((res) => res.data.message));
  }

  changePassword(payload: { currentPassword: string; newPassword: string }): Observable<string> {
    return this.http
      .post<MessageResponse>(`${this.apiBaseUrl}/auth/change-password`, payload)
      .pipe(map((res) => res.data.message));
  }

  fetchMe(): Observable<SafeUser> {
    return this.http
      .get<{ success: boolean; data: { user: SafeUser } }>(`${this.apiBaseUrl}/me`)
      .pipe(
        tap((res) => this.currentUser.set(res.data.user)),
        map((res) => res.data.user)
      );
  }

  setSession(accessToken: string, user: SafeUser): void {
    this.accessTokenMemory = accessToken;
    this.currentUser.set(user);
  }

  clearSession(): void {
    this.accessTokenMemory = null;
    this.currentUser.set(null);
  }
}

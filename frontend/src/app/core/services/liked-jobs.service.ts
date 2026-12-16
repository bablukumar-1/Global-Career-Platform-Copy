import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';
import { AuthService } from './auth.service';
import { PrivateJobRecord } from './jobs.service';

export interface LikedJobRecord {
  _id: string;
  likedAt: string;
  job: PrivateJobRecord;
}

@Injectable({
  providedIn: 'root'
})
export class LikedJobsService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiBaseUrl = `${environment.apiBaseUrl}/jobs`;

  readonly likedIds = signal<Set<string>>(new Set());
  private loadedForUserId: string | null = null;

  ensureLoaded(): void {
    const currentUserRef = this.authService.currentUser as unknown;
    const user =
      typeof currentUserRef === 'function'
        ? (currentUserRef as () => { id?: string } | null)()
        : (currentUserRef as { id?: string } | null);
    if (!user || !user.id) {
      this.likedIds.set(new Set());
      this.loadedForUserId = null;
      return;
    }
    if (this.loadedForUserId === user.id) return;
    this.loadedForUserId = user.id;

    this.listMine(1, 50)
      .pipe(catchError(() => of({ items: [], likedJobIds: [], meta: { page: 1, limit: 50, total: 0, totalPages: 1 } })))
      .subscribe((res) => {
        this.likedIds.set(new Set(res.likedJobIds));
      });
  }

  isLiked(jobId: string): boolean {
    return this.likedIds().has(jobId);
  }

  toggleLike(jobId: string): Observable<{ liked: boolean; requiresAuth?: boolean }> {
    if (!this.authService.isAuthenticated()) {
      return of({ liked: false, requiresAuth: true });
    }

    const currentlyLiked = this.isLiked(jobId);
    const req$ = currentlyLiked
      ? this.http.delete<{ success: boolean; data: { liked: boolean } }>(`${this.apiBaseUrl}/${jobId}/like`)
      : this.http.post<{ success: boolean; data: { liked: boolean } }>(`${this.apiBaseUrl}/${jobId}/like`, {});

    return req$.pipe(
      map((res) => ({ liked: res.data.liked })),
      tap((res) => {
        const next = new Set(this.likedIds());
        if (res.liked) next.add(jobId);
        else next.delete(jobId);
        this.likedIds.set(next);
      })
    );
  }

  listMine(
    page = 1,
    limit = 20
  ): Observable<{ items: LikedJobRecord[]; likedJobIds: string[]; meta: PaginationMeta }> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<{
        success: boolean;
        data: { items: LikedJobRecord[]; likedJobIds: string[] };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/liked/mine`, { params })
      .pipe(
        map((res) => ({
          items: res.data.items,
          likedJobIds: res.data.likedJobIds || [],
          meta: res.meta
        }))
      );
  }
}

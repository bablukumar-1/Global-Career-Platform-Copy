import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export type BlogPostStatus = 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED';
export type BlogRelatedPortal = 'GOV' | 'PRIVATE' | 'FREELANCE' | 'TOOLS' | 'GENERAL';

export interface BlogCategoryItem {
  _id: string;
  name: string;
  slug: string;
}

export interface PublicBlogPostSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImageUrl: string | null;
  category: { id: string; name: string; slug: string } | null;
  tags: string[];
  countryCode: string | null;
  relatedPortal: BlogRelatedPortal;
  authorName: string;
  publishedAt: string | null;
  viewCount: number;
}

export interface PublicBlogPostDetail extends PublicBlogPostSummary {
  contentHtml: string;
  seoTitle: string | null;
  seoDescription: string | null;
}

export interface AdminBlogPostRecord {
  _id: string;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  coverImageUrl: string | null;
  categoryId: { _id: string; name: string; slug: string } | string;
  tags: string[];
  countryCode: string | null;
  relatedPortal: BlogRelatedPortal;
  status: BlogPostStatus;
  scheduledFor: string | null;
  publishedAt: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  viewCount: number;
  updatedAt: string;
  __v?: number;
}

@Injectable({
  providedIn: 'root'
})
export class BlogService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/blog`;

  listCategories(): Observable<BlogCategoryItem[]> {
    return this.http
      .get<{ success: boolean; data: { items: BlogCategoryItem[] } }>(`${this.baseUrl}/categories`)
      .pipe(map((res) => res.data.items));
  }

  listPublicPosts(filters: {
    q?: string;
    categorySlug?: string;
    tag?: string;
    countryCode?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: PublicBlogPostSummary[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 12);
    if (filters.q) params = params.set('q', filters.q);
    if (filters.categorySlug) params = params.set('categorySlug', filters.categorySlug);
    if (filters.tag) params = params.set('tag', filters.tag);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);

    return this.http
      .get<{ success: boolean; data: { items: PublicBlogPostSummary[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/posts`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getPublicPostBySlug(slug: string): Observable<{
    post: PublicBlogPostDetail;
    relatedListings: Array<{ portal: string; title: string; route: string }>;
  }> {
    return this.http
      .get<{
        success: boolean;
        data: {
          post: PublicBlogPostDetail;
          relatedListings: Array<{ portal: string; title: string; route: string }>;
        };
      }>(`${this.baseUrl}/posts/${encodeURIComponent(slug)}`)
      .pipe(map((res) => res.data));
  }

  listAdminPosts(filters: {
    q?: string;
    status?: BlogPostStatus | '';
    countryCode?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: AdminBlogPostRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);
    if (filters.q) params = params.set('q', filters.q);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);

    return this.http
      .get<{ success: boolean; data: { items: AdminBlogPostRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/admin/posts`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  createAdminPost(payload: Record<string, unknown>): Observable<AdminBlogPostRecord> {
    return this.http
      .post<{ success: boolean; data: { post: AdminBlogPostRecord } }>(
        `${this.baseUrl}/admin/posts`,
        payload
      )
      .pipe(map((res) => res.data.post));
  }

  updateAdminPost(id: string, payload: Record<string, unknown>): Observable<AdminBlogPostRecord> {
    return this.http
      .put<{ success: boolean; data: { post: AdminBlogPostRecord } }>(
        `${this.baseUrl}/admin/posts/${id}`,
        payload
      )
      .pipe(map((res) => res.data.post));
  }

  changeAdminPostStatus(
    id: string,
    payload: { action: 'PUBLISH' | 'SCHEDULE' | 'ARCHIVE' | 'UNPUBLISH'; scheduledFor?: string; version?: number }
  ): Observable<AdminBlogPostRecord> {
    return this.http
      .patch<{ success: boolean; data: { post: AdminBlogPostRecord } }>(
        `${this.baseUrl}/admin/posts/${id}/status`,
        payload
      )
      .pipe(map((res) => res.data.post));
  }

  deleteAdminPost(id: string): Observable<{ deleted: boolean }> {
    return this.http
      .delete<{ success: boolean; data: { deleted: boolean } }>(
        `${this.baseUrl}/admin/posts/${id}`
      )
      .pipe(map((res) => res.data));
  }
}

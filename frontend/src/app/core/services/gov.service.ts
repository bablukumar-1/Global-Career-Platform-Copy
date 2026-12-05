import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export type GovPostType =
  | 'JOB'
  | 'RESULT'
  | 'ADMIT_CARD'
  | 'ANSWER_KEY'
  | 'SCHOLARSHIP'
  | 'ADMISSION'
  | 'EXAM_CALENDAR'
  | 'NOTIFICATION';

export type GovVerificationStatus =
  | 'DRAFT'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'EXPIRED'
  | 'ARCHIVED';

export interface GovSectionMeta {
  segment: string;
  postType: GovPostType;
  label: string;
  description: string;
  iconKey:
    | 'briefcase'
    | 'award'
    | 'id-card'
    | 'key'
    | 'graduation'
    | 'university'
    | 'calendar'
    | 'bell';
}

export const GOV_SECTIONS: ReadonlyArray<GovSectionMeta> = [
  {
    segment: 'jobs',
    postType: 'JOB',
    label: 'Government Jobs',
    description: 'Verified public-sector recruitments and official vacancy notifications.',
    iconKey: 'briefcase'
  },
  {
    segment: 'results',
    postType: 'RESULT',
    label: 'Results',
    description: 'Official examination results and merit lists.',
    iconKey: 'award'
  },
  {
    segment: 'admit-cards',
    postType: 'ADMIT_CARD',
    label: 'Admit Cards',
    description: 'Official hall tickets and exam call letters.',
    iconKey: 'id-card'
  },
  {
    segment: 'answer-keys',
    postType: 'ANSWER_KEY',
    label: 'Answer Keys',
    description: 'Provisional and final official answer keys.',
    iconKey: 'key'
  },
  {
    segment: 'scholarships',
    postType: 'SCHOLARSHIP',
    label: 'Scholarships',
    description: 'Government fellowships and financial aid programs.',
    iconKey: 'graduation'
  },
  {
    segment: 'admissions',
    postType: 'ADMISSION',
    label: 'Admissions',
    description: 'Public university and entrance examination admissions.',
    iconKey: 'university'
  },
  {
    segment: 'exam-calendars',
    postType: 'EXAM_CALENDAR',
    label: 'Exam Calendar',
    description: 'Official upcoming examination schedules and timelines.',
    iconKey: 'calendar'
  },
  {
    segment: 'notifications',
    postType: 'NOTIFICATION',
    label: 'Notifications',
    description: 'Official government circulars, notices, and announcements.',
    iconKey: 'bell'
  }
];

export interface GovPostLocationRef {
  _id: string;
  name: string;
  slug?: string;
  levelKey: string;
  levelDepth?: number;
  countryCode: string;
}

export interface GovPostRecord {
  _id: string;
  postType: GovPostType;
  title: string;
  slug: string;
  departmentName: string;
  countryCode: string;
  isNational: boolean;
  locationIds: GovPostLocationRef[];
  vacancyCount: number | null;
  qualification: string | null;
  eligibilityCriteria: string | null;
  ageLimit: string | null;
  salaryPayScale: string | null;
  applicationFee: string | null;
  applicationStartDate: string | null;
  lastDate: string | null;
  examDate: string | null;
  notificationDate: string | null;
  officialNotificationUrl: string | null;
  officialApplicationUrl: string | null;
  sourceOrganization: string;
  sourceUrl: string;
  verificationStatus: GovVerificationStatus;
  verifiedAt: string | null;
  verifiedBy: { _id: string; fullName: string; roleCode: string } | string | null;
  rejectionReason: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  __v: number;
  createdAt: string;
  updatedAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class GovService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  getSectionBySegment(segment: string): GovSectionMeta | undefined {
    return GOV_SECTIONS.find((s) => s.segment === segment.toLowerCase());
  }

  getSectionByPostType(postType: GovPostType): GovSectionMeta {
    return GOV_SECTIONS.find((s) => s.postType === postType) ?? GOV_SECTIONS[0];
  }

  listPublicPosts(options: {
    countryCode?: string;
    postType?: GovPostType;
    locationId?: string;
    q?: string;
    sort?: 'latest' | 'deadline';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: GovPostRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 12);

    if (options.countryCode) {
      params = params.set('countryCode', options.countryCode.toUpperCase());
    }
    if (options.postType) {
      params = params.set('postType', options.postType);
    }
    if (options.locationId) {
      params = params.set('locationId', options.locationId);
    }
    if (options.q) {
      params = params.set('q', options.q);
    }
    if (options.sort) {
      params = params.set('sort', options.sort);
    }

    return this.http
      .get<{ success: boolean; data: { items: GovPostRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/gov/posts`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getPublicPostDetail(
    countryCode: string,
    postType: GovPostType,
    slug: string
  ): Observable<GovPostRecord> {
    return this.http
      .get<{ success: boolean; data: { post: GovPostRecord } }>(
        `${this.apiBaseUrl}/gov/posts/${countryCode.toUpperCase()}/${postType}/${slug}`
      )
      .pipe(map((res) => res.data.post));
  }

  listAdminPosts(options: {
    countryCode?: string;
    postType?: GovPostType;
    verificationStatus?: GovVerificationStatus;
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{
    items: GovPostRecord[];
    statusCounts: Record<GovVerificationStatus, number>;
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);

    if (options.countryCode) {
      params = params.set('countryCode', options.countryCode);
    }
    if (options.postType) {
      params = params.set('postType', options.postType);
    }
    if (options.verificationStatus) {
      params = params.set('verificationStatus', options.verificationStatus);
    }
    if (options.q) {
      params = params.set('q', options.q);
    }

    return this.http
      .get<{
        success: boolean;
        data: { items: GovPostRecord[]; statusCounts: Record<GovVerificationStatus, number> };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/gov/admin/posts`, { params })
      .pipe(
        map((res) => ({
          items: res.data.items,
          statusCounts: res.data.statusCounts,
          meta: res.meta
        }))
      );
  }

  createPost(payload: Record<string, unknown>): Observable<GovPostRecord> {
    return this.http
      .post<{ success: boolean; data: { post: GovPostRecord } }>(
        `${this.apiBaseUrl}/gov/admin/posts`,
        payload
      )
      .pipe(map((res) => res.data.post));
  }

  transitionStatus(
    id: string,
    action: 'SUBMIT' | 'VERIFY' | 'REJECT' | 'PUBLISH' | 'ARCHIVE',
    note?: string
  ): Observable<GovPostRecord> {
    return this.http
      .post<{ success: boolean; data: { post: GovPostRecord } }>(
        `${this.apiBaseUrl}/gov/admin/posts/${id}/status`,
        { action, note }
      )
      .pipe(map((res) => res.data.post));
  }
}

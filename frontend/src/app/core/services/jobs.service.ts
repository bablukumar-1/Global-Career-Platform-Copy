import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export type JobEmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERNSHIP';
export type JobWorkMode = 'ONSITE' | 'HYBRID' | 'REMOTE';
export type JobPublicationStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'EXPIRED'
  | 'ARCHIVED';

export interface EmployerProfile {
  _id: string;
  companyName: string;
  slug: string;
  description: string;
  website: string | null;
  companySize: string | null;
  countryCode: string;
  locationId: { _id: string; name: string; levelKey: string; countryCode: string } | null;
  logoUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  verificationStatus: 'PENDING' | 'MORE_INFO_REQUIRED' | 'VERIFIED' | 'REJECTED';
  verificationNote?: string | null;
  ratingAverage?: number;
  ratingCount?: number;
  industryCategoryId?: { _id: string; name: string; slug: string } | null;
  userId?: { _id?: string; fullName: string; email: string; status: string; isEmailVerified: boolean } | null;
  verifiedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  __v: number;
}

export interface JobAuditHistoryEntry {
  action: string;
  actorId?: { _id?: string; fullName?: string; roleCode?: string } | string;
  actorRole: string;
  note?: string;
  at: string;
}

export interface JobSystemAuditLog {
  _id: string;
  actorRole: string;
  action: string;
  status: string;
  beforeSnapshot?: Record<string, unknown>;
  afterSnapshot?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdminJobDetailResponse {
  job: PrivateJobRecord;
  auditLogs: JobSystemAuditLog[];
  canReadAudit: boolean;
}

export interface JobSeekerProfile {
  _id?: string;
  skillIds: Array<{ _id: string; name: string; slug: string }>;
  qualifications: string | null;
  experienceYears: number | null;
  preferredCountries: string[];
  preferredLocationIds: Array<{ _id: string; name: string; slug: string; levelKey: string; countryCode: string }>;
  preferredEmploymentTypes: JobEmploymentType[];
  preferredWorkModes: JobWorkMode[];
}

export interface RecommendedJobItem {
  job: PrivateJobRecord;
  matchScore: number;
  matchReasons: string[];
}

export type JobApplicationReviewStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'SHORTLISTED'
  | 'REJECTED'
  | 'HIRED';

export type JobScreeningQuestionType = 'TEXT' | 'YES_NO' | 'SINGLE_CHOICE';

export interface JobScreeningQuestion {
  questionId: string;
  prompt: string;
  type: JobScreeningQuestionType;
  required: boolean;
  options: string[];
}

export interface JobScreeningAnswer {
  questionId: string;
  questionPrompt: string;
  questionType: JobScreeningQuestionType;
  answer: string;
}

export interface EmployerApplicantRecord {
  _id: string;
  applyMode: 'INTERNAL';
  status: JobApplicationReviewStatus;
  coverNote: string | null;
  screeningAnswers?: JobScreeningAnswer[];
  employerNote: string | null;
  appliedAt: string;
  lastActionAt: string;
  reviewedAt: string | null;
  statusHistory?: Array<{
    status: string;
    actorRole: string;
    note?: string;
    at: string;
  }>;
  __v: number;
  jobId: {
    _id: string;
    title: string;
    slug: string;
    countryCode: string;
    employmentType: JobEmploymentType;
    workMode: JobWorkMode;
  } | null;
  userId: {
    _id: string;
    fullName: string;
    email: string;
    countryCode?: string | null;
    isEmailVerified: boolean;
  } | null;
  candidateProfile: {
    qualifications: string | null;
    experienceYears: number | null;
    preferredCountries: string[];
    skillIds: Array<{ _id: string; name: string }>;
  } | null;
}

export interface JobApplicationRecord {
  _id: string;
  applyMode: 'EXTERNAL' | 'INTERNAL';
  status: JobApplicationReviewStatus | 'APPLICATION_LINK_OPENED' | 'WITHDRAWN';
  coverNote: string | null;
  screeningAnswers?: JobScreeningAnswer[];
  appliedAt: string;
  lastActionAt: string;
  jobId: {
    _id: string;
    title: string;
    slug: string;
    companyName: string;
    countryCode: string;
    employmentType: JobEmploymentType;
    workMode: JobWorkMode;
    publicationStatus: JobPublicationStatus;
    applyMode: 'EXTERNAL' | 'INTERNAL';
    externalApplyUrl: string | null;
    expiresAt: string | null;
  } | null;
}

export interface PrivateJobRecord {
  _id: string;
  title: string;
  slug: string;
  employerId: string | EmployerProfile;
  companyName: string;
  description: string;
  responsibilities: string | null;
  requirements: string | null;
  qualifications: string | null;
  additionalInfo?: string | null;
  employmentType: JobEmploymentType;
  workMode: JobWorkMode;
  experienceMinYears: number;
  experienceMaxYears: number | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  salaryPeriod?: 'HOURLY' | 'MONTHLY' | 'YEARLY' | null;
  salaryVisible?: boolean;
  skillIds: Array<{ _id: string; name: string; slug: string }>;
  categoryId: { _id: string; name: string; slug: string } | null;
  countryCode: string;
  stateRegion?: string | null;
  city?: string | null;
  workLocation?: string | null;
  locationIds: Array<{
    _id: string;
    name: string;
    levelKey: string;
    levelDepth?: number;
    countryCode: string;
    ancestorIds?: Array<{ _id: string; name: string; levelKey: string }>;
  }>;
  applyMode: 'EXTERNAL' | 'INTERNAL';
  externalApplyUrl: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  verificationStatus: 'PENDING' | 'MORE_INFO_REQUIRED' | 'VERIFIED' | 'REJECTED';
  verificationNote?: string | null;
  publicationStatus: JobPublicationStatus;
  rejectionReason: string | null;
  verifiedAt?: string | null;
  verifiedBy?: { fullName: string; roleCode: string } | null;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  auditHistory?: JobAuditHistoryEntry[];
  applyClickCount: number;
  applicantCount?: number;
  screeningQuestions?: JobScreeningQuestion[];
  __v: number;
}

export interface PublicEmployerReviewItem {
  id: string;
  rating: number;
  comment: string;
  reviewerName: string;
  jobTitle: string | null;
  createdAt: string;
}

export interface EmployerReviewRecord {
  _id: string;
  employerId: { _id: string; companyName: string } | string;
  jobId: { _id: string; title: string; slug: string } | string;
  reviewerId?: { _id: string; fullName: string; email?: string } | string;
  rating: number;
  comment: string;
  moderationStatus: 'PUBLISHED' | 'HIDDEN';
  moderationReason?: string | null;
  reportCount: number;
  createdAt: string;
}

export interface EmployerOverviewMetrics {
  hasProfile: boolean;
  activeJobs: number;
  totalJobs: number;
  pendingReviewJobs: number;
  draftJobs: number;
  totalApplicants: number;
  newApplicants: number;
  underReviewApplicants: number;
  shortlistedApplicants: number;
  hiredApplicants: number;
}

@Injectable({
  providedIn: 'root'
})
export class JobsService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  listPublicJobs(options: {
    countryCode?: string;
    locationId?: string;
    categoryId?: string;
    skillIds?: string;
    employmentType?: JobEmploymentType | '';
    workMode?: JobWorkMode | '';
    applyMode?: 'EXTERNAL' | 'INTERNAL' | '';
    experienceYears?: number | null;
    salaryMin?: number | null;
    salaryMax?: number | null;
    salaryCurrency?: string;
    employerId?: string;
    publishedAfter?: string;
    sort?: 'relevance' | 'newest' | 'salary_desc' | 'experience_asc';
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: PrivateJobRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 12);

    if (options.countryCode) params = params.set('countryCode', options.countryCode);
    if (options.locationId) params = params.set('locationId', options.locationId);
    if (options.categoryId) params = params.set('categoryId', options.categoryId);
    if (options.skillIds) params = params.set('skillIds', options.skillIds);
    if (options.employmentType) params = params.set('employmentType', options.employmentType);
    if (options.workMode) params = params.set('workMode', options.workMode);
    if (options.applyMode) params = params.set('applyMode', options.applyMode);
    if (options.experienceYears !== null && options.experienceYears !== undefined) {
      params = params.set('experienceYears', options.experienceYears);
    }
    if (options.salaryMin !== null && options.salaryMin !== undefined) {
      params = params.set('salaryMin', options.salaryMin);
    }
    if (options.salaryMax !== null && options.salaryMax !== undefined) {
      params = params.set('salaryMax', options.salaryMax);
    }
    if (options.salaryCurrency) params = params.set('salaryCurrency', options.salaryCurrency);
    if (options.publishedAfter) params = params.set('publishedAfter', options.publishedAfter);
    if (options.sort && options.sort !== 'newest') params = params.set('sort', options.sort);
    if (options.q) params = params.set('q', options.q);

    return this.http
      .get<{ success: boolean; data: { items: PrivateJobRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/jobs`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getPublicJobDetail(slug: string): Observable<PrivateJobRecord> {
    return this.http
      .get<{ success: boolean; data: { job: PrivateJobRecord } }>(
        `${this.apiBaseUrl}/jobs/detail/${slug}`
      )
      .pipe(map((res) => res.data.job));
  }

  autocomplete(
    type: 'what' | 'where',
    q: string
  ): Observable<Array<{ label: string; value: string; kind: string }>> {
    const params = new HttpParams().set('type', type).set('q', q);
    return this.http
      .get<{ success: boolean; data: { items: Array<{ label: string; value: string; kind: string }> } }>(
        `${this.apiBaseUrl}/jobs/autocomplete`,
        { params }
      )
      .pipe(map((res) => res.data.items || []));
  }

  listAdminEmployers(options: {
    verificationStatus?: string;
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: EmployerProfile[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.verificationStatus) params = params.set('verificationStatus', options.verificationStatus);
    if (options.q) params = params.set('q', options.q);
    return this.http
      .get<{ success: boolean; data: { items: EmployerProfile[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/jobs/admin/employers`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  verifyAdminEmployer(
    employerId: string,
    action: 'APPROVE' | 'REJECT' | 'REQUEST_INFO',
    note?: string | null
  ): Observable<EmployerProfile> {
    return this.http
      .post<{ success: boolean; data: { employer: EmployerProfile } }>(
        `${this.apiBaseUrl}/jobs/admin/employers/${employerId}/verify`,
        { action, note: note || null }
      )
      .pipe(map((res) => res.data.employer));
  }

  recordApplyClick(
    slug: string
  ): Observable<{ slug: string; applyClickCount: number; applicationStatus?: string | null }> {
    return this.http
      .post<{
        success: boolean;
        data: { slug: string; applyClickCount: number; applicationStatus?: string | null };
      }>(`${this.apiBaseUrl}/jobs/detail/${slug}/apply-click`, {})
      .pipe(map((res) => res.data));
  }

  applyInternalJob(
    slug: string,
    coverNote?: string | null,
    screeningAnswers: Array<{ questionId: string; answer: string }> = []
  ): Observable<JobApplicationRecord> {
    return this.http
      .post<{ success: boolean; data: { application: JobApplicationRecord } }>(
        `${this.apiBaseUrl}/jobs/detail/${slug}/apply`,
        {
          coverNote: coverNote || null,
          ...(screeningAnswers.length > 0 ? { screeningAnswers } : {})
        }
      )
      .pipe(map((res) => res.data.application));
  }

  listMyApplications(
    page = 1,
    limit = 20
  ): Observable<{ items: JobApplicationRecord[]; meta: PaginationMeta }> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<{ success: boolean; data: { items: JobApplicationRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/jobs/applications/mine`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getSeekerProfile(): Observable<JobSeekerProfile | null> {
    return this.http
      .get<{ success: boolean; data: { profile: JobSeekerProfile | null } }>(
        `${this.apiBaseUrl}/jobs/seeker/profile`
      )
      .pipe(map((res) => res.data.profile));
  }

  saveSeekerProfile(payload: Record<string, unknown>): Observable<JobSeekerProfile> {
    return this.http
      .put<{ success: boolean; data: { profile: JobSeekerProfile } }>(
        `${this.apiBaseUrl}/jobs/seeker/profile`,
        payload
      )
      .pipe(map((res) => res.data.profile));
  }

  getRecommendedJobs(
    page = 1,
    limit = 12
  ): Observable<{ profileComplete: boolean; items: RecommendedJobItem[]; meta: PaginationMeta }> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<{
        success: boolean;
        data: { profileComplete: boolean; items: RecommendedJobItem[] };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/jobs/recommended`, { params })
      .pipe(
        map((res) => ({
          profileComplete: res.data.profileComplete,
          items: res.data.items,
          meta: res.meta
        }))
      );
  }

  getEmployerOverview(): Observable<EmployerOverviewMetrics> {
    return this.http
      .get<{ success: boolean; data: { overview: EmployerOverviewMetrics } }>(
        `${this.apiBaseUrl}/jobs/employer/overview`
      )
      .pipe(map((res) => res.data.overview));
  }

  getEmployerProfile(): Observable<EmployerProfile | null> {
    return this.http
      .get<{ success: boolean; data: { employer: EmployerProfile | null } }>(
        `${this.apiBaseUrl}/jobs/employer/profile`
      )
      .pipe(map((res) => res.data.employer));
  }

  saveEmployerProfile(payload: Record<string, unknown>): Observable<EmployerProfile> {
    return this.http
      .put<{ success: boolean; data: { employer: EmployerProfile } }>(
        `${this.apiBaseUrl}/jobs/employer/profile`,
        payload
      )
      .pipe(map((res) => res.data.employer));
  }

  listEmployerJobs(page = 1): Observable<{ items: PrivateJobRecord[]; meta: PaginationMeta }> {
    const params = new HttpParams().set('page', page).set('limit', 20);
    return this.http
      .get<{ success: boolean; data: { items: PrivateJobRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/jobs/employer/mine`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  createEmployerJob(payload: Record<string, unknown>): Observable<PrivateJobRecord> {
    return this.http
      .post<{ success: boolean; data: { job: PrivateJobRecord } }>(
        `${this.apiBaseUrl}/jobs/employer/mine`,
        payload
      )
      .pipe(map((res) => res.data.job));
  }

  updateEmployerJob(id: string, payload: Record<string, unknown>): Observable<PrivateJobRecord> {
    return this.http
      .patch<{ success: boolean; data: { job: PrivateJobRecord } }>(
        `${this.apiBaseUrl}/jobs/employer/mine/${id}`,
        payload
      )
      .pipe(map((res) => res.data.job));
  }

  resubmitEmployerJob(id: string, version: number): Observable<PrivateJobRecord> {
    return this.http
      .patch<{ success: boolean; data: { job: PrivateJobRecord } }>(
        `${this.apiBaseUrl}/jobs/employer/mine/${id}`,
        { submitForReview: true, version }
      )
      .pipe(map((res) => res.data.job));
  }

  archiveEmployerJob(id: string): Observable<PrivateJobRecord> {
    return this.http
      .post<{ success: boolean; data: { job: PrivateJobRecord } }>(
        `${this.apiBaseUrl}/jobs/employer/mine/${id}/archive`,
        {}
      )
      .pipe(map((res) => res.data.job));
  }

  listEmployerApplicants(options: {
    jobId?: string;
    status?: JobApplicationReviewStatus | '';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: EmployerApplicantRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.jobId) params = params.set('jobId', options.jobId);
    if (options.status) params = params.set('status', options.status);

    return this.http
      .get<{ success: boolean; data: { items: EmployerApplicantRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/jobs/employer/applicants`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getEmployerApplicantDetail(applicationId: string): Observable<EmployerApplicantRecord> {
    return this.http
      .get<{ success: boolean; data: { application: EmployerApplicantRecord } }>(
        `${this.apiBaseUrl}/jobs/employer/applicants/${applicationId}`
      )
      .pipe(map((res) => res.data.application));
  }

  updateEmployerApplicantStatus(
    applicationId: string,
    payload: {
      status: Exclude<JobApplicationReviewStatus, 'SUBMITTED'>;
      employerNote?: string | null;
      version?: number;
    }
  ): Observable<EmployerApplicantRecord> {
    return this.http
      .patch<{ success: boolean; data: { application: EmployerApplicantRecord } }>(
        `${this.apiBaseUrl}/jobs/employer/applicants/${applicationId}/status`,
        payload
      )
      .pipe(map((res) => res.data.application));
  }

  listAdminJobs(options: {
    countryCode?: string;
    publicationStatus?: JobPublicationStatus | '';
    verificationStatus?: string;
    employerId?: string;
    publishedAfter?: string;
    sort?: 'newest' | 'salary_desc' | 'experience_asc';
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{
    items: PrivateJobRecord[];
    statusCounts: Record<JobPublicationStatus, number>;
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);

    if (options.countryCode) params = params.set('countryCode', options.countryCode);
    if (options.publicationStatus) params = params.set('publicationStatus', options.publicationStatus);
    if (options.verificationStatus) params = params.set('verificationStatus', options.verificationStatus);
    if (options.q) params = params.set('q', options.q);

    return this.http
      .get<{
        success: boolean;
        data: { items: PrivateJobRecord[]; statusCounts: Record<JobPublicationStatus, number> };
        meta: PaginationMeta;
      }>(`${this.apiBaseUrl}/jobs/admin/list`, { params })
      .pipe(
        map((res) => ({
          items: res.data.items,
          statusCounts: res.data.statusCounts,
          meta: res.meta
        }))
      );
  }

  getAdminJobDetail(id: string): Observable<AdminJobDetailResponse> {
    return this.http
      .get<{ success: boolean; data: AdminJobDetailResponse }>(`${this.apiBaseUrl}/jobs/admin/${id}`)
      .pipe(map((res) => res.data));
  }

  transitionAdminJob(
    id: string,
    action: 'APPROVE' | 'REJECT' | 'VERIFY_SOURCE' | 'PUBLISH' | 'UNPUBLISH' | 'ARCHIVE',
    note?: string
  ): Observable<PrivateJobRecord> {
    return this.http
      .post<{ success: boolean; data: { job: PrivateJobRecord } }>(
        `${this.apiBaseUrl}/jobs/admin/${id}/status`,
        { action, note }
      )
      .pipe(map((res) => res.data.job));
  }

  listPublicEmployerReviews(employerId: string): Observable<{
    employer: { id: string; companyName: string; ratingAverage: number; ratingCount: number };
    items: PublicEmployerReviewItem[];
  }> {
    return this.http
      .get<{
        success: boolean;
        data: {
          employer: { id: string; companyName: string; ratingAverage: number; ratingCount: number };
          items: PublicEmployerReviewItem[];
        };
      }>(`${this.apiBaseUrl}/jobs/employers/${employerId}/reviews`)
      .pipe(map((res) => res.data));
  }

  createEmployerReviewForJob(
    slug: string,
    payload: { rating: number; comment: string }
  ): Observable<EmployerReviewRecord> {
    return this.http
      .post<{ success: boolean; data: { review: EmployerReviewRecord } }>(
        `${this.apiBaseUrl}/jobs/detail/${slug}/employer-reviews`,
        payload
      )
      .pipe(map((res) => res.data.review));
  }

  reportEmployerReview(reviewId: string, reason: string): Observable<{ reportCount: number }> {
    return this.http
      .post<{ success: boolean; data: { reportCount: number } }>(
        `${this.apiBaseUrl}/jobs/employer-reviews/${reviewId}/report`,
        { reason }
      )
      .pipe(map((res) => res.data));
  }

  listAdminEmployerReviews(): Observable<EmployerReviewRecord[]> {
    return this.http
      .get<{ success: boolean; data: { items: EmployerReviewRecord[] } }>(
        `${this.apiBaseUrl}/jobs/admin/employer-reviews`
      )
      .pipe(map((res) => res.data.items));
  }

  moderateEmployerReview(
    reviewId: string,
    action: 'HIDE' | 'RESTORE',
    reason: string
  ): Observable<EmployerReviewRecord> {
    return this.http
      .patch<{ success: boolean; data: { review: EmployerReviewRecord } }>(
        `${this.apiBaseUrl}/jobs/admin/employer-reviews/${reviewId}/moderate`,
        { action, reason }
      )
      .pipe(map((res) => res.data.review));
  }
}

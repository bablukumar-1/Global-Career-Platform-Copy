import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export type FreelancerPricingModel = 'HOURLY' | 'FIXED' | 'BOTH';
export type FreelancerCurrency = 'USD' | 'INR' | 'AED' | 'GBP' | 'RUB' | 'EUR';
export type FreelancerAvailabilityStatus = 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE';
export type FreelancerLanguageProficiency = 'BASIC' | 'CONVERSATIONAL' | 'FLUENT' | 'NATIVE';
export type FreelancerModerationStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'HIDDEN';

export type ClientType = 'INDIVIDUAL' | 'COMPANY';
export type ProjectPricingType = 'FIXED' | 'HOURLY';
export type ProjectExperienceLevel = 'ENTRY' | 'INTERMEDIATE' | 'EXPERT';
export type ProjectEstimatedDuration =
  | 'LESS_THAN_1_MONTH'
  | '1_TO_3_MONTHS'
  | '3_TO_6_MONTHS'
  | 'MORE_THAN_6_MONTHS';
export type ProjectWorkMode = 'REMOTE' | 'HYBRID' | 'ONSITE';
export type ProjectModerationStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'HIDDEN';
export type ProjectLifecycleStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CLOSED' | 'CANCELLED';
export type ProjectLifecycleStage = 'ACTIVE' | 'COMPLETION_REQUESTED' | 'CANCELLATION_REQUESTED' | 'DISPUTED';
export type ProjectDisputeStatus = 'NONE' | 'OPEN' | 'RESOLVED';
export type ProposalStatus = 'SUBMITTED' | 'SHORTLISTED' | 'REJECTED' | 'WITHDRAWN' | 'ACCEPTED';

export interface ProjectDeliverableLink {
  title: string;
  url: string;
}

export interface ProjectActivityEntry {
  type: string;
  actorId: string;
  actorRole: string;
  summary: string;
  links: ProjectDeliverableLink[];
  at: string;
}

export interface ProjectWorkspaceRecord {
  id: string;
  title: string;
  slug: string;
  pricingType: ProjectPricingType;
  budgetMin: number;
  budgetMax: number;
  currency: FreelancerCurrency;
  workMode: ProjectWorkMode;
  countryCode: string;
  projectStatus: ProjectLifecycleStatus;
  lifecycleStage: ProjectLifecycleStage;
  isOverdue: boolean;
  deadlineAt?: string | null;
  startedAt?: string | null;
  completionRequestedAt?: string | null;
  completionNote?: string | null;
  completionDeliverables: ProjectDeliverableLink[];
  completedAt?: string | null;
  cancellationRequestedBy?: string | null;
  cancellationRequestedAt?: string | null;
  cancellationReason?: string | null;
  closedAt?: string | null;
  closedReason?: string | null;
  disputeStatus: ProjectDisputeStatus;
  disputeReason?: string | null;
  disputeOpenedBy?: string | null;
  disputeOpenedAt?: string | null;
  disputeResolutionNote?: string | null;
  disputeResolvedAt?: string | null;
  activityLog: ProjectActivityEntry[];
  viewerRole: string;
  matchedCounterparty?: {
    role: string;
    fullName: string;
    email: string;
    phone?: string | null;
  } | null;
  __v?: number;
}

export interface ProposalPortfolioRef {
  title: string;
  projectUrl?: string | null;
  repositoryUrl?: string | null;
}

export interface FreelancerProposalRecord {
  id: string;
  projectId: string;
  project: {
    id: string;
    title: string;
    slug: string;
    pricingType: ProjectPricingType;
    budgetMin: number;
    budgetMax: number;
    currency: FreelancerCurrency;
    projectStatus: ProjectLifecycleStatus;
    countryCode: string;
    workMode: ProjectWorkMode;
    deadlineAt?: string | null;
  } | null;
  status: ProposalStatus;
  proposedAmount: number;
  currency: FreelancerCurrency;
  isOutsideProjectBudget: boolean;
  deliveryDays: number;
  coverLetter: string;
  portfolioReferences: ProposalPortfolioRef[];
  resubmissionCount: number;
  canWithdraw: boolean;
  canRevise: boolean;
  clientNote?: string | null;
  clientContact?: {
    fullName: string;
    email: string;
    phone?: string | null;
  } | null;
  submittedAt: string;
  withdrawnAt?: string | null;
  revisedAt?: string | null;
  shortlistedAt?: string | null;
  rejectedAt?: string | null;
  acceptedAt?: string | null;
  updatedAt: string;
  __v?: number;
}

export interface ClientProposalRecord {
  id: string;
  projectId: string;
  status: ProposalStatus;
  proposedAmount: number;
  currency: FreelancerCurrency;
  deliveryDays: number;
  coverLetter: string;
  portfolioReferences: ProposalPortfolioRef[];
  resubmissionCount: number;
  clientNote?: string | null;
  freelancer: {
    id: string;
    username: string;
    displayName: string;
    headline: string;
    countryCode: string;
    experienceYears: number;
    hourlyRate?: number | null;
    fixedStartingPrice?: number | null;
    currency: FreelancerCurrency;
  } | null;
  freelancerContact?: {
    fullName: string;
    email: string;
    phone?: string | null;
  } | null;
  submittedAt: string;
  withdrawnAt?: string | null;
  revisedAt?: string | null;
  shortlistedAt?: string | null;
  rejectedAt?: string | null;
  acceptedAt?: string | null;
  updatedAt: string;
  __v?: number;
}

export interface ClientProfileRecord {
  _id: string;
  userId: string;
  displayName: string;
  clientType: ClientType;
  companyName?: string | null;
  countryCode: string;
  locationId?: { _id: string; name: string; levelKey: string; countryCode: string } | string | null;
  bio: string;
  websiteUrl?: string | null;
  __v?: number;
}

export interface PublicProjectRecord {
  id: string;
  title: string;
  slug: string;
  description: string;
  requirements: string;
  deliverables: string;
  category: { id: string; name: string; slug: string } | null;
  skills: Array<{ id: string; name: string; slug: string }>;
  pricingType: ProjectPricingType;
  budgetMin: number;
  budgetMax: number;
  currency: FreelancerCurrency;
  experienceLevel: ProjectExperienceLevel;
  estimatedDuration: ProjectEstimatedDuration;
  deadlineAt?: string | null;
  workMode: ProjectWorkMode;
  countryCode: string;
  location: { id: string; name: string; slug: string; levelKey: string; countryCode: string } | null;
  projectStatus: ProjectLifecycleStatus;
  isExpired: boolean;
  isClosedOrExpired: boolean;
  closedAt?: string | null;
  closedReason?: string | null;
  proposalCount: number;
  publishedAt?: string | null;
  updatedAt: string;
  clientSummary: {
    displayName: string;
    clientType: ClientType;
    companyName?: string | null;
    countryCode: string;
    bio: string;
    websiteUrl?: string | null;
    completedProjectsCount?: number;
    ratingAverage?: number;
    ratingCount?: number;
  };
}

export interface FreelancerOverviewData {
  profile: {
    username: string;
    displayName: string;
    moderationStatus: FreelancerModerationStatus;
    isComplete: boolean;
    isPublic: boolean;
    completedProjectsCount: number;
    ratingAverage: number;
    ratingCount: number;
  } | null;
  proposals: Record<'SUBMITTED' | 'SHORTLISTED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN', number>;
  activeWorkspaces: Array<{
    id: string;
    title: string;
    slug: string;
    lifecycleStage: string;
    deadlineAt: string | null;
    isOverdue: boolean;
  }>;
  pendingReviews: Array<{ id: string; title: string; completedAt: string | null }>;
}

export interface ClientOverviewData {
  profile: ClientProfileRecord | null;
  projects: {
    byStatus: Record<ProjectLifecycleStatus, number>;
    pendingModeration: number;
    disputed: number;
    pendingCompletionConfirm: number;
  };
  activeWorkspaces: Array<{
    id: string;
    title: string;
    slug: string;
    lifecycleStage: string;
    deadlineAt: string | null;
    isOverdue: boolean;
  }>;
  pendingReviews: Array<{ id: string; title: string; completedAt: string | null }>;
}

export interface FreelanceProjectRecord {
  _id: string;
  clientId: string;
  clientProfileId?: ClientProfileRecord | string | null;
  title: string;
  slug: string;
  description: string;
  requirements: string;
  deliverables: string;
  categoryId: { _id: string; name: string; slug: string } | string;
  skillIds: Array<{ _id: string; name: string; slug: string } | string>;
  pricingType: ProjectPricingType;
  budgetMin: number;
  budgetMax: number;
  currency: FreelancerCurrency;
  experienceLevel: ProjectExperienceLevel;
  estimatedDuration: ProjectEstimatedDuration;
  deadlineAt?: string | null;
  workMode: ProjectWorkMode;
  countryCode: string;
  locationId?: { _id: string; name: string; levelKey: string; countryCode: string } | string | null;
  moderationStatus: ProjectModerationStatus;
  projectStatus: ProjectLifecycleStatus;
  lifecycleStage?: ProjectLifecycleStage;
  disputeStatus?: ProjectDisputeStatus;
  disputeReason?: string | null;
  rejectionReason?: string | null;
  moderationNote?: string | null;
  submittedAt?: string | null;
  publishedAt?: string | null;
  closedAt?: string | null;
  closedReason?: string | null;
  proposalCount: number;
  createdAt: string;
  updatedAt: string;
  __v?: number;
  client?: {
    id: string;
    fullName: string;
    email?: string;
    status: string;
    countryCode?: string | null;
  } | null;
}

export interface FreelanceLanguage {
  name: string;
  proficiency: FreelancerLanguageProficiency;
}

export interface FreelancePortfolioItem {
  title: string;
  description: string;
  projectUrl?: string | null;
  repositoryUrl?: string | null;
  imageUrl?: string | null;
  skillsUsed: string[];
}

export interface FreelanceEducation {
  institution: string;
  degree: string;
  fieldOfStudy?: string;
  startYear?: number | null;
  endYear?: number | null;
}

export interface FreelanceCertification {
  name: string;
  issuer: string;
  issueYear?: number | null;
  credentialUrl?: string | null;
}

export interface PublicFreelancerRecord {
  id: string;
  username: string;
  displayName: string;
  profilePhotoUrl?: string | null;
  headline: string;
  bio: string;
  countryCode: string;
  location: {
    id: string;
    name: string;
    slug: string;
    levelKey: string;
    countryCode: string;
  } | null;
  experienceYears: number;
  categories: Array<{ id: string; name: string; slug: string }>;
  skills: Array<{ id: string; name: string; slug: string }>;
  languages: FreelanceLanguage[];
  pricingModel: FreelancerPricingModel;
  hourlyRate?: number | null;
  fixedStartingPrice?: number | null;
  currency: FreelancerCurrency;
  availabilityStatus: FreelancerAvailabilityStatus;
  portfolioItems: FreelancePortfolioItem[];
  education: FreelanceEducation[];
  certifications: FreelanceCertification[];
  completedProjectsCount: number;
  ratingAverage: number;
  ratingCount: number;
  updatedAt: string;
}

export interface FreelancerProfileRecord {
  _id: string;
  userId: string;
  username: string;
  displayName: string;
  profilePhotoUrl?: string | null;
  headline: string;
  bio: string;
  countryCode: string;
  locationId?: { _id: string; name: string; levelKey: string; countryCode: string } | string | null;
  experienceYears: number;
  categoryIds: Array<{ _id: string; name: string; slug: string } | string>;
  skillIds: Array<{ _id: string; name: string; slug: string } | string>;
  languages: FreelanceLanguage[];
  pricingModel: FreelancerPricingModel;
  hourlyRate?: number | null;
  fixedStartingPrice?: number | null;
  currency: FreelancerCurrency;
  availabilityStatus: FreelancerAvailabilityStatus;
  portfolioItems: FreelancePortfolioItem[];
  education: FreelanceEducation[];
  certifications: FreelanceCertification[];
  isComplete: boolean;
  isPublic: boolean;
  moderationStatus: FreelancerModerationStatus;
  rejectionReason?: string | null;
  moderationNote?: string | null;
  submittedAt?: string | null;
  moderatedAt?: string | null;
  __v: number;
  updatedAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
    status: string;
    countryCode: string | null;
  } | null;
}

export interface UpsertFreelancerProfilePayload {
  username: string;
  displayName: string;
  profilePhotoUrl?: string | null;
  headline: string;
  bio: string;
  countryCode: string;
  locationId?: string | null;
  experienceYears: number;
  categoryIds: string[];
  skillIds: string[];
  languages: FreelanceLanguage[];
  pricingModel: FreelancerPricingModel;
  hourlyRate?: number | null;
  fixedStartingPrice?: number | null;
  currency: FreelancerCurrency;
  availabilityStatus: FreelancerAvailabilityStatus;
  portfolioItems: FreelancePortfolioItem[];
  education: FreelanceEducation[];
  certifications: FreelanceCertification[];
  isPublic?: boolean;
  submitForReview?: boolean;
  version?: number;
}

export type ReviewBlindStatus = 'BLIND_PENDING' | 'PUBLISHED' | 'HIDDEN';
export type ReviewDisplayMode = 'PUBLIC' | 'ANONYMOUS';

export interface PublicReviewRecord {
  id: string;
  projectId: string;
  reviewerRole: 'CLIENT' | 'FREELANCER';
  revieweeRole: 'CLIENT' | 'FREELANCER';
  reviewerName: string;
  isAnonymous: boolean;
  isVerified: boolean;
  rating: number;
  subRatings?: { communication?: number | null; quality?: number | null; timeliness?: number | null };
  comment: string;
  replyText?: string | null;
  repliedAt?: string | null;
  blindStatus: ReviewBlindStatus;
  publishedAt?: string | null;
  flaggedAt?: string | null;
  createdAt: string;
}

export interface WorkspaceReviewsState {
  projectId: string;
  projectStatus: ProjectLifecycleStatus;
  completedAt: string | null;
  revealAt: string | null;
  canSubmit: boolean;
  canEdit: boolean;
  myReview: {
    id: string;
    rating: number;
    subRatings: { communication?: number | null; quality?: number | null; timeliness?: number | null };
    comment: string;
    displayMode: ReviewDisplayMode;
    blindStatus: ReviewBlindStatus;
    revealAt: string;
    publishedAt: string | null;
    replyText: string | null;
    repliedAt: string | null;
    editCount: number;
    __v: number;
  } | null;
  counterpartyReview:
    | (PublicReviewRecord & { hiddenByModeration?: boolean; submitted?: boolean; revealAt?: string })
    | { submitted: boolean; blindStatus: 'BLIND_PENDING'; revealAt: string }
    | { id: string; blindStatus: 'HIDDEN'; hiddenByModeration: boolean }
    | null;
}

export interface AdminReviewRecord {
  id: string;
  projectTitle: string;
  projectSlug: string | null;
  reviewerName: string;
  revieweeName: string;
  reviewerRole: 'CLIENT' | 'FREELANCER';
  revieweeRole: 'CLIENT' | 'FREELANCER';
  countryCode: string;
  rating: number;
  comment: string;
  displayMode: ReviewDisplayMode;
  blindStatus: ReviewBlindStatus;
  flaggedAt: string | null;
  flagReason: string | null;
  moderationReason: string | null;
  publishedAt: string | null;
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class FreelanceService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/freelance`;

  checkUsername(username: string): Observable<{ available: boolean; reason?: string }> {
    return this.http
      .get<{ success: boolean; data: { available: boolean; reason?: string } }>(
        `${this.baseUrl}/freelancers/check-username/${encodeURIComponent(username)}`
      )
      .pipe(map((res) => res.data));
  }

  getOwnProfile(): Observable<{ profile: FreelancerProfileRecord | null; missingFields: string[] }> {
    return this.http
      .get<{
        success: boolean;
        data: { profile: FreelancerProfileRecord | null; missingFields: string[] };
      }>(`${this.baseUrl}/freelancer/profile`)
      .pipe(map((res) => res.data));
  }

  upsertOwnProfile(
    payload: UpsertFreelancerProfilePayload
  ): Observable<{ profile: FreelancerProfileRecord | null; missingFields: string[] }> {
    return this.http
      .put<{
        success: boolean;
        data: { profile: FreelancerProfileRecord | null; missingFields: string[] };
      }>(`${this.baseUrl}/freelancer/profile`, payload)
      .pipe(map((res) => res.data));
  }

  updateOwnVisibility(payload: {
    isPublic?: boolean;
    availabilityStatus?: FreelancerAvailabilityStatus;
    version?: number;
  }): Observable<{ profile: FreelancerProfileRecord | null; missingFields: string[] }> {
    return this.http
      .patch<{
        success: boolean;
        data: { profile: FreelancerProfileRecord | null; missingFields: string[] };
      }>(`${this.baseUrl}/freelancer/profile/visibility`, payload)
      .pipe(map((res) => res.data));
  }

  submitOwnProfile(): Observable<{ profile: FreelancerProfileRecord | null; missingFields: string[] }> {
    return this.http
      .post<{
        success: boolean;
        data: { profile: FreelancerProfileRecord | null; missingFields: string[] };
      }>(`${this.baseUrl}/freelancer/profile/submit`, {})
      .pipe(map((res) => res.data));
  }

  listPublicFreelancers(filters: {
    q?: string;
    countryCode?: string;
    locationId?: string;
    categoryId?: string;
    skillIds?: string;
    minExperience?: number | null;
    maxExperience?: number | null;
    availabilityStatus?: 'AVAILABLE' | 'BUSY' | '';
    maxRate?: number | null;
    currency?: FreelancerCurrency | '';
    sort?: 'newest' | 'experience_desc' | 'rate_asc' | 'rate_desc' | 'rating_desc';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: PublicFreelancerRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 12);

    if (filters.q) params = params.set('q', filters.q);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.locationId) params = params.set('locationId', filters.locationId);
    if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
    if (filters.skillIds) params = params.set('skillIds', filters.skillIds);
    if (filters.minExperience !== undefined && filters.minExperience !== null) {
      params = params.set('minExperience', filters.minExperience);
    }
    if (filters.maxExperience !== undefined && filters.maxExperience !== null) {
      params = params.set('maxExperience', filters.maxExperience);
    }
    if (filters.availabilityStatus) params = params.set('availabilityStatus', filters.availabilityStatus);
    if (filters.maxRate !== undefined && filters.maxRate !== null) {
      params = params.set('maxRate', filters.maxRate);
    }
    if (filters.currency) params = params.set('currency', filters.currency);
    if (filters.sort) params = params.set('sort', filters.sort);

    return this.http
      .get<{ success: boolean; data: { items: PublicFreelancerRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/freelancers`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getPublicFreelancerByUsername(username: string): Observable<PublicFreelancerRecord> {
    return this.http
      .get<{ success: boolean; data: { profile: PublicFreelancerRecord } }>(
        `${this.baseUrl}/freelancers/${encodeURIComponent(username)}`
      )
      .pipe(map((res) => res.data.profile));
  }

  listAdminProfiles(filters: {
    moderationStatus?: FreelancerModerationStatus | '';
    countryCode?: string;
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: FreelancerProfileRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);

    if (filters.moderationStatus) params = params.set('moderationStatus', filters.moderationStatus);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.q) params = params.set('q', filters.q);

    return this.http
      .get<{ success: boolean; data: { items: FreelancerProfileRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/admin/profiles`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  moderateProfile(
    id: string,
    payload: { action: 'APPROVE' | 'REJECT' | 'HIDE' | 'RESTORE'; note?: string; version?: number }
  ): Observable<FreelancerProfileRecord> {
    return this.http
      .patch<{ success: boolean; data: { profile: FreelancerProfileRecord } }>(
        `${this.baseUrl}/admin/profiles/${id}/moderate`,
        payload
      )
      .pipe(map((res) => res.data.profile));
  }

  deleteProfile(id: string): Observable<{ deleted: boolean; id: string }> {
    return this.http
      .delete<{ success: boolean; data: { deleted: boolean; id: string } }>(
        `${this.baseUrl}/admin/profiles/${id}`
      )
      .pipe(map((res) => res.data));
  }

  // Phase 4.2: Public Project Discovery & Detail
  listPublicProjects(filters: {
    q?: string;
    countryCode?: string;
    locationId?: string;
    categoryId?: string;
    skillIds?: string;
    pricingType?: ProjectPricingType | '';
    experienceLevel?: ProjectExperienceLevel | '';
    workMode?: ProjectWorkMode | '';
    minBudget?: number | null;
    maxBudget?: number | null;
    currency?: FreelancerCurrency | '';
    sort?: 'newest' | 'budget_desc' | 'budget_asc' | 'deadline_asc';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: PublicProjectRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 12);

    if (filters.q) params = params.set('q', filters.q);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.locationId) params = params.set('locationId', filters.locationId);
    if (filters.categoryId) params = params.set('categoryId', filters.categoryId);
    if (filters.skillIds) params = params.set('skillIds', filters.skillIds);
    if (filters.pricingType) params = params.set('pricingType', filters.pricingType);
    if (filters.experienceLevel) params = params.set('experienceLevel', filters.experienceLevel);
    if (filters.workMode) params = params.set('workMode', filters.workMode);
    if (filters.minBudget !== undefined && filters.minBudget !== null) {
      params = params.set('minBudget', filters.minBudget);
    }
    if (filters.maxBudget !== undefined && filters.maxBudget !== null) {
      params = params.set('maxBudget', filters.maxBudget);
    }
    if (filters.currency) params = params.set('currency', filters.currency);
    if (filters.sort) params = params.set('sort', filters.sort);

    return this.http
      .get<{ success: boolean; data: { items: PublicProjectRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/projects`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getPublicProjectBySlug(slug: string): Observable<PublicProjectRecord> {
    return this.http
      .get<{ success: boolean; data: { project: PublicProjectRecord } }>(
        `${this.baseUrl}/projects/${encodeURIComponent(slug)}`
      )
      .pipe(map((res) => res.data.project));
  }

  // Phase 4.2: Client Profile & Project Workspace
  getOwnClientProfile(): Observable<ClientProfileRecord> {
    return this.http
      .get<{ success: boolean; data: { profile: ClientProfileRecord } }>(
        `${this.baseUrl}/client/profile`
      )
      .pipe(map((res) => res.data.profile));
  }

  updateOwnClientProfile(payload: Record<string, unknown>): Observable<ClientProfileRecord> {
    return this.http
      .put<{ success: boolean; data: { profile: ClientProfileRecord } }>(
        `${this.baseUrl}/client/profile`,
        payload
      )
      .pipe(map((res) => res.data.profile));
  }

  listClientProjects(filters: {
    moderationStatus?: ProjectModerationStatus | '';
    projectStatus?: ProjectLifecycleStatus | '';
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: FreelanceProjectRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);
    if (filters.moderationStatus) params = params.set('moderationStatus', filters.moderationStatus);
    if (filters.projectStatus) params = params.set('projectStatus', filters.projectStatus);
    if (filters.q) params = params.set('q', filters.q);

    return this.http
      .get<{ success: boolean; data: { items: FreelanceProjectRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/client/projects`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  getClientProjectById(id: string): Observable<FreelanceProjectRecord> {
    return this.http
      .get<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/client/projects/${id}`
      )
      .pipe(map((res) => res.data.project));
  }

  createClientProject(payload: Record<string, unknown>): Observable<FreelanceProjectRecord> {
    return this.http
      .post<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/client/projects`,
        payload
      )
      .pipe(map((res) => res.data.project));
  }

  updateClientProject(id: string, payload: Record<string, unknown>): Observable<FreelanceProjectRecord> {
    return this.http
      .put<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/client/projects/${id}`,
        payload
      )
      .pipe(map((res) => res.data.project));
  }

  submitClientProject(id: string, version?: number): Observable<FreelanceProjectRecord> {
    return this.http
      .post<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/client/projects/${id}/submit`,
        version !== undefined ? { version } : {}
      )
      .pipe(map((res) => res.data.project));
  }

  closeClientProject(
    id: string,
    payload: { reason?: string; version?: number } = {}
  ): Observable<FreelanceProjectRecord> {
    return this.http
      .patch<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/client/projects/${id}/close`,
        payload
      )
      .pipe(map((res) => res.data.project));
  }

  // Phase 4.2: Admin & Owner Project Moderation
  listAdminProjects(filters: {
    moderationStatus?: ProjectModerationStatus | '';
    projectStatus?: ProjectLifecycleStatus | '';
    countryCode?: string;
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: FreelanceProjectRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);
    if (filters.moderationStatus) params = params.set('moderationStatus', filters.moderationStatus);
    if (filters.projectStatus) params = params.set('projectStatus', filters.projectStatus);
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);
    if (filters.q) params = params.set('q', filters.q);

    return this.http
      .get<{ success: boolean; data: { items: FreelanceProjectRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/admin/projects`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  moderateProject(
    id: string,
    payload: { action: 'APPROVE' | 'REJECT' | 'HIDE' | 'RESTORE'; note?: string; version?: number }
  ): Observable<FreelanceProjectRecord> {
    return this.http
      .patch<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/admin/projects/${id}/moderate`,
        payload
      )
      .pipe(map((res) => res.data.project));
  }

  deleteProject(id: string): Observable<{ deleted: boolean; id: string }> {
    return this.http
      .delete<{ success: boolean; data: { deleted: boolean; id: string } }>(
        `${this.baseUrl}/admin/projects/${id}`
      )
      .pipe(map((res) => res.data));
  }

  // Phase 4.3: Freelancer Proposals
  submitProposal(
    projectId: string,
    payload: {
      proposedAmount: number;
      deliveryDays: number;
      coverLetter: string;
      portfolioIndices?: number[];
    }
  ): Observable<FreelancerProposalRecord> {
    return this.http
      .post<{ success: boolean; data: { proposal: FreelancerProposalRecord } }>(
        `${this.baseUrl}/projects/${projectId}/proposals`,
        payload
      )
      .pipe(map((res) => res.data.proposal));
  }

  listFreelancerProposals(filters: {
    status?: ProposalStatus | '';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: FreelancerProposalRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);
    if (filters.status) params = params.set('status', filters.status);

    return this.http
      .get<{ success: boolean; data: { items: FreelancerProposalRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/freelancer/proposals`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  withdrawProposal(id: string, version?: number): Observable<FreelancerProposalRecord> {
    return this.http
      .patch<{ success: boolean; data: { proposal: FreelancerProposalRecord } }>(
        `${this.baseUrl}/freelancer/proposals/${id}/withdraw`,
        version !== undefined ? { version } : {}
      )
      .pipe(map((res) => res.data.proposal));
  }

  reviseProposal(
    id: string,
    payload: {
      proposedAmount: number;
      deliveryDays: number;
      coverLetter: string;
      portfolioIndices?: number[];
      version?: number;
    }
  ): Observable<FreelancerProposalRecord> {
    return this.http
      .put<{ success: boolean; data: { proposal: FreelancerProposalRecord } }>(
        `${this.baseUrl}/freelancer/proposals/${id}/revise`,
        payload
      )
      .pipe(map((res) => res.data.proposal));
  }

  // Phase 4.3: Client Proposal Inbox & Acceptance
  listClientProjectProposals(
    projectId: string,
    filters: {
      status?: ProposalStatus | '';
      sort?: 'newest' | 'amount_asc' | 'amount_desc' | 'delivery_asc';
      page?: number;
      limit?: number;
    } = {}
  ): Observable<{
    project: {
      _id: string;
      title: string;
      slug: string;
      pricingType: ProjectPricingType;
      budgetMin: number;
      budgetMax: number;
      currency: FreelancerCurrency;
      projectStatus: ProjectLifecycleStatus;
      acceptedProposalId?: string | null;
    };
    items: ClientProposalRecord[];
    meta: PaginationMeta;
  }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);
    if (filters.status) params = params.set('status', filters.status);
    if (filters.sort) params = params.set('sort', filters.sort);

    return this.http
      .get<{
        success: boolean;
        data: {
          project: {
            _id: string;
            title: string;
            slug: string;
            pricingType: ProjectPricingType;
            budgetMin: number;
            budgetMax: number;
            currency: FreelancerCurrency;
            projectStatus: ProjectLifecycleStatus;
            acceptedProposalId?: string | null;
          };
          items: ClientProposalRecord[];
        };
        meta: PaginationMeta;
      }>(`${this.baseUrl}/client/projects/${projectId}/proposals`, { params })
      .pipe(
        map((res) => ({
          project: res.data.project,
          items: res.data.items,
          meta: res.meta
        }))
      );
  }

  shortlistProposal(
    id: string,
    payload: { note?: string; version?: number } = {}
  ): Observable<ClientProposalRecord> {
    return this.http
      .patch<{ success: boolean; data: { proposal: ClientProposalRecord } }>(
        `${this.baseUrl}/client/proposals/${id}/shortlist`,
        payload
      )
      .pipe(map((res) => res.data.proposal));
  }

  rejectProposal(
    id: string,
    payload: { note?: string; version?: number } = {}
  ): Observable<ClientProposalRecord> {
    return this.http
      .patch<{ success: boolean; data: { proposal: ClientProposalRecord } }>(
        `${this.baseUrl}/client/proposals/${id}/reject`,
        payload
      )
      .pipe(map((res) => res.data.proposal));
  }

  acceptProposal(
    id: string,
    payload: { note?: string; version?: number } = {}
  ): Observable<ClientProposalRecord> {
    return this.http
      .post<{ success: boolean; data: { proposal: ClientProposalRecord } }>(
        `${this.baseUrl}/client/proposals/${id}/accept`,
        payload
      )
      .pipe(map((res) => res.data.proposal));
  }

  // Phase 4.4: Active Project Workspace & Dispute Resolution
  getWorkspace(projectId: string): Observable<ProjectWorkspaceRecord> {
    return this.http
      .get<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}`
      )
      .pipe(map((res) => res.data.workspace));
  }

  postProgress(
    projectId: string,
    payload: { summary: string; links?: ProjectDeliverableLink[]; version?: number }
  ): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/progress`,
        payload
      )
      .pipe(map((res) => res.data.workspace));
  }

  requestCompletion(
    projectId: string,
    payload: { note: string; deliverables?: ProjectDeliverableLink[]; version?: number }
  ): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/request-completion`,
        payload
      )
      .pipe(map((res) => res.data.workspace));
  }

  confirmCompletion(projectId: string, version?: number): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/confirm-completion`,
        version !== undefined ? { version } : {}
      )
      .pipe(map((res) => res.data.workspace));
  }

  rejectCompletion(
    projectId: string,
    payload: { reason: string; version?: number }
  ): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/reject-completion`,
        payload
      )
      .pipe(map((res) => res.data.workspace));
  }

  extendDeadline(
    projectId: string,
    payload: { deadlineAt: string; reason?: string; version?: number }
  ): Observable<ProjectWorkspaceRecord> {
    return this.http
      .patch<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/extend-deadline`,
        payload
      )
      .pipe(map((res) => res.data.workspace));
  }

  requestCancellation(
    projectId: string,
    payload: { reason: string; version?: number }
  ): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/request-cancellation`,
        payload
      )
      .pipe(map((res) => res.data.workspace));
  }

  confirmCancellation(projectId: string, version?: number): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/confirm-cancellation`,
        version !== undefined ? { version } : {}
      )
      .pipe(map((res) => res.data.workspace));
  }

  openDispute(
    projectId: string,
    payload: { reason: string; version?: number }
  ): Observable<ProjectWorkspaceRecord> {
    return this.http
      .post<{ success: boolean; data: { workspace: ProjectWorkspaceRecord } }>(
        `${this.baseUrl}/workspace/${projectId}/dispute`,
        payload
      )
      .pipe(map((res) => res.data.workspace));
  }

  resolveDispute(
    projectId: string,
    payload: { outcome: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'; resolutionNote: string; version?: number }
  ): Observable<FreelanceProjectRecord> {
    return this.http
      .patch<{ success: boolean; data: { project: FreelanceProjectRecord } }>(
        `${this.baseUrl}/admin/projects/${projectId}/resolve-dispute`,
        payload
      )
      .pipe(map((res) => res.data.project));
  }

  // Phase 4.5: Double-Blind Ratings & Reviews
  getWorkspaceReviews(projectId: string): Observable<WorkspaceReviewsState> {
    return this.http
      .get<{ success: boolean; data: WorkspaceReviewsState }>(
        `${this.baseUrl}/workspace/${projectId}/reviews`
      )
      .pipe(map((res) => res.data));
  }

  submitProjectReview(
    projectId: string,
    payload: {
      rating: number;
      subRatings?: { communication?: number; quality?: number; timeliness?: number };
      comment: string;
      displayMode?: ReviewDisplayMode;
    }
  ): Observable<WorkspaceReviewsState> {
    return this.http
      .post<{ success: boolean; data: WorkspaceReviewsState }>(
        `${this.baseUrl}/workspace/${projectId}/reviews`,
        payload
      )
      .pipe(map((res) => res.data));
  }

  editPendingReview(
    projectId: string,
    reviewId: string,
    payload: {
      rating?: number;
      subRatings?: { communication?: number; quality?: number; timeliness?: number };
      comment?: string;
      displayMode?: ReviewDisplayMode;
      version?: number;
    }
  ): Observable<WorkspaceReviewsState> {
    return this.http
      .patch<{ success: boolean; data: WorkspaceReviewsState }>(
        `${this.baseUrl}/workspace/${projectId}/reviews/${reviewId}`,
        payload
      )
      .pipe(map((res) => res.data));
  }

  replyToPublishedReview(reviewId: string, replyText: string): Observable<unknown> {
    return this.http
      .post<{ success: boolean; data: unknown }>(`${this.baseUrl}/reviews/${reviewId}/reply`, {
        replyText
      })
      .pipe(map((res) => res.data));
  }

  flagPublishedReview(reviewId: string, reason: string): Observable<{ flagged: boolean }> {
    return this.http
      .post<{ success: boolean; data: { flagged: boolean } }>(
        `${this.baseUrl}/reviews/${reviewId}/flag`,
        { reason }
      )
      .pipe(map((res) => res.data));
  }

  listPublicFreelancerReviews(
    username: string,
    page = 1,
    limit = 10
  ): Observable<{ ratingAverage: number; ratingCount: number; items: PublicReviewRecord[]; meta: PaginationMeta }> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http
      .get<{
        success: boolean;
        data: { ratingAverage: number; ratingCount: number; items: PublicReviewRecord[] };
        meta: PaginationMeta;
      }>(`${this.baseUrl}/freelancers/${encodeURIComponent(username)}/reviews`, { params })
      .pipe(
        map((res) => ({
          ratingAverage: res.data.ratingAverage,
          ratingCount: res.data.ratingCount,
          items: res.data.items,
          meta: res.meta
        }))
      );
  }

  listAdminReviews(filters: {
    blindStatus?: ReviewBlindStatus | '';
    flaggedOnly?: boolean;
    countryCode?: string;
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: AdminReviewRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', filters.page ?? 1)
      .set('limit', filters.limit ?? 20);
    if (filters.blindStatus) params = params.set('blindStatus', filters.blindStatus);
    if (filters.flaggedOnly) params = params.set('flaggedOnly', 'true');
    if (filters.countryCode) params = params.set('countryCode', filters.countryCode);

    return this.http
      .get<{ success: boolean; data: { items: AdminReviewRecord[] }; meta: PaginationMeta }>(
        `${this.baseUrl}/admin/reviews`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  moderateReview(
    reviewId: string,
    action: 'HIDE' | 'RESTORE',
    reason: string
  ): Observable<{ id: string; blindStatus: ReviewBlindStatus }> {
    return this.http
      .patch<{ success: boolean; data: { id: string; blindStatus: ReviewBlindStatus } }>(
        `${this.baseUrl}/admin/reviews/${reviewId}/moderate`,
        { action, reason }
      )
      .pipe(map((res) => res.data));
  }

  deleteAdminReview(reviewId: string): Observable<{ deleted: boolean }> {
    return this.http
      .delete<{ success: boolean; data: { deleted: boolean } }>(
        `${this.baseUrl}/admin/reviews/${reviewId}`
      )
      .pipe(map((res) => res.data));
  }

  // Phase 4.7: Role Overview Dashboards (OD-41)
  getFreelancerOverview(): Observable<FreelancerOverviewData> {
    return this.http
      .get<{ success: boolean; data: FreelancerOverviewData }>(`${this.baseUrl}/freelancer/overview`)
      .pipe(map((res) => res.data));
  }

  getClientOverview(): Observable<ClientOverviewData> {
    return this.http
      .get<{ success: boolean; data: ClientOverviewData }>(`${this.baseUrl}/client/overview`)
      .pipe(map((res) => res.data));
  }
}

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
}

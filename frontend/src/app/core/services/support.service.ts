import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PaginationMeta } from './admin-owner.service';

export type SupportInquiryCategory =
  | 'GENERAL_SUPPORT'
  | 'OFFICIAL_SOURCE_CORRECTION'
  | 'PRIVACY_OR_LEGAL'
  | 'BUG_REPORT'
  | 'PARTNERSHIP';

export type SupportInquiryStatus =
  | 'NEW'
  | 'IN_REVIEW'
  | 'RESOLVED'
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'CLOSED';

export interface SupportInquiryRecord {
  _id: string;
  name: string;
  email: string;
  category: SupportInquiryCategory;
  portalCode: string;
  countryCode: string | null;
  referenceUrl: string | null;
  subject: string;
  message: string;
  status: SupportInquiryStatus;
  resolutionNote: string | null;
  handledBy?: { _id?: string; fullName: string; roleCode: string } | null;
  handledAt?: string | null;
  createdAt: string;
}

@Injectable({
  providedIn: 'root'
})
export class SupportService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  submitInquiry(payload: {
    name: string;
    email: string;
    category: SupportInquiryCategory;
    portalCode?: string;
    countryCode?: string | null;
    referenceUrl?: string | null;
    subject: string;
    message: string;
    honeypot?: string;
  }): Observable<{ id: string; referenceCode: string; status: string; category: string }> {
    return this.http
      .post<{
        success: boolean;
        data: { inquiry: { id: string; referenceCode: string; status: string; category: string } };
      }>(`${this.apiBaseUrl}/support/inquiries`, payload)
      .pipe(map((res) => res.data.inquiry));
  }

  listAdminInquiries(options: {
    status?: SupportInquiryStatus | '';
    category?: SupportInquiryCategory | '';
    page?: number;
    limit?: number;
  } = {}): Observable<{ items: SupportInquiryRecord[]; meta: PaginationMeta }> {
    let params = new HttpParams()
      .set('page', options.page ?? 1)
      .set('limit', options.limit ?? 20);
    if (options.status) params = params.set('status', options.status);
    if (options.category) params = params.set('category', options.category);

    return this.http
      .get<{ success: boolean; data: { items: SupportInquiryRecord[] }; meta: PaginationMeta }>(
        `${this.apiBaseUrl}/support/admin/inquiries`,
        { params }
      )
      .pipe(map((res) => ({ items: res.data.items, meta: res.meta })));
  }

  updateAdminInquiry(
    id: string,
    payload: { status: SupportInquiryStatus; resolutionNote?: string }
  ): Observable<SupportInquiryRecord> {
    return this.http
      .patch<{ success: boolean; data: { inquiry: SupportInquiryRecord } }>(
        `${this.apiBaseUrl}/support/admin/inquiries/${id}`,
        payload
      )
      .pipe(map((res) => res.data.inquiry));
  }
}

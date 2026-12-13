import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ResumeTemplateKey = 'CLASSIC' | 'MODERN' | 'MINIMAL';

export interface ResumeExperienceItem {
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  highlights: string;
}

export interface ResumeEducationItem {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
}

export interface ResumeProjectItem {
  name: string;
  summary: string;
  url: string | null;
}

export interface ResumeRecord {
  _id?: string;
  title: string;
  templateKey: ResumeTemplateKey;
  personalInfo: {
    fullName: string;
    headline: string;
    email: string;
    phone: string;
    locationLabel: string;
    portfolioUrl: string | null;
    linkedinUrl: string | null;
  };
  summary: string;
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  skills: string[];
  projects: ResumeProjectItem[];
  certifications: string[];
  languages: string[];
  isDefault: boolean;
  updatedAt?: string;
  __v?: number;
}

@Injectable({
  providedIn: 'root'
})
export class ToolsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/tools`;

  listResumes(): Observable<ResumeRecord[]> {
    return this.http
      .get<{ success: boolean; data: { items: ResumeRecord[] } }>(`${this.baseUrl}/resumes`)
      .pipe(map((res) => res.data.items));
  }

  createResume(payload: ResumeRecord): Observable<ResumeRecord> {
    return this.http
      .post<{ success: boolean; data: { resume: ResumeRecord } }>(`${this.baseUrl}/resumes`, payload)
      .pipe(map((res) => res.data.resume));
  }

  updateResume(id: string, payload: ResumeRecord & { version?: number }): Observable<ResumeRecord> {
    return this.http
      .put<{ success: boolean; data: { resume: ResumeRecord } }>(
        `${this.baseUrl}/resumes/${id}`,
        payload
      )
      .pipe(map((res) => res.data.resume));
  }

  setDefaultResume(id: string): Observable<ResumeRecord> {
    return this.http
      .patch<{ success: boolean; data: { resume: ResumeRecord } }>(
        `${this.baseUrl}/resumes/${id}/default`,
        {}
      )
      .pipe(map((res) => res.data.resume));
  }

  deleteResume(id: string): Observable<{ deleted: boolean }> {
    return this.http
      .delete<{ success: boolean; data: { deleted: boolean } }>(`${this.baseUrl}/resumes/${id}`)
      .pipe(map((res) => res.data));
  }
}

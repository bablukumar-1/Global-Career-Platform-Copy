import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type ResumeTemplateKey =
  | 'MODERN_PROFESSIONAL'
  | 'ATS_FRIENDLY'
  | 'MINIMAL'
  | 'FRESHER'
  | 'EXPERIENCED'
  | 'CORPORATE'
  | 'CREATIVE'
  | 'TWO_COLUMN'
  | 'CLASSIC'
  | 'MODERN';

export interface ResumeTemplateMeta {
  key: ResumeTemplateKey;
  label: string;
  tagline: string;
  atsFriendly: boolean;
  twoColumn: boolean;
  supportsPhoto: boolean;
  defaultPrimaryColor: string;
}

export const RESUME_TEMPLATE_CATALOG: ReadonlyArray<ResumeTemplateMeta> = [
  {
    key: 'MODERN_PROFESSIONAL',
    label: 'Modern Professional',
    tagline: 'Clean hierarchy with subtle accent header and crisp section dividers.',
    atsFriendly: true,
    twoColumn: false,
    supportsPhoto: true,
    defaultPrimaryColor: '#1e3a8a'
  },
  {
    key: 'ATS_FRIENDLY',
    label: 'ATS-Friendly',
    tagline: 'Strict single-column, text-first layout without photo for maximum parser clarity.',
    atsFriendly: true,
    twoColumn: false,
    supportsPhoto: false,
    defaultPrimaryColor: '#0f172a'
  },
  {
    key: 'MINIMAL',
    label: 'Minimal',
    tagline: 'Lightweight typography-led layout with generous whitespace.',
    atsFriendly: true,
    twoColumn: false,
    supportsPhoto: false,
    defaultPrimaryColor: '#334155'
  },
  {
    key: 'FRESHER',
    label: 'Fresher Resume',
    tagline: 'Highlights education, projects, internships, and core skills up front.',
    atsFriendly: true,
    twoColumn: false,
    supportsPhoto: true,
    defaultPrimaryColor: '#0f766e'
  },
  {
    key: 'EXPERIENCED',
    label: 'Experienced Professional',
    tagline: 'Emphasizes work history, measurable achievements, and leadership impact.',
    atsFriendly: true,
    twoColumn: false,
    supportsPhoto: true,
    defaultPrimaryColor: '#1d4ed8'
  },
  {
    key: 'CORPORATE',
    label: 'Corporate',
    tagline: 'Executive serif-accented structure tailored for enterprise & finance roles.',
    atsFriendly: true,
    twoColumn: false,
    supportsPhoto: true,
    defaultPrimaryColor: '#1e293b'
  },
  {
    key: 'CREATIVE',
    label: 'Creative Professional',
    tagline: 'Expressive accent band and project showcase for design & product roles.',
    atsFriendly: false,
    twoColumn: true,
    supportsPhoto: true,
    defaultPrimaryColor: '#6d28d9'
  },
  {
    key: 'TWO_COLUMN',
    label: 'Two-Column Professional',
    tagline: 'Balanced sidebar for skills, links, and certifications alongside main timeline.',
    atsFriendly: false,
    twoColumn: true,
    supportsPhoto: true,
    defaultPrimaryColor: '#0369a1'
  }
];

export interface ResumeExperienceItem {
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent?: boolean;
  highlights: string;
  achievements?: string;
}

export interface ResumeEducationItem {
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
  grade?: string;
}

export interface ResumeProjectItem {
  name: string;
  summary: string;
  technologies?: string[];
  url: string | null;
  githubUrl?: string | null;
  demoUrl?: string | null;
}

export interface ResumeCertificationItem {
  name: string;
  issuer: string;
  issueDate: string;
  credentialUrl: string | null;
}

export interface ResumeCustomLink {
  label: string;
  url: string;
}

export interface ResumeSkillProficiency {
  name: string;
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
}

export interface ResumeCustomSection {
  id: string;
  title: string;
  items: string[];
}

export interface ResumeDesignSettings {
  primaryColor: string;
  headingColor: string;
  textColor: string;
  fontFamily: 'NUNITO_SANS' | 'INTER' | 'GEORGIA' | 'SYSTEM_SANS';
  fontSize: 'COMPACT' | 'STANDARD' | 'COMFORTABLE';
  lineSpacing: 'TIGHT' | 'NORMAL' | 'RELAXED';
  showPhoto: boolean;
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
    country?: string;
    locationLabel: string;
    photoDataUrl?: string | null;
    portfolioUrl: string | null;
    linkedinUrl: string | null;
    githubUrl?: string | null;
    otherLinks?: ResumeCustomLink[];
  };
  summary: string;
  careerObjective?: string;
  strengths?: string[];
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  skills: string[];
  skillGroups?: {
    technical: string[];
    soft: string[];
    proficiencies: ResumeSkillProficiency[];
  };
  projects: ResumeProjectItem[];
  certifications: string[];
  certificationItems?: ResumeCertificationItem[];
  languages: string[];
  awards?: string[];
  achievements?: string[];
  volunteer?: string[];
  internships?: string[];
  publications?: string[];
  interests?: string[];
  referencesText?: string;
  customSections?: ResumeCustomSection[];
  designSettings?: ResumeDesignSettings;
  sectionOrder?: string[];
  hiddenSections?: string[];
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

  duplicateResume(id: string): Observable<ResumeRecord> {
    return this.http
      .post<{ success: boolean; data: { resume: ResumeRecord } }>(
        `${this.baseUrl}/resumes/${id}/duplicate`,
        {}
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

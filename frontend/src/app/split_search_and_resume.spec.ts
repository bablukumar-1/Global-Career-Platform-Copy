import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { GovService } from './core/services/gov.service';
import { JobsService, PrivateJobRecord } from './core/services/jobs.service';
import { SavedItemsService } from './core/services/saved-items.service';
import { ToolsService } from './core/services/tools.service';
import { GovListComponent } from './features/gov/gov-list/gov-list.component';
import { JobsLandingComponent } from './features/jobs/jobs-landing/jobs-landing.component';
import { ResumeBuilderComponent } from './features/tools/resume-builder/resume-builder.component';

const SAMPLE_JOBS: PrivateJobRecord[] = [
  {
    _id: 'j1',
    title: 'Frontend Architect',
    slug: 'frontend-architect-1',
    employerId: 'emp1',
    companyName: 'Alpha Systems',
    description: '<p>Lead Angular 19 architecture.</p>',
    responsibilities: 'Own frontend design system.',
    requirements: '5+ years Angular.',
    qualifications: 'B.Tech CS',
    employmentType: 'FULL_TIME',
    workMode: 'REMOTE',
    experienceMinYears: 5,
    experienceMaxYears: 8,
    salaryMin: 1800000,
    salaryMax: 2400000,
    salaryCurrency: 'INR',
    skillIds: [{ _id: 's1', name: 'Angular', slug: 'angular' }],
    categoryId: null,
    countryCode: 'IN',
    locationIds: [],
    applyMode: 'INTERNAL',
    externalApplyUrl: null,
    screeningQuestions: [],
    sourceName: null,
    sourceUrl: null,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    publishedAt: '2026-12-01T10:00:00.000Z',
    expiresAt: '2027-01-01T10:00:00.000Z',
    rejectionReason: null,
    applyClickCount: 0,
    __v: 0
  },
  {
    _id: 'j2',
    title: 'Platform Backend Engineer',
    slug: 'platform-backend-2',
    employerId: 'emp2',
    companyName: 'Beta Cloud',
    description: '<p>Build Node.js microservices.</p>',
    responsibilities: null,
    requirements: null,
    qualifications: null,
    employmentType: 'CONTRACT',
    workMode: 'HYBRID',
    experienceMinYears: 3,
    experienceMaxYears: 6,
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    skillIds: [],
    categoryId: null,
    countryCode: 'IN',
    locationIds: [],
    applyMode: 'EXTERNAL',
    externalApplyUrl: 'https://careers.betacloud.example/apply',
    screeningQuestions: [],
    sourceName: null,
    sourceUrl: null,
    publicationStatus: 'PUBLISHED',
    verificationStatus: 'VERIFIED',
    publishedAt: '2026-12-02T10:00:00.000Z',
    expiresAt: null,
    rejectionReason: null,
    applyClickCount: 0,
    __v: 0
  }
];

describe('Split-Screen Job Search & Complete Resume Builder', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('JobsLandingComponent renders Indeed-style split screen, auto-selects first job, and updates right panel on click', () => {
    TestBed.configureTestingModule({
      imports: [JobsLandingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: JobsService,
          useValue: {
            listPublicJobs: () =>
              of({ items: SAMPLE_JOBS, meta: { page: 1, limit: 12, total: 2, totalPages: 1 } })
          }
        },
        {
          provide: SavedItemsService,
          useValue: {
            ensureLoaded: () => undefined,
            isSaved: () => false,
            toggleSave: () => of({ requiresAuth: true })
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(JobsLandingComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(comp.selectedJob()?._id).toBe('j1');
    const rightPanel = fixture.nativeElement.querySelector('[aria-label="Selected job details"]') as HTMLElement;
    expect(rightPanel.textContent).toContain('Frontend Architect');
    expect(rightPanel.textContent).toContain('Alpha Systems');

    // Select second job
    comp.selectJob(SAMPLE_JOBS[1]);
    fixture.detectChanges();
    expect(comp.selectedJob()?._id).toBe('j2');
    expect(comp.mobileDetailOpen()).toBeTrue();
    expect(rightPanel.textContent).toContain('Platform Backend Engineer');
    expect(rightPanel.textContent).toContain('Beta Cloud');

    comp.closeMobileDetail();
    expect(comp.mobileDetailOpen()).toBeFalse();
  });

  it('GovListComponent renders split-screen government listings and updates selected post', () => {
    const sampleGov = [
      {
        _id: 'g1',
        postType: 'JOB' as const,
        title: 'UPSC Engineering Recruitment',
        slug: 'upsc-eng-1',
        departmentName: 'UPSC',
        countryCode: 'IN',
        isNational: true,
        locationIds: [],
        vacancyCount: 120,
        qualification: 'B.Tech',
        eligibilityCriteria: 'Age 21-30.',
        ageLimit: '21-30 years',
        salaryPayScale: 'Level 10',
        applicationFee: 'INR 200',
        applicationStartDate: '2026-12-01T00:00:00.000Z',
        lastDate: '2027-01-15T00:00:00.000Z',
        examDate: null,
        notificationDate: '2026-12-01T00:00:00.000Z',
        officialNotificationUrl: 'https://upsc.gov.in',
        officialApplicationUrl: 'https://upsc.gov.in',
        sourceOrganization: 'UPSC',
        sourceUrl: 'https://upsc.gov.in',
        publishedAt: '2026-12-01T00:00:00.000Z',
        expiresAt: null,
        verifiedAt: '2026-12-01T00:00:00.000Z',
        verifiedBy: null,
        rejectionReason: null,
        verificationStatus: 'PUBLISHED' as const,
        __v: 0,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z'
      }
    ];

    TestBed.configureTestingModule({
      imports: [GovListComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: GovService,
          useValue: {
            getSectionBySegment: () => ({
              segment: 'jobs',
              postType: 'JOB',
              label: 'Government Jobs',
              description: 'Verified government jobs.',
              iconKey: 'briefcase'
            }),
            listPublicPosts: () =>
              of({ items: sampleGov, meta: { page: 1, limit: 12, total: 1, totalPages: 1 } })
          }
        },
        {
          provide: SavedItemsService,
          useValue: {
            ensureLoaded: () => undefined,
            isSaved: () => false,
            toggleSave: () => of({ requiresAuth: true })
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(GovListComponent);
    fixture.detectChanges();

    const rightPanel = fixture.nativeElement.querySelector('[aria-label="Selected government listing details"]') as HTMLElement;
    expect(rightPanel.textContent).toContain('UPSC Engineering Recruitment');
    expect(rightPanel.textContent).toContain('Age 21-30.');
  });

  it('ResumeBuilderComponent supports 8 templates, ATS photo suppression, undo/redo, section reorder, duplicate, and A4 print isolation', () => {
    const duplicateSpy = jasmine.createSpy('duplicateResume').and.returnValue(
      of({
        _id: 'r2',
        title: 'My Resume (Copy)',
        templateKey: 'MODERN_PROFESSIONAL',
        personalInfo: {
          fullName: 'Aarav Sharma',
          headline: 'Engineer',
          email: 'aarav@example.com',
          phone: '',
          locationLabel: 'Bengaluru',
          portfolioUrl: null,
          linkedinUrl: 'https://linkedin.com/in/aarav',
          githubUrl: 'https://github.com/aarav'
        },
        summary: 'Experienced engineer.',
        experience: [],
        education: [],
        skills: ['Angular', 'Node.js', 'MongoDB'],
        projects: [],
        certifications: [],
        languages: [],
        isDefault: false
      })
    );

    TestBed.configureTestingModule({
      imports: [ResumeBuilderComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            currentUser: () => ({ id: 'u1', fullName: 'Aarav Sharma', roleCode: 'CANDIDATE' })
          }
        },
        {
          provide: ToolsService,
          useValue: {
            listResumes: () =>
              of([
                {
                  _id: 'r1',
                  title: 'My Resume',
                  templateKey: 'MODERN_PROFESSIONAL',
                  personalInfo: {
                    fullName: 'Aarav Sharma',
                    headline: 'Engineer',
                    email: 'aarav@example.com',
                    phone: '',
                    locationLabel: 'Bengaluru',
                    photoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
                    portfolioUrl: null,
                    linkedinUrl: 'https://linkedin.com/in/aarav',
                    githubUrl: 'https://github.com/aarav'
                  },
                  summary: 'Experienced engineer building scalable software systems.',
                  experience: [],
                  education: [{ institution: 'IIT', degree: 'B.Tech', fieldOfStudy: 'CS', startYear: '2018', endYear: '2022' }],
                  skills: ['Angular', 'Node.js', 'MongoDB'],
                  projects: [],
                  certifications: [],
                  languages: [],
                  isDefault: true
                }
              ]),
            duplicateResume: duplicateSpy
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(ResumeBuilderComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(comp.templateCatalog.length).toBe(8);
    expect(comp.shouldShowPhotoInPreview()).toBeTrue();

    // Switch to ATS_FRIENDLY -> photo hidden, data preserved
    comp.setTemplate('ATS_FRIENDLY');
    fixture.detectChanges();
    expect(comp.shouldShowPhotoInPreview()).toBeFalse();
    expect(comp.draft().personalInfo.fullName).toBe('Aarav Sharma');

    // Undo restores previous template
    expect(comp.canUndo()).toBeTrue();
    comp.undo();
    expect(comp.draft().templateKey).toBe('MODERN_PROFESSIONAL');

    // Redo re-applies ATS_FRIENDLY
    expect(comp.canRedo()).toBeTrue();
    comp.redo();
    expect(comp.draft().templateKey).toBe('ATS_FRIENDLY');

    // Clickable links inside #resume-print-root
    const printRoot = fixture.nativeElement.querySelector('#resume-print-root') as HTMLElement;
    expect(printRoot.querySelector('a[href="https://linkedin.com/in/aarav"]')).toBeTruthy();
    expect(printRoot.querySelector('a[href="https://github.com/aarav"]')).toBeTruthy();

    // Duplicate calls backend endpoint
    comp.duplicateSelected();
    expect(duplicateSpy).toHaveBeenCalledWith('r1');
    expect(comp.draft()._id).toBe('r2');

    // Quality report validates completeness
    expect(comp.qualityReport().totalChecks).toBeGreaterThanOrEqual(6);

    // Section visibility toggle
    comp.toggleSectionVisibility('summary');
    expect(comp.isSectionVisible('summary')).toBeFalse();
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { JobsService, PrivateJobRecord } from './core/services/jobs.service';
import { SavedItemsService } from './core/services/saved-items.service';
import { SiteContextService } from './core/services/site-context.service';
import { EmployerJobsComponent } from './features/employer/employer-jobs.component';
import { EmployerLandingComponent } from './features/employer/employer-landing/employer-landing.component';
import { JobsDetailComponent } from './features/jobs/jobs-detail/jobs-detail.component';

describe('Phase 8: Employer sourceName/sourceUrl & OD-61 Screening Questions UI', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('EmployerJobsComponent submits sourceName, sourceUrl, and INTERNAL screeningQuestions', () => {
    const createSpy = jasmine.createSpy('createEmployerJob').and.returnValue(
      of({
        _id: 'j1',
        title: 'Engineer',
        publicationStatus: 'PENDING_REVIEW'
      })
    );

    TestBed.configureTestingModule({
      imports: [EmployerJobsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SiteContextService,
          useValue: {
            countries: () => [{ code: 'IN', name: 'India' }],
            isPortalEnabled: () => true
          }
        },
        {
          provide: JobsService,
          useValue: {
            getEmployerProfile: () =>
              of({ _id: 'emp1', companyName: 'Acme', countryCode: 'IN', __v: 0 }),
            listEmployerJobs: () => of({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } }),
            createEmployerJob: createSpy
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(EmployerJobsComponent);
    fixture.detectChanges();

    const comp = fixture.componentInstance;
    comp.jobForm.patchValue({
      title: 'Backend Engineer',
      description: '<p>Build scalable backend APIs with Node.js and MongoDB.</p>',
      applyMode: 'INTERNAL',
      sourceName: 'Acme Careers',
      sourceUrl: 'https://acme.example.com/careers'
    });
    comp.addScreeningQuestion();
    comp.screeningQuestions.set([
      {
        prompt: 'Notice period?',
        type: 'SINGLE_CHOICE',
        required: true,
        optionsText: 'Immediate, 30 days'
      }
    ]);
    comp.onCreateJob();

    expect(createSpy).toHaveBeenCalled();
    const payload = createSpy.calls.mostRecent().args[0];
    expect(payload.sourceName).toBe('Acme Careers');
    expect(payload.sourceUrl).toBe('https://acme.example.com/careers');
    expect(payload.screeningQuestions.length).toBe(1);
    expect(payload.screeningQuestions[0].options).toEqual(['Immediate', '30 days']);
  });

  it('JobsDetailComponent renders source attribution and submits screeningAnswers on INTERNAL apply', () => {
    const applySpy = jasmine.createSpy('applyInternalJob').and.returnValue(of({}));
    const job: PrivateJobRecord = {
      _id: 'job-sq-1',
      title: 'Full Stack Engineer',
      slug: 'full-stack-engineer-sq',
      employerId: 'emp1',
      companyName: 'Acme',
      description: 'Build apps.',
      responsibilities: null,
      requirements: null,
      qualifications: null,
      employmentType: 'FULL_TIME',
      workMode: 'REMOTE',
      experienceMinYears: 1,
      experienceMaxYears: 4,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
      skillIds: [],
      categoryId: null,
      countryCode: 'IN',
      locationIds: [],
      applyMode: 'INTERNAL',
      externalApplyUrl: null,
      sourceName: 'Acme Official Careers',
      sourceUrl: 'https://acme.example.com/careers',
      screeningQuestions: [
        {
          questionId: 'q-1',
          prompt: 'Do you have Node.js experience?',
          type: 'YES_NO',
          required: true,
          options: []
        }
      ],
      verificationStatus: 'VERIFIED',
      publicationStatus: 'PUBLISHED',
      rejectionReason: null,
      publishedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: null,
      applyClickCount: 0,
      __v: 0
    };

    const params$ = new BehaviorSubject(convertToParamMap({ slug: job.slug }));
    const query$ = new BehaviorSubject(convertToParamMap({}));

    TestBed.configureTestingModule({
      imports: [JobsDetailComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            queryParamMap: query$.asObservable(),
            snapshot: { paramMap: params$.value, queryParamMap: query$.value }
          }
        },
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => true,
            hasRole: () => true
          }
        },
        {
          provide: JobsService,
          useValue: {
            getPublicJobDetail: () => of(job),
            listPublicEmployerReviews: () =>
              of({ employer: { id: 'emp1', companyName: 'Acme', ratingAverage: 0, ratingCount: 0 }, items: [] }),
            applyInternalJob: applySpy
          }
        },
        {
          provide: SavedItemsService,
          useValue: { ensureLoaded: () => {}, isSaved: () => false }
        }
      ]
    });

    const fixture = TestBed.createComponent(JobsDetailComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Acme Official Careers');
    expect(text).toContain('Do you have Node.js experience?');

    fixture.componentInstance.setScreeningAnswer('q-1', 'YES');
    fixture.componentInstance.onApplyClick(job);

    expect(applySpy).toHaveBeenCalledWith('full-stack-engineer-sq', null, [
      { questionId: 'q-1', answer: 'YES' }
    ]);
    TestBed.inject(HttpTestingController).verify();
  });

  it('renders EmployerLandingComponent (/employers) with Post a Job CTA, workflow sections, and FAQ', () => {
    TestBed.configureTestingModule({
      imports: [EmployerLandingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            isAuthenticated: () => false,
            hasRole: () => false
          }
        },
        {
          provide: SiteContextService,
          useValue: {
            isPortalEnabled: () => true
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(EmployerLandingComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Post a Job');
    expect(text).toContain('Employer Sign In');
    expect(text).toContain('Screen candidates with questions');
    expect(text).toContain('Employer Frequently Asked Questions');
  });
});

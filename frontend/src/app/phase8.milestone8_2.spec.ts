import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { JobsService, PrivateJobRecord } from './core/services/jobs.service';
import { SavedItemsService } from './core/services/saved-items.service';
import { SiteContextService } from './core/services/site-context.service';
import { LoginComponent } from './features/auth/login/login.component';
import { RegisterComponent } from './features/auth/register/register.component';
import { JobsDetailComponent } from './features/jobs/jobs-detail/jobs-detail.component';

const MOCK_INTERNAL_JOB: PrivateJobRecord = {
  _id: 'job-int-1',
  title: 'Platform Engineer',
  slug: 'platform-engineer-1',
  employerId: 'emp-1',
  companyName: 'Acme Global',
  description: 'Build reliable cloud infrastructure.',
  responsibilities: null,
  requirements: null,
  qualifications: null,
  employmentType: 'FULL_TIME',
  workMode: 'REMOTE',
  experienceMinYears: 2,
  experienceMaxYears: 5,
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  skillIds: [],
  categoryId: null,
  countryCode: 'US',
  locationIds: [],
  applyMode: 'INTERNAL',
  externalApplyUrl: null,
  verificationStatus: 'VERIFIED',
  publicationStatus: 'PUBLISHED',
  rejectionReason: null,
  publishedAt: '2026-01-01T00:00:00.000Z',
  expiresAt: null,
  applyClickCount: 0,
  __v: 0
};

describe('Phase 8.2: Job Application Auth Gate & Employer Reviews', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('redirects guest clicking Apply on INTERNAL or EXTERNAL job to /auth/login with returnUrl and intent', () => {
    const applySpy = jasmine.createSpy('applyInternalJob').and.returnValue(of({}));
    const clickSpy = jasmine.createSpy('recordApplyClick').and.returnValue(of({ applyClickCount: 1 }));
    const query$ = new BehaviorSubject(convertToParamMap({}));
    const params$ = new BehaviorSubject(convertToParamMap({ slug: MOCK_INTERNAL_JOB.slug }));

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
            isAuthenticated: () => false,
            hasRole: () => false
          }
        },
        {
          provide: JobsService,
          useValue: {
            getPublicJobDetail: () => of(MOCK_INTERNAL_JOB),
            listPublicEmployerReviews: () =>
              of({ employer: { id: 'emp-1', companyName: 'Acme Global', ratingAverage: 0, ratingCount: 0 }, items: [] }),
            applyInternalJob: applySpy,
            recordApplyClick: clickSpy
          }
        },
        {
          provide: SavedItemsService,
          useValue: {
            ensureLoaded: () => {},
            isSaved: () => false
          }
        }
      ]
    });

    const router = TestBed.inject(Router);
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);

    const fixture = TestBed.createComponent(JobsDetailComponent);
    fixture.detectChanges();

    const evt = new Event('click');
    spyOn(evt, 'preventDefault');
    fixture.componentInstance.onApplyClick(MOCK_INTERNAL_JOB, evt);

    expect(evt.preventDefault).toHaveBeenCalled();
    expect(navSpy).toHaveBeenCalledWith(['/auth/login'], {
      queryParams: {
        returnUrl: '/jobs/detail/platform-engineer-1',
        applyJobId: 'job-int-1',
        intent: 'apply'
      }
    });
    expect(applySpy).not.toHaveBeenCalled();

    // External job guest click also redirects and does not record apply-click
    const extJob: PrivateJobRecord = {
      ...MOCK_INTERNAL_JOB,
      _id: 'job-ext-1',
      slug: 'ext-job-1',
      applyMode: 'EXTERNAL',
      externalApplyUrl: 'https://example.com/apply'
    };
    fixture.componentInstance.onApplyClick(extJob, evt);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it('shows explicit confirmation prompt without auto-submitting when returning authenticated with intent=apply', () => {
    const applySpy = jasmine.createSpy('applyInternalJob').and.returnValue(of({}));
    const query$ = new BehaviorSubject(convertToParamMap({ intent: 'apply', applyJobId: 'job-int-1' }));
    const params$ = new BehaviorSubject(convertToParamMap({ slug: MOCK_INTERNAL_JOB.slug }));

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
            getPublicJobDetail: () => of(MOCK_INTERNAL_JOB),
            listPublicEmployerReviews: () =>
              of({ employer: { id: 'emp-1', companyName: 'Acme Global', ratingAverage: 4.5, ratingCount: 2 }, items: [] }),
            applyInternalJob: applySpy
          }
        },
        {
          provide: SavedItemsService,
          useValue: {
            ensureLoaded: () => {},
            isSaved: () => false
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(JobsDetailComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.applyResumePrompt()).toBeTrue();
    expect(applySpy).not.toHaveBeenCalled();
  });

  it('LoginComponent and RegisterComponent preserve safe returnUrl and reject protocol-relative URLs', () => {
    const loginSpy = jasmine.createSpy('login').and.returnValue(of({}));
    const registerSpy = jasmine.createSpy('register').and.returnValue(of({}));

    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                returnUrl: '/jobs/detail/platform-engineer-1',
                applyJobId: 'job-int-1',
                intent: 'apply'
              })
            }
          }
        },
        {
          provide: AuthService,
          useValue: { login: loginSpy }
        }
      ]
    });

    const router = TestBed.inject(Router);
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);
    const loginFixture = TestBed.createComponent(LoginComponent);
    loginFixture.detectChanges();

    loginFixture.componentInstance.form.setValue({
      email: 'cand@example.com',
      password: 'Password123!'
    });
    loginFixture.componentInstance.onSubmit();

    expect(navSpy).toHaveBeenCalledWith(['/jobs/detail/platform-engineer-1'], {
      queryParams: { applyJobId: 'job-int-1', intent: 'apply' }
    });

    TestBed.resetTestingModule();

    // Unsafe //evil.com returnUrl is stripped in RegisterComponent
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                returnUrl: '//evil.com/phish',
                intent: 'apply'
              })
            }
          }
        },
        {
          provide: AuthService,
          useValue: { register: registerSpy }
        },
        {
          provide: SiteContextService,
          useValue: { countries: () => [{ code: 'US', name: 'United States' }] }
        }
      ]
    });

    const regRouter = TestBed.inject(Router);
    const regNavSpy = spyOn(regRouter, 'navigate').and.resolveTo(true);
    const regFixture = TestBed.createComponent(RegisterComponent);
    regFixture.detectChanges();

    regFixture.componentInstance.form.setValue({
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      role: 'CANDIDATE',
      countryCode: 'US',
      password: 'Password123!'
    });
    regFixture.componentInstance.confirmPassword.set('Password123!');
    regFixture.componentInstance.onSubmit();

    expect(regNavSpy).toHaveBeenCalledWith(['/auth/login'], {
      queryParams: { intent: 'apply', registered: '1' }
    });
    TestBed.inject(HttpTestingController).verify();
  });
});

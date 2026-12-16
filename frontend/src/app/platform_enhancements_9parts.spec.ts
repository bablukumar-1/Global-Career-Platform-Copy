import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';
import { I18nService } from './core/services/i18n.service';
import { JobsService, PrivateJobRecord } from './core/services/jobs.service';
import { EN_MESSAGES } from './core/i18n/en';
import { HI_MESSAGES } from './core/i18n/hi';
import { LikedJobsService } from './core/services/liked-jobs.service';
import { SavedItemsService } from './core/services/saved-items.service';
import { ThemeService } from './core/services/theme.service';
import { RegisterComponent } from './features/auth/register/register.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { DashboardLikedJobsComponent } from './features/dashboard/liked-jobs/dashboard-liked-jobs.component';
import { JobsLandingComponent } from './features/jobs/jobs-landing/jobs-landing.component';
import { HeaderComponent } from './shared/components/header/header.component';
import { RichTextPipe } from './shared/pipes/rich-text.pipe';

const SAMPLE_JOB: PrivateJobRecord = {
  _id: 'job-1',
  title: 'Java Backend Engineer',
  slug: 'java-backend-engineer-1',
  employerId: 'emp-1',
  companyName: 'Sunrise Tech',
  description: '&lt;ul&gt;&lt;li&gt;&lt;p&gt;Develop and maintain enterprise applications using Java&lt;/p&gt;&lt;/li&gt;&lt;/ul&gt;<script>alert(1)</script>',
  responsibilities: '<p>Build REST APIs</p>',
  requirements: '<ul><li>3+ years Java</li></ul>',
  qualifications: '<p>B.Tech</p>',
  employmentType: 'FULL_TIME',
  workMode: 'HYBRID',
  experienceMinYears: 3,
  experienceMaxYears: 6,
  salaryMin: 80000,
  salaryMax: 120000,
  salaryCurrency: 'INR',
  salaryPeriod: 'MONTHLY',
  salaryVisible: true,
  skillIds: [{ _id: 'sk1', name: 'Java', slug: 'java' }],
  categoryId: null,
  countryCode: 'IN',
  stateRegion: 'Karnataka',
  city: 'Bengaluru',
  workLocation: 'Tech Park',
  locationIds: [],
  applyMode: 'INTERNAL',
  externalApplyUrl: null,
  screeningQuestions: [],
  sourceName: null,
  sourceUrl: null,
  publicationStatus: 'PUBLISHED',
  verificationStatus: 'VERIFIED',
  publishedAt: '2026-12-10T00:00:00.000Z',
  expiresAt: null,
  rejectionReason: null,
  applyClickCount: 0,
  __v: 0
};

describe('Platform Enhancements (Parts 1-9)', () => {
  afterEach(() => {
    try {
      const i18n = TestBed.inject(I18nService);
      i18n.setLanguage('en');
    } catch {
      // Ignore if TestBed not initialized
    }
    localStorage.removeItem('gljf_lang');
    localStorage.removeItem('gljf_lang_guest');
    localStorage.removeItem('gljf_lang_active');
    localStorage.removeItem('gcp_theme_guest');
    localStorage.removeItem('gcp_theme_active');
    document.documentElement.classList.remove('dark');
    document.documentElement.lang = 'en';
  });
  afterEach(() => {
    localStorage.removeItem('gljf_lang');
    TestBed.resetTestingModule();
  });

  it('RichTextPipe renders escaped/raw HTML lists cleanly and strips XSS scripts', () => {
    TestBed.configureTestingModule({ providers: [RichTextPipe] });
    const pipe = TestBed.inject(RichTextPipe);
    const rendered = pipe.transform(SAMPLE_JOB.description) as any;
    const htmlStr = rendered.changingThisBreaksApplicationSecurity as string;
    expect(htmlStr).toContain('<ul>');
    expect(htmlStr).toContain('<li>');
    expect(htmlStr).toContain('Develop and maintain enterprise applications using Java');
    expect(htmlStr).not.toContain('<script>');
    expect(htmlStr).not.toContain('alert(1)');
  });

  it('I18nService defaults to English, switches to Hindi, persists preference, and updates HeaderComponent', () => {
    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });

    const i18n = TestBed.inject(I18nService);
    expect(i18n.currentLang()).toBe('en');

    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Private Jobs');

    i18n.setLanguage('hi');
    fixture.detectChanges();
    expect(localStorage.getItem('gljf_lang')).toBe('hi');
    expect(fixture.nativeElement.textContent).toContain('प्राइवेट नौकरियां');
  });

  it('JobsLandingComponent supports bookmark Save, heart Like, rich-text formatting, and Hindi original-language note', () => {
    const toggleLikeSpy = jasmine.createSpy('toggleLike').and.returnValue(of({ liked: true }));
    const toggleSaveSpy = jasmine.createSpy('toggleSave').and.returnValue(of({ saved: true }));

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
              of({ items: [SAMPLE_JOB], meta: { page: 1, limit: 12, total: 1, totalPages: 1 } }),
            autocomplete: () => of([{ label: 'Java', value: 'Java', kind: 'skill' }])
          }
        },
        {
          provide: SavedItemsService,
          useValue: { ensureLoaded: () => undefined, isSaved: () => false, toggleSave: toggleSaveSpy }
        },
        {
          provide: LikedJobsService,
          useValue: { ensureLoaded: () => undefined, isLiked: () => false, toggleLike: toggleLikeSpy }
        }
      ]
    });

    const i18n = TestBed.inject(I18nService);
    i18n.setLanguage('hi');

    const fixture = TestBed.createComponent(JobsLandingComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Develop and maintain enterprise applications using Java');
    expect(text).not.toContain('<ul><li>');
    expect(text).toContain('मूल भाषा (अंग्रेजी)');
    expect(text).toContain('/mo');

    const likeBtn = fixture.nativeElement.querySelector('button[aria-label="Like job"]') as HTMLButtonElement;
    expect(likeBtn).toBeTruthy();
    likeBtn.click();
    expect(toggleLikeSpy).toHaveBeenCalledWith('job-1');
  });

  it('RegisterComponent redirects EMPLOYER automatically to /employer/jobs after auto-login', () => {
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            register: () =>
              of({
                id: 'emp-u1',
                email: 'emp@example.com',
                fullName: 'Sunrise Tech',
                roleCode: 'EMPLOYER',
                countryCode: 'IN',
                delegatedPermissions: [],
                delegatedScope: { portals: [], countries: [] },
                isEmailVerified: false,
                status: 'ACTIVE'
              })
          }
        }
      ]
    });

    const router = TestBed.inject(Router);
    const navSpy = spyOn(router, 'navigate').and.resolveTo(true);

    const fixture = TestBed.createComponent(RegisterComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    comp.form.patchValue({
      fullName: 'Sunrise Tech',
      email: 'emp@example.com',
      role: 'EMPLOYER',
      password: 'Password123'
    });
    comp.confirmPassword.set('Password123');
    comp.onSubmit();

    expect(navSpy).toHaveBeenCalledWith(['/employer/jobs']);
  });

  it('Candidate Dashboard uses compact top navigation and registers /dashboard/liked-jobs route', () => {
    const likedRoute = routes.find((r) => r.path === 'dashboard/liked-jobs');
    expect(likedRoute).toBeTruthy();

    TestBed.configureTestingModule({
      imports: [DashboardComponent, DashboardLikedJobsComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({
              id: 'c1',
              fullName: 'Aarav',
              email: 'aarav@example.com',
              roleCode: 'CANDIDATE',
              status: 'ACTIVE'
            }),
            logout: () => of(void 0)
          }
        },
        {
          provide: LikedJobsService,
          useValue: {
            listMine: () => of({ items: [], likedJobIds: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } }),
            toggleLike: () => of({ liked: false })
          }
        }
      ]
    });

    const dashFixture = TestBed.createComponent(DashboardComponent);
    dashFixture.detectChanges();
    const nav = dashFixture.nativeElement.querySelector('nav[aria-label="Candidate dashboard sections"]') as HTMLElement;
    expect(nav).toBeTruthy();
    expect(nav.textContent).toContain('Liked Jobs');
    expect(nav.textContent).toContain('Resumes');
    expect(nav.textContent).toContain('Account Settings');
  });

  it('persists role-specific Dark Mode across logout/login and translates complete job portal keys to Hindi', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    });
    const authService = TestBed.inject(AuthService);
    const themeService = TestBed.inject(ThemeService);
    const i18n = TestBed.inject(I18nService);

    localStorage.removeItem('gcp_theme_guest');
    localStorage.removeItem('gcp_theme_user_owner-1');
    localStorage.removeItem('gcp_theme_user_cand-1');

    // Owner sets Dark Mode
    authService.setSession('tok-owner', {
      id: 'owner-1',
      email: 'owner@example.com',
      fullName: 'Owner',
      phone: null,
      roleCode: 'OWNER',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'US',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    themeService.setTheme('dark');
    expect(themeService.isDark()).toBeTrue();

    // Logout -> guest remains light
    authService.clearSession();
    TestBed.flushEffects();
    expect(themeService.isDark()).toBeFalse();

    // Candidate logs in -> light, Owner logs back in -> dark restored
    authService.setSession('tok-cand', {
      id: 'cand-1',
      email: 'cand@example.com',
      fullName: 'Candidate',
      phone: null,
      roleCode: 'CANDIDATE',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'IN',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    expect(themeService.isDark()).toBeFalse();

    authService.setSession('tok-owner', {
      id: 'owner-1',
      email: 'owner@example.com',
      fullName: 'Owner',
      phone: null,
      roleCode: 'OWNER',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'US',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    expect(themeService.isDark()).toBeTrue();

    // Hindi job portal keys
    i18n.setLanguage('hi');
    expect(i18n.t('jobs.workMode')).toBe('कार्य प्रणाली');
    expect(i18n.t('jobs.employmentType')).toBe('रोजगार का प्रकार');
    expect(i18n.t('gov.eligibility')).toBe('पात्रता और योग्यता');
    expect(i18n.t('status.SUBMITTED')).toBe('जमा किया गया');

    // Cleanup
    i18n.setLanguage('en');
    authService.clearSession();
    TestBed.flushEffects();
    themeService.setTheme('light');
    localStorage.removeItem('gcp_theme_guest');
    localStorage.removeItem('gcp_theme_user_owner-1');
    localStorage.removeItem('gcp_theme_user_cand-1');
    localStorage.removeItem('gcp_theme_active');
    localStorage.removeItem('gljf_lang');
  });

  it('has complete EN/HI dictionary parity, isolates language per user/guest, and translates statuses and API errors', () => {
    const enKeys = Object.keys(EN_MESSAGES);
    const missingHi = enKeys.filter((k) => !HI_MESSAGES[k] || !HI_MESSAGES[k].trim());
    expect(missingHi).toEqual([]);

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)]
    });
    const authService = TestBed.inject(AuthService);
    const i18n = TestBed.inject(I18nService);

    localStorage.removeItem('gljf_lang_guest');
    localStorage.removeItem('gljf_lang_user_u1');
    localStorage.removeItem('gljf_lang_user_u2');
    localStorage.removeItem('gljf_lang');
    localStorage.removeItem('gljf_lang_active');

    authService.clearSession();
    TestBed.flushEffects();
    expect(i18n.currentLang()).toBe('en');

    // User 1 sets Hindi
    authService.setSession('t1', {
      id: 'u1',
      email: 'u1@example.com',
      fullName: 'User One',
      phone: null,
      roleCode: 'CANDIDATE',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'IN',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    i18n.setLanguage('hi');
    expect(i18n.tStatus('SHORTLISTED')).toBe('शॉर्टलिस्टेड');
    expect(i18n.tError('Invalid credentials')).toContain('ईमेल या पासवर्ड');

    // User 2 defaults to English
    authService.setSession('t2', {
      id: 'u2',
      email: 'u2@example.com',
      fullName: 'User Two',
      phone: null,
      roleCode: 'EMPLOYER',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'US',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    expect(i18n.currentLang()).toBe('en');
    expect(i18n.tStatus('SHORTLISTED')).toBe('Shortlisted');

    // User 1 logs back in -> Hindi restored
    authService.setSession('t1', {
      id: 'u1',
      email: 'u1@example.com',
      fullName: 'User One',
      phone: null,
      roleCode: 'CANDIDATE',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'IN',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    expect(i18n.currentLang()).toBe('hi');

    // Cleanup
    i18n.setLanguage('en');
    authService.clearSession();
    TestBed.flushEffects();
    localStorage.removeItem('gljf_lang_guest');
    localStorage.removeItem('gljf_lang_user_u1');
    localStorage.removeItem('gljf_lang_user_u2');
    localStorage.removeItem('gljf_lang');
    localStorage.removeItem('gljf_lang_active');
  });
});

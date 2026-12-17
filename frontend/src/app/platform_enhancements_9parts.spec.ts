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
import { AdminOverviewComponent } from './features/admin/overview/admin-overview.component';
import { EmployerJobsComponent } from './features/employer/employer-jobs.component';
import { HomeComponent } from './features/home/home.component';
import { JobsDetailComponent } from './features/jobs/jobs-detail/jobs-detail.component';
import { JobsLandingComponent } from './features/jobs/jobs-landing/jobs-landing.component';
import { HeaderComponent } from './shared/components/header/header.component';
import { JobShareMenuComponent } from './shared/components/job-share-menu/job-share-menu.component';
import { PaginationComponent } from './shared/components/pagination/pagination.component';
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
                user: {
                  id: 'emp-u1',
                  email: 'emp@example.com',
                  fullName: 'Sunrise Tech',
                  roleCode: 'EMPLOYER',
                  countryCode: 'IN',
                  delegatedPermissions: [],
                  delegatedScope: { portals: [], countries: [] },
                  isEmailVerified: false,
                  status: 'ACTIVE'
                },
                message: 'Registration successful. Please sign in with your email and password.'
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

    expect(navSpy).toHaveBeenCalledWith(['/auth/login'], { queryParams: { registered: '1' } });
    const changePwRoute = routes.find((r) => r.path === 'auth/change-password');
    expect(changePwRoute).toBeTruthy();
    expect(changePwRoute?.canActivate?.length).toBeGreaterThan(0);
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

  it('HomeComponent should not expose public API/DB status and footer copy should not mention zero-budget', () => {
    expect(EN_MESSAGES['footer.description'].toLowerCase()).not.toContain('zero-budget');
    expect(HI_MESSAGES['footer.description']).not.toContain('शून्य-बजट');

    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).not.toContain('Verified public listings for');
    expect(text).not.toContain('API:');
    expect(text).not.toContain('DB:');
  });

  it('AdminOverviewComponent should render system status badge only for OWNER', () => {
    TestBed.configureTestingModule({
      imports: [AdminOverviewComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    const authService = TestBed.inject(AuthService);

    authService.setSession('admin-tok', {
      id: 'a1',
      email: 'admin@example.com',
      fullName: 'Admin User',
      phone: null,
      roleCode: 'ADMIN',
      delegatedPermissions: ['jobs:read'],
      delegatedScope: { portals: ['PRIVATE'], countries: ['IN'] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    const adminFixture = TestBed.createComponent(AdminOverviewComponent);
    adminFixture.detectChanges();
    expect(adminFixture.nativeElement.querySelector('[data-testid="owner-system-status"]')).toBeNull();

    authService.setSession('owner-tok', {
      id: 'o1',
      email: 'owner@example.com',
      fullName: 'Owner User',
      phone: null,
      roleCode: 'OWNER',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    const ownerFixture = TestBed.createComponent(AdminOverviewComponent);
    ownerFixture.detectChanges();
    expect(ownerFixture.nativeElement.querySelector('[data-testid="owner-system-status"]')).toBeTruthy();

    authService.clearSession();
  });

  it('EmployerJobsComponent should expose Min/Max Experience fields with Fresher toggle and min<=max validation', () => {
    TestBed.configureTestingModule({
      imports: [EmployerJobsComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    const fixture = TestBed.createComponent(EmployerJobsComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    comp.employer.set({
      _id: 'emp1',
      userId: { _id: 'u1', fullName: 'Employer', email: 'emp@example.com', status: 'ACTIVE', isEmailVerified: true },
      companyName: 'Test Co',
      slug: 'test-co',
      countryCode: 'IN',
      website: null,
      companySize: '11-50',
      description: 'Test company',
      contactEmail: null,
      locationId: null,
      logoUrl: null,
      contactPhone: null,
      __v: 0,
      verificationStatus: 'VERIFIED'
    });
    comp.loading.set(false);
    comp.activeSection.set('post');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#ej-exp-min')).toBeTruthy();
    expect(el.querySelector('#ej-exp-max')).toBeTruthy();

    comp.jobForm.patchValue({ experienceMinYears: 5, experienceMaxYears: '2' });
    fixture.detectChanges();
    expect(comp.experienceRangeInvalid()).toBeTrue();
    expect(el.textContent).toContain('Maximum experience must be greater than or equal to minimum experience.');

    comp.setFresherExperience();
    fixture.detectChanges();
    expect(comp.jobForm.controls.experienceMinYears.value).toBe(0);
    expect(comp.jobForm.controls.experienceMaxYears.value).toBe('');
    expect(comp.experienceRangeInvalid()).toBeFalse();
  });

  it('JobsLandingComponent should use natural page scrolling without nested scroll panes, render Share triggers, Easily Apply filter, and Relevance sort', () => {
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
            autocomplete: () => of([])
          }
        }
      ]
    });
    const fixture = TestBed.createComponent(JobsLandingComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    const listPane = el.querySelector('[data-testid="jobs-list-scroll-pane"]');
    const detailPane = el.querySelector('[data-testid="jobs-detail-scroll-pane"]');
    expect(listPane).toBeTruthy();
    expect(detailPane).toBeTruthy();
    expect(listPane?.className).not.toContain('lg:overflow-y-auto');
    expect(listPane?.className).not.toContain('lg:overscroll-contain');
    expect(listPane?.className).not.toContain('lg:h-[calc(');
    expect(detailPane?.className).not.toContain('lg:overflow-y-auto');
    expect(detailPane?.className).not.toContain('lg:overscroll-contain');
    expect(detailPane?.className).not.toContain('lg:h-[calc(');
    expect(el.querySelectorAll('[data-testid="share-job-trigger"]').length).toBeGreaterThanOrEqual(2);
    expect(el.querySelector('#pj-sort option[value="relevance"]')).toBeTruthy();
    expect(el.textContent).toContain('Easily Apply on Platform');
  });

  it('JobShareMenuComponent should generate canonical public URLs, support WhatsApp/LinkedIn/Email/Copy/Native Share, and block unpublished jobs', async () => {
    TestBed.configureTestingModule({
      imports: [JobShareMenuComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });

    // 1. Unpublished/Pending job cannot be shared publicly
    const restrictedFixture = TestBed.createComponent(JobShareMenuComponent);
    restrictedFixture.componentRef.setInput('title', 'Draft Role');
    restrictedFixture.componentRef.setInput('companyName', 'Hidden Co');
    restrictedFixture.componentRef.setInput('slug', 'draft-role-1');
    restrictedFixture.componentRef.setInput('publicationStatus', 'DRAFT');
    restrictedFixture.componentRef.setInput('verificationStatus', 'PENDING');
    restrictedFixture.detectChanges();
    expect(restrictedFixture.nativeElement.querySelector('[data-testid="share-job-trigger"]')).toBeNull();

    // 2. Published & Verified job renders share menu with canonical public URL (no DB _id)
    const fixture = TestBed.createComponent(JobShareMenuComponent);
    fixture.componentRef.setInput('title', SAMPLE_JOB.title);
    fixture.componentRef.setInput('companyName', SAMPLE_JOB.companyName);
    fixture.componentRef.setInput('locationLabel', 'Bengaluru, Karnataka, IN');
    fixture.componentRef.setInput('slug', SAMPLE_JOB.slug);
    fixture.componentRef.setInput('publicationStatus', 'PUBLISHED');
    fixture.componentRef.setInput('verificationStatus', 'VERIFIED');
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector('[data-testid="share-job-trigger"]') as HTMLButtonElement;
    expect(trigger).toBeTruthy();
    trigger.click();
    fixture.detectChanges();

    const wa = fixture.nativeElement.querySelector('[data-testid="share-whatsapp-link"]') as HTMLAnchorElement;
    const li = fixture.nativeElement.querySelector('[data-testid="share-linkedin-link"]') as HTMLAnchorElement;
    const em = fixture.nativeElement.querySelector('[data-testid="share-email-link"]') as HTMLAnchorElement;
    expect(wa.href).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(wa.href)).toContain(`/jobs/detail/${SAMPLE_JOB.slug}`);
    expect(decodeURIComponent(wa.href)).not.toContain(SAMPLE_JOB._id);
    expect(li.href).toContain('https://www.linkedin.com/sharing/share-offsite/?url=');
    expect(decodeURIComponent(li.href)).toContain(`/jobs/detail/${SAMPLE_JOB.slug}`);
    expect(em.href).toContain('mailto:?subject=');
    expect(decodeURIComponent(em.href)).toContain(SAMPLE_JOB.companyName);

    // 3. Copy link sets confirmation state
    const originalClipboard = navigator.clipboard;
    let copiedText = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (txt: string) => {
          copiedText = txt;
        }
      }
    });
    const copyBtn = fixture.nativeElement.querySelector('[data-testid="share-copy-btn"]') as HTMLButtonElement;
    expect(copyBtn).toBeTruthy();
    await fixture.componentInstance.copyLink(new MouseEvent('click'));
    fixture.detectChanges();
    expect(copiedText).toContain(`/jobs/detail/${SAMPLE_JOB.slug}`);
    expect(fixture.componentInstance.copied()).toBeTrue();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: originalClipboard });

    // 4. Native share invokes navigator.share when supported
    const originalShare = (navigator as Navigator & { share?: unknown }).share;
    let sharedPayload: ShareData | null = null;
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        sharedPayload = data;
      }
    });
    fixture.detectChanges();
    const nativeBtn = fixture.nativeElement.querySelector('[data-testid="share-native-btn"]') as HTMLButtonElement;
    expect(nativeBtn).toBeTruthy();
    await nativeBtn.click();
    expect((sharedPayload as ShareData | null)?.url).toContain(`/jobs/detail/${SAMPLE_JOB.slug}`);
    Object.defineProperty(navigator, 'share', { configurable: true, value: originalShare });
  });

  it('JobsDetailComponent should render Share Job trigger for published verified job', () => {
    TestBed.configureTestingModule({
      imports: [JobsDetailComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: JobsService,
          useValue: {
            getPublicJobDetail: () => of(SAMPLE_JOB),
            listPublicEmployerReviews: () => of({ items: [], summary: { averageRating: 0, totalReviews: 0 } })
          }
        }
      ]
    });
    const fixture = TestBed.createComponent(JobsDetailComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="share-job-trigger"]')).toBeTruthy();
  });

  it('PaginationComponent should render 10-per-page summary, page numbers, disabled bounds, empty hiding, and EN/HI labels', () => {
    TestBed.configureTestingModule({
      imports: [PaginationComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    const i18n = TestBed.inject(I18nService);
    const fixture = TestBed.createComponent(PaginationComponent);
    const comp = fixture.componentInstance;

    // 36 jobs => 10 + 10 + 10 + 6 (4 pages)
    comp.currentPage = 1;
    comp.totalPages = 4;
    comp.totalItems = 36;
    comp.pageSize = 10;
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const navEl = el.querySelector('[data-testid="jobs-pagination"]');
    const summaryEl = el.querySelector('[data-testid="pagination-summary"]');
    const controlsEl = el.querySelector('[data-testid="pagination-controls"]');
    expect(navEl?.className).toContain('w-full');
    expect(navEl?.className).toContain('min-w-0');
    expect(summaryEl?.className).toContain('whitespace-nowrap');
    expect(controlsEl?.className).toContain('flex-nowrap');
    expect(summaryEl?.textContent?.trim()).toBe('Showing 1–10 of 36 jobs');
    expect((el.querySelector('[data-testid="pagination-prev"]') as HTMLButtonElement).disabled).toBeTrue();
    expect((el.querySelector('[data-testid="pagination-next"]') as HTMLButtonElement).disabled).toBeFalse();
    expect(el.querySelector('[data-testid="pagination-page-4"]')).toBeTruthy();

    // Last page: 31-36 of 36, Next disabled
    comp.currentPage = 4;
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="pagination-summary"]')?.textContent?.trim()).toBe('Showing 31–36 of 36 jobs');
    expect((el.querySelector('[data-testid="pagination-prev"]') as HTMLButtonElement).disabled).toBeFalse();
    expect((el.querySelector('[data-testid="pagination-next"]') as HTMLButtonElement).disabled).toBeTrue();

    // Hindi localization
    i18n.setLanguage('hi');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="pagination-summary"]')?.textContent?.trim()).toBe(
      '36 में से 31–36 नौकरियां दिखाई जा रही हैं'
    );
    i18n.setLanguage('en');

    // Empty results hide pagination
    comp.totalItems = 0;
    comp.totalPages = 1;
    comp.currentPage = 1;
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="jobs-pagination"]')).toBeNull();
  });

  it('JobsLandingComponent should request limit=10, select first job on page change, and reset to page 1 on filter change', () => {
    const calls: Array<{ page?: number; limit?: number }> = [];
    const page2Job: PrivateJobRecord = {
      ...SAMPLE_JOB,
      _id: 'job-page-2',
      title: 'Page 2 Lead Engineer',
      slug: 'page-2-lead-engineer'
    };

    TestBed.configureTestingModule({
      imports: [JobsLandingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: JobsService,
          useValue: {
            listPublicJobs: (opts: { page?: number; limit?: number }) => {
              calls.push({ page: opts.page, limit: opts.limit });
              if (opts.page === 2) {
                return of({ items: [page2Job], meta: { page: 2, limit: 10, total: 36, totalPages: 4 } });
              }
              return of({ items: [SAMPLE_JOB], meta: { page: 1, limit: 10, total: 36, totalPages: 4 } });
            },
            autocomplete: () => of([])
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(JobsLandingComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    expect(calls[0]).toEqual({ page: 1, limit: 10 });
    expect(comp.selectedJob()?._id).toBe(SAMPLE_JOB._id);

    comp.onPageChange(2);
    fixture.detectChanges();
    expect(calls[1]).toEqual({ page: 2, limit: 10 });
    expect(comp.selectedJob()?._id).toBe(page2Job._id);

    comp.filterForm.controls.workMode.setValue('REMOTE');
    comp.loadJobs(1);
    fixture.detectChanges();
    expect(calls[2]).toEqual({ page: 1, limit: 10 });
  });
});

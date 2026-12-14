import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AdminOwnerService } from './core/services/admin-owner.service';
import { AlertService } from './core/services/alert.service';
import { AuthService } from './core/services/auth.service';
import { JobsService } from './core/services/jobs.service';
import { LocationService } from './core/services/location.service';
import { SeoService } from './core/services/seo.service';
import { SiteContextService } from './core/services/site-context.service';
import { TaxonomyService } from './core/services/taxonomy.service';
import { AboutComponent } from './features/about/about.component';
import { AdminManagementComponent } from './features/admin/admins/admin-management.component';
import { AlertsHubComponent } from './features/alerts/alerts-hub.component';
import { ForgotPasswordComponent } from './features/auth/forgot-password/forgot-password.component';
import { LoginComponent } from './features/auth/login/login.component';
import { RegisterComponent } from './features/auth/register/register.component';
import { ResetPasswordComponent } from './features/auth/reset-password/reset-password.component';
import { JobsLandingComponent } from './features/jobs/jobs-landing/jobs-landing.component';
import { LegalPageComponent } from './features/legal/legal-page.component';

describe('Complete UI/UX Enhancement: Auth Two-Panel, Password Toggles, Filters & Infinite Scroll', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('LoginComponent toggles #login-password visibility without clearing input', () => {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { login: () => of({}) } }
      ]
    });

    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('#login-password') as HTMLInputElement;
    expect(input.type).toBe('password');

    fixture.componentInstance.form.controls.password.setValue('MySecret123');
    const toggleBtn = fixture.nativeElement.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    toggleBtn.click();
    fixture.detectChanges();

    expect(input.type).toBe('text');
    expect(fixture.componentInstance.form.controls.password.value).toBe('MySecret123');
    expect(fixture.nativeElement.querySelector('button[aria-label="Hide password"]')).toBeTruthy();
  });

  it('RegisterComponent toggles Password and Confirm Password independently', () => {
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { register: () => of({}) } },
        { provide: SiteContextService, useValue: { countries: () => [{ code: 'IN', name: 'India' }] } }
      ]
    });

    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();

    const pwInput = fixture.nativeElement.querySelector('#register-password') as HTMLInputElement;
    const confirmInput = fixture.nativeElement.querySelector('#register-confirm-password') as HTMLInputElement;
    expect(pwInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    const buttons = fixture.nativeElement.querySelectorAll('button[aria-label="Show password"]');
    expect(buttons.length).toBe(2);

    // Toggle only first password field
    (buttons[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(pwInput.type).toBe('text');
    expect(confirmInput.type).toBe('password');

    // Toggle confirm password field independently
    (buttons[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(confirmInput.type).toBe('text');
  });

  it('ResetPasswordComponent, ForgotPasswordComponent, and AdminManagementComponent render two-panel auth & password toggle', () => {
    TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { resetPassword: () => of('ok') } }
      ]
    });
    const resetFix = TestBed.createComponent(ResetPasswordComponent);
    resetFix.detectChanges();
    const resetInput = resetFix.nativeElement.querySelector('#reset-new-password') as HTMLInputElement;
    expect(resetInput.type).toBe('password');
    (resetFix.nativeElement.querySelector('button[aria-label="Show password"]') as HTMLButtonElement).click();
    resetFix.detectChanges();
    expect(resetInput.type).toBe('text');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { forgotPassword: () => of('sent') } }
      ]
    });
    const forgotFix = TestBed.createComponent(ForgotPasswordComponent);
    forgotFix.detectChanges();
    expect(forgotFix.nativeElement.textContent).toContain('Global Career Platform');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [AdminManagementComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AdminOwnerService, useValue: { listAdmins: () => of([]) } },
        { provide: SiteContextService, useValue: { countries: () => [] } }
      ]
    });
    const adminFix = TestBed.createComponent(AdminManagementComponent);
    adminFix.detectChanges();
    const adminPw = adminFix.nativeElement.querySelector('#admin-password') as HTMLInputElement;
    expect(adminPw.type).toBe('password');
    (adminFix.nativeElement.querySelector('button[aria-label="Show password"]') as HTMLButtonElement).click();
    adminFix.detectChanges();
    expect(adminPw.type).toBe('text');
  });

  it('JobsLandingComponent exposes removable filter chips and sorting', () => {
    const listSpy = jasmine.createSpy('listPublicJobs').and.returnValue(
      of({ items: [], meta: { page: 1, limit: 12, total: 0, totalPages: 1 } })
    );
    TestBed.configureTestingModule({
      imports: [JobsLandingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: JobsService, useValue: { listPublicJobs: listSpy } },
        { provide: LocationService, useValue: { listNodes: () => of({ items: [] }) } },
        {
          provide: TaxonomyService,
          useValue: {
            listCategories: () => of({ items: [] }),
            listSkills: () => of({ items: [] })
          }
        },
        {
          provide: SiteContextService,
          useValue: {
            countries: () => [{ code: 'IN', name: 'India' }],
            setCountry: () => {}
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(JobsLandingComponent);
    fixture.detectChanges();

    fixture.componentInstance.filterForm.patchValue({
      q: 'Angular',
      workMode: 'REMOTE',
      sort: 'salary_desc'
    });
    fixture.componentInstance.loadJobs(1);
    fixture.detectChanges();

    expect(fixture.componentInstance.activeFilterChips().length).toBe(2);
    fixture.componentInstance.removeChip('workMode');
    expect(fixture.componentInstance.filterForm.controls.workMode.value).toBe('');
  });

  it('AlertsHubComponent appends and deduplicates batches via infinite scroll', () => {
    const getHubSpy = jasmine.createSpy('getHub').and.returnValues(
      of({
        items: [
          {
            id: 'a1',
            targetType: 'JOB',
            title: 'Job 1',
            organization: 'Org 1',
            categoryLabel: 'Private Job',
            countryCode: 'IN',
            locationLabel: 'IN',
            route: '/jobs/detail/j1',
            isPinned: false,
            publishedAt: null
          }
        ],
        disabledPortals: [],
        preferencesApplied: false,
        meta: { page: 1, limit: 15, total: 2, totalPages: 2 }
      }),
      of({
        items: [
          {
            id: 'a1',
            targetType: 'JOB',
            title: 'Job 1',
            organization: 'Org 1',
            categoryLabel: 'Private Job',
            countryCode: 'IN',
            locationLabel: 'IN',
            route: '/jobs/detail/j1',
            isPinned: false,
            publishedAt: null
          },
          {
            id: 'a2',
            targetType: 'JOB',
            title: 'Job 2',
            organization: 'Org 2',
            categoryLabel: 'Private Job',
            countryCode: 'IN',
            locationLabel: 'IN',
            route: '/jobs/detail/j2',
            isPinned: false,
            publishedAt: null
          }
        ],
        disabledPortals: [],
        preferencesApplied: false,
        meta: { page: 2, limit: 15, total: 2, totalPages: 2 }
      })
    );

    TestBed.configureTestingModule({
      imports: [AlertsHubComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AlertService, useValue: { getHub: getHubSpy } },
        { provide: AuthService, useValue: { isAuthenticated: () => false } },
        {
          provide: SiteContextService,
          useValue: { countries: () => [], isPortalEnabled: () => true }
        }
      ]
    });

    const fixture = TestBed.createComponent(AlertsHubComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.items().length).toBe(1);
    expect(fixture.componentInstance.hasMore()).toBeTrue();

    fixture.componentInstance.loadNextBatch();
    expect(fixture.componentInstance.items().length).toBe(2);
    expect(fixture.componentInstance.hasMore()).toBeFalse();
  });

  it('AboutComponent and LegalPageComponent preserve portals & draft noindex safeguards', () => {
    TestBed.configureTestingModule({
      imports: [AboutComponent],
      providers: [provideRouter([])]
    });
    const aboutFix = TestBed.createComponent(AboutComponent);
    aboutFix.detectChanges();
    expect(aboutFix.nativeElement.textContent).toContain('Our Mission');
    expect(aboutFix.nativeElement.textContent).toContain('Freelancing Marketplace');

    TestBed.resetTestingModule();
    const seoSpy = jasmine.createSpy('updateMeta');
    TestBed.configureTestingModule({
      imports: [LegalPageComponent],
      providers: [
        { provide: SeoService, useValue: { updateMeta: seoSpy } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { data: { legalType: 'privacy' }, paramMap: convertToParamMap({}) } }
        }
      ]
    });
    const legalFix = TestBed.createComponent(LegalPageComponent);
    legalFix.detectChanges();
    expect(seoSpy).toHaveBeenCalledWith(jasmine.objectContaining({ noIndex: true }));
  });
});

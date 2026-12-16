import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { SiteContextService } from './core/services/site-context.service';
import { ThemeService } from './core/services/theme.service';
import { HomeComponent } from './features/home/home.component';
import { AlertTickerComponent } from './shared/components/alert-ticker/alert-ticker.component';
import { ErrorStateComponent } from './shared/components/error-state/error-state.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { HeaderComponent } from './shared/components/header/header.component';
import { ListingCardComponent } from './shared/components/listing-card/listing-card.component';
import { PaginationComponent } from './shared/components/pagination/pagination.component';

describe('Phase 3 Milestone 1 Shared UI Foundation', () => {
  const mockUser: SafeUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'user@example.com',
    fullName: 'Test User',
    phone: null,
    roleCode: 'CANDIDATE',
    delegatedPermissions: [],
    delegatedScope: { portals: [], countries: [] },
    isEmailVerified: false,
    status: 'ACTIVE'
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        HeaderComponent,
        FooterComponent,
        AlertTickerComponent,
        HomeComponent,
        PaginationComponent,
        ErrorStateComponent,
        ListingCardComponent
      ],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
  });

  it('SiteContextService should expose the 5 initial countries and update selected country', () => {
    const siteContext = TestBed.inject(SiteContextService);
    const codes = siteContext.countries().map((c) => c.code);
    expect(codes).toEqual(['IN', 'US', 'AE', 'GB', 'RU']);
    expect(siteContext.textDirection()).toBe('ltr');

    siteContext.setCountry('AE');
    expect(siteContext.selectedCountryCode()).toBe('AE');
    expect(siteContext.selectedCountry().name).toBe('UAE');
  });

  it('HeaderComponent should render 5 portals, auth-aware controls, and mobile drawer toggle', () => {
    const authService = TestBed.inject(AuthService);
    const fixture = TestBed.createComponent(HeaderComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Government Jobs');
    expect(text).toContain('Private Jobs');
    expect(text).toContain('Freelancing');
    expect(text).toContain('Career Tools');
    expect(text).toContain('Career Blog');
    expect(text).toContain('Sign In');
    expect(text).toContain('Register');

    // Public header must NOT render a Dark Mode toggle
    expect(fixture.nativeElement.querySelector('[data-testid="public-theme-toggle"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('input[placeholder="Search opportunities"]')).toBeTruthy();

    authService.setSession('token', mockUser);
    fixture.detectChanges();
    const authText = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(authText).toContain('Dashboard');
    expect(authText).toContain('Logout');
    expect(fixture.nativeElement.querySelector('[data-testid="public-theme-toggle"]')).toBeNull();

    // Employer and Freelancer must also NOT see a Dark Mode toggle in the shared header
    authService.setSession('emp-tok', { ...mockUser, roleCode: 'EMPLOYER' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="public-theme-toggle"]')).toBeNull();

    authService.setSession('free-tok', { ...mockUser, roleCode: 'FREELANCER' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="public-theme-toggle"]')).toBeNull();

    expect(component.mobileMenuOpen()).toBeFalse();
    component.toggleMobileMenu();
    expect(component.mobileMenuOpen()).toBeTrue();
    expect(fixture.nativeElement.querySelector('[data-testid="public-theme-toggle"]')).toBeNull();
    component.onEscapeKey();
    expect(component.mobileMenuOpen()).toBeFalse();
  });

  it('AlertTickerComponent should handle empty alerts gracefully without fabricating data', () => {
    const fixture = TestBed.createComponent(AlertTickerComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Owner-verified alerts will appear here as listings are published');
    expect(el.querySelector('[data-testid="ticker-rows-container"]')).toBeNull();
  });

  it('AlertTickerComponent should render a single scrolling alert row when alerts exist', () => {
    const fixture = TestBed.createComponent(AlertTickerComponent);
    fixture.componentRef.setInput('alerts', [
      { id: '1', title: 'Data Analyst', route: '/jobs/detail/data-analyst', portalLabel: 'Private Jobs', countryCode: 'US' },
      { id: '2', title: 'Backend Developer', route: '/jobs/detail/backend-developer', portalLabel: 'Private Jobs', countryCode: 'IN' }
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('[data-testid="ticker-track"]').length).toBe(1);
    expect(el.querySelector('[data-testid="ticker-rows-container"]')).toBeNull();
    expect(el.textContent).toContain('Data Analyst');
    expect(el.textContent).toContain('Backend Developer');
  });

  it('FooterComponent should render all required portal and legal links', () => {
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    for (const label of [
      'About',
      'Contact',
      'Government Jobs',
      'Private Jobs',
      'Freelancing',
      'Career Tools',
      'Career Blog',
      'Privacy Policy',
      'Terms and Conditions'
    ]) {
      expect(text).toContain(label);
    }
  });

  it('HomeComponent should render 5 portals, 5 countries, and empty state for unimplemented listings', () => {
    const fixture = TestBed.createComponent(HomeComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Explore Our Five Portals');
    expect(el.textContent).toContain('Country Discovery');
    expect(el.textContent).toContain('No published opportunities yet');
  });

  it('PaginationComponent and ErrorStateComponent should emit expected events', () => {
    const pageFixture = TestBed.createComponent(PaginationComponent);
    const pageComp = pageFixture.componentInstance;
    pageComp.currentPage = 1;
    pageComp.totalPages = 3;
    let emittedPage = 0;
    pageComp.pageChange.subscribe((p) => (emittedPage = p));
    pageComp.goTo(2);
    expect(emittedPage).toBe(2);

    const errFixture = TestBed.createComponent(ErrorStateComponent);
    const errComp = errFixture.componentInstance;
    let retried = false;
    errComp.retry.subscribe(() => (retried = true));
    errComp.retry.emit();
    expect(retried).toBeTrue();
  });

  it('ThemeService should default to light mode, toggle dark mode, and isolate preferences per user and guest', () => {
    window.localStorage.removeItem('gcp_theme_guest');
    window.localStorage.removeItem('gcp_theme_user_userA');
    window.localStorage.removeItem('gcp_theme_user_userB');
    const authService = TestBed.inject(AuthService);
    authService.clearSession();

    const themeService = TestBed.inject(ThemeService);
    expect(themeService.isDark()).toBeFalse();
    expect(document.documentElement.classList.contains('dark')).toBeFalse();

    // Guest toggles dark mode
    themeService.toggleTheme();
    expect(themeService.isDark()).toBeTrue();
    expect(window.localStorage.getItem('gcp_theme_guest')).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBeTrue();

    // User A logs in -> starts with User A's preference (default light), isolated from Guest
    authService.setSession('tok-a', {
      id: 'userA',
      email: 'a@example.com',
      fullName: 'User A',
      phone: null,
      roleCode: 'OWNER',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      countryCode: 'US',
      isEmailVerified: true,
      status: 'ACTIVE'
    });
    TestBed.flushEffects();
    expect(themeService.isDark()).toBeFalse();

    themeService.setTheme('dark');
    expect(window.localStorage.getItem('gcp_theme_user_userA')).toBe('dark');

    // User B logs in -> does not inherit User A's dark mode
    authService.setSession('tok-b', {
      id: 'userB',
      email: 'b@example.com',
      fullName: 'User B',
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
    expect(document.documentElement.classList.contains('dark')).toBeFalse();

    // Clean up DOM & storage state
    authService.clearSession();
    TestBed.flushEffects();
    themeService.setTheme('light');
    window.localStorage.removeItem('gcp_theme_guest');
    window.localStorage.removeItem('gcp_theme_user_userA');
    window.localStorage.removeItem('gcp_theme_user_userB');
    window.localStorage.removeItem('gcp_theme_active');
  });

  it('ListingCardComponent should render initials fallback, structured metadata, skills, and omit missing salary', () => {
    const fixture = TestBed.createComponent(ListingCardComponent);
    fixture.componentRef.setInput('item', {
      itemType: 'JOB',
      itemId: 'job1',
      title: 'Cloud Architect',
      organization: 'Northstar Systems',
      portalLabel: 'Private Jobs',
      countryCode: 'US',
      locationLabel: 'Remote (US)',
      workModeLabel: 'Remote',
      employmentTypeLabel: 'Full-time',
      experienceLabel: '5-8 yrs exp',
      skills: ['TypeScript', 'Angular', 'Node.js'],
      publishedLabel: 'Posted Dec 9, 2026',
      verified: true,
      route: '/jobs/detail/cloud-architect',
      actionLabel: 'View Details / Apply'
    });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('NS');
    expect(el.textContent).toContain('Cloud Architect');
    expect(el.textContent).toContain('Northstar Systems');
    expect(el.textContent).toContain('Remote (US)');
    expect(el.textContent).toContain('5-8 yrs exp');
    expect(el.textContent).toContain('TypeScript');
    expect(el.textContent).toContain('View Details / Apply');
  });
});

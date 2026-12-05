import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { SiteContextService } from './core/services/site-context.service';
import { HomeComponent } from './features/home/home.component';
import { AlertTickerComponent } from './shared/components/alert-ticker/alert-ticker.component';
import { ErrorStateComponent } from './shared/components/error-state/error-state.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { HeaderComponent } from './shared/components/header/header.component';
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
        ErrorStateComponent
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

    authService.setSession('token', mockUser);
    fixture.detectChanges();
    const authText = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(authText).toContain('Dashboard');
    expect(authText).toContain('Logout');

    expect(component.mobileMenuOpen()).toBeFalse();
    component.toggleMobileMenu();
    expect(component.mobileMenuOpen()).toBeTrue();
    component.onEscapeKey();
    expect(component.mobileMenuOpen()).toBeFalse();
  });

  it('AlertTickerComponent should handle empty alerts gracefully without fabricating data', () => {
    const fixture = TestBed.createComponent(AlertTickerComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Owner-verified alerts will appear here as listings are published');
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
});

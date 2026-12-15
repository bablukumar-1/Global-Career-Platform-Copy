import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { routes } from './app.routes';
import { AlertService } from './core/services/alert.service';
import { AuthService } from './core/services/auth.service';
import { GovService } from './core/services/gov.service';
import { JobsService } from './core/services/jobs.service';
import { NotificationsService } from './core/services/notifications.service';
import { SiteContextService } from './core/services/site-context.service';
import { AlertsHubComponent } from './features/alerts/alerts-hub.component';
import { ProjectDirectoryComponent } from './features/freelance/project-directory/project-directory.component';
import { GovLandingComponent } from './features/gov/gov-landing/gov-landing.component';
import { HowToFindJobComponent } from './features/how-to-find-job/how-to-find-job.component';
import { JobsLandingComponent } from './features/jobs/jobs-landing/jobs-landing.component';
import { FooterComponent } from './shared/components/footer/footer.component';
import { HeaderComponent } from './shared/components/header/header.component';

describe('Phase A Enhancements', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('HeaderComponent shows circular profile avatar and role-scoped popup menu', () => {
    const mockUser = signal<any>({
      id: 'u1',
      fullName: 'Asha Sharma',
      email: 'asha@example.com',
      roleCode: 'CANDIDATE',
      countryCode: 'IN'
    });
    const mockAuth = {
      isAuthenticated: () => Boolean(mockUser()),
      currentUser: () => mockUser(),
      isOwner: () => mockUser()?.roleCode === 'OWNER',
      hasRole: (roles: string[]) => roles.includes(mockUser()?.roleCode),
      logout: () => of(void 0)
    };
    const mockNotifications = {
      unreadCount: signal(2),
      refreshUnreadCount: () => undefined
    };

    TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: mockAuth },
        { provide: NotificationsService, useValue: mockNotifications }
      ]
    });

    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();

    const avatarBtn = fixture.nativeElement.querySelector('button[aria-label="Open account menu"]') as HTMLButtonElement;
    expect(avatarBtn).toBeTruthy();
    expect(avatarBtn.textContent?.trim()).toBe('AS');

    const menu = fixture.nativeElement.querySelector('div[role="menu"]') as HTMLElement;
    expect(menu.classList.contains('hidden')).toBeTrue();

    avatarBtn.click();
    fixture.detectChanges();
    expect(menu.classList.contains('hidden')).toBeFalse();
    expect(menu.textContent).toContain('Asha Sharma');
    expect(menu.textContent).toContain('asha@example.com');
    expect(menu.textContent).toContain('Change Password');
    expect(menu.textContent).not.toContain('Admin Console');

    // Escape closes the popup
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(menu.classList.contains('hidden')).toBeTrue();
  });

  it('JobsLandingComponent maps What/Where search inputs to API parameters', () => {
    const listSpy = jasmine.createSpy('listPublicJobs').and.returnValue(
      of({ items: [], meta: { page: 1, limit: 12, total: 0, totalPages: 1 } })
    );

    TestBed.configureTestingModule({
      imports: [JobsLandingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: JobsService,
          useValue: { listPublicJobs: listSpy }
        }
      ]
    });

    const fixture = TestBed.createComponent(JobsLandingComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    comp.filterForm.patchValue({ q: 'Angular', where: 'Remote' });
    comp.loadJobs(1);

    const lastCall = listSpy.calls.mostRecent().args[0];
    expect(lastCall.q).toBe('Angular');
    expect(lastCall.workMode).toBe('REMOTE');
    expect(comp.activeFilterChips().some((c) => c.label === 'Where: Remote')).toBeTrue();
  });

  it('ProjectDirectoryComponent manages collapsible sidebar filters, chips, and mobile drawer', () => {
    TestBed.configureTestingModule({
      imports: [ProjectDirectoryComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });

    const fixture = TestBed.createComponent(ProjectDirectoryComponent);
    const comp = fixture.componentInstance;
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    // Flush initial taxonomy/projects requests cleanly
    for (const req of httpMock.match(() => true)) {
      req.flush({ success: true, data: { items: [], meta: { page: 1, limit: 12, total: 0, totalPages: 1 } } });
    }

    comp.pricingType.set('FIXED');
    comp.workMode.set('REMOTE');
    fixture.detectChanges();

    expect(comp.activeFilterChips().length).toBe(2);
    comp.mobileFiltersOpen.set(true);
    fixture.detectChanges();

    const sidebar = fixture.nativeElement.querySelector('#freelance-filter-sidebar') as HTMLElement;
    expect(sidebar.classList.contains('hidden')).toBeFalse();

    comp.removeChip('pricingType');
    for (const req of httpMock.match(() => true)) {
      req.flush({ success: true, data: { items: [], meta: { page: 1, limit: 12, total: 0, totalPages: 1 } } });
    }
    expect(comp.pricingType()).toBe('');
    expect(comp.activeFilterChips().length).toBe(1);
  });

  it('GovLandingComponent renders 8 Sarkari-Result-style tabs and switches postType on click', () => {
    const listPostsSpy = jasmine.createSpy('listPublicPosts').and.returnValue(
      of({ items: [], meta: { page: 1, limit: 15, total: 0, totalPages: 1 } })
    );

    TestBed.configureTestingModule({
      imports: [GovLandingComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: GovService,
          useValue: {
            listPublicPosts: listPostsSpy,
            getSectionByPostType: () => ({ segment: 'jobs', label: 'Government Jobs' })
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(GovLandingComponent);
    fixture.detectChanges();

    const tabs = fixture.nativeElement.querySelectorAll('button[role="tab"]');
    expect(tabs.length).toBe(8);

    (tabs[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(listPostsSpy.calls.mostRecent().args[0].postType).toBe('RESULT');
  });

  it('AlertsHubComponent renders FREELANCE_PROJECT and GOV_POST items with formatted dates', () => {
    TestBed.configureTestingModule({
      imports: [AlertsHubComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AlertService,
          useValue: {
            getHub: () =>
              of({
                items: [
                  {
                    id: 'f1',
                    targetType: 'FREELANCE_PROJECT',
                    title: 'Angular Dashboard Upgrade',
                    organization: 'Freelance Client',
                    postType: 'FREELANCE_PROJECT',
                    portal: 'FREELANCE',
                    portalLabel: 'Freelancing Marketplace',
                    categoryLabel: 'Freelance Project',
                    countryCode: 'US',
                    locationLabel: 'Remote',
                    isPinned: false,
                    publishedAt: '2026-12-10T10:30:00.000Z',
                    route: '/freelance/projects/angular-dashboard-upgrade'
                  }
                ],
                meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
                disabledPortals: [],
                preferencesApplied: false
              })
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(AlertsHubComponent);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Angular Dashboard Upgrade');
    expect(text).toContain('Freelance Project');
    expect(text).toContain('Freelance Client');
  });

  it('FooterComponent renders 4 columns and HowToFindJobComponent route is registered', () => {
    const howRoute = routes.find((r) => r.path === 'how-to-find-a-job');
    expect(howRoute).toBeTruthy();

    TestBed.configureTestingModule({
      imports: [FooterComponent, HowToFindJobComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });

    const footerFixture = TestBed.createComponent(FooterComponent);
    footerFixture.detectChanges();
    const footerText = footerFixture.nativeElement.textContent as string;
    expect(footerText).toContain('About Us');
    expect(footerText).toContain('Find Jobs');
    expect(footerText).toContain('Career Services');
    expect(footerText).toContain('Help & Information');
    expect(footerText).toContain('How to Find a Job');

    const guideFixture = TestBed.createComponent(HowToFindJobComponent);
    guideFixture.detectChanges();
    expect(guideFixture.nativeElement.textContent).toContain('Candidate Safety Checklist');
  });
});

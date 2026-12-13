import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { SiteContextService } from './core/services/site-context.service';
import { SupportService } from './core/services/support.service';
import { AboutComponent } from './features/about/about.component';
import { ContactComponent } from './features/contact/contact.component';

describe('Phase 8.3: Dedicated About & Contact Support Pages', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('renders AboutComponent with portal links', () => {
    TestBed.configureTestingModule({
      imports: [AboutComponent],
      providers: [provideRouter([])]
    });
    const fixture = TestBed.createComponent(AboutComponent);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(text).toContain('Global Career Platform');
    expect(text).toContain('Contact Support');
  });

  it('submits ContactComponent inquiry and displays referenceCode', () => {
    const submitSpy = jasmine.createSpy('submitInquiry').and.returnValue(
      of({
        id: 'inq-1',
        referenceCode: 'INQ-123456',
        status: 'OPEN',
        category: 'OFFICIAL_SOURCE_CORRECTION'
      })
    );

    TestBed.configureTestingModule({
      imports: [ContactComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            currentUser: () => ({ fullName: 'Jane Doe', email: 'jane@example.com' })
          }
        },
        {
          provide: SiteContextService,
          useValue: {
            countries: () => [{ code: 'IN', name: 'India' }]
          }
        },
        {
          provide: SupportService,
          useValue: {
            submitInquiry: submitSpy
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(ContactComponent);
    fixture.detectChanges();

    fixture.componentInstance.form.patchValue({
      category: 'OFFICIAL_SOURCE_CORRECTION',
      portalCode: 'GOV',
      countryCode: 'IN',
      referenceUrl: 'https://upsc.gov.in',
      subject: 'Update broken official link',
      message: 'Please update the official notification URL to the current page.'
    });
    fixture.componentInstance.onSubmit();
    fixture.detectChanges();

    expect(submitSpy).toHaveBeenCalled();
    expect(fixture.componentInstance.referenceCode()).toBe('INQ-123456');
  });
});

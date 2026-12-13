import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { AtsCheckerComponent } from './features/tools/ats-checker/ats-checker.component';
import { ResumeBuilderComponent } from './features/tools/resume-builder/resume-builder.component';

describe('Phase 5.2 Resume Builder & ATS Integration', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResumeBuilderComponent, AtsCheckerComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('ResumeBuilderComponent loads saved resumes and saves new resume', () => {
    authService.setSession('tok', {
      id: 'u1',
      email: 'u1@example.com',
      fullName: 'Aarav',
      phone: null,
      countryCode: 'IN',
      roleCode: 'CANDIDATE',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });

    const fixture = TestBed.createComponent(ResumeBuilderComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/tools/resumes').flush({ success: true, data: { items: [] } });
    fixture.detectChanges();

    fixture.componentInstance.draft.update((d) => ({
      ...d,
      title: 'Cloud Resume',
      personalInfo: { ...d.personalInfo, fullName: 'Aarav Sharma', email: 'u1@example.com' }
    }));
    fixture.componentInstance.saveResume();

    const postReq = httpMock.expectOne('/api/v1/tools/resumes');
    expect(postReq.request.method).toBe('POST');
    postReq.flush({
      success: true,
      data: { resume: { ...fixture.componentInstance.draft(), _id: 'r1', isDefault: true, __v: 0 } }
    });
    httpMock.expectOne('/api/v1/tools/resumes').flush({
      success: true,
      data: { items: [{ ...fixture.componentInstance.draft(), _id: 'r1', isDefault: true, __v: 0 }] }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Resume saved to your account');
  });

  it('AtsCheckerComponent loads saved resume into textarea for authenticated user', () => {
    authService.setSession('tok', {
      id: 'u1',
      email: 'u1@example.com',
      fullName: 'Aarav',
      phone: null,
      countryCode: 'IN',
      roleCode: 'CANDIDATE',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });

    const fixture = TestBed.createComponent(AtsCheckerComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/tools/resumes').flush({
      success: true,
      data: {
        items: [
          {
            _id: 'r1',
            title: 'Cloud Resume',
            templateKey: 'CLASSIC',
            personalInfo: {
              fullName: 'Aarav Sharma',
              headline: 'DevOps Engineer',
              email: 'u1@example.com',
              phone: '',
              locationLabel: '',
              portfolioUrl: null,
              linkedinUrl: null
            },
            summary: 'Kubernetes and Terraform specialist.',
            experience: [],
            education: [],
            skills: ['Kubernetes', 'Docker'],
            projects: [],
            certifications: [],
            languages: [],
            isDefault: true
          }
        ]
      }
    });

    fixture.componentInstance.loadSavedResume('r1');
    expect(fixture.componentInstance.resumeText()).toContain('Kubernetes');
  });
});

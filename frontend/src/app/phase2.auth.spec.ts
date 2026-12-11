import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { forkJoin } from 'rxjs';
import { authGuard } from './core/guards/auth.guard';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { SafeUser } from './core/models/auth.models';
import { AuthService } from './core/services/auth.service';
import { LoginComponent } from './features/auth/login/login.component';
import { RegisterComponent } from './features/auth/register/register.component';

describe('Phase 2 Frontend Auth Suite', () => {
  let httpMock: HttpTestingController;
  let httpClient: HttpClient;
  let authService: AuthService;

  const mockUser: SafeUser = {
    id: '507f1f77bcf86cd799439011',
    email: 'tester@example.com',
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
      imports: [LoginComponent, RegisterComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting()
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    httpClient = TestBed.inject(HttpClient);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('LoginComponent should validate required fields and handle error/loading states', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.onSubmit();
    expect(component.form.invalid).toBeTrue();
    expect(component.loading()).toBeFalse();

    component.form.setValue({ email: 'tester@example.com', password: 'Password123' });
    component.onSubmit();
    expect(component.loading()).toBeTrue();

    const req = httpMock.expectOne('/api/v1/auth/login');
    req.flush(
      { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
      { status: 401, statusText: 'Unauthorized' }
    );

    expect(component.loading()).toBeFalse();
    expect(component.errorMessage()).toBe('Invalid email or password');
  });

  it('RegisterComponent should enforce password complexity and valid public role', () => {
    const fixture = TestBed.createComponent(RegisterComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.form.setValue({
      fullName: 'Test User',
      email: 'tester@example.com',
      role: 'CANDIDATE',
      countryCode: '',
      password: 'weak'
    });
    expect(component.form.controls.password.invalid).toBeTrue();

    component.form.controls.password.setValue('StrongPass123');
    expect(component.form.valid).toBeTrue();
  });

  it('AuthService should manage in-memory access token and authentication state', () => {
    expect(authService.isAuthenticated()).toBeFalse();
    expect(authService.getAccessToken()).toBeNull();

    authService.setSession('mem-access-token', mockUser);
    expect(authService.isAuthenticated()).toBeTrue();
    expect(authService.getAccessToken()).toBe('mem-access-token');
    expect(authService.userRole()).toBe('CANDIDATE');

    authService.clearSession();
    expect(authService.isAuthenticated()).toBeFalse();
    expect(authService.getAccessToken()).toBeNull();
  });

  it('authGuard should allow authenticated users and redirect unauthenticated users when refresh fails', (done) => {
    authService.setSession('mem-token', mockUser);
    const allowed = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    expect(allowed).toBeTrue();

    authService.clearSession();
    const result$ = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );
    if (typeof result$ === 'object' && result$ !== null && 'subscribe' in result$) {
      result$.subscribe((res) => {
        expect(res instanceof UrlTree).toBeTrue();
        done();
      });
      const req = httpMock.expectOne('/api/v1/auth/refresh');
      req.flush({}, { status: 401, statusText: 'Unauthorized' });
    }
  });

  it('authInterceptor should share one single-flight refresh request across concurrent 401 responses', (done) => {
    authService.setSession('expired-token', mockUser);

    let results: Array<{ ok: boolean }> | undefined;
    forkJoin([
      httpClient.get<{ ok: boolean }>('/api/v1/me'),
      httpClient.get<{ ok: boolean }>('/api/v1/me')
    ]).subscribe((res) => {
      results = res;
    });

    const initialReqs = httpMock.match('/api/v1/me');
    expect(initialReqs.length).toBe(2);
    initialReqs[0].flush({}, { status: 401, statusText: 'Unauthorized' });
    initialReqs[1].flush({}, { status: 401, statusText: 'Unauthorized' });

    // Only ONE refresh call must be issued for both concurrent 401s
    const refreshReqs = httpMock.match('/api/v1/auth/refresh');
    expect(refreshReqs.length).toBe(1);
    refreshReqs[0].flush({
      success: true,
      data: { user: mockUser, accessToken: 'fresh-access-token' }
    });

    const retriedReqs = httpMock.match('/api/v1/me');
    expect(retriedReqs.length).toBe(2);
    expect(retriedReqs[0].request.headers.get('Authorization')).toBe('Bearer fresh-access-token');
    expect(retriedReqs[1].request.headers.get('Authorization')).toBe('Bearer fresh-access-token');
    retriedReqs[0].flush({ ok: true });
    retriedReqs[1].flush({ ok: true });

    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(authService.getAccessToken()).toBe('fresh-access-token');
    done();
  });

  it('authInterceptor should clear authentication state on refresh failure and allow subsequent refreshes', (done) => {
    authService.setSession('expired-token', mockUser);

    let receivedStatus: number | undefined;
    httpClient.get('/api/v1/me').subscribe({
      error: (err) => {
        receivedStatus = err.status;
      }
    });

    const initialReq = httpMock.expectOne('/api/v1/me');
    initialReq.flush({}, { status: 401, statusText: 'Unauthorized' });

    const refreshReq = httpMock.expectOne('/api/v1/auth/refresh');
    refreshReq.flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(receivedStatus).toBe(401);
    expect(authService.isAuthenticated()).toBeFalse();
    expect(authService.getAccessToken()).toBeNull();

    // Verify in-flight state was reset cleanly by issuing a subsequent refresh
    let nextToken: string | null | undefined;
    authService.refreshToken().subscribe((token) => {
      nextToken = token;
    });
    const nextRefresh = httpMock.expectOne('/api/v1/auth/refresh');
    nextRefresh.flush({
      success: true,
      data: { user: mockUser, accessToken: 'recovered-token' }
    });
    expect(nextToken).toBe('recovered-token');
    done();
  });
});

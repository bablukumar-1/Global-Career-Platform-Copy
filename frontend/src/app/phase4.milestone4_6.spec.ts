import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { SavedItemsService } from './core/services/saved-items.service';
import { SearchService } from './core/services/search.service';

describe('Phase 4.6 Freelance Discovery Integration', () => {
  let httpMock: HttpTestingController;
  let savedItemsService: SavedItemsService;
  let searchService: SearchService;
  let authService: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    savedItemsService = TestBed.inject(SavedItemsService);
    searchService = TestBed.inject(SearchService);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('SavedItemsService toggles FREELANCE_PROJECT for authenticated users', () => {
    authService.setSession('tok', {
      id: 'u1',
      email: 'u@example.com',
      fullName: 'User',
      phone: null,
      countryCode: 'IN',
      roleCode: 'CANDIDATE',
      delegatedPermissions: [],
      delegatedScope: { portals: [], countries: [] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });

    savedItemsService.toggleSave('FREELANCE_PROJECT', 'prj1').subscribe((res) => {
      expect(res.saved).toBeTrue();
    });

    const req = httpMock.expectOne('/api/v1/saved-items');
    expect(req.request.body).toEqual({ itemType: 'FREELANCE_PROJECT', itemId: 'prj1' });
    req.flush({ success: true, data: { savedItem: { _id: 's1' } } });
    expect(savedItemsService.isSaved('FREELANCE_PROJECT', 'prj1')).toBeTrue();
  });

  it('SearchService queries FREELANCE portal in Global Search', () => {
    searchService.search({ portal: 'FREELANCE', q: 'Angular' }).subscribe((res) => {
      expect(res.items.length).toBe(1);
      expect(res.items[0].itemType).toBe('FREELANCE_PROJECT');
    });

    const req = httpMock.expectOne(
      (r) => r.url === '/api/v1/search' && r.params.get('portal') === 'FREELANCE'
    );
    req.flush({
      success: true,
      data: {
        items: [
          {
            itemType: 'FREELANCE_PROJECT',
            itemId: 'prj1',
            portalCode: 'FREELANCE',
            portalLabel: 'Freelance Project',
            title: 'Angular SaaS Build',
            organization: 'FIXED • USD 1000–2000',
            countryCode: 'IN',
            locationLabel: 'Remote (IN)',
            dateLabel: null,
            verified: true,
            verifiedAt: null,
            tags: ['FIXED', 'REMOTE'],
            publishedAt: new Date().toISOString(),
            route: '/freelance/projects/angular-saas-build'
          }
        ],
        disabledPortals: []
      },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });
  });
});

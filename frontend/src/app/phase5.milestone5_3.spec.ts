import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { AdminBlogManagementComponent } from './features/admin/blog/admin-blog-management.component';
import { BlogDetailComponent } from './features/blog/blog-detail/blog-detail.component';
import { BlogHomeComponent } from './features/blog/blog-home/blog-home.component';

describe('Phase 5.3 Career Blog Portal & Admin CMS', () => {
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BlogHomeComponent, BlogDetailComponent, AdminBlogManagementComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ slug: 'system-design-guide' }) },
            paramMap: of(convertToParamMap({ slug: 'system-design-guide' }))
          }
        }
      ]
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('BlogHomeComponent loads categories and published posts', () => {
    const fixture = TestBed.createComponent(BlogHomeComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/blog/categories').flush({
      success: true,
      data: { items: [{ _id: 'c1', name: 'Interviews', slug: 'interviews' }] }
    });
    httpMock.expectOne('/api/v1/blog/posts?page=1&limit=12').flush({
      success: true,
      data: {
        items: [
          {
            id: 'b1',
            title: 'System Design Guide',
            slug: 'system-design-guide',
            excerpt: 'Learn scalable architectures.',
            coverImageUrl: null,
            category: { id: 'c1', name: 'Interviews', slug: 'interviews' },
            tags: ['architecture'],
            countryCode: 'IN',
            relatedPortal: 'PRIVATE',
            authorName: 'Editorial',
            publishedAt: new Date().toISOString(),
            viewCount: 10
          }
        ]
      },
      meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('System Design Guide');
  });

  it('AdminBlogManagementComponent enforces blog:write / blog:publish visibility and lists posts', () => {
    authService.setSession('adm-tok', {
      id: 'adm1',
      email: 'writer@example.com',
      fullName: 'Writer',
      phone: null,
      countryCode: 'IN',
      roleCode: 'ADMIN',
      delegatedPermissions: ['blog:read', 'blog:write'],
      delegatedScope: { portals: ['BLOG'], countries: ['IN'] },
      isEmailVerified: true,
      status: 'ACTIVE'
    });

    const fixture = TestBed.createComponent(AdminBlogManagementComponent);
    fixture.detectChanges();

    httpMock.expectOne('/api/v1/blog/categories').flush({ success: true, data: { items: [] } });
    httpMock.expectOne('/api/v1/blog/admin/posts?page=1&limit=20').flush({
      success: true,
      data: {
        items: [
          {
            _id: 'b1',
            title: 'Draft Guide',
            slug: 'draft-guide',
            excerpt: 'Draft excerpt text here.',
            contentHtml: '<p>Draft body</p>',
            coverImageUrl: null,
            categoryId: 'c1',
            tags: [],
            countryCode: 'IN',
            relatedPortal: 'GENERAL',
            status: 'DRAFT',
            scheduledFor: null,
            publishedAt: null,
            viewCount: 0,
            updatedAt: new Date().toISOString()
          }
        ]
      },
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 }
    });

    fixture.detectChanges();
    const text = fixture.nativeElement.textContent || '';
    expect(text).toContain('Draft Guide');
    expect(text).toContain('Edit');
    expect(text).not.toContain('Publish');
  });
});

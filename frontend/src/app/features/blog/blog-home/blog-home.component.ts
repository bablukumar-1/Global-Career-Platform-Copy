import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import {
  BlogCategoryItem,
  BlogService,
  PublicBlogPostSummary
} from '../../../core/services/blog.service';
import { SeoService } from '../../../core/services/seo.service';
import { I18nService } from '../../../core/services/i18n.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-blog-home',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    RouterLink,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './blog-home.component.html',
  styleUrl: './blog-home.component.css'
})
export class BlogHomeComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly blogService = inject(BlogService);
  private readonly seoService = inject(SeoService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly posts = signal<PublicBlogPostSummary[]>([]);
  readonly categories = signal<BlogCategoryItem[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 12, total: 0, totalPages: 1 });
  readonly searchQuery = signal('');
  readonly activeCategorySlug = signal('');

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Career Blog & Guides — Global Career Platform',
      description: 'Editorial guides on government exams, private hiring, freelancing, and career growth.',
      canonicalPath: '/blog'
    });
    this.blogService.listCategories().subscribe({
      next: (cats) => this.categories.set(cats),
      error: () => this.categories.set([])
    });
    this.route.paramMap.subscribe((params) => {
      this.activeCategorySlug.set(params.get('categorySlug') || '');
      this.loadPosts(1);
    });
  }

  loadPosts(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.blogService
      .listPublicPosts({
        q: this.searchQuery().trim() || undefined,
        categorySlug: this.activeCategorySlug() || undefined,
        page,
        limit: 12
      })
      .subscribe({
        next: (res) => {
          this.posts.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load blog articles.');
          this.loading.set(false);
        }
      });
  }
}

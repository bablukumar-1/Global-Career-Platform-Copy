import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import { BlogService, PublicBlogPostDetail } from '../../../core/services/blog.service';
import { SavedItemsService } from '../../../core/services/saved-items.service';
import { SeoService } from '../../../core/services/seo.service';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-blog-detail',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterLink, LoadingStateComponent, ErrorStateComponent],
  templateUrl: './blog-detail.component.html',
  styleUrl: './blog-detail.component.css'
})
export class BlogDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly blogService = inject(BlogService);
  private readonly seoService = inject(SeoService);
  readonly savedItemsService = inject(SavedItemsService);
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly post = signal<PublicBlogPostDetail | null>(null);
  readonly relatedListings = signal<Array<{ portal: string; title: string; route: string }>>([]);

  ngOnInit(): void {
    if (this.authService.isAuthenticated()) {
      this.savedItemsService.ensureLoaded();
    }
    this.route.paramMap.subscribe((params) => {
      const slug = params.get('slug') || '';
      if (slug) this.loadPost(slug);
    });
  }

  loadPost(slug = this.route.snapshot.paramMap.get('slug') || ''): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.blogService.getPublicPostBySlug(slug).subscribe({
      next: (res) => {
        this.post.set(res.post);
        this.relatedListings.set(res.relatedListings || []);
        this.seoService.updateMeta({
          title: res.post.seoTitle || `${res.post.title} — Career Blog`,
          description: res.post.seoDescription || res.post.excerpt,
          canonicalPath: `/blog/${res.post.slug}`
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Article not found.');
        this.loading.set(false);
      }
    });
  }

  toggleSaveArticle(postId: string): void {
    this.savedItemsService.toggleSave('BLOG_POST', postId).subscribe();
  }
}

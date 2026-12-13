import { CommonModule, DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  AdminBlogPostRecord,
  BlogCategoryItem,
  BlogPostStatus,
  BlogRelatedPortal,
  BlogService
} from '../../../core/services/blog.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-blog-management',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-blog-management.component.html',
  styleUrl: './admin-blog-management.component.css'
})
export class AdminBlogManagementComponent implements OnInit {
  private readonly blogService = inject(BlogService);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly posts = signal<AdminBlogPostRecord[]>([]);
  readonly categories = signal<BlogCategoryItem[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 20, total: 0, totalPages: 1 });

  readonly statusFilter = signal<BlogPostStatus | ''>('');
  readonly searchQuery = signal('');

  readonly showEditor = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly editingVersion = signal<number | undefined>(undefined);
  readonly formTitle = signal('');
  readonly formExcerpt = signal('');
  readonly formContentHtml = signal('');
  readonly formCategoryId = signal('');
  readonly formCoverUrl = signal('');
  readonly formCountryCode = signal('');
  readonly formRelatedPortal = signal<BlogRelatedPortal>('GENERAL');
  readonly formTagsText = signal('');

  readonly scheduleTarget = signal<AdminBlogPostRecord | null>(null);
  readonly scheduleAt = signal('');

  ngOnInit(): void {
    this.blogService.listCategories().subscribe({
      next: (cats) => {
        this.categories.set(cats);
        if (cats.length > 0 && !this.formCategoryId()) {
          this.formCategoryId.set(cats[0]._id);
        }
      },
      error: () => this.categories.set([])
    });
    this.loadPosts(1);
  }

  canWrite(): boolean {
    return this.authService.hasPermission('blog:write');
  }

  canPublish(): boolean {
    return this.authService.hasPermission('blog:publish');
  }

  canDelete(): boolean {
    return this.authService.hasPermission('blog:delete');
  }

  loadPosts(page = 1): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.blogService
      .listAdminPosts({
        q: this.searchQuery().trim() || undefined,
        status: this.statusFilter(),
        page,
        limit: 20
      })
      .subscribe({
        next: (res) => {
          this.posts.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load blog posts.');
          this.loading.set(false);
        }
      });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.editingVersion.set(undefined);
    this.formTitle.set('');
    this.formExcerpt.set('');
    this.formContentHtml.set('');
    this.formCoverUrl.set('');
    this.formCountryCode.set('');
    this.formRelatedPortal.set('GENERAL');
    this.formTagsText.set('');
    this.showEditor.set(true);
  }

  openEdit(post: AdminBlogPostRecord): void {
    this.editingId.set(post._id);
    this.editingVersion.set(post.__v);
    this.formTitle.set(post.title);
    this.formExcerpt.set(post.excerpt);
    this.formContentHtml.set(post.contentHtml);
    this.formCategoryId.set(typeof post.categoryId === 'string' ? post.categoryId : post.categoryId._id);
    this.formCoverUrl.set(post.coverImageUrl || '');
    this.formCountryCode.set(post.countryCode || '');
    this.formRelatedPortal.set(post.relatedPortal || 'GENERAL');
    this.formTagsText.set((post.tags || []).join(', '));
    this.showEditor.set(true);
  }

  saveDraft(): void {
    const payload = {
      title: this.formTitle().trim(),
      excerpt: this.formExcerpt().trim(),
      contentHtml: this.formContentHtml().trim(),
      categoryId: this.formCategoryId(),
      coverImageUrl: this.formCoverUrl().trim() || null,
      countryCode: this.formCountryCode().trim().toUpperCase() || null,
      relatedPortal: this.formRelatedPortal(),
      tags: this.formTagsText()
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
      version: this.editingVersion()
    };

    this.busy.set(true);
    this.errorMessage.set(null);
    const id = this.editingId();
    const obs = id
      ? this.blogService.updateAdminPost(id, payload)
      : this.blogService.createAdminPost(payload);

    obs.subscribe({
      next: () => {
        this.busy.set(false);
        this.showEditor.set(false);
        this.successMessage.set(id ? 'Blog post updated.' : 'Blog draft created.');
        this.loadPosts(this.meta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to save blog post.');
      }
    });
  }

  changeStatus(post: AdminBlogPostRecord, action: 'PUBLISH' | 'ARCHIVE' | 'UNPUBLISH'): void {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.blogService.changeAdminPostStatus(post._id, { action, version: post.__v }).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set(`Post "${post.title}" updated (${action}).`);
        this.loadPosts(this.meta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to update post status.');
      }
    });
  }

  confirmSchedule(): void {
    const target = this.scheduleTarget();
    if (!target || !this.scheduleAt()) return;
    this.busy.set(true);
    this.blogService
      .changeAdminPostStatus(target._id, {
        action: 'SCHEDULE',
        scheduledFor: new Date(this.scheduleAt()).toISOString(),
        version: target.__v
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.scheduleTarget.set(null);
          this.successMessage.set(`Post "${target.title}" scheduled.`);
          this.loadPosts(this.meta().page);
        },
        error: (err) => {
          this.busy.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to schedule post.');
        }
      });
  }

  deletePost(post: AdminBlogPostRecord): void {
    this.busy.set(true);
    this.blogService.deleteAdminPost(post._id).subscribe({
      next: () => {
        this.busy.set(false);
        this.successMessage.set(`Post "${post.title}" deleted.`);
        this.loadPosts(this.meta().page);
      },
      error: (err) => {
        this.busy.set(false);
        this.errorMessage.set(err?.error?.error?.message || 'Unable to delete post.');
      }
    });
  }
}

import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { CategoryRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-admin-categories',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent
  ],
  templateUrl: './admin-categories.component.html',
  styleUrl: './admin-categories.component.css'
})
export class AdminCategoriesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly taxonomyService = inject(TaxonomyService);
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<CategoryRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 50, total: 0, totalPages: 1 });
  readonly searchQuery = signal('');

  readonly canWrite = computed(() => this.authService.hasPermission('taxonomy:write'));

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    portal: ['GOV', [Validators.required]],
    description: ['']
  });

  ngOnInit(): void {
    this.loadCategories();
  }

  onSearch(query: string): void {
    this.searchQuery.set(query.trim());
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.taxonomyService
      .listCategories({ q: this.searchQuery() || undefined, includeInactive: true })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load categories.');
          this.loading.set(false);
        }
      });
  }

  onCreate(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, portal, description } = this.form.getRawValue();
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.taxonomyService
      .createCategory({ name, portalScope: [portal], description })
      .subscribe({
        next: (cat) => {
          this.successMessage.set(`Category "${cat.name}" created.`);
          this.form.reset({ name: '', portal: 'GOV', description: '' });
          this.loadCategories();
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to create category.');
        }
      });
  }

  toggleStatus(cat: CategoryRecord): void {
    this.taxonomyService
      .updateCategory(cat._id, { isActive: !cat.isActive, version: cat.__v })
      .subscribe({
        next: () => this.loadCategories(),
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update category.');
        }
      });
  }
}

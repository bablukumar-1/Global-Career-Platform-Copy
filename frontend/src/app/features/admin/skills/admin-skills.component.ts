import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { SkillRecord, TaxonomyService } from '../../../core/services/taxonomy.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-skills',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-skills.component.html',
  styleUrl: './admin-skills.component.css'
})
export class AdminSkillsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly taxonomyService = inject(TaxonomyService);
  readonly authService = inject(AuthService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly items = signal<SkillRecord[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 25, total: 0, totalPages: 1 });
  readonly searchQuery = signal('');

  readonly canWrite = computed(() => this.authService.hasPermission('taxonomy:write'));

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(1)]]
  });

  ngOnInit(): void {
    this.loadSkills(1);
  }

  onSearch(query: string): void {
    this.searchQuery.set(query.trim());
    this.loadSkills(1);
  }

  loadSkills(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.taxonomyService
      .listSkills({ q: this.searchQuery() || undefined, includeInactive: true, page, limit: 25 })
      .subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load skills.');
          this.loading.set(false);
        }
      });
  }

  onCreate(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.taxonomyService.createSkill({ name: this.form.controls.name.value }).subscribe({
      next: (skill) => {
        this.successMessage.set(`Skill "${skill.name}" created.`);
        this.form.reset({ name: '' });
        this.loadSkills(1);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to create skill.');
      }
    });
  }

  toggleStatus(skill: SkillRecord): void {
    this.taxonomyService
      .updateSkill(skill._id, { isActive: !skill.isActive, version: skill.__v })
      .subscribe({
        next: () => this.loadSkills(this.meta().page),
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update skill.');
        }
      });
  }
}

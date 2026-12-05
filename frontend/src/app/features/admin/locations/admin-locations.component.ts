import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import {
  CountryHierarchy,
  LocationNode,
  LocationService
} from '../../../core/services/location.service';
import { PaginationMeta } from '../../../core/services/admin-owner.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../shared/components/error-state/error-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

@Component({
  selector: 'app-admin-locations',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    PaginationComponent
  ],
  templateUrl: './admin-locations.component.html',
  styleUrl: './admin-locations.component.css'
})
export class AdminLocationsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly locationService = inject(LocationService);
  readonly authService = inject(AuthService);

  readonly countries = signal<CountryHierarchy[]>([]);
  readonly selectedCountry = signal<string>('IN');
  readonly selectedParentId = signal<string>('null');
  readonly selectedParentLabel = signal<string>('Root (Depth 1)');
  readonly searchQuery = signal<string>('');

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly nodes = signal<LocationNode[]>([]);
  readonly meta = signal<PaginationMeta>({ page: 1, limit: 25, total: 0, totalPages: 1 });

  readonly currentCountryHierarchy = computed(() =>
    this.countries().find((c) => c.countryCode === this.selectedCountry())
  );

  readonly canWrite = computed(() => this.authService.hasPermission('locations:write'));

  readonly addNodeForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(1)]],
    levelDepth: [1, [Validators.required, Validators.min(1)]],
    code: ['']
  });

  ngOnInit(): void {
    this.locationService.listCountries().subscribe({
      next: (list) => {
        this.countries.set(list);
        if (list.length > 0 && !list.some((c) => c.countryCode === this.selectedCountry())) {
          this.selectedCountry.set(list[0].countryCode);
        }
        this.loadNodes(1);
      },
      error: () => {
        this.errorMessage.set('Unable to load configured countries.');
        this.loading.set(false);
      }
    });
  }

  onCountryChange(event: Event): void {
    const code = (event.target as HTMLSelectElement).value;
    this.selectedCountry.set(code);
    this.selectedParentId.set('null');
    this.selectedParentLabel.set('Root (Depth 1)');
    this.addNodeForm.controls.levelDepth.setValue(1);
    this.loadNodes(1);
  }

  onSearch(query: string): void {
    this.searchQuery.set(query.trim());
    this.loadNodes(1);
  }

  browseChildren(node: LocationNode): void {
    this.selectedParentId.set(node._id);
    this.selectedParentLabel.set(`${node.name} (Depth ${node.levelDepth})`);
    this.addNodeForm.controls.levelDepth.setValue(node.levelDepth + 1);
    this.loadNodes(1);
  }

  resetToRoot(): void {
    this.selectedParentId.set('null');
    this.selectedParentLabel.set('Root (Depth 1)');
    this.addNodeForm.controls.levelDepth.setValue(1);
    this.loadNodes(1);
  }

  loadNodes(page: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.locationService
      .listNodes(this.selectedCountry(), {
        parentId: this.searchQuery() ? undefined : this.selectedParentId(),
        q: this.searchQuery() || undefined,
        includeInactive: true,
        page,
        limit: 25
      })
      .subscribe({
        next: (res) => {
          this.nodes.set(res.items);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to load location nodes.');
          this.loading.set(false);
        }
      });
  }

  onCreateNode(): void {
    if (this.addNodeForm.invalid) {
      this.addNodeForm.markAllAsTouched();
      return;
    }

    const hierarchy = this.currentCountryHierarchy();
    const { name, levelDepth, code } = this.addNodeForm.getRawValue();
    const levelDef = hierarchy?.levels.find((l) => l.depth === Number(levelDepth));

    if (!levelDef) {
      this.errorMessage.set(`Depth ${levelDepth} is not configured for ${this.selectedCountry()}.`);
      return;
    }

    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.locationService
      .createNode(this.selectedCountry(), {
        name,
        levelDepth: Number(levelDepth),
        levelKey: levelDef.key,
        parentId: this.selectedParentId() === 'null' ? null : this.selectedParentId(),
        code: code.trim() || null
      })
      .subscribe({
        next: (node) => {
          this.successMessage.set(`Location "${node.name}" added.`);
          this.addNodeForm.controls.name.setValue('');
          this.addNodeForm.controls.code.setValue('');
          this.loadNodes(1);
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to create location node.');
        }
      });
  }
}

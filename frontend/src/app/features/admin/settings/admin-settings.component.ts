import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminOwnerService, PlatformSetting } from '../../../core/services/admin-owner.service';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    LoadingStateComponent,
    EmptyStateComponent
  ],
  templateUrl: './admin-settings.component.html',
  styleUrl: './admin-settings.component.css'
})
export class AdminSettingsComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly adminOwnerService = inject(AdminOwnerService);

  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly settings = signal<PlatformSetting[]>([]);
  readonly editingSetting = signal<PlatformSetting | null>(null);
  readonly confirmSave = signal(false);

  readonly editForm = this.fb.nonNullable.group({
    jsonValue: ['', [Validators.required]],
    description: ['']
  });

  ngOnInit(): void {
    this.loadSettings();
  }

  loadSettings(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminOwnerService.listSettings().subscribe({
      next: (list) => {
        this.settings.set(list);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load settings.');
        this.loading.set(false);
      }
    });
  }

  startEdit(setting: PlatformSetting): void {
    this.editingSetting.set(setting);
    this.confirmSave.set(false);
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.editForm.setValue({
      jsonValue: JSON.stringify(setting.value, null, 2),
      description: setting.description || ''
    });
  }

  cancelEdit(): void {
    this.editingSetting.set(null);
    this.confirmSave.set(false);
  }

  requestSave(): void {
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }
    try {
      JSON.parse(this.editForm.controls.jsonValue.value);
      this.errorMessage.set(null);
      this.confirmSave.set(true);
    } catch {
      this.errorMessage.set('Setting value must be valid JSON.');
    }
  }

  executeSave(): void {
    const target = this.editingSetting();
    if (!target) {
      return;
    }
    let parsedValue: unknown;
    try {
      parsedValue = JSON.parse(this.editForm.controls.jsonValue.value);
    } catch {
      this.errorMessage.set('Setting value must be valid JSON.');
      return;
    }

    this.adminOwnerService
      .updateSetting(target.key, {
        value: parsedValue,
        description: this.editForm.controls.description.value,
        version: target.__v
      })
      .subscribe({
        next: (updated) => {
          this.successMessage.set(`Setting "${updated.key}" updated and audited.`);
          this.editingSetting.set(null);
          this.confirmSave.set(false);
          this.loadSettings();
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.error?.message || 'Unable to update setting.');
        }
      });
  }
}

import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import { AuthShellComponent } from '../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AuthShellComponent],
  templateUrl: './change-password.component.html',
  styleUrl: './change-password.component.css'
})
export class ChangePasswordComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly i18n = inject(I18nService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly showCurrentPassword = signal(false);
  readonly showNewPassword = signal(false);

  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(128),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
      ]
    ],
    confirmPassword: ['', [Validators.required]]
  });

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue();
    if (newPassword !== confirmPassword) {
      this.errorMessage.set(
        this.i18n.isHindi()
          ? 'नया पासवर्ड और पुष्टि पासवर्ड मेल खाने चाहिए।'
          : 'New password and confirm password must match.'
      );
      return;
    }
    if (currentPassword === newPassword) {
      this.errorMessage.set(
        this.i18n.isHindi()
          ? 'नया पासवर्ड आपके वर्तमान पासवर्ड से भिन्न होना चाहिए।'
          : 'New password must be different from your current password.'
      );
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    this.authService.changePassword({ currentPassword, newPassword }).subscribe({
      next: (msg) => {
        this.loading.set(false);
        this.form.reset();
        this.successMessage.set(msg);
        void this.router.navigate(['/dashboard'], { queryParams: { passwordUpdated: '1' } });
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(
          err?.error?.error?.message ||
            err?.error?.message ||
            this.i18n.t('common.errorGeneric')
        );
      }
    });
  }
}

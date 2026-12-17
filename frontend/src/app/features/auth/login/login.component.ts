import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import { AuthShellComponent } from '../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AuthShellComponent],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly i18n = inject(I18nService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showPassword = signal(false);
  readonly intent = signal<string | null>(null);
  readonly registered = signal(false);
  readonly preservedQueryParams = signal<Record<string, string>>({});

  togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const preserved: Record<string, string> = {};
    const returnUrl = qp.get('returnUrl');
    const applyJobId = qp.get('applyJobId');
    const intent = qp.get('intent');
    if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')) {
      preserved['returnUrl'] = returnUrl;
    }
    if (applyJobId) preserved['applyJobId'] = applyJobId;
    if (intent) {
      preserved['intent'] = intent;
      this.intent.set(intent);
    }
    if (qp.get('registered') === '1') {
      this.registered.set(true);
    }
    this.preservedQueryParams.set(preserved);
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    this.authService.login(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        const qp = this.preservedQueryParams();
        const returnUrl = qp['returnUrl'];
        if (returnUrl) {
          const forward: Record<string, string> = {};
          if (qp['applyJobId']) forward['applyJobId'] = qp['applyJobId'];
          if (qp['intent']) forward['intent'] = qp['intent'];
          void this.router.navigate([returnUrl], { queryParams: forward });
          return;
        }
        void this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(
          err?.error?.error?.message || 'Unable to sign in. Please check your credentials.'
        );
      }
    });
  }
}

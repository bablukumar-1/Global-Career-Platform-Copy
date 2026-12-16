import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PublicRegisterRole } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService } from '../../../core/services/i18n.service';
import { SiteContextService } from '../../../core/services/site-context.service';
import { AuthShellComponent } from '../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, AuthShellComponent],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showPassword = signal(false);
  readonly showConfirmPassword = signal(false);
  readonly confirmPassword = signal('');
  readonly confirmTouched = signal(false);
  readonly intent = signal<string | null>(null);
  readonly preservedQueryParams = signal<Record<string, string>>({});

  togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  toggleConfirmPasswordVisibility(): void {
    this.showConfirmPassword.update((v) => !v);
  }

  readonly roles: ReadonlyArray<{ value: PublicRegisterRole; i18nKey: string; label: string }> = [
    { value: 'CANDIDATE', i18nKey: 'auth.roleCandidate', label: 'Candidate / Job Seeker' },
    { value: 'EMPLOYER', i18nKey: 'auth.roleEmployer', label: 'Employer' },
    { value: 'FREELANCER', i18nKey: 'auth.roleFreelancer', label: 'Freelancer' },
    { value: 'CLIENT', i18nKey: 'auth.roleClient', label: 'Client (Hiring Freelancers)' }
  ];

  readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    role: ['CANDIDATE' as PublicRegisterRole, [Validators.required]],
    countryCode: [''],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/)
      ]
    ]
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
    this.preservedQueryParams.set(preserved);
  }

  onSubmit(): void {
    this.confirmTouched.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.confirmPassword() !== this.form.controls.password.value) {
      this.errorMessage.set('Password and Confirm password must match.');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    const raw = this.form.getRawValue();
    this.authService
      .register({
        fullName: raw.fullName,
        email: raw.email,
        role: raw.role,
        password: raw.password,
        countryCode: raw.countryCode ? raw.countryCode : null
      })
      .subscribe({
      next: (user) => {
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
        if (user.roleCode === 'EMPLOYER') {
          void this.router.navigate(['/employer/jobs']);
        } else if (user.roleCode === 'FREELANCER') {
          void this.router.navigate(['/freelancer/dashboard']);
        } else if (user.roleCode === 'CLIENT') {
          void this.router.navigate(['/client/dashboard']);
        } else {
          void this.router.navigate(['/dashboard']);
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(
          err?.error?.error?.message || 'Registration failed. Please review your details.'
        );
      }
    });
  }
}

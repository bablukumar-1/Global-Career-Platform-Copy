import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { PublicRegisterRole } from '../../../core/models/auth.models';
import { AuthService } from '../../../core/services/auth.service';
import { SiteContextService } from '../../../core/services/site-context.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.css'
})
export class RegisterComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly siteContext = inject(SiteContextService);

  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly roles: ReadonlyArray<{ value: PublicRegisterRole; label: string }> = [
    { value: 'CANDIDATE', label: 'Candidate / Job Seeker' },
    { value: 'EMPLOYER', label: 'Employer' },
    { value: 'FREELANCER', label: 'Freelancer' },
    { value: 'CLIENT', label: 'Client (Hiring Freelancers)' }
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

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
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
      next: () => {
        this.loading.set(false);
        void this.router.navigate(['/dashboard']);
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

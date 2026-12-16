import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { I18nService } from '../../core/services/i18n.service';
import { SeoService } from '../../core/services/seo.service';
import { SiteContextService } from '../../core/services/site-context.service';
import { SupportInquiryCategory, SupportService } from '../../core/services/support.service';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.css'
})
export class ContactComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly supportService = inject(SupportService);
  private readonly authService = inject(AuthService);
  private readonly seoService = inject(SeoService);
  readonly siteContext = inject(SiteContextService);
  readonly i18n = inject(I18nService);

  readonly categories: Array<{ value: SupportInquiryCategory; label: string }> = [
    { value: 'GENERAL_SUPPORT', label: 'General Support' },
    { value: 'OFFICIAL_SOURCE_CORRECTION', label: 'Official Source Correction' },
    { value: 'PRIVACY_OR_LEGAL', label: 'Privacy or Legal Inquiry' },
    { value: 'BUG_REPORT', label: 'Technical Bug Report' },
    { value: 'PARTNERSHIP', label: 'Institutional / Employer Partnership' }
  ];

  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly referenceCode = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    category: ['GENERAL_SUPPORT' as SupportInquiryCategory, [Validators.required]],
    portalCode: ['GENERAL'],
    countryCode: [''],
    referenceUrl: [''],
    subject: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(160)]],
    message: ['', [Validators.required, Validators.minLength(20), Validators.maxLength(3000)]],
    honeypot: ['']
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Contact & Support — Global Career Platform',
      description: 'Submit support inquiries or official government source corrections to our governance team.',
      canonicalPath: '/contact'
    });
    const user = this.authService.currentUser();
    if (user) {
      this.form.patchValue({
        name: user.fullName || '',
        email: user.email || ''
      });
    }
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.submitting.set(true);
    this.errorMessage.set(null);
    this.referenceCode.set(null);

    this.supportService
      .submitInquiry({
        name: raw.name.trim(),
        email: raw.email.trim(),
        category: raw.category,
        portalCode: raw.portalCode || 'GENERAL',
        countryCode: raw.countryCode ? raw.countryCode : null,
        referenceUrl: raw.referenceUrl.trim() ? raw.referenceUrl.trim() : null,
        subject: raw.subject.trim(),
        message: raw.message.trim(),
        ...(raw.honeypot ? { honeypot: raw.honeypot } : {})
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.referenceCode.set(res.referenceCode);
          this.form.patchValue({
            referenceUrl: '',
            subject: '',
            message: ''
          });
        },
        error: (err) => {
          this.submitting.set(false);
          this.errorMessage.set(err?.error?.error?.message || 'Unable to submit inquiry.');
        }
      });
  }
}

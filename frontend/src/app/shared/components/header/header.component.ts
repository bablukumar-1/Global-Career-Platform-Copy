import { CommonModule } from '@angular/common';
import { Component, HostListener, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SiteContextService } from '../../../core/services/site-context.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RouterLinkActive],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);

  readonly mobileMenuOpen = signal(false);

  readonly portalLinks = [
    { label: 'Government Jobs', path: '/gov' },
    { label: 'Private Jobs', path: '/jobs' },
    { label: 'Freelancing', path: '/freelance' },
    { label: 'Career Tools', path: '/tools' },
    { label: 'Career Blog', path: '/blog' }
  ] as const;

  readonly searchForm = this.fb.nonNullable.group({
    q: ['']
  });

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.mobileMenuOpen.set(false);
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  onCountryChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.siteContext.setCountry(select.value);
  }

  onSearchSubmit(): void {
    const q = this.searchForm.controls.q.value.trim();
    this.closeMobileMenu();
    void this.router.navigate(['/search'], {
      queryParams: {
        q: q || null,
        country: this.siteContext.selectedCountryCode()
      }
    });
  }

  onLogout(): void {
    this.closeMobileMenu();
    this.authService.logout().subscribe();
  }
}

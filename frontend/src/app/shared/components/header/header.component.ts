import { CommonModule } from '@angular/common';
import { Component, ElementRef, HostListener, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { I18nService, SupportedLanguage } from '../../../core/services/i18n.service';
import { NotificationsService } from '../../../core/services/notifications.service';
import { PortalCode, SiteContextService } from '../../../core/services/site-context.service';
import { ThemeService } from '../../../core/services/theme.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, RouterLinkActive],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent {
  private readonly fb = inject(FormBuilder);
  private readonly elementRef = inject(ElementRef);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);
  readonly siteContext = inject(SiteContextService);
  readonly notificationsService = inject(NotificationsService);
  readonly i18n = inject(I18nService);
  readonly themeService = inject(ThemeService);

  constructor() {
    effect(() => {
      const user = this.authService.currentUser();
      if (user && !this.authService.hasRole(['OWNER', 'ADMIN'])) {
        this.notificationsService.refreshUnreadCount();
      }
    });
  }

  readonly mobileMenuOpen = signal(false);

  readonly portalLinks: ReadonlyArray<{ i18nKey: string; label: string; path: string; portal: PortalCode }> = [
    { i18nKey: 'nav.gov', label: 'Government Jobs', path: '/gov', portal: 'GOV' },
    { i18nKey: 'nav.jobs', label: 'Private Jobs', path: '/jobs', portal: 'PRIVATE' },
    { i18nKey: 'nav.freelance', label: 'Freelancing', path: '/freelance', portal: 'FREELANCE' },
    { i18nKey: 'nav.tools', label: 'Career Tools', path: '/tools', portal: 'TOOLS' },
    { i18nKey: 'nav.blog', label: 'Career Blog', path: '/blog', portal: 'BLOG' }
  ];

  readonly visiblePortalLinks = computed(() =>
    this.portalLinks
      .filter((item) => this.authService.isOwner() || this.siteContext.isPortalEnabled(item.portal))
      .map((item) => ({ ...item, label: this.i18n.t(item.i18nKey, item.label) }))
  );

  readonly searchForm = this.fb.nonNullable.group({
    q: ['']
  });

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.mobileMenuOpen.set(false);
    this.profileMenuOpen.set(false);
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  readonly profileMenuOpen = signal(false);

  readonly userInitials = computed(() => {
    const user = this.authService.currentUser();
    const source = (user?.fullName || user?.email || 'U').trim();
    const parts = source.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return source.slice(0, 2).toUpperCase();
  });

  readonly roleBadgeLabel = computed(() => {
    const role = this.authService.currentUser()?.roleCode;
    if (!role) return 'Member';
    return role.charAt(0) + role.slice(1).toLowerCase();
  });

  toggleProfileMenu(): void {
    this.profileMenuOpen.update((open) => !open);
  }

  closeProfileMenu(): void {
    this.profileMenuOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.profileMenuOpen()) return;
    const target = event.target as Node | null;
    if (target && !this.elementRef.nativeElement.contains(target)) {
      this.closeProfileMenu();
    }
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
    this.profileMenuOpen.set(false);
  }

  onCountryChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.siteContext.setCountry(select.value);
  }

  onLanguageChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.i18n.setLanguage((select.value === 'hi' ? 'hi' : 'en') as SupportedLanguage);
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
    this.closeProfileMenu();
    this.closeMobileMenu();
    this.authService.logout().subscribe();
  }
}

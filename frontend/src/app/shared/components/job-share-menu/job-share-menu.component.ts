import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  PLATFORM_ID,
  computed,
  inject,
  input,
  signal
} from '@angular/core';
import { TranslatePipe } from '../../pipes/translate.pipe';

@Component({
  selector: 'app-job-share-menu',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './job-share-menu.component.html',
  styleUrl: './job-share-menu.component.css'
})
export class JobShareMenuComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly title = input.required<string>();
  readonly companyName = input.required<string>();
  readonly locationLabel = input<string>('');
  readonly slug = input<string>('');
  readonly route = input<string>('');
  readonly publicationStatus = input<string>('PUBLISHED');
  readonly verificationStatus = input<string>('VERIFIED');
  readonly compact = input<boolean>(false);

  readonly menuOpen = signal(false);
  readonly copied = signal(false);

  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  readonly resolvedPublicPath = computed(() => {
    const slugVal = this.slug().trim();
    if (slugVal) {
      return `/jobs/detail/${slugVal}`;
    }
    const routeVal = this.route().trim();
    if (routeVal.startsWith('/jobs/detail/')) {
      return routeVal;
    }
    return '';
  });

  readonly canShare = computed(
    () =>
      this.publicationStatus() === 'PUBLISHED' &&
      this.verificationStatus() === 'VERIFIED' &&
      Boolean(this.resolvedPublicPath())
  );

  readonly publicUrl = computed(() => {
    const path = this.resolvedPublicPath();
    if (!path) return '';
    if (isPlatformBrowser(this.platformId) && typeof window !== 'undefined') {
      return `${window.location.origin}${path}`;
    }
    return path;
  });

  readonly supportsNativeShare = computed(
    () =>
      isPlatformBrowser(this.platformId) &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
  );

  readonly shareSummary = computed(() => {
    const loc = this.locationLabel().trim();
    return loc
      ? `${this.title()} at ${this.companyName()} (${loc})`
      : `${this.title()} at ${this.companyName()}`;
  });

  readonly whatsappUrl = computed(() => {
    const text = `${this.shareSummary()} - ${this.publicUrl()}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  });

  readonly linkedinUrl = computed(() => {
    return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(this.publicUrl())}`;
  });

  readonly emailUrl = computed(() => {
    const subject = `${this.title()} at ${this.companyName()}`;
    const body = `${this.shareSummary()}\n\n${this.publicUrl()}`;
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });

  toggleMenu(event: Event): void {
    event.stopPropagation();
    if (!this.canShare()) return;
    this.menuOpen.update((v) => !v);
  }

  async shareNative(event: Event): Promise<void> {
    event.stopPropagation();
    if (!this.canShare() || !this.supportsNativeShare()) return;
    try {
      await navigator.share({
        title: `${this.title()} at ${this.companyName()}`,
        text: this.shareSummary(),
        url: this.publicUrl()
      });
      this.menuOpen.set(false);
    } catch {
      // User cancelled native share sheet or browser blocked call
    }
  }

  async copyLink(event: Event): Promise<void> {
    event.stopPropagation();
    if (!this.canShare() || !isPlatformBrowser(this.platformId)) return;
    const url = this.publicUrl();
    let success = false;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        success = true;
      } catch {
        success = false;
      }
    }

    if (!success && typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        success = document.execCommand('copy');
      } catch {
        success = false;
      }
      document.body.removeChild(textarea);
    }

    if (success) {
      this.copied.set(true);
      if (this.copyTimer) clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => this.copied.set(false), 2500);
    }
  }

  onLinkClick(event: Event): void {
    event.stopPropagation();
    this.menuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.menuOpen()) {
      this.menuOpen.set(false);
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.menuOpen()) return;
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.menuOpen.set(false);
    }
  }
}

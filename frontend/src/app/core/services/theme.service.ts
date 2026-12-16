import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';

export type AppTheme = 'light' | 'dark';

const GUEST_THEME_KEY = 'gcp_theme_guest';
const USER_THEME_PREFIX = 'gcp_theme_user_';
const ACTIVE_THEME_MIRROR_KEY = 'gcp_theme_active';
const LEGACY_SHARED_KEY = 'gcp_theme';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(HttpClient, { optional: true })
    ? inject(AuthService, { optional: true })
    : null;

  readonly theme = signal<AppTheme>('light');
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      try {
        window.localStorage.removeItem(LEGACY_SHARED_KEY);
      } catch {
        // Ignore storage errors cleanly.
      }
    }

    effect(() => {
      const ref = this.authService?.currentUser as unknown;
      const user =
        typeof ref === 'function' ? (ref as () => { id?: string } | null)() : (ref as { id?: string } | null);
      const actorKey = this.storageKeyForUser(user?.id ?? null);
      const resolved = this.readThemeForKey(actorKey);
      this.theme.set(resolved);
      this.applyThemeToDom(resolved);
      this.writeActiveMirror(resolved);
    });
  }

  toggleTheme(): void {
    this.setTheme(this.theme() === 'dark' ? 'light' : 'dark');
  }

  setTheme(nextTheme: AppTheme): void {
    const ref = this.authService?.currentUser as unknown;
    const user =
      typeof ref === 'function' ? (ref as () => { id?: string } | null)() : (ref as { id?: string } | null);
    const actorKey = this.storageKeyForUser(user?.id ?? null);
    this.theme.set(nextTheme);
    this.applyThemeToDom(nextTheme);

    if (isPlatformBrowser(this.platformId)) {
      try {
        window.localStorage.setItem(actorKey, nextTheme);
        this.writeActiveMirror(nextTheme);
      } catch {
        // Ignore storage quota / privacy mode errors cleanly.
      }
    }
  }

  storageKeyForCurrentActor(): string {
    const ref = this.authService?.currentUser as unknown;
    const user =
      typeof ref === 'function' ? (ref as () => { id?: string } | null)() : (ref as { id?: string } | null);
    return this.storageKeyForUser(user?.id ?? null);
  }

  private storageKeyForUser(userId: string | null): string {
    return userId ? `${USER_THEME_PREFIX}${userId}` : GUEST_THEME_KEY;
  }

  private readThemeForKey(key: string): AppTheme {
    if (!isPlatformBrowser(this.platformId)) {
      return 'light';
    }
    try {
      const saved = window.localStorage.getItem(key);
      if (saved === 'dark' || saved === 'light') {
        return saved;
      }
    } catch {
      // Ignore storage access errors.
    }
    return 'light';
  }

  private writeActiveMirror(mode: AppTheme): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      window.localStorage.setItem(ACTIVE_THEME_MIRROR_KEY, mode);
    } catch {
      // Ignore storage access errors.
    }
  }

  private applyThemeToDom(mode: AppTheme): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const root = document.documentElement;
    root.classList.toggle('dark', mode === 'dark');
    root.style.colorScheme = mode;
  }
}

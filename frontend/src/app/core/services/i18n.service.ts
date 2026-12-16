import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, effect, inject, signal } from '@angular/core';
import { EN_MESSAGES } from '../i18n/en';
import { HI_MESSAGES } from '../i18n/hi';
import { AuthService } from './auth.service';

export type SupportedLanguage = 'en' | 'hi';

const GUEST_LANG_KEY = 'gljf_lang_guest';
const USER_LANG_PREFIX = 'gljf_lang_user_';
const ACTIVE_LANG_MIRROR_KEY = 'gljf_lang_active';
const LEGACY_LANG_KEY = 'gljf_lang';

const API_ERROR_HI_MAP: ReadonlyArray<[RegExp, string]> = [
  [/invalid credentials/i, 'ईमेल या पासवर्ड गलत है।'],
  [/authentication required|unauthorized/i, 'जारी रखने के लिए कृपया साइन इन करें।'],
  [/forbidden|permission|not authorized/i, 'आपको यह कार्रवाई करने की अनुमति नहीं है।'],
  [/route not found/i, 'अनुरोधित सेवा उपलब्ध नहीं है।'],
  [/already applied/i, 'आप इस नौकरी के लिए पहले ही आवेदन कर चुके हैं।'],
  [/too many|rate limit/i, 'बहुत अधिक प्रयास किए गए हैं। कृपया कुछ देर बाद पुनः प्रयास करें।'],
  [/network|failed to fetch/i, 'सर्वर से संपर्क नहीं हो सका। कृपया अपना इंटरनेट जांचें।']
];

@Injectable({
  providedIn: 'root'
})
export class I18nService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly authService = inject(HttpClient, { optional: true })
    ? inject(AuthService, { optional: true })
    : null;

  private readonly dictionaries: Record<string, Record<string, string>> = {
    en: { ...EN_MESSAGES },
    hi: { ...HI_MESSAGES }
  };

  readonly supportedLanguages: ReadonlyArray<{ code: SupportedLanguage; label: string; nativeLabel: string }> = [
    { code: 'en', label: 'English', nativeLabel: 'EN' },
    { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' }
  ];

  readonly currentLang = signal<SupportedLanguage>(this.readInitialLanguage());
  readonly isHindi = computed(() => this.currentLang() === 'hi');

  constructor() {
    effect(() => {
      const userId = this.readCurrentUserId();
      const key = this.storageKeyForUser(userId);
      const resolved = this.readLangForKey(key);
      this.currentLang.set(resolved);
      this.applyLangToDom(resolved);
      this.writeActiveMirror(resolved);
    });
  }

  private readInitialLanguage(): SupportedLanguage {
    if (!isPlatformBrowser(this.platformId)) return 'en';
    try {
      const active = window.localStorage.getItem(ACTIVE_LANG_MIRROR_KEY);
      if (active === 'hi' || active === 'en') return active;
      const legacy = window.localStorage.getItem(LEGACY_LANG_KEY);
      if (legacy === 'hi' || legacy === 'en') return legacy;
      const guest = window.localStorage.getItem(GUEST_LANG_KEY);
      if (guest === 'hi' || guest === 'en') return guest;
    } catch {
      // Ignore storage access errors.
    }
    return 'en';
  }

  setLanguage(lang: SupportedLanguage): void {
    const normalized: SupportedLanguage = lang === 'hi' ? 'hi' : 'en';
    const userId = this.readCurrentUserId();
    const key = this.storageKeyForUser(userId);
    this.currentLang.set(normalized);
    this.applyLangToDom(normalized);

    if (isPlatformBrowser(this.platformId)) {
      try {
        window.localStorage.setItem(key, normalized);
        window.localStorage.setItem(LEGACY_LANG_KEY, normalized);
        this.writeActiveMirror(normalized);
      } catch {
        // Ignore storage quota errors cleanly.
      }
    }
  }

  registerLocale(code: string, messages: Record<string, string>): void {
    this.dictionaries[code] = { ...(this.dictionaries[code] || {}), ...messages };
  }

  t(key: string, fallback?: string): string {
    const lang = this.currentLang();
    return this.dictionaries[lang]?.[key] || this.dictionaries['en']?.[key] || fallback || key;
  }

  tStatus(status: string | null | undefined): string {
    if (!status) return '';
    const key = `status.${String(status).trim().toUpperCase()}`;
    return this.t(key, String(status).replace(/_/g, ' '));
  }

  tError(rawMessage: string | null | undefined, fallbackKey = 'common.errorGeneric'): string {
    const msg = (rawMessage || '').trim();
    if (!this.isHindi()) {
      return msg || this.t(fallbackKey);
    }
    for (const [pattern, translated] of API_ERROR_HI_MAP) {
      if (pattern.test(msg)) {
        return translated;
      }
    }
    return msg ? this.t(fallbackKey) : this.t(fallbackKey);
  }

  private readCurrentUserId(): string | null {
    const ref = this.authService?.currentUser as unknown;
    const user =
      typeof ref === 'function'
        ? (ref as () => { id?: string } | null)()
        : (ref as { id?: string } | null);
    return user?.id ?? null;
  }

  private storageKeyForUser(userId: string | null): string {
    return userId ? `${USER_LANG_PREFIX}${userId}` : GUEST_LANG_KEY;
  }

  private readLangForKey(key: string): SupportedLanguage {
    if (!isPlatformBrowser(this.platformId)) return 'en';
    try {
      const saved = window.localStorage.getItem(key);
      if (saved === 'hi' || saved === 'en') {
        return saved;
      }
    } catch {
      // Ignore storage access errors.
    }
    return 'en';
  }

  private writeActiveMirror(lang: SupportedLanguage): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.localStorage.setItem(ACTIVE_LANG_MIRROR_KEY, lang);
    } catch {
      // Ignore storage access errors.
    }
  }

  private applyLangToDom(lang: SupportedLanguage): void {
    if (!isPlatformBrowser(this.platformId)) return;
    document.documentElement.lang = lang;
  }
}

import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  PLATFORM_ID,
  SecurityContext,
  ViewChild,
  forwardRef,
  inject,
  signal
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';

@Component({
  selector: 'app-rich-text-editor',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './rich-text-editor.component.html',
  styleUrl: './rich-text-editor.component.css',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RichTextEditorComponent),
      multi: true
    }
  ]
})
export class RichTextEditorComponent implements ControlValueAccessor, AfterViewInit {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly platformId = inject(PLATFORM_ID);

  @ViewChild('editorSurface') editorSurface?: ElementRef<HTMLDivElement>;

  @Input() editorId = 'rich-editor';
  @Input() label = 'Rich Text';
  @Input() placeholder = 'Write formatted content...';
  @Input() minChars = 0;
  @Input() maxChars = 15000;

  readonly showPreview = signal(false);
  readonly linkPromptOpen = signal(false);
  readonly linkUrlInput = signal('https://');
  readonly linkError = signal<string | null>(null);
  readonly disabled = signal(false);
  readonly htmlValue = signal('');
  readonly charCount = signal(0);
  readonly wordCount = signal(0);

  private pendingInitialHtml = '';
  private savedRange: Range | null = null;
  private onChange: (val: string) => void = () => {};
  private onTouched: () => void = () => {};

  ngAfterViewInit(): void {
    if (this.editorSurface && this.pendingInitialHtml) {
      this.setEditorHtml(this.pendingInitialHtml);
    }
  }

  writeValue(value: string | null | undefined): void {
    const html = value ?? '';
    this.pendingInitialHtml = html;
    if (this.editorSurface) {
      this.setEditorHtml(html);
    } else {
      const safe = this.sanitizeForRender(html);
      this.htmlValue.set(safe);
      this.updateCountsFromHtml(safe);
    }
  }

  registerOnChange(fn: (val: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  private setEditorHtml(rawHtml: string): void {
    const safe = this.sanitizeForRender(rawHtml);
    if (this.editorSurface) {
      this.editorSurface.nativeElement.innerHTML = safe;
    }
    this.htmlValue.set(safe);
    this.updateCountsFromHtml(safe);
  }

  private sanitizeForRender(html: string): string {
    return this.sanitizer.sanitize(SecurityContext.HTML, html) ?? '';
  }

  private updateCountsFromHtml(html: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      const stripped = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      this.charCount.set(stripped.length);
      this.wordCount.set(stripped ? stripped.split(' ').length : 0);
      return;
    }
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    const text = (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
    this.charCount.set(text.length);
    this.wordCount.set(text ? text.split(' ').length : 0);
  }

  onEditorInput(): void {
    if (!this.editorSurface) {
      return;
    }
    const raw = this.editorSurface.nativeElement.innerHTML;
    const cleaned = this.sanitizeForRender(raw);
    this.htmlValue.set(cleaned);
    this.updateCountsFromHtml(cleaned);
    this.onChange(this.charCount() === 0 ? '' : cleaned);
  }

  onEditorBlur(): void {
    this.onTouched();
  }

  onKeyDown(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey)) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'b') {
      event.preventDefault();
      this.exec('bold');
    } else if (key === 'i') {
      event.preventDefault();
      this.exec('italic');
    } else if (key === 'u') {
      event.preventDefault();
      this.exec('underline');
    } else if (key === 'z') {
      event.preventDefault();
      this.exec(event.shiftKey ? 'redo' : 'undo');
    } else if (key === 'y') {
      event.preventDefault();
      this.exec('redo');
    }
  }

  exec(command: string, value?: string): void {
    if (!isPlatformBrowser(this.platformId) || this.disabled()) {
      return;
    }
    this.editorSurface?.nativeElement.focus();
    document.execCommand(command, false, value);
    this.onEditorInput();
  }

  onBlockChange(event: Event): void {
    const tag = (event.target as HTMLSelectElement).value;
    if (tag) {
      this.exec('formatBlock', tag);
    }
  }

  onFontFamilyChange(event: Event): void {
    const font = (event.target as HTMLSelectElement).value;
    if (font) {
      this.exec('fontName', font);
    }
  }

  onFontSizeChange(event: Event): void {
    const size = (event.target as HTMLSelectElement).value;
    if (size) {
      this.exec('fontSize', size);
    }
  }

  onTextColorChange(event: Event): void {
    const color = (event.target as HTMLInputElement).value;
    this.exec('foreColor', color);
  }

  onHighlightColorChange(event: Event): void {
    const color = (event.target as HTMLInputElement).value;
    this.exec('hiliteColor', color);
  }

  onLineSpacingChange(event: Event): void {
    const spacing = (event.target as HTMLSelectElement).value;
    if (!spacing || !isPlatformBrowser(this.platformId) || !this.editorSurface) {
      return;
    }
    this.editorSurface.nativeElement.style.lineHeight = spacing;
    this.onEditorInput();
  }

  openLinkPrompt(): void {
    if (isPlatformBrowser(this.platformId)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        this.savedRange = sel.getRangeAt(0).cloneRange();
      }
    }
    this.linkUrlInput.set('https://');
    this.linkError.set(null);
    this.linkPromptOpen.set(true);
  }

  closeLinkPrompt(): void {
    this.linkPromptOpen.set(false);
    this.linkError.set(null);
  }

  applyLink(): void {
    const raw = this.linkUrlInput().trim();
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      this.linkError.set('Enter a valid http:// or https:// URL.');
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      this.linkError.set('Only http:// and https:// URLs are allowed.');
      return;
    }

    if (isPlatformBrowser(this.platformId) && this.savedRange) {
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(this.savedRange);
    }
    this.exec('createLink', parsed.toString());
    this.linkPromptOpen.set(false);
    this.savedRange = null;
  }

  togglePreview(): void {
    this.showPreview.update((v) => !v);
  }
}

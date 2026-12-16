import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { I18nService } from '../../../core/services/i18n.service';

@Component({
  selector: 'app-error-state',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './error-state.component.html',
  styleUrl: './error-state.component.css'
})
export class ErrorStateComponent {
  readonly i18n = inject(I18nService);
  @Input() title = '';
  @Input() message = '';
  @Input() retryable = true;
  @Output() retry = new EventEmitter<void>();
}

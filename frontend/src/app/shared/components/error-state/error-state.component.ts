import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-error-state',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './error-state.component.html',
  styleUrl: './error-state.component.css'
})
export class ErrorStateComponent {
  @Input() title = 'Something went wrong';
  @Input() message = 'Unable to load the requested data.';
  @Input() retryable = true;
  @Output() retry = new EventEmitter<void>();
}

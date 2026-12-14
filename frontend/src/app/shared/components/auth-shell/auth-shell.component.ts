import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './auth-shell.component.html',
  styleUrl: './auth-shell.component.css'
})
export class AuthShellComponent {
  @Input() heading = 'Welcome back';
  @Input() subheading = 'Access verified global career opportunities in one place.';
  @Input() contextNote = 'Protected by encrypted sessions, CSRF checks, and role-based access control.';
}

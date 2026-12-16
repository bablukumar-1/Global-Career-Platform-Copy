import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { SeoService } from '../../core/services/seo.service';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './about.component.html',
  styleUrl: './about.component.css'
})
export class AboutComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  readonly i18n = inject(I18nService);

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'About Global Career Platform',
      description:
        'Learn about our five-portal career platform, official source verification standards, and zero-cost candidate accessibility.',
      canonicalPath: '/about'
    });
  }
}

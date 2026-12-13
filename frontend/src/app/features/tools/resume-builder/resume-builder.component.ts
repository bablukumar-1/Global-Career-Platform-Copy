import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Component, OnInit, PLATFORM_ID, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SeoService } from '../../../core/services/seo.service';
import {
  ResumeRecord,
  ResumeTemplateKey,
  ToolsService
} from '../../../core/services/tools.service';
import { LoadingStateComponent } from '../../../shared/components/loading-state/loading-state.component';

function emptyDraft(): ResumeRecord {
  return {
    title: 'Software Engineer Resume',
    templateKey: 'CLASSIC',
    personalInfo: {
      fullName: '',
      headline: '',
      email: '',
      phone: '',
      locationLabel: '',
      portfolioUrl: null,
      linkedinUrl: null
    },
    summary: '',
    experience: [],
    education: [],
    skills: [],
    projects: [],
    certifications: [],
    languages: [],
    isDefault: false
  };
}

@Component({
  selector: 'app-resume-builder',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, LoadingStateComponent],
  templateUrl: './resume-builder.component.html',
  styleUrl: './resume-builder.component.css'
})
export class ResumeBuilderComponent implements OnInit {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly toolsService = inject(ToolsService);
  private readonly seoService = inject(SeoService);
  readonly authService = inject(AuthService);

  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly resumes = signal<ResumeRecord[]>([]);
  readonly draft = signal<ResumeRecord>(emptyDraft());
  readonly skillsText = signal('');

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'Structured Resume Builder — Career Tools',
      description: 'Create structured resumes, export JSON backups, and print to PDF at zero cost.',
      canonicalPath: '/tools/resume-builder'
    });
    if (this.authService.isAuthenticated()) {
      this.loadResumes();
    } else {
      this.syncSkillsText();
    }
  }

  loadResumes(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.toolsService.listResumes().subscribe({
      next: (items) => {
        this.resumes.set(items);
        if (items.length > 0 && !this.draft()._id) {
          this.selectResume(items[0]);
        }
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to load saved resumes.');
        this.loading.set(false);
      }
    });
  }

  selectResume(item: ResumeRecord): void {
    this.draft.set(JSON.parse(JSON.stringify(item)));
    this.syncSkillsText();
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }

  newResume(): void {
    this.draft.set(emptyDraft());
    this.skillsText.set('');
    this.successMessage.set(null);
    this.errorMessage.set(null);
  }

  setTemplate(tpl: ResumeTemplateKey): void {
    this.draft.update((d) => ({ ...d, templateKey: tpl }));
  }

  addExperience(): void {
    this.draft.update((d) => ({
      ...d,
      experience: [
        ...d.experience,
        { company: '', role: '', location: '', startDate: '2023-01', endDate: 'Present', highlights: '' }
      ]
    }));
  }

  removeExperience(index: number): void {
    this.draft.update((d) => ({
      ...d,
      experience: d.experience.filter((_, i) => i !== index)
    }));
  }

  addEducation(): void {
    this.draft.update((d) => ({
      ...d,
      education: [
        ...d.education,
        { institution: '', degree: '', fieldOfStudy: '', startYear: '2018', endYear: '2022' }
      ]
    }));
  }

  removeEducation(index: number): void {
    this.draft.update((d) => ({
      ...d,
      education: d.education.filter((_, i) => i !== index)
    }));
  }

  onSkillsInput(raw: string): void {
    this.skillsText.set(raw);
    const parsed = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 40);
    this.draft.update((d) => ({ ...d, skills: parsed }));
  }

  saveResume(): void {
    if (!this.authService.isAuthenticated()) {
      this.errorMessage.set('Please sign in to save resumes to your account (up to 5).');
      return;
    }
    const payload = this.draft();
    if (!payload.title.trim() || !payload.personalInfo.fullName.trim()) {
      this.errorMessage.set('Resume title and full name are required.');
      return;
    }

    this.busy.set(true);
    this.errorMessage.set(null);
    this.successMessage.set(null);

    const obs = payload._id
      ? this.toolsService.updateResume(payload._id, { ...payload, version: payload.__v })
      : this.toolsService.createResume(payload);

    obs.subscribe({
      next: (saved) => {
        this.draft.set(JSON.parse(JSON.stringify(saved)));
        this.syncSkillsText();
        this.busy.set(false);
        this.successMessage.set('Resume saved to your account.');
        this.loadResumes();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to save resume.');
        this.busy.set(false);
      }
    });
  }

  markDefault(id: string): void {
    this.busy.set(true);
    this.toolsService.setDefaultResume(id).subscribe({
      next: (updated) => {
        this.draft.set(JSON.parse(JSON.stringify(updated)));
        this.busy.set(false);
        this.successMessage.set('Default resume updated.');
        this.loadResumes();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to update default resume.');
        this.busy.set(false);
      }
    });
  }

  deleteResume(id: string): void {
    this.busy.set(true);
    this.toolsService.deleteResume(id).subscribe({
      next: () => {
        this.busy.set(false);
        this.newResume();
        this.successMessage.set('Resume deleted.');
        this.loadResumes();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.error?.message || 'Unable to delete resume.');
        this.busy.set(false);
      }
    });
  }

  printPdf(): void {
    if (isPlatformBrowser(this.platformId)) {
      window.print();
    }
  }

  exportJson(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const data = JSON.stringify(this.draft(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(this.draft().title || 'resume').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private syncSkillsText(): void {
    this.skillsText.set((this.draft().skills || []).join(', '));
  }
}

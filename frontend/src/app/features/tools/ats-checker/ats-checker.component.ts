import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { SeoService } from '../../../core/services/seo.service';
import { ResumeRecord, ToolsService } from '../../../core/services/tools.service';

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'and', 'any', 'are', 'because',
  'been', 'before', 'being', 'below', 'between', 'both', 'but', 'can', 'could', 'did', 'does',
  'doing', 'down', 'during', 'each', 'few', 'for', 'from', 'further', 'had', 'has', 'have',
  'having', 'here', 'hers', 'herself', 'him', 'himself', 'his', 'how', 'into', 'its', 'itself',
  'just', 'more', 'most', 'must', 'need', 'nor', 'not', 'now', 'off', 'once', 'only', 'other',
  'our', 'ours', 'out', 'over', 'own', 'same', 'she', 'should', 'some', 'such', 'than', 'that',
  'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this',
  'those', 'through', 'too', 'under', 'until', 'very', 'was', 'were', 'what', 'when', 'where',
  'which', 'while', 'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your', 'yours',
  'role', 'team', 'work', 'working', 'years', 'experience', 'looking', 'strong', 'required'
]);

@Component({
  selector: 'app-ats-checker',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './ats-checker.component.html',
  styleUrl: './ats-checker.component.css'
})
export class AtsCheckerComponent implements OnInit {
  private readonly seoService = inject(SeoService);
  private readonly toolsService = inject(ToolsService);
  readonly authService = inject(AuthService);

  readonly savedResumes = signal<ResumeRecord[]>([]);
  readonly resumeText = signal('');
  readonly jobDescription = signal('');

  readonly analysis = computed(() => {
    const resume = this.resumeText().trim();
    const jd = this.jobDescription().trim();
    if (!resume || !jd) return null;

    const jdTokens = this.extractKeywords(jd);
    const resumeLower = resume.toLowerCase();
    const resumeTokenSet = new Set(this.extractKeywords(resume));

    const matched: string[] = [];
    const missing: string[] = [];
    for (const kw of jdTokens) {
      if (resumeTokenSet.has(kw) || resumeLower.includes(kw)) {
        matched.push(kw);
      } else {
        missing.push(kw);
      }
    }

    const score = jdTokens.length > 0 ? Math.round((matched.length / jdTokens.length) * 100) : 0;
    const wordCount = resume.split(/\s+/).filter(Boolean).length;
    const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(resume);
    const hasMetrics = /\d+%|\$\d+|\d+\+?\s*(years|yrs|projects|users)/i.test(resume);

    return {
      score,
      matched: matched.slice(0, 30),
      missing: missing.slice(0, 30),
      totalKeywords: jdTokens.length,
      wordCount,
      hasEmail,
      hasMetrics
    };
  });

  ngOnInit(): void {
    this.seoService.updateMeta({
      title: 'ATS Keyword Checker — Career Tools',
      description: 'Deterministic ATS keyword match & readiness checker with zero paid APIs.',
      canonicalPath: '/tools/ats-checker'
    });
    if (this.authService.isAuthenticated()) {
      this.toolsService.listResumes().subscribe({
        next: (items) => this.savedResumes.set(items),
        error: () => this.savedResumes.set([])
      });
    }
  }

  loadSavedResume(resumeId: string): void {
    const found = this.savedResumes().find((r) => r._id === resumeId);
    if (!found) return;
    const parts = [
      found.personalInfo.fullName,
      found.personalInfo.headline,
      found.personalInfo.email,
      found.summary,
      found.skills.join(' '),
      ...found.experience.map((e) => `${e.role} ${e.company} ${e.highlights}`),
      ...found.education.map((e) => `${e.degree} ${e.institution}`)
    ];
    this.resumeText.set(parts.filter(Boolean).join('\n'));
  }

  private extractKeywords(text: string): string[] {
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9+#.\s-]/g, ' ')
      .split(/\s+/)
      .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
      .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
    return Array.from(new Set(tokens)).slice(0, 45);
  }
}

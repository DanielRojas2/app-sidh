import { Component, computed, input } from '@angular/core';
import { evaluatePisiPassword } from '../../../core/validators/sidh.validators';

@Component({
  selector: 'app-password-strength',
  standalone: true,
  template: `
    <div class="pisi-box" role="region" aria-label="Requisitos de contraseña">
      <div class="pisi-bar">
        <div class="pisi-fill" [style.width.%]="scorePercent()" [class]="levelClass()"></div>
      </div>
      <div class="pisi-chips">
        <span class="chip" [class.ok]="rules().minLength">10+ car.</span>
        <span class="chip" [class.ok]="rules().hasUpper">A-Z</span>
        <span class="chip" [class.ok]="rules().hasLower">a-z</span>
        <span class="chip" [class.ok]="rules().hasDigit">0-9</span>
        <span class="chip" [class.ok]="rules().hasSpecial">Símbolo</span>
      </div>
    </div>
  `,
  styles: [
    `
      .pisi-box {
        margin-top: 0.2rem;
        padding: 0.4rem 0.6rem;
        background: var(--sidh-surface-muted);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-sm);
      }
      .pisi-bar {
        height: 4px;
        background: #e5e7eb;
        border-radius: 99px;
        overflow: hidden;
        margin-bottom: 0.35rem;
      }
      .pisi-fill {
        height: 100%;
        transition: width 0.2s ease, background-color 0.2s ease;
        &.weak { background: var(--sidh-danger); }
        &.medium { background: var(--sidh-warning); }
        &.strong { background: var(--sidh-success); }
      }
      .pisi-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.3rem;
      }
      .chip {
        font-size: 0.68rem;
        font-weight: 600;
        padding: 0.1rem 0.42rem;
        border-radius: 99px;
        background: #eceef2;
        color: var(--sidh-text-muted);
        transition: background-color 0.15s ease, color 0.15s ease;

        &.ok {
          background: var(--sidh-success-bg);
          color: var(--sidh-success);
        }
      }
    `,
  ],
})
export class PasswordStrengthComponent {
  readonly password = input<string>('');
  readonly rules = computed(() => evaluatePisiPassword(this.password()));

  readonly scorePercent = computed(() => {
    const r = this.rules();
    const count = [r.minLength, r.hasUpper, r.hasLower, r.hasDigit, r.hasSpecial].filter(Boolean).length;
    return (count / 5) * 100;
  });

  readonly levelClass = computed(() => {
    const pct = this.scorePercent();
    if (pct === 100) return 'strong';
    if (pct >= 60) return 'medium';
    return 'weak';
  });
}

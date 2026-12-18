import { Component, computed, input } from '@angular/core';
import { evaluatePisiPassword } from '../../../core/validators/sidh.validators';

@Component({
  selector: 'app-password-strength',
  standalone: true,
  template: `
    <div class="pisi-box" role="region" aria-label="Requisitos de contraseña PISI">
      <div class="pisi-bar">
        <div class="pisi-fill" [style.width.%]="scorePercent()" [class]="levelClass()"></div>
      </div>
      <ul class="pisi-rules">
        <li [class.ok]="rules().minLength">Mínimo 10 caracteres</li>
        <li [class.ok]="rules().hasUpper">1 letra mayúscula (A-Z)</li>
        <li [class.ok]="rules().hasLower">1 letra minúscula (a-z)</li>
        <li [class.ok]="rules().hasDigit">1 dígito (0-9)</li>
        <li [class.ok]="rules().hasSpecial">1 carácter especial (!&#64;#$%...)</li>
      </ul>
    </div>
  `,
  styles: [
    `
      .pisi-box {
        margin-top: 0.45rem;
        padding: 0.65rem 0.8rem;
        background: var(--sidh-surface-muted);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-sm);
      }
      .pisi-bar {
        height: 5px;
        background: #e5e7eb;
        border-radius: 99px;
        overflow: hidden;
        margin-bottom: 0.5rem;
      }
      .pisi-fill {
        height: 100%;
        transition: width 0.2s ease, background-color 0.2s ease;
        &.weak { background: var(--sidh-danger); }
        &.medium { background: var(--sidh-warning); }
        &.strong { background: var(--sidh-success); }
      }
      .pisi-rules {
        list-style: none;
        margin: 0;
        padding: 0;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 0.25rem 0.6rem;
        font-size: 0.76rem;
        color: var(--sidh-text-muted);

        li::before {
          content: '○ ';
          font-weight: 700;
        }
        li.ok {
          color: var(--sidh-success);
          font-weight: 500;
          &::before { content: '✓ '; }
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

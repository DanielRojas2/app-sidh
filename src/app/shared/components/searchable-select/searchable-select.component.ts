import {
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

export interface SelectOption {
  value: number | string;
  label: string;
  keywords?: string;
}

/**
 * Select dinámico buscable (Combobox):
 * permite abrir el listado completo o escribir para filtrar coincidencias (ej. "10" en piezas o "Bol" en país).
 */
@Component({
  selector: 'app-searchable-select',
  standalone: true,
  template: `
    <div class="combo-wrap" [class.open]="open()">
      <div class="combo-input-box" [class.invalid]="invalid()">
        <input
          type="text"
          class="combo-input"
          [value]="query()"
          [placeholder]="placeholder()"
          (focus)="onFocus()"
          (input)="onInput($event)"
          autocomplete="off"
          [attr.aria-label]="placeholder()"
        />
        @if (value() !== null && value() !== undefined && value() !== '') {
          <button
            type="button"
            class="combo-clear"
            (click)="clear($event)"
            aria-label="Limpiar selección"
            tabindex="-1"
          >
            ✕
          </button>
        }
        <button
          type="button"
          class="combo-chevron"
          (click)="toggle($event)"
          aria-label="Desplegar opciones"
          tabindex="-1"
        >
          ▾
        </button>
      </div>

      @if (open()) {
        <ul class="combo-list" role="listbox">
          @if (filteredOptions().length === 0) {
            <li class="combo-empty">Sin coincidencias para "{{ query() }}"</li>
          } @else {
            @for (opt of filteredOptions(); track opt.value) {
              <li
                role="option"
                class="combo-option"
                [class.selected]="opt.value === value()"
                (mousedown)="selectOption(opt, $event)"
              >
                {{ opt.label }}
              </li>
            }
          }
        </ul>
      }
    </div>
  `,
  styles: [
    `
      .combo-wrap {
        position: relative;
        width: 100%;
      }
      .combo-input-box {
        display: flex;
        align-items: center;
        min-height: 38px;
        background: var(--sidh-surface);
        border: 1px solid var(--sidh-border-strong);
        border-radius: var(--radius-md);
        padding: 0 0.35rem 0 0.7rem;
        transition: border-color var(--transition-fast), box-shadow var(--transition-fast);

        &:focus-within {
          border-color: var(--sidh-primary);
          box-shadow: 0 0 0 3px rgba(107, 15, 26, 0.11);
        }

        &.invalid {
          border-color: var(--sidh-danger);
        }
      }
      .combo-input {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        font-family: var(--font-body);
        font-size: 0.88rem;
        color: var(--sidh-text);
        height: 36px;

        &::placeholder {
          color: var(--sidh-text-muted);
        }
      }
      .combo-clear,
      .combo-chevron {
        background: transparent;
        border: none;
        color: var(--sidh-text-muted);
        cursor: pointer;
        padding: 0.2rem 0.35rem;
        font-size: 0.8rem;
        line-height: 1;

        &:hover {
          color: var(--sidh-text);
        }
      }
      .combo-list {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        right: 0;
        max-height: 200px;
        overflow-y: auto;
        margin: 0;
        padding: 0.25rem;
        list-style: none;
        background: var(--sidh-surface);
        border: 1px solid var(--sidh-border);
        border-radius: var(--radius-md);
        box-shadow: var(--shadow-md);
        z-index: 9500;
      }
      .combo-option {
        padding: 0.5rem 0.65rem;
        border-radius: var(--radius-sm);
        font-size: 0.86rem;
        color: var(--sidh-text);
        cursor: pointer;

        &:hover {
          background: var(--sidh-surface-muted);
        }

        &.selected {
          background: var(--sidh-primary-soft);
          color: var(--sidh-primary);
          font-weight: 600;
        }
      }
      .combo-empty {
        padding: 0.6rem 0.7rem;
        font-size: 0.82rem;
        color: var(--sidh-text-muted);
        text-align: center;
      }
    `,
  ],
})
export class SearchableSelectComponent {
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly options = input<SelectOption[]>([]);
  readonly value = input<number | string | null>(null);
  readonly placeholder = input<string>('Buscar o seleccionar...');
  readonly invalid = input<boolean>(false);
  readonly valueChange = output<number | string | null>();

  readonly open = signal(false);
  readonly query = signal('');
  private isTyping = false;

  readonly filteredOptions = computed(() => {
    const q = this.normalize(this.query());
    const opts = this.options();
    if (!q || !this.isTyping) return opts;
    return opts.filter((o) => {
      const hay = this.normalize(`${o.label} ${o.keywords ?? ''}`);
      return hay.includes(q);
    });
  });

  constructor() {
    // Sincronizar texto visible cuando cambia el value desde afuera
    effect(() => {
      const val = this.value();
      const opts = this.options();
      if (this.isTyping) return;
      const found = opts.find((o) => o.value === val);
      this.query.set(found ? found.label : '');
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.hostRef.nativeElement.contains(event.target as Node)) {
      this.closeAndRestore();
    }
  }

  onFocus(): void {
    this.open.set(true);
    this.isTyping = false;
  }

  toggle(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.open()) {
      this.closeAndRestore();
    } else {
      this.open.set(true);
      this.isTyping = false;
    }
  }

  onInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.isTyping = true;
    this.query.set(val);
    this.open.set(true);
    if (!val.trim()) {
      this.valueChange.emit(null);
    }
  }

  selectOption(opt: SelectOption, event: Event): void {
    event.preventDefault();
    this.isTyping = false;
    this.query.set(opt.label);
    this.open.set(false);
    this.valueChange.emit(opt.value);
  }

  clear(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.isTyping = false;
    this.query.set('');
    this.valueChange.emit(null);
  }

  private closeAndRestore(): void {
    this.open.set(false);
    this.isTyping = false;
    const found = this.options().find((o) => o.value === this.value());
    this.query.set(found ? found.label : '');
  }

  private normalize(str: string): string {
    return str
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }
}

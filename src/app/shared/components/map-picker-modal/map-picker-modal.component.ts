import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';

const ORURO_CENTER: [number, number] = [-17.9698, -67.1145];
// Bounding box aproximado de la ciudad de Oruro (left,top,right,bottom)
const ORURO_VIEWBOX = '-67.185,-17.895,-67.040,-18.045';

interface SearchResultItem {
  lat: number;
  lon: number;
  label: string;
}

@Component({
  selector: 'app-map-picker-modal',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="map-backdrop" role="dialog" aria-modal="true" aria-labelledby="map-modal-title" (click)="closed.emit()">
      <div class="map-modal" (click)="$event.stopPropagation()">
        <header class="map-header">
          <div>
            <h3 id="map-modal-title">Ubicar Establecimiento en Oruro</h3>
            <p class="map-sub">Toque o arrastre el pin sobre la ubicación exacta.</p>
          </div>
          <button type="button" class="close-btn" (click)="closed.emit()" aria-label="Cerrar mapa">✕</button>
        </header>

        <div class="map-search-bar">
          <input
            type="text"
            class="form-control search-input"
            [(ngModel)]="searchQuery"
            (keydown.enter)="buscarDireccion($event)"
            placeholder="Ej. Calle Bolívar, Sucre, 6 de Octubre..."
          />
          <button type="button" class="btn btn-soft btn-sm" (click)="buscarDireccion()" [disabled]="searching()">
            {{ searching() ? '...' : 'Buscar' }}
          </button>
        </div>

        @if (suggestions().length > 1) {
          <div class="suggestions-bar">
            @for (s of suggestions(); track s.label) {
              <button type="button" class="suggestion-pill" (click)="selectSuggestion(s)">
                {{ s.label }}
              </button>
            }
          </div>
        }

        @if (statusMsg()) {
          <div class="map-status">{{ statusMsg() }}</div>
        }

        <div class="map-stage">
          <div #mapContainer class="map-canvas"></div>
        </div>

        <footer class="map-footer">
          <div class="coords-display">
            <span class="coords-label">Coordenadas:</span>
            <strong class="coords-val">{{ selectedCoords() }}</strong>
          </div>
          <div class="map-actions">
            <button type="button" class="btn btn-secondary btn-sm" (click)="closed.emit()">Cancelar</button>
            <button type="button" class="btn btn-primary btn-sm" (click)="confirmar()">Confirmar</button>
          </div>
        </footer>
      </div>
    </div>
  `,
  styles: [
    `
      .map-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.65);
        backdrop-filter: blur(2px);
        z-index: 9500;
        display: grid;
        place-items: center;
        padding: 0.75rem;
      }
      .map-modal {
        background: var(--sidh-surface);
        border-radius: var(--radius-lg);
        width: min(700px, 100%);
        max-height: 92dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: var(--shadow-lg);
      }
      .map-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding: 0.8rem 1rem 0.6rem;
        border-bottom: 1px solid var(--sidh-border);
        flex-shrink: 0;

        h3 {
          margin: 0;
          font-size: 1rem;
          color: var(--sidh-primary);
        }
      }
      .map-sub {
        margin: 0.1rem 0 0;
        font-size: 0.76rem;
        color: var(--sidh-text-secondary);
      }
      .close-btn {
        background: transparent;
        border: none;
        font-size: 1.05rem;
        color: var(--sidh-text-muted);
        cursor: pointer;
        padding: 0.15rem 0.35rem;
        border-radius: var(--radius-sm);
        &:hover { background: var(--sidh-surface-muted); color: var(--sidh-text); }
      }
      .map-search-bar {
        display: flex;
        gap: 0.45rem;
        padding: 0.55rem 1rem;
        background: var(--sidh-surface-muted);
        border-bottom: 1px solid var(--sidh-border);
        flex-shrink: 0;
      }
      .search-input {
        min-height: 36px;
        padding: 0.35rem 0.7rem;
        font-size: 0.85rem;
      }
      .suggestions-bar {
        display: flex;
        flex-wrap: nowrap;
        overflow-x: auto;
        gap: 0.35rem;
        padding: 0.4rem 1rem;
        background: #fff;
        border-bottom: 1px solid var(--sidh-border);
        flex-shrink: 0;
      }
      .suggestion-pill {
        white-space: nowrap;
        font-size: 0.74rem;
        font-weight: 600;
        padding: 0.2rem 0.6rem;
        border-radius: 99px;
        border: 1px solid var(--sidh-primary-border);
        background: var(--sidh-primary-soft);
        color: var(--sidh-primary);
        cursor: pointer;
        &:hover { background: #f6d5d9; }
      }
      .map-status {
        padding: 0.35rem 1rem;
        font-size: 0.75rem;
        background: var(--sidh-primary-soft);
        color: var(--sidh-primary);
        border-bottom: 1px solid var(--sidh-primary-border);
        flex-shrink: 0;
      }
      // Contenedor estricto con position: relative y overflow: hidden para evitar desborde de tiles
      .map-stage {
        position: relative;
        width: 100%;
        height: min(48dvh, 360px);
        min-height: 250px;
        overflow: hidden;
        isolation: isolate;
        background: #e9ecef;
      }
      .map-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .map-footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.65rem 1rem;
        border-top: 1px solid var(--sidh-border);
        background: var(--sidh-surface);
        flex-shrink: 0;
        position: relative;
        z-index: 2;
      }
      .coords-display {
        display: flex;
        flex-direction: column;
        line-height: 1.2;
      }
      .coords-label {
        font-size: 0.7rem;
        color: var(--sidh-text-muted);
      }
      .coords-val {
        font-size: 0.82rem;
        font-family: monospace;
        color: var(--sidh-text);
      }
      .map-actions {
        display: flex;
        gap: 0.45rem;
      }
    `,
  ],
})
export class MapPickerModalComponent implements AfterViewInit, OnDestroy {
  readonly initialCoords = input<string>('');
  readonly initialAddress = input<string>('');
  readonly coordsSelected = output<string>();
  readonly closed = output<void>();

  readonly mapContainer = viewChild.required<ElementRef<HTMLDivElement>>('mapContainer');

  readonly searching = signal(false);
  readonly statusMsg = signal<string | null>(null);
  readonly selectedCoords = signal<string>(`${ORURO_CENTER[0]},${ORURO_CENTER[1]}`);
  readonly suggestions = signal<SearchResultItem[]>([]);

  searchQuery = '';

  private map: L.Map | null = null;
  private marker: L.Marker | null = null;
  private resizeObserver: ResizeObserver | null = null;

  ngAfterViewInit(): void {
    const startPos = this.parseCoords(this.initialCoords()) ?? ORURO_CENTER;
    this.updateCoordsSignal(startPos[0], startPos[1]);

    const el = this.mapContainer().nativeElement;
    this.map = L.map(el, {
      center: startPos,
      zoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);

    const pinIcon = L.divIcon({
      className: 'sidh-map-pin',
      html: `<svg width="32" height="42" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M17 0C7.611 0 0 7.611 0 17c0 12.75 17 27 17 27s17-14.25 17-27C34 7.611 26.389 0 17 0z" fill="#580910"/>
        <circle cx="17" cy="16" r="6.5" fill="#ffffff"/>
      </svg>`,
      iconSize: [32, 42],
      iconAnchor: [16, 42],
    });

    this.marker = L.marker(startPos, { draggable: true, icon: pinIcon }).addTo(this.map);

    this.marker.on('dragend', () => {
      const pos = this.marker?.getLatLng();
      if (pos) this.updateCoordsSignal(pos.lat, pos.lng);
    });

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.marker?.setLatLng(e.latlng);
      this.updateCoordsSignal(e.latlng.lat, e.latlng.lng);
    });

    // Recalcular tamaño automáticamente al renderizar o redimensionar el modal
    this.resizeObserver = new ResizeObserver(() => {
      this.map?.invalidateSize({ animate: false });
    });
    this.resizeObserver.observe(el);

    requestAnimationFrame(() => this.map?.invalidateSize({ animate: false }));
    setTimeout(() => this.map?.invalidateSize({ animate: false }), 250);

    const addr = this.initialAddress().trim();
    if (addr) {
      this.searchQuery = addr;
      if (!this.parseCoords(this.initialCoords())) {
        this.buscarDireccion();
      }
    }
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.map?.remove();
    this.map = null;
  }

  /**
   * Geocodificación inteligente para direcciones bolivianas en Oruro:
   * soporta formatos como "Calle Bolívar esquina Presidente Montes", "Calle Sucre N° 517 esq. 6 de Octubre", etc.
   */
  async buscarDireccion(event?: Event): Promise<void> {
    event?.preventDefault();
    const raw = this.searchQuery.trim();
    if (!raw) return;

    this.searching.set(true);
    this.suggestions.set([]);
    this.statusMsg.set(`Buscando en Oruro...`);

    try {
      const candidates = this.buildAddressQueries(raw);
      let results: SearchResultItem[] = [];

      for (const candidate of candidates) {
        results = await this.queryNominatim(candidate);
        if (results.length > 0) break;
      }

      if (results.length > 0) {
        this.suggestions.set(results.slice(0, 4));
        this.focusResult(results[0]);
        this.statusMsg.set('Zona ubicada. Ajuste el pin exactamente sobre su establecimiento.');
      } else {
        this.statusMsg.set(
          'No se encontró esa calle. Pruebe buscar solo el nombre de una calle (ej. "Bolívar" o "Sucre") o mueva el pin.'
        );
      }
    } catch {
      this.statusMsg.set('Error de conexión con el buscador. Puede mover el pin manualmente.');
    } finally {
      this.searching.set(false);
    }
  }

  selectSuggestion(item: SearchResultItem): void {
    this.focusResult(item);
    this.statusMsg.set(`Ubicado en: ${item.label}. Ajuste el pin si es necesario.`);
  }

  confirmar(): void {
    this.coordsSelected.emit(this.selectedCoords());
  }

  private focusResult(item: SearchResultItem): void {
    this.map?.setView([item.lat, item.lon], 17);
    this.marker?.setLatLng([item.lat, item.lon]);
    this.updateCoordsSignal(item.lat, item.lon);
    setTimeout(() => this.map?.invalidateSize({ animate: false }), 100);
  }

  private buildAddressQueries(raw: string): string[] {
    // Limpiar números de puerta ("N° 517", "No. 123", "#45")
    const cleaned = raw
      .replace(/\b(n°|no\.?|nro\.?|#)\s*\d+[a-z0-9-]*/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const queries: string[] = [cleaned];

    // Si tiene "esquina" / "esq." / "entre" / "y", extraer la calle principal y la secundaria
    const splitParts = cleaned
      .split(/\b(?:esquina|esq\.?|entre|y)\b/i)
      .map((p) => p.trim())
      .filter((p) => p.length >= 3);

    if (splitParts.length > 1) {
      // Intentar primero la calle principal, luego la segunda calle
      queries.push(splitParts[0]);
      queries.push(splitParts[1]);
      // También sin prefijo "Calle / Av."
      const strippedFirst = splitParts[0].replace(/^(calle|av\.?|avenida)\s+/i, '').trim();
      if (strippedFirst && strippedFirst !== splitParts[0]) {
        queries.push(strippedFirst);
      }
    } else {
      const stripped = cleaned.replace(/^(calle|av\.?|avenida)\s+/i, '').trim();
      if (stripped && stripped !== cleaned) {
        queries.push(stripped);
      }
    }

    return [...new Set(queries)];
  }

  private async queryNominatim(term: string): Promise<SearchResultItem[]> {
    const q = encodeURIComponent(`${term}, Oruro, Bolivia`);
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=bo&viewbox=${ORURO_VIEWBOX}&bounded=1&q=${q}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
    return data.map((d) => ({
      lat: Number(d.lat),
      lon: Number(d.lon),
      label: d.display_name.split(',').slice(0, 2).join(', '),
    }));
  }

  private updateCoordsSignal(lat: number, lng: number): void {
    this.selectedCoords.set(`${lat.toFixed(6)},${lng.toFixed(6)}`);
  }

  private parseCoords(raw: string): [number, number] | null {
    const match = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(raw ?? '');
    if (!match) return null;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
    return [lat, lng];
  }
}

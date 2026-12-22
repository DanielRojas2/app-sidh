import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Establecimiento,
  EstadisticaHotelera,
  HabitacionEstablecimiento,
  ParteDiaria,
} from '../../core/models/sidh.models';
import { AuthService } from '../../core/services/auth.service';
import { CatalogosService } from '../../core/services/catalogos.service';
import { EstablecimientosService } from '../../core/services/establecimientos.service';
import { EstadisticaHoteleraPdfService } from '../../core/services/estadistica-hotelera-pdf.service';
import { EstadisticasHotelerasService } from '../../core/services/estadisticas-hoteleras.service';
import { HabitacionesService } from '../../core/services/habitaciones.service';
import { PartesDiariasService } from '../../core/services/partes-diarias.service';
import { ToastService } from '../../core/services/toast.service';
import { formatBytes } from '../../core/utils/date-bo.util';
import {
  ParsedEstadisticaSheet,
  buildDynamicEstadisticaSheet,
} from '../../core/utils/estadistica-sheet.util';
import { getCategoriaLabel } from '../../core/validators/sidh.validators';
import { FechaBoPipe } from '../../shared/pipes/fecha-bo.pipe';

const MESES = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
];

const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const FORM_NUM_STORAGE_PREFIX = 'sidh_est_num_';

@Component({
  selector: 'app-estadisticas-hoteleras',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule, FechaBoPipe],
  templateUrl: './estadisticas-hoteleras.component.html',
  styleUrl: './estadisticas-hoteleras.component.scss',
})
export class EstadisticasHotelerasComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  readonly auth = inject(AuthService);
  private readonly catalogos = inject(CatalogosService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly habitacionesSrv = inject(HabitacionesService);
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly estadisticasSrv = inject(EstadisticasHotelerasService);
  private readonly pdfSrv = inject(EstadisticaHoteleraPdfService);
  private readonly toast = inject(ToastService);

  readonly meses = MESES;
  readonly maxAllowedPeriod = this.computeMaxAllowedPeriod();
  readonly anios = this.buildAllowedYears();
  readonly maxRespaldoMb = environment.maxRespaldoSizeMb;
  readonly formatSize = formatBytes;

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly habitacionesEst = signal<HabitacionEstablecimiento[]>([]);
  readonly partesDelMes = signal<ParteDiaria[]>([]);
  readonly assignedEstName = signal<string | null>(null);
  readonly historial = signal<EstadisticaHotelera[]>([]);
  readonly loadingList = signal(false);

  // Estado del formulario mensual activo (solo se carga cuando el usuario pulsa "Generar" o "Abrir")
  readonly activeForm = signal<EstadisticaHotelera | null>(null);
  readonly activeFormNumber = signal<string>('');
  readonly generating = signal(false);
  readonly uploadingRespaldo = signal(false);
  readonly generatingPdf = signal(false);

  // Respaldo seleccionado para subir
  readonly selectedFile = signal<File | null>(null);
  readonly localPreviewUrl = signal<string | null>(null);

  // Filtros Admin
  filtroEstId: number | null = null;
  filtroAnio: number | null = this.maxAllowedPeriod.anio;
  filtroMes: number | null = null;

  readonly form = this.fb.nonNullable.group({
    id_establecimiento: [null as number | null, [Validators.required, Validators.min(1)]],
    numero_formulario: ['', [Validators.required, Validators.maxLength(20)]],
    anio: [this.maxAllowedPeriod.anio, [Validators.required]],
    mes: [this.maxAllowedPeriod.mes, [Validators.required, Validators.min(1), Validators.max(12)]],
    ciudad: ['Oruro', [Validators.required]],
    empleados_permanentes: [0, [Validators.required, Validators.min(0)]],
    empleados_eventuales: [0, [Validators.required, Validators.min(0)]],
  });

  readonly currentEstNombre = computed(() => {
    const id = this.form.controls.id_establecimiento.value;
    if (id) {
      const found = this.establecimientos().find((e) => e.id === Number(id))?.nombre;
      if (found) return found;
    }
    return this.assignedEstName();
  });

  readonly isAdmin = computed(() => this.auth.userRole() === 'ADMIN');

  readonly periodRuleHint = computed(() => {
    const maxMesLabel = this.getMesNombre(this.maxAllowedPeriod.mes);
    if (this.maxAllowedPeriod.antesDelSeis) {
      return `Hasta el día 5 puedes generar hasta ${maxMesLabel} ${this.maxAllowedPeriod.anio} (no se permite seleccionar un mes posterior antes del día 6).`;
    }
    return `Puedes seleccionar hasta el mes vigente (${maxMesLabel} ${this.maxAllowedPeriod.anio}). No se permiten meses futuros.`;
  });

  /**
   * Hoja dinámica de Estadísticas Hoteleras:
   * - Se construye usando TODAS las Partes Diarias registradas del mes + habitaciones reales del establecimiento.
   * - Solo se calcula cuando el usuario hace clic en "Generar Formulario" o abre un formulario del historial.
   */
  readonly sheet = computed<ParsedEstadisticaSheet | null>(() => {
    const active = this.activeForm();
    if (!active) return null;

    const estId = active.id_establecimiento;
    const est = this.establecimientos().find((e) => e.id === estId);
    const catObj = est
      ? this.catalogos.categorias().find((c) => c.id === est.id_categoria)
      : null;

    const storedNum = this.readSavedFormNumber(estId, active.anio, active.mes);

    return buildDynamicEstadisticaSheet(
      active.datos_calculados,
      active,
      this.partesDelMes(),
      this.habitacionesEst(),
      this.catalogos.nacionalidades(),
      {
        numeroFormulario:
          this.activeFormNumber().trim() ||
          active.numero_formulario?.trim() ||
          storedNum ||
          '',
        mesNombre: this.getMesNombre(active.mes),
        anio: active.anio,
        ciudad: active.ciudad || this.form.controls.ciudad.value,
        nombre: this.getEstNombre(estId),
        direccion: est?.direccion ?? '—',
        categoria: catObj ? getCategoriaLabel(catObj) : '—',
        permanentes: active.empleados_permanentes,
        eventuales: active.empleados_eventuales,
      }
    );
  });

  ngOnInit(): void {
    this.catalogos.loadCategorias().subscribe();
    this.catalogos.loadNacionalidades().subscribe();

    if (this.isAdmin()) {
      this.establecimientosSrv.listar().subscribe({
        next: (list) => this.establecimientos.set(list),
      });
      this.cargarHistorial();
    } else {
      // Al entrar NO consultamos partes diarias ni previsualización para no saturar el servidor.
      // Solo cargamos el establecimiento asignado y la lista ligera de formularios anteriores.
      this.loadUserEstablecimiento();
    }
  }

  ngOnDestroy(): void {
    this.revokeLocalPreview();
  }

  /**
   * Regla del día 6:
   * - Nunca se permite seleccionar un mes posterior al vigente.
   * - Días 1..5 (antes del día 6): máximo seleccionable = mes anterior.
   * - Desde el día 6 en adelante: máximo seleccionable = mes vigente.
   */
  private computeMaxAllowedPeriod(): { anio: number; mes: number; antesDelSeis: boolean } {
    const now = new Date();
    let anio = now.getFullYear();
    let mes = now.getMonth() + 1;
    const antesDelSeis = now.getDate() < 6;
    if (antesDelSeis) {
      mes -= 1;
      if (mes === 0) {
        mes = 12;
        anio -= 1;
      }
    }
    return { anio, mes, antesDelSeis };
  }

  private buildAllowedYears(): number[] {
    const maxY = this.maxAllowedPeriod.anio;
    const startY = Math.min(2025, maxY);
    const years: number[] = [];
    for (let y = startY; y <= maxY; y++) {
      years.push(y);
    }
    return years;
  }

  isMesDisabled(mes: number): boolean {
    const selectedAnio = Number(this.form.controls.anio.value);
    if (selectedAnio > this.maxAllowedPeriod.anio) return true;
    if (selectedAnio === this.maxAllowedPeriod.anio && mes > this.maxAllowedPeriod.mes) {
      return true;
    }
    return false;
  }

  isPeriodAllowed(anio: number, mes: number): boolean {
    if (anio > this.maxAllowedPeriod.anio) return false;
    if (anio === this.maxAllowedPeriod.anio && mes > this.maxAllowedPeriod.mes) return false;
    return true;
  }

  private loadUserEstablecimiento(): void {
    this.establecimientosSrv.listar('APROBADO').subscribe({
      next: (list) => {
        this.establecimientos.set(list);
        if (list.length >= 1) {
          this.assignedEstName.set(list[0].nombre);
          this.form.controls.id_establecimiento.setValue(list[0].id);
          this.prefillSavedFormNumber();
          this.cargarHistorial();
        } else if (this.auth.userRole() === 'DEPENDIENTE') {
          this.inferDependienteEst();
        }
      },
      error: () => {
        if (this.auth.userRole() === 'DEPENDIENTE') {
          this.inferDependienteEst();
        }
      },
    });
  }

  private inferDependienteEst(): void {
    this.partesSrv.listar().subscribe({
      next: (partes) => {
        if (partes.length > 0) {
          const estId = partes[0].id_establecimiento;
          this.form.controls.id_establecimiento.setValue(estId);
          this.establecimientosSrv.obtenerPorId(estId).subscribe({
            next: (est) => {
              this.assignedEstName.set(est.nombre);
              this.establecimientos.set([est]);
            },
            error: () => this.assignedEstName.set('Mi Establecimiento'),
          });
          this.prefillSavedFormNumber();
          this.cargarHistorial();
        }
      },
    });
  }

  onPeriodOrEstChange(): void {
    let anio = Number(this.form.controls.anio.value);
    let mes = Number(this.form.controls.mes.value);
    if (!anio || !mes) return;

    if (!this.isPeriodAllowed(anio, mes)) {
      anio = this.maxAllowedPeriod.anio;
      mes = this.maxAllowedPeriod.mes;
      this.form.patchValue({ anio, mes }, { emitEvent: false });
      this.toast.warning(
        'Período no permitido',
        'No puedes seleccionar un mes superior al habilitado según la regla del día 6.'
      );
    }

    // Limpiar hoja activa hasta que el usuario pulse "Generar Formulario" (evita llamadas automáticas innecesarias)
    this.activeForm.set(null);
    this.partesDelMes.set([]);
    this.clearSelectedFile();
    this.prefillSavedFormNumber();
  }

  private prefillSavedFormNumber(): void {
    const estId = this.form.controls.id_establecimiento.value;
    const anio = Number(this.form.controls.anio.value);
    const mes = Number(this.form.controls.mes.value);
    if (!estId || !anio || !mes) return;
    const saved = this.readSavedFormNumber(Number(estId), anio, mes);
    if (saved) {
      this.form.controls.numero_formulario.setValue(saved, { emitEvent: false });
    }
  }

  /**
   * Acción explícita del botón "Generar Formulario":
   * 1. Valida N° de Formulario y regla del día 6.
   * 2. Consulta TODAS las Partes Diarias del mes + habitaciones reales del establecimiento.
   * 3. Si el formulario del mes ya existía en el servidor, lo abre y actualiza con los datos y el N° de formulario;
   *    si no existía, lo genera con POST /api/v1/estadisticas-hoteleras.
   */
  generarFormulario(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.warning(
        'Datos incompletos',
        'Ingresa el número de formulario y completa los campos antes de generar.'
      );
      return;
    }

    const v = this.form.getRawValue();
    const estId = Number(v.id_establecimiento);
    const anio = Number(v.anio);
    const mes = Number(v.mes);
    if (!this.isPeriodAllowed(anio, mes)) {
      this.toast.error(
        'Período no permitido',
        'No puedes generar un mes posterior al permitido según la regla del día 6.'
      );
      return;
    }

    const numForm = v.numero_formulario.trim();
    this.generating.set(true);
    this.saveFormNumber(estId, anio, mes, numForm);
    this.activeFormNumber.set(numForm);

    // Cargar en paralelo: habitaciones del establecimiento, partes diarias del mes y verificar si ya existe el formulario
    forkJoin({
      habitaciones: this.habitacionesSrv
        .listarPorEstablecimiento(estId)
        .pipe(catchError(() => of([] as HabitacionEstablecimiento[]))),
      partes: this.fetchPartesCompletasDelMes(estId, anio, mes),
      existentes: this.estadisticasSrv
        .listar({ establecimiento_id: estId, anio, mes })
        .pipe(catchError(() => of([] as EstadisticaHotelera[]))),
    }).subscribe({
      next: ({ habitaciones, partes, existentes }) => {
        this.habitacionesEst.set(habitaciones);
        this.partesDelMes.set(partes);

        if (existentes.length > 0) {
          // Ya existía en BD: obtener detalle completo y mostrar con la matriz real de Partes Diarias
          this.estadisticasSrv.obtenerPorId(existentes[0].id).subscribe({
            next: (full) => {
              this.generating.set(false);
              this.activeForm.set({
                ...full,
                numero_formulario: numForm || full.numero_formulario,
              });
              this.toast.success(
                'Formulario cargado',
                `Se construyó la matriz con ${partes.length} parte(s) diaria(s) del mes.`
              );
            },
            error: () => {
              this.generating.set(false);
              this.activeForm.set({
                ...existentes[0],
                numero_formulario: numForm || existentes[0].numero_formulario,
              });
            },
          });
        } else {
          // Crear nuevo formulario mensual en el servidor
          this.estadisticasSrv
            .generar({
              id_establecimiento: estId,
              anio,
              mes,
              ciudad: v.ciudad,
              empleados_permanentes: Number(v.empleados_permanentes),
              empleados_eventuales: Number(v.empleados_eventuales),
              numero_formulario: numForm,
            })
            .subscribe({
              next: (created) => {
                this.generating.set(false);
                this.activeForm.set({
                  ...created,
                  numero_formulario: created.numero_formulario || numForm,
                });
                this.toast.success(
                  'Formulario generado correctamente',
                  'Revisa la matriz generada y adjunta la foto o PDF del formulario físico.'
                );
                this.cargarHistorial();
              },
              error: (err: HttpErrorResponse) => {
                this.generating.set(false);
                this.toast.fromHttpError(err, 'No se pudo generar el formulario');
              },
            });
        }
      },
      error: (err: HttpErrorResponse) => {
        this.generating.set(false);
        this.toast.fromHttpError(err, 'No se pudieron consultar los datos del mes');
      },
    });
  }

  /**
   * Obtiene todas las Partes Diarias del establecimiento correspondientes a (anio, mes),
   * asegurando que cada parte con movimiento incluya su arreglo `detalles`.
   */
  private fetchPartesCompletasDelMes(estId: number, anio: number, mes: number) {
    const prefix = `${anio}-${String(mes).padStart(2, '0')}-`;
    return this.partesSrv.listar({ establecimiento_id: estId }).pipe(
      catchError(() => of([] as ParteDiaria[])),
      switchMap((allPartes) => {
        const delMes = allPartes.filter((p) => p.fecha?.startsWith(prefix));
        const sinDetalles = delMes.filter(
          (p) => !p.sin_movimiento && (!p.detalles || p.detalles.length === 0)
        );
        if (sinDetalles.length === 0) {
          return of(delMes);
        }
        return forkJoin(
          delMes.map((p) =>
            !p.sin_movimiento && (!p.detalles || p.detalles.length === 0)
              ? this.partesSrv.obtenerPorId(p.id).pipe(catchError(() => of(p)))
              : of(p)
          )
        );
      })
    );
  }

  // --- Carga y visualización del respaldo físico ---
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.setFile(file);
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) this.setFile(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  private setFile(file: File): void {
    if (!ALLOWED_MIMES.includes(file.type)) {
      this.toast.error('Formato no permitido', 'Solo JPG, PNG, WEBP o PDF.');
      return;
    }
    if (file.size > this.maxRespaldoMb * 1024 * 1024) {
      this.toast.error('Archivo muy grande', `Máximo permitido: ${this.maxRespaldoMb} MB.`);
      return;
    }
    this.revokeLocalPreview();
    this.selectedFile.set(file);
    if (file.type.startsWith('image/')) {
      this.localPreviewUrl.set(URL.createObjectURL(file));
    }
  }

  clearSelectedFile(): void {
    this.revokeLocalPreview();
    this.selectedFile.set(null);
  }

  private revokeLocalPreview(): void {
    const u = this.localPreviewUrl();
    if (u) {
      URL.revokeObjectURL(u);
      this.localPreviewUrl.set(null);
    }
  }

  subirRespaldo(): void {
    const active = this.activeForm();
    const file = this.selectedFile();
    if (!active || !file) return;

    this.uploadingRespaldo.set(true);
    this.estadisticasSrv.subirRespaldo(active.id, file).subscribe({
      next: (updated) => {
        this.uploadingRespaldo.set(false);
        this.activeForm.set({
          ...updated,
          numero_formulario: updated.numero_formulario ?? active.numero_formulario,
        });
        this.clearSelectedFile();
        this.toast.success('Respaldo físico guardado', 'El formulario mensual quedó completo.');
        this.cargarHistorial();
      },
      error: (err: HttpErrorResponse) => {
        this.uploadingRespaldo.set(false);
        this.toast.fromHttpError(err, 'No se pudo subir el respaldo físico');
      },
    });
  }

  verRespaldoEnNuevaVentana(estadisticaId: number): void {
    this.estadisticasSrv.obtenerRespaldoBlob(estadisticaId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (err: HttpErrorResponse) =>
        this.toast.fromHttpError(err, 'No se pudo abrir el respaldo físico'),
    });
  }

  // --- Historial y detalle ---
  cargarHistorial(): void {
    this.loadingList.set(true);
    const estId = this.isAdmin()
      ? this.filtroEstId
      : this.form.controls.id_establecimiento.value;

    this.estadisticasSrv
      .listar({
        establecimiento_id: estId,
        anio: this.isAdmin() ? this.filtroAnio : null,
        mes: this.isAdmin() ? this.filtroMes : null,
      })
      .subscribe({
        next: (list) => {
          this.loadingList.set(false);
          this.historial.set(list);
        },
        error: () => this.loadingList.set(false),
      });
  }

  abrirDetalle(item: EstadisticaHotelera): void {
    this.generating.set(true);
    forkJoin({
      full: this.estadisticasSrv.obtenerPorId(item.id).pipe(catchError(() => of(item))),
      habitaciones: this.habitacionesSrv
        .listarPorEstablecimiento(item.id_establecimiento)
        .pipe(catchError(() => of([] as HabitacionEstablecimiento[]))),
      partes: this.fetchPartesCompletasDelMes(item.id_establecimiento, item.anio, item.mes),
    }).subscribe({
      next: ({ full, habitaciones, partes }) => {
        this.generating.set(false);
        this.habitacionesEst.set(habitaciones);
        this.partesDelMes.set(partes);
        const savedNum =
          full.numero_formulario ||
          this.readSavedFormNumber(full.id_establecimiento, full.anio, full.mes) ||
          '';
        this.activeFormNumber.set(savedNum);
        this.activeForm.set(full);
        if (!this.isAdmin()) {
          this.form.patchValue(
            {
              anio: full.anio,
              mes: full.mes,
              ciudad: full.ciudad || 'Oruro',
              empleados_permanentes: full.empleados_permanentes,
              empleados_eventuales: full.empleados_eventuales,
              ...(savedNum ? { numero_formulario: savedNum } : {}),
            },
            { emitEvent: false }
          );
        }
      },
      error: () => {
        this.generating.set(false);
        this.activeForm.set(item);
      },
    });
  }

  async verPdf(): Promise<void> {
    const s = this.sheet();
    if (!s) return;

    this.generatingPdf.set(true);
    try {
      await this.pdfSrv.abrirPdf(s);
    } finally {
      this.generatingPdf.set(false);
    }
  }

  getMesNombre(mes: number): string {
    return this.meses.find((m) => m.value === Number(mes))?.label ?? String(mes);
  }

  getEstNombre(id: number): string {
    return (
      this.establecimientos().find((e) => e.id === id)?.nombre ??
      this.assignedEstName() ??
      `Establecimiento #${id}`
    );
  }

  private saveFormNumber(estId: number, anio: number, mes: number, num: string): void {
    try {
      localStorage.setItem(`${FORM_NUM_STORAGE_PREFIX}${estId}_${anio}_${mes}`, num);
    } catch {
      // Storage deshabilitado
    }
  }

  private readSavedFormNumber(estId: number, anio: number, mes: number): string | null {
    try {
      return localStorage.getItem(`${FORM_NUM_STORAGE_PREFIX}${estId}_${anio}_${mes}`);
    } catch {
      return null;
    }
  }
}

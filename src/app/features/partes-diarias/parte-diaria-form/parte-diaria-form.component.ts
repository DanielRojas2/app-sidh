import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import {
  Establecimiento,
  EstadoCivil,
  HabitacionEstablecimiento,
  ParteDiaria,
  ParteDiariaDetalleCreate,
  TipoMovimiento,
} from '../../../core/models/sidh.models';
import { AuthService } from '../../../core/services/auth.service';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { HabitacionesService } from '../../../core/services/habitaciones.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { ToastService } from '../../../core/services/toast.service';
import { formatBytes, getTodayLaPazISO } from '../../../core/utils/date-bo.util';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

const ALLOWED_RESPALDO_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

@Component({
  selector: 'app-parte-diaria-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    RouterLink,
    StatusBadgeComponent,
    FechaBoPipe,
  ],
  templateUrl: './parte-diaria-form.component.html',
  styleUrl: './parte-diaria-form.component.scss',
})
export class ParteDiariaFormComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly catalogos = inject(CatalogosService);
  private readonly establecimientosSrv = inject(EstablecimientosService);
  private readonly habitacionesSrv = inject(HabitacionesService);
  private readonly partesSrv = inject(PartesDiariasService);
  private readonly toast = inject(ToastService);

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly habitaciones = signal<HabitacionEstablecimiento[]>([]);
  readonly existingParte = signal<ParteDiaria | null>(null);
  readonly checkingExisting = signal(false);

  readonly submitting = signal(false);
  readonly uploadingRespaldo = signal(false);
  readonly createdPartePendingRespaldo = signal<ParteDiaria | null>(null);

  // Batch helper (ej. "6 ingresos" -> genera 6 filas LLEGO al instante)
  readonly batchCount = signal(6);

  // Respaldo físico seleccionado
  readonly selectedFile = signal<File | null>(null);
  readonly filePreviewUrl = signal<string | null>(null);
  readonly maxRespaldoMb = environment.maxRespaldoSizeMb;

  // Mini-modales de alta rápida de catálogos
  readonly quickModal = signal<'nacionalidad' | 'profesion' | null>(null);
  readonly quickSaving = signal(false);
  quickNacNombre = '';
  quickNacCodigo = '';
  quickProfNombre = '';

  // Contadores reactivos
  readonly counters = signal({ llego: 0, salio: 0, permanece: 0 });
  readonly totalMovimientos = computed(
    () => this.counters().llego + this.counters().salio + this.counters().permanece
  );

  readonly headerForm = this.fb.nonNullable.group({
    id_establecimiento: [null as number | null, [Validators.required, Validators.min(1)]],
    fecha: [getTodayLaPazISO(), [Validators.required]],
    sin_movimiento: [false],
    observaciones: [''],
  });

  readonly detallesArray = this.fb.array<FormGroup>([]);

  readonly formatSize = formatBytes;

  ngOnInit(): void {
    this.loadCatalogos();
    this.loadEstablecimientos();

    this.headerForm.controls.id_establecimiento.valueChanges.subscribe((estId) => {
      if (estId) {
        this.loadHabitaciones(Number(estId));
        this.checkExistingParte();
        this.tryRestoreDraft();
      } else {
        this.habitaciones.set([]);
      }
    });

    this.headerForm.controls.fecha.valueChanges.subscribe(() => {
      this.checkExistingParte();
      this.tryRestoreDraft();
    });

    this.headerForm.controls.sin_movimiento.valueChanges.subscribe(() => {
      this.saveDraft();
    });

    this.detallesArray.valueChanges.subscribe(() => {
      this.recalcCounters();
      this.saveDraft();
    });
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  private loadCatalogos(): void {
    this.catalogos.loadDepartamentos().subscribe();
    this.catalogos.loadEstadosCiviles().subscribe();
    this.catalogos.loadNacionalidades().subscribe();
    this.catalogos.loadProfesiones().subscribe();
  }

  private loadEstablecimientos(): void {
    if (this.auth.userRole() === 'DEPENDIENTE') {
      // Para dependiente intentamos inferir el establecimiento desde sus partes previas o listado
      this.partesSrv.listar().subscribe({
        next: (partes) => {
          if (partes.length > 0 && !this.headerForm.controls.id_establecimiento.value) {
            this.headerForm.controls.id_establecimiento.setValue(partes[0].id_establecimiento);
          }
        },
      });
      return;
    }

    this.establecimientosSrv.listar('APROBADO').subscribe({
      next: (list) => {
        this.establecimientos.set(list);
        if (list.length === 1) {
          this.headerForm.controls.id_establecimiento.setValue(list[0].id);
        }
      },
      error: (err: HttpErrorResponse) =>
        this.toast.fromHttpError(err, 'No se pudieron cargar los establecimientos'),
    });
  }

  private loadHabitaciones(establecimientoId: number): void {
    this.habitacionesSrv.listarPorEstablecimiento(establecimientoId).subscribe({
      next: (list) => this.habitaciones.set(list),
      error: () => this.habitaciones.set([]),
    });
  }

  checkExistingParte(): void {
    const estId = this.headerForm.controls.id_establecimiento.value;
    const fecha = this.headerForm.controls.fecha.value;
    if (!estId || !fecha) {
      this.existingParte.set(null);
      return;
    }

    this.checkingExisting.set(true);
    this.partesSrv.listar({ establecimiento_id: Number(estId), fecha }).subscribe({
      next: (list) => {
        this.checkingExisting.set(false);
        this.existingParte.set(list.length > 0 ? list[0] : null);
      },
      error: () => {
        this.checkingExisting.set(false);
        this.existingParte.set(null);
      },
    });
  }

  addMovimiento(tipo: TipoMovimiento = 'LLEGO', preset?: Partial<ParteDiariaDetalleCreate>): void {
    const group = this.fb.group({
      tipo_movimiento: [preset?.tipo_movimiento ?? tipo, [Validators.required]],
      hora_movimiento: [preset?.hora_movimiento ?? ''],
      nombre_completo: [preset?.nombre_completo ?? '', [Validators.required, Validators.minLength(2)]],
      nro_ci_pasaporte: [preset?.nro_ci_pasaporte ?? ''],
      edad: [preset?.edad ?? null],
      estado_civil: [preset?.estado_civil ?? null as EstadoCivil | null],
      id_habitacionestablecimiento: [preset?.id_habitacionestablecimiento ?? null],
      id_nacionalidad: [preset?.id_nacionalidad ?? null],
      procedencia: [preset?.procedencia ?? ''],
      id_profesion: [preset?.id_profesion ?? null],
    });

    this.applyValidatorsForTipo(group, preset?.tipo_movimiento ?? tipo);

    group.get('tipo_movimiento')?.valueChanges.subscribe((newTipo) => {
      if (newTipo) {
        this.applyValidatorsForTipo(group, newTipo as TipoMovimiento);
        this.recalcCounters();
      }
    });

    // Limpiar procedencia al cambiar nacionalidad entre BOL y extranjero
    group.get('id_nacionalidad')?.valueChanges.subscribe(() => {
      group.get('procedencia')?.setValue('');
    });

    this.detallesArray.push(group);
    this.recalcCounters();
  }

  generateBatchIngresos(): void {
    const count = Math.min(Math.max(Number(this.batchCount()) || 1, 1), 50);
    for (let i = 0; i < count; i++) {
      this.addMovimiento('LLEGO');
    }
    this.toast.info(
      `${count} formularios de ingreso agregados`,
      'Complete los datos de cada huésped y adjunte su respaldo físico.'
    );
  }

  removeMovimiento(index: number): void {
    this.detallesArray.removeAt(index);
    this.recalcCounters();
  }

  private applyValidatorsForTipo(group: FormGroup, tipo: TipoMovimiento): void {
    const ci = group.get('nro_ci_pasaporte');
    const edad = group.get('edad');
    const estadoCivil = group.get('estado_civil');
    const hab = group.get('id_habitacionestablecimiento');
    const nac = group.get('id_nacionalidad');
    const prof = group.get('id_profesion');
    const proc = group.get('procedencia');

    [ci, edad, estadoCivil, hab, nac, prof, proc].forEach((c) => c?.clearValidators());

    if (tipo === 'LLEGO') {
      ci?.setValidators([Validators.required]);
      edad?.setValidators([Validators.required, Validators.min(0), Validators.max(120)]);
      estadoCivil?.setValidators([Validators.required]);
      hab?.setValidators([Validators.required]);
      nac?.setValidators([Validators.required]);
      prof?.setValidators([Validators.required]);
      proc?.setValidators([Validators.maxLength(100)]);
    } else if (tipo === 'PERMANECE') {
      hab?.setValidators([Validators.required]);
      nac?.setValidators([Validators.required]);
    }

    [ci, edad, estadoCivil, hab, nac, prof, proc].forEach((c) =>
      c?.updateValueAndValidity({ emitEvent: false })
    );
  }

  isBoliviaSelected(group: FormGroup): boolean {
    const nacId = Number(group.get('id_nacionalidad')?.value);
    if (!nacId) return false;
    const nac = this.catalogos.nacionalidades().find((n) => n.id === nacId);
    return nac?.codificacion?.toUpperCase() === 'BOL';
  }

  private recalcCounters(): void {
    let llego = 0;
    let salio = 0;
    let permanece = 0;
    for (const ctrl of this.detallesArray.controls) {
      const t = ctrl.get('tipo_movimiento')?.value;
      if (t === 'LLEGO') llego++;
      else if (t === 'SALIO') salio++;
      else if (t === 'PERMANECE') permanece++;
    }
    this.counters.set({ llego, salio, permanece });
  }

  // --- Gestión de Respaldo Físico ---
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.setRespaldoFile(file);
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.setRespaldoFile(file);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  private setRespaldoFile(file: File): void {
    if (!ALLOWED_RESPALDO_MIMES.includes(file.type)) {
      this.toast.error(
        'Formato de archivo no permitido',
        'Solo se aceptan imágenes JPG, PNG, WEBP o documentos PDF.'
      );
      return;
    }
    const maxBytes = this.maxRespaldoMb * 1024 * 1024;
    if (file.size > maxBytes) {
      this.toast.error(
        'Archivo demasiado grande',
        `El tamaño máximo permitido es ${this.maxRespaldoMb} MB.`
      );
      return;
    }

    this.revokePreview();
    this.selectedFile.set(file);

    if (file.type.startsWith('image/')) {
      this.filePreviewUrl.set(URL.createObjectURL(file));
    }
  }

  clearFile(): void {
    this.revokePreview();
    this.selectedFile.set(null);
  }

  private revokePreview(): void {
    const url = this.filePreviewUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.filePreviewUrl.set(null);
    }
  }

  // --- Envío Maestro-Detalle + Respaldo ---
  submit(): void {
    if (this.headerForm.invalid) {
      this.headerForm.markAllAsTouched();
      this.toast.warning('Datos de cabecera incompletos', 'Seleccione establecimiento y fecha.');
      return;
    }

    const header = this.headerForm.getRawValue();
    if (!header.sin_movimiento) {
      if (this.detallesArray.length === 0) {
        this.toast.warning(
          'Sin movimientos registrados',
          'Agregue al menos un movimiento o active la opción "Sin Movimiento (S/M)".'
        );
        return;
      }
      if (this.detallesArray.invalid) {
        this.detallesArray.markAllAsTouched();
        this.toast.warning(
          'Campos incompletos en movimientos',
          'Revise las tarjetas marcadas en rojo antes de guardar.'
        );
        return;
      }
    }

    this.submitting.set(true);
    const detalles = header.sin_movimiento
      ? []
      : (this.detallesArray.getRawValue() as ParteDiariaDetalleCreate[]);

    this.partesSrv
      .crear({
        id_establecimiento: Number(header.id_establecimiento),
        fecha: header.fecha,
        sin_movimiento: header.sin_movimiento,
        observaciones: header.observaciones || null,
        detalles,
      })
      .subscribe({
        next: (created) => {
          this.clearDraft();
          const file = this.selectedFile();
          if (file) {
            this.uploadRespaldoForParte(created, file);
          } else {
            this.submitting.set(false);
            this.toast.success(
              'Parte Diaria registrada',
              'Puede adjuntar el respaldo físico ahora o desde el historial.'
            );
            this.router.navigate(['/partes-diarias/resumen'], {
              queryParams: {
                establecimiento_id: created.id_establecimiento,
                fecha: created.fecha,
              },
            });
          }
        },
        error: (err: HttpErrorResponse) => {
          this.submitting.set(false);
          this.toast.fromHttpError(err, 'No se pudo registrar la Parte Diaria');
        },
      });
  }

  uploadRespaldoForParte(parte: ParteDiaria, file: File): void {
    this.uploadingRespaldo.set(true);
    this.partesSrv.subirRespaldo(parte.id, file).subscribe({
      next: () => {
        this.submitting.set(false);
        this.uploadingRespaldo.set(false);
        this.createdPartePendingRespaldo.set(null);
        this.toast.success(
          'Parte Diaria y respaldo guardados',
          'El archivo físico fue sellado criptográficamente (SHA-256 / HMAC).'
        );
        this.router.navigate(['/partes-diarias/resumen'], {
          queryParams: {
            establecimiento_id: parte.id_establecimiento,
            fecha: parte.fecha,
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.submitting.set(false);
        this.uploadingRespaldo.set(false);
        this.createdPartePendingRespaldo.set(parte);
        this.toast.fromHttpError(
          err,
          'La Parte Diaria se creó, pero no se pudo subir el respaldo'
        );
      },
    });
  }

  retryUploadRespaldo(): void {
    const parte = this.createdPartePendingRespaldo() ?? this.existingParte();
    const file = this.selectedFile();
    if (!parte || !file) {
      this.toast.warning('Seleccione un archivo', 'Adjunte una imagen o PDF válido.');
      return;
    }
    this.uploadRespaldoForParte(parte, file);
  }

  // --- Alta rápida de Nacionalidad / Profesión ---
  saveQuickCatalog(): void {
    const mode = this.quickModal();
    if (!mode) return;

    if (mode === 'nacionalidad') {
      if (!this.quickNacNombre.trim() || this.quickNacCodigo.trim().length < 2) {
        this.toast.warning('Datos inválidos', 'Ingrese nombre y código ISO (2 a 4 letras).');
        return;
      }
      this.quickSaving.set(true);
      this.catalogos
        .createNacionalidad({
          nacionalidad: this.quickNacNombre,
          codificacion: this.quickNacCodigo,
        })
        .subscribe({
          next: (created) => {
            this.quickSaving.set(false);
            this.quickNacNombre = '';
            this.quickNacCodigo = '';
            this.quickModal.set(null);
            this.toast.success('Nacionalidad agregada', `${created.nacionalidad} (${created.codificacion})`);
          },
          error: (err: HttpErrorResponse) => {
            this.quickSaving.set(false);
            this.toast.fromHttpError(err, 'No se pudo agregar la nacionalidad');
          },
        });
    } else {
      if (!this.quickProfNombre.trim()) {
        this.toast.warning('Dato requerido', 'Ingrese el nombre de la profesión.');
        return;
      }
      this.quickSaving.set(true);
      this.catalogos.createProfesion({ profesion: this.quickProfNombre }).subscribe({
        next: (created) => {
          this.quickSaving.set(false);
          this.quickProfNombre = '';
          this.quickModal.set(null);
          this.toast.success('Profesión agregada', created.profesion);
        },
        error: (err: HttpErrorResponse) => {
          this.quickSaving.set(false);
          this.toast.fromHttpError(err, 'No se pudo agregar la profesión');
        },
      });
    }
  }

  // --- Borrador efímero en sessionStorage (ISO 27001 / PISI) ---
  private getDraftKey(): string | null {
    const est = this.headerForm.controls.id_establecimiento.value;
    const fecha = this.headerForm.controls.fecha.value;
    return est && fecha ? `sidh_draft_${est}_${fecha}` : null;
  }

  private saveDraft(): void {
    const key = this.getDraftKey();
    if (!key) return;
    try {
      const data = {
        sin_movimiento: this.headerForm.controls.sin_movimiento.value,
        observaciones: this.headerForm.controls.observaciones.value,
        detalles: this.detallesArray.getRawValue(),
      };
      sessionStorage.setItem(key, JSON.stringify(data));
    } catch {
      // noop
    }
  }

  private tryRestoreDraft(): void {
    const key = this.getDraftKey();
    if (!key || this.detallesArray.length > 0) return;
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        sin_movimiento?: boolean;
        observaciones?: string;
        detalles?: ParteDiariaDetalleCreate[];
      };
      this.headerForm.patchValue(
        {
          sin_movimiento: Boolean(parsed.sin_movimiento),
          observaciones: parsed.observaciones ?? '',
        },
        { emitEvent: false }
      );
      if (parsed.detalles?.length) {
        parsed.detalles.forEach((d) => this.addMovimiento(d.tipo_movimiento, d));
      }
    } catch {
      // noop
    }
  }

  private clearDraft(): void {
    const key = this.getDraftKey();
    if (!key) return;
    try {
      sessionStorage.removeItem(key);
    } catch {
      // noop
    }
  }
}

import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  BorradorParteDiariaResponse,
  Establecimiento,
  EstadoCivil,
  EstadoHabitacionesResponse,
  HabitacionEstablecimiento,
  ParteDiaria,
  ParteDiariaDetalle,
  ParteDiariaDetalleCreate,
  TipoMovimiento,
} from '../../../core/models/sidh.models';
import { AuthService } from '../../../core/services/auth.service';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { EstablecimientosService } from '../../../core/services/establecimientos.service';
import { HabitacionesService } from '../../../core/services/habitaciones.service';
import { PartesDiariasService } from '../../../core/services/partes-diarias.service';
import { SecureDraftService } from '../../../core/services/secure-draft.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  formatBytes,
  getCurrentHourLaPaz,
  getTodayLaPazISO,
  getYesterdayLaPazISO,
} from '../../../core/utils/date-bo.util';
import { StatusBadgeComponent } from '../../../shared/components/status-badge/status-badge.component';
import {
  SearchableSelectComponent,
  SelectOption,
} from '../../../shared/components/searchable-select/searchable-select.component';
import { FechaBoPipe } from '../../../shared/pipes/fecha-bo.pipe';

const ALLOWED_RESPALDO_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

type DetalleItem = ParteDiariaDetalleCreate & { id?: number };

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

@Component({
  selector: 'app-parte-diaria-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    RouterLink,
    StatusBadgeComponent,
    SearchableSelectComponent,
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
  private readonly draftSrv = inject(SecureDraftService);
  private readonly toast = inject(ToastService);

  // Flujo en 3 pasos
  readonly step = signal<1 | 2 | 3>(1);
  readonly declaracionVeracidad = signal(false);

  // Fechas oficiales America/La_Paz (solo Ayer y Hoy)
  readonly hoy = getTodayLaPazISO();
  readonly ayer = getYesterdayLaPazISO();
  readonly enVentanaMatutina = getCurrentHourLaPaz() < 12;

  readonly establecimientos = signal<Establecimiento[]>([]);
  readonly assignedEstablecimientoName = signal<string | null>(null);
  readonly habitaciones = signal<HabitacionEstablecimiento[]>([]);
  readonly estadoHabitaciones = signal<EstadoHabitacionesResponse | null>(null);
  readonly existingParte = signal<ParteDiaria | null>(null);

  // Estado del borrador colaborativo en backend
  readonly borradorInfo = signal<BorradorParteDiariaResponse | null>(null);
  readonly detalles = signal<DetalleItem[]>([]);
  readonly savingGuest = signal(false);
  readonly lastSyncLabel = signal<string | null>(null);

  // Modal de Huésped
  readonly guestModalOpen = signal(false);
  readonly editingIndex = signal<number | null>(null);
  readonly activeTipoMovimiento = signal<TipoMovimiento>('LLEGO');
  readonly selectedRoomIdForModal = signal<number | null>(null);

  // Widget de Hora (HH : MM)
  readonly hoursList = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  readonly minutesList = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
  readonly selectedHour = signal<string>('');
  readonly selectedMinute = signal<string>('');

  // Respaldo físico obligatorio
  readonly submitting = signal(false);
  readonly uploadingRespaldo = signal(false);
  readonly createdPartePendingRespaldo = signal<ParteDiaria | null>(null);
  readonly selectedFile = signal<File | null>(null);
  readonly filePreviewUrl = signal<string | null>(null);
  readonly maxRespaldoMb = environment.maxRespaldoSizeMb;

  // Mini-modal alta rápida
  readonly quickModal = signal<'nacionalidad' | 'profesion' | null>(null);
  readonly quickSaving = signal(false);
  quickNacNombre = '';
  quickNacCodigo = '';
  quickProfNombre = '';

  /**
   * Opciones de habitaciones filtradas dinámicamente según tipo de movimiento y capacidad_maxima:
   * - LLEGO / PERMANECE: oculta habitaciones que alcanzaron su capacidad_maxima; muestra cupos en habitaciones >= 2 pers.
   * - SALIO: prioriza habitaciones ocupadas (o con ingresos en el borrador) para elegir de dónde se retira el huésped.
   */
  readonly habitacionOptions = computed<SelectOption[]>(() => {
    const tipo = this.activeTipoMovimiento();
    const rooms = this.habitaciones();
    const list = this.detalles();
    const editIdx = this.editingIndex();

    if (tipo === 'SALIO') {
      const occupiedIds = new Set<number>(
        (this.estadoHabitaciones()?.habitaciones_ocupadas ?? []).map(
          (r) => r.id_habitacionestablecimiento ?? r.id
        )
      );
      list.forEach((d, idx) => {
        if (idx !== editIdx && d.id_habitacionestablecimiento && d.tipo_movimiento !== 'SALIO') {
          occupiedIds.add(Number(d.id_habitacionestablecimiento));
        }
      });

      const occupiedRooms = rooms.filter(
        (h) => h.estado === 'OCUPADA' || (h.ocupantes_actuales ?? 0) > 0 || occupiedIds.has(h.id)
      );
      const source = occupiedRooms.length > 0 ? occupiedRooms : rooms;

      return source.map((h) => {
        const tipoLbl = h.tipo_habitacion?.tipo_habitacion ?? '';
        const occ = h.ocupantes_actuales ?? 0;
        const cap = h.capacidad_maxima ?? 1;
        const suffix = occ > 0 ? ` · ${occ}/${cap} ocup.` : '';
        return {
          value: h.id,
          label: `Pieza ${h.nro_pieza}${tipoLbl ? ' (' + tipoLbl + suffix + ')' : ''}`,
          keywords: `${h.nro_pieza} ${tipoLbl} ${h.descripcion ?? ''}`,
        };
      });
    }

    // LLEGO o PERMANECE: verificar capacidad_maxima en tiempo real
    return rooms
      .map((h) => {
        const cap = h.capacidad_maxima ?? 1;
        let llegos = 0;
        let permaneces = 0;
        let salidas = 0;

        list.forEach((d, idx) => {
          if (idx === editIdx) return;
          if (Number(d.id_habitacionestablecimiento) !== h.id) return;
          if (d.tipo_movimiento === 'LLEGO') llegos++;
          else if (d.tipo_movimiento === 'PERMANECE') permaneces++;
          else if (d.tipo_movimiento === 'SALIO') salidas++;
        });

        const baseOcup = Math.max(h.ocupantes_actuales ?? 0, permaneces);
        const proyectados = Math.max(0, baseOcup - salidas) + llegos;
        return { room: h, cap, proyectados };
      })
      .filter(({ cap, proyectados }) => proyectados < cap)
      .map(({ room: h, cap, proyectados }) => {
        const tipoLbl = h.tipo_habitacion?.tipo_habitacion ?? '';
        const cupoInfo = cap > 1 ? ` · ${proyectados}/${cap} ocup.` : '';
        return {
          value: h.id,
          label: `Pieza ${h.nro_pieza}${tipoLbl ? ' (' + tipoLbl + cupoInfo + ')' : ''}`,
          keywords: `${h.nro_pieza} ${tipoLbl} ${h.descripcion ?? ''}`,
        };
      });
  });

  /**
   * Huéspedes actuales dentro de la habitación seleccionada (para autocompletar en 1 toque al registrar SALIDA).
   */
  readonly huespedesEnHabitacionSeleccionada = computed<string[]>(() => {
    if (this.activeTipoMovimiento() !== 'SALIO') return [];
    const roomId = this.selectedRoomIdForModal();
    if (!roomId) return [];

    const names = new Set<string>();
    const occ = (this.estadoHabitaciones()?.habitaciones_ocupadas ?? []).find(
      (r) => (r.id_habitacionestablecimiento ?? r.id) === roomId
    );
    occ?.huespedes_actuales?.forEach((h) => {
      if (h.nombre_completo) names.add(h.nombre_completo);
    });
    this.detalles().forEach((d) => {
      if (
        Number(d.id_habitacionestablecimiento) === roomId &&
        (d.tipo_movimiento === 'LLEGO' || d.tipo_movimiento === 'PERMANECE')
      ) {
        names.add(d.nombre_completo);
      }
    });
    return [...names];
  });

  readonly nacionalidadOptions = computed<SelectOption[]>(() =>
    this.catalogos.nacionalidades().map((n) => ({
      value: n.id,
      label: n.nacionalidad,
      keywords: `${n.nacionalidad} ${n.codificacion}`,
    }))
  );

  readonly profesionOptions = computed<SelectOption[]>(() =>
    this.catalogos.profesiones().map((p) => ({
      value: p.id,
      label: p.profesion,
    }))
  );

  readonly counters = computed(() => {
    const list = this.detalles();
    return {
      llego: list.filter((d) => d.tipo_movimiento === 'LLEGO').length,
      salio: list.filter((d) => d.tipo_movimiento === 'SALIO').length,
      permanece: list.filter((d) => d.tipo_movimiento === 'PERMANECE').length,
    };
  });

  readonly currentEstablecimientoNombre = computed(() => {
    const id = this.headerForm.controls.id_establecimiento.value;
    if (id) {
      const fromList = this.establecimientos().find((e) => e.id === Number(id))?.nombre;
      if (fromList) return fromList;
    }
    return this.assignedEstablecimientoName();
  });

  readonly hasRespaldoReady = computed(
    () => !!this.selectedFile() || !!this.borradorInfo()?.parte_diaria?.respaldo
  );

  readonly canSubmit = computed(() => {
    const sinMov = this.headerForm.controls.sin_movimiento.value;
    const hasMovs = this.detalles().length > 0;
    return (
      this.hasRespaldoReady() &&
      this.declaracionVeracidad() &&
      (sinMov || hasMovs) &&
      !this.submitting()
    );
  });

  readonly headerForm = this.fb.nonNullable.group({
    id_establecimiento: [null as number | null, [Validators.required, Validators.min(1)]],
    fecha: [this.hoy, [Validators.required]],
    sin_movimiento: [false],
    observaciones: [''],
  });

  readonly guestForm = this.fb.group({
    tipo_movimiento: ['LLEGO' as TipoMovimiento, [Validators.required]],
    hora_movimiento: [''],
    nombre_completo: [
      '',
      [Validators.required, Validators.minLength(2), Validators.pattern(/^[^0-9]+$/)],
    ],
    nro_ci_pasaporte: [''],
    edad: [null as number | null],
    estado_civil: [null as EstadoCivil | null],
    id_habitacionestablecimiento: [null as number | null, [Validators.required]],
    id_nacionalidad: [null as number | null],
    procedencia: [''],
    id_profesion: [null as number | null],
  });

  readonly formatSize = formatBytes;

  ngOnInit(): void {
    this.draftSrv.purgeExpiredDrafts();
    this.loadCatalogos();
    this.loadEstablecimientos();

    this.headerForm.controls.id_establecimiento.valueChanges.subscribe((estId) => {
      if (estId) {
        this.loadHabitacionesYEstado(Number(estId));
        this.syncBorradorBackend();
      } else {
        this.habitaciones.set([]);
        this.estadoHabitaciones.set(null);
      }
    });

    this.headerForm.controls.fecha.valueChanges.subscribe(() => {
      this.syncBorradorBackend();
    });

    this.headerForm.controls.sin_movimiento.valueChanges.subscribe((val) => {
      this.syncHeaderPatch({ sin_movimiento: val });
    });
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  setFechaPermitida(fechaIso: string): void {
    if (fechaIso !== this.ayer && fechaIso !== this.hoy) return;
    this.headerForm.controls.fecha.setValue(fechaIso);
  }

  nextStep(): void {
    if (this.step() === 1) {
      if (this.headerForm.invalid) {
        this.headerForm.markAllAsTouched();
        this.toast.warning('Faltan datos', 'Verifica que tu establecimiento esté cargado.');
        return;
      }
      if (this.existingParte()) {
        this.toast.warning('Ya existe un registro', 'Ya se envió la Parte Diaria para esta fecha.');
        return;
      }
      this.step.set(this.headerForm.controls.sin_movimiento.value ? 3 : 2);
    } else if (this.step() === 2) {
      if (this.detalles().length === 0) {
        this.toast.warning('Sin huéspedes anotados', 'Agrega al menos un huésped antes de continuar.');
        return;
      }
      // Sincronizar observaciones antes de pasar al paso 3
      const obs = this.headerForm.controls.observaciones.value;
      if (obs !== (this.borradorInfo()?.parte_diaria?.observaciones ?? '')) {
        this.syncHeaderPatch({ observaciones: obs });
      }
      this.step.set(3);
    }
  }

  prevStep(): void {
    if (this.step() === 3) {
      this.step.set(this.headerForm.controls.sin_movimiento.value ? 1 : 2);
    } else if (this.step() === 2) {
      this.step.set(1);
    }
  }

  private loadCatalogos(): void {
    this.catalogos.loadDepartamentos().subscribe();
    this.catalogos.loadEstadosCiviles().subscribe();
    this.catalogos.loadNacionalidades().subscribe();
    this.catalogos.loadProfesiones().subscribe();
  }

  private loadEstablecimientos(): void {
    this.establecimientosSrv.listar('APROBADO').subscribe({
      next: (list) => {
        this.establecimientos.set(list);
        if (list.length >= 1) {
          this.assignedEstablecimientoName.set(list[0].nombre);
          this.headerForm.controls.id_establecimiento.setValue(list[0].id);
        } else if (this.auth.userRole() === 'DEPENDIENTE') {
          this.inferDependienteEstablecimiento();
        }
      },
      error: () => {
        if (this.auth.userRole() === 'DEPENDIENTE') {
          this.inferDependienteEstablecimiento();
        }
      },
    });
  }

  private inferDependienteEstablecimiento(): void {
    this.partesSrv.listar().subscribe({
      next: (partes) => {
        if (partes.length > 0) {
          const estId = partes[0].id_establecimiento;
          this.headerForm.controls.id_establecimiento.setValue(estId);
          this.establecimientosSrv.obtenerPorId(estId).subscribe({
            next: (est) => this.assignedEstablecimientoName.set(est.nombre),
            error: () => this.assignedEstablecimientoName.set('Mi Establecimiento'),
          });
        }
      },
    });
  }

  private loadHabitacionesYEstado(establecimientoId: number): void {
    this.habitacionesSrv.listarPorEstablecimiento(establecimientoId).subscribe({
      next: (list) => this.habitaciones.set(list),
      error: () => this.habitaciones.set([]),
    });
    this.partesSrv.obtenerEstadoHabitaciones(establecimientoId).subscribe({
      next: (estado) => this.estadoHabitaciones.set(estado),
      error: () => this.estadoHabitaciones.set(null),
    });
  }

  /**
   * Sincroniza con el borrador colaborativo del backend (multi-turno + caché TTL).
   */
  syncBorradorBackend(): void {
    const estId = this.headerForm.controls.id_establecimiento.value;
    const fecha = this.headerForm.controls.fecha.value;
    if (!estId || !fecha) return;

    this.partesSrv.obtenerBorrador(Number(estId), fecha).subscribe({
      next: (res) => {
        this.applyBorradorResponse(res);
      },
      error: () => {
        // Fallback: verificar si ya existe una parte enviada
        this.partesSrv.listar({ establecimiento_id: Number(estId), fecha }).subscribe({
          next: (list) => {
            this.existingParte.set(list.length > 0 ? list[0] : null);
          },
        });
      },
    });
  }

  private applyBorradorResponse(
    res: BorradorParteDiariaResponse | ParteDiaria | ParteDiariaDetalle | null | undefined
  ): boolean {
    if (!res) return false;

    // Caso 1: Respuesta completa BorradorParteDiariaResponse ({ parte_diaria, ... })
    if ('parte_diaria' in res) {
      this.borradorInfo.set(res);
      const pd = res.parte_diaria ?? null;
      if (!pd) {
        this.existingParte.set(null);
        this.detalles.set([]);
        this.headerForm.patchValue(
          { sin_movimiento: false, observaciones: '' },
          { emitEvent: false }
        );
        return true;
      }
      this.applyParteDiariaState(pd);
      return true;
    }

    // Caso 2: El endpoint devolvió ParteDiaria directamente ({ id, detalles: [...] })
    if ('detalles' in res && Array.isArray(res.detalles)) {
      const prev = this.borradorInfo();
      if (prev) {
        this.borradorInfo.set({ ...prev, parte_diaria: res });
      }
      this.applyParteDiariaState(res);
      return true;
    }

    // Caso 3: El endpoint devolvió solo un ParteDiariaDetalle (o respuesta parcial)
    return false;
  }

  private applyParteDiariaState(pd: ParteDiaria): void {
    if (pd.estado === 'ENVIADA') {
      this.existingParte.set(pd);
      this.detalles.set([...(pd.detalles ?? [])]);
      return;
    }

    this.existingParte.set(null);
    this.headerForm.patchValue(
      {
        sin_movimiento: Boolean(pd.sin_movimiento),
        observaciones: pd.observaciones ?? '',
      },
      { emitEvent: false }
    );
    this.detalles.set([...(pd.detalles ?? [])]);
    this.lastSyncLabel.set(
      new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })
    );
  }

  private syncHeaderPatch(changes: { sin_movimiento?: boolean; observaciones?: string }): void {
    const estId = this.headerForm.controls.id_establecimiento.value;
    const fecha = this.headerForm.controls.fecha.value;
    const info = this.borradorInfo();
    if (!estId || !fecha || info?.parte_diaria?.estado === 'ENVIADA') return;

    this.partesSrv
      .actualizarBorrador(
        Number(estId),
        {
          ...changes,
          ...(info?.parte_diaria?.version !== undefined
            ? { version_esperada: info.parte_diaria.version }
            : {}),
        },
        fecha
      )
      .subscribe({
        next: (updated) => this.applyBorradorResponse(updated),
        error: (err: HttpErrorResponse) => {
          if (err.status === 409) {
            this.toast.info('Borrador actualizado por otro turno', 'Recargando cambios recientes...');
            this.syncBorradorBackend();
          }
        },
      });
  }

  // --- Modal de Huésped ---
  openAddGuest(tipo: TipoMovimiento): void {
    this.editingIndex.set(null);
    this.activeTipoMovimiento.set(tipo);
    this.selectedRoomIdForModal.set(null);
    this.guestForm.reset({
      tipo_movimiento: tipo,
      hora_movimiento: '',
      nombre_completo: '',
      nro_ci_pasaporte: '',
      edad: null,
      estado_civil: null,
      id_habitacionestablecimiento: null,
      id_nacionalidad: null,
      procedencia: '',
      id_profesion: null,
    });
    this.selectedHour.set('');
    this.selectedMinute.set('');
    if (tipo !== 'PERMANECE') {
      this.setHoraActual();
    }
    this.applyGuestValidators(tipo);
    this.guestModalOpen.set(true);
  }

  openEditGuest(index: number): void {
    const item = this.detalles()[index];
    if (!item) return;

    this.editingIndex.set(index);
    this.activeTipoMovimiento.set(item.tipo_movimiento);
    this.selectedRoomIdForModal.set(item.id_habitacionestablecimiento ?? null);
    const hm = item.hora_movimiento ? item.hora_movimiento.slice(0, 5) : '';
    const [hh, mm] = hm.includes(':') ? hm.split(':') : ['', ''];
    this.selectedHour.set(hh);
    this.selectedMinute.set(mm);

    this.guestForm.reset({
      tipo_movimiento: item.tipo_movimiento,
      hora_movimiento: hm,
      nombre_completo: item.nombre_completo,
      nro_ci_pasaporte: item.nro_ci_pasaporte ?? '',
      edad: item.edad ?? null,
      estado_civil: item.estado_civil ?? null,
      id_habitacionestablecimiento: item.id_habitacionestablecimiento ?? null,
      id_nacionalidad: item.id_nacionalidad ?? null,
      procedencia: item.procedencia ?? '',
      id_profesion: item.id_profesion ?? null,
    });
    this.applyGuestValidators(item.tipo_movimiento);
    this.guestModalOpen.set(true);
  }

  closeGuestModal(): void {
    this.guestModalOpen.set(false);
    this.editingIndex.set(null);
    this.selectedRoomIdForModal.set(null);
  }

  // Widget de Hora
  onHourChange(hh: string): void {
    this.selectedHour.set(hh);
    this.syncHoraControl();
  }

  onMinuteChange(mm: string): void {
    this.selectedMinute.set(mm);
    this.syncHoraControl();
  }

  setHoraActual(): void {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/La_Paz',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const [hh, mm] = fmt.format(new Date()).split(':');
    this.selectedHour.set(hh);
    this.selectedMinute.set(mm);
    this.syncHoraControl();
  }

  private syncHoraControl(): void {
    const h = this.selectedHour();
    const m = this.selectedMinute();
    this.guestForm.controls.hora_movimiento.setValue(h && m ? `${h}:${m}` : '');
    this.guestForm.controls.hora_movimiento.markAsTouched();
  }

  onNombreInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const cleaned = input.value.replace(/[0-9]/g, '');
    if (cleaned !== input.value) {
      input.value = cleaned;
      this.guestForm.controls.nombre_completo.setValue(cleaned);
    }
  }

  onCiInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const upper = input.value.toUpperCase();
    if (upper !== input.value) {
      input.value = upper;
      this.guestForm.controls.nro_ci_pasaporte.setValue(upper);
    }
  }

  selectSuggestedGuestName(name: string): void {
    this.guestForm.controls.nombre_completo.setValue(name);
  }

  onHabitacionSelected(val: number | string | null): void {
    const num = val ? Number(val) : null;
    this.selectedRoomIdForModal.set(num);
    this.guestForm.controls.id_habitacionestablecimiento.setValue(num);
    this.guestForm.controls.id_habitacionestablecimiento.markAsTouched();
  }

  onNacionalidadSelected(val: number | string | null): void {
    this.guestForm.controls.id_nacionalidad.setValue(val ? Number(val) : null);
    this.guestForm.controls.id_nacionalidad.markAsTouched();
    this.guestForm.controls.procedencia.setValue('');
    this.applyProcedenciaValidators();
  }

  onProfesionSelected(val: number | string | null): void {
    this.guestForm.controls.id_profesion.setValue(val ? Number(val) : null);
    this.guestForm.controls.id_profesion.markAsTouched();
  }

  saveGuest(): void {
    this.applyProcedenciaValidators();
    if (this.guestForm.invalid) {
      this.guestForm.markAllAsTouched();
      this.toast.warning('Revise el formulario', 'Complete los campos obligatorios correctamente.');
      return;
    }

    const estId = this.headerForm.controls.id_establecimiento.value;
    const fecha = this.headerForm.controls.fecha.value;
    if (!estId || !fecha) return;

    const raw = this.guestForm.getRawValue();
    const record: ParteDiariaDetalleCreate = {
      tipo_movimiento: this.activeTipoMovimiento(),
      hora_movimiento: raw.hora_movimiento || null,
      nombre_completo: (raw.nombre_completo ?? '').trim(),
      nro_ci_pasaporte: raw.nro_ci_pasaporte ? raw.nro_ci_pasaporte.trim().toUpperCase() : null,
      edad: raw.edad !== null && raw.edad !== undefined ? Number(raw.edad) : null,
      estado_civil: raw.estado_civil ?? null,
      id_habitacionestablecimiento: Number(raw.id_habitacionestablecimiento),
      id_nacionalidad: raw.id_nacionalidad ? Number(raw.id_nacionalidad) : null,
      procedencia: raw.procedencia?.trim() || null,
      id_profesion: raw.id_profesion ? Number(raw.id_profesion) : null,
    };

    const idx = this.editingIndex();
    const existingItem = idx !== null ? this.detalles()[idx] : null;
    this.savingGuest.set(true);

    // Persistencia atómica en el borrador colaborativo del backend
    const req$ = existingItem?.id
      ? this.partesSrv
          .eliminarMovimientoBorrador(Number(estId), existingItem.id)
          .pipe(
            switchMap(() =>
              this.partesSrv.agregarMovimientoBorrador(Number(estId), record, fecha)
            )
          )
      : this.partesSrv.agregarMovimientoBorrador(Number(estId), record, fecha);

    req$.subscribe({
      next: (res) => {
        this.savingGuest.set(false);
        const applied = this.applyBorradorResponse(res);
        if (!applied) {
          // Si el backend devolvió solo el detalle creado, actualizar inmediatamente en pantalla y resincronizar
          const createdId =
            res && typeof res === 'object' && 'id' in res ? Number((res as { id: number }).id) : undefined;
          const localItem: DetalleItem = { ...record, ...(createdId ? { id: createdId } : {}) };
          if (idx === null) {
            this.detalles.update((list) => [...list, localItem]);
          } else {
            this.detalles.update((list) => list.map((it, i) => (i === idx ? localItem : it)));
          }
          this.syncBorradorBackend();
        }
        this.closeGuestModal();
        this.toast.success(
          idx === null ? 'Huésped guardado' : 'Registro actualizado',
          record.nombre_completo
        );
      },
      error: (err: HttpErrorResponse) => {
        this.savingGuest.set(false);
        this.toast.fromHttpError(err, 'No se pudo guardar el movimiento');
      },
    });
  }

  deleteEditingGuest(): void {
    const idx = this.editingIndex();
    const estId = this.headerForm.controls.id_establecimiento.value;
    if (idx === null || !estId) return;

    const item = this.detalles()[idx];
    if (item?.id) {
      this.savingGuest.set(true);
      this.partesSrv.eliminarMovimientoBorrador(Number(estId), item.id).subscribe({
        next: (res) => {
          this.savingGuest.set(false);
          const applied = this.applyBorradorResponse(res);
          if (!applied) {
            this.detalles.update((list) => list.filter((_, i) => i !== idx));
            this.syncBorradorBackend();
          }
          this.closeGuestModal();
          this.toast.info('Registro eliminado');
        },
        error: (err: HttpErrorResponse) => {
          this.savingGuest.set(false);
          this.toast.fromHttpError(err, 'No se pudo eliminar el registro');
        },
      });
    } else {
      this.detalles.update((list) => list.filter((_, i) => i !== idx));
      this.closeGuestModal();
    }
  }

  private applyGuestValidators(tipo: TipoMovimiento): void {
    const {
      hora_movimiento,
      nro_ci_pasaporte,
      edad,
      estado_civil,
      id_habitacionestablecimiento,
      id_nacionalidad,
      id_profesion,
    } = this.guestForm.controls;

    [
      hora_movimiento,
      nro_ci_pasaporte,
      edad,
      estado_civil,
      id_habitacionestablecimiento,
      id_nacionalidad,
      id_profesion,
    ].forEach((c) => c.clearValidators());

    // Habitación ahora obligatoria para LLEGO, SALIO y PERMANECE
    id_habitacionestablecimiento.setValidators([Validators.required]);

    if (tipo === 'LLEGO') {
      hora_movimiento.setValidators([Validators.required]);
      nro_ci_pasaporte.setValidators([Validators.required]);
      edad.setValidators([Validators.required, Validators.min(0), Validators.max(120)]);
      estado_civil.setValidators([Validators.required]);
      id_nacionalidad.setValidators([Validators.required]);
      id_profesion.setValidators([Validators.required]);
    } else if (tipo === 'SALIO') {
      hora_movimiento.setValidators([Validators.required]);
    } else if (tipo === 'PERMANECE') {
      id_nacionalidad.setValidators([Validators.required]);
    }

    [
      hora_movimiento,
      nro_ci_pasaporte,
      edad,
      estado_civil,
      id_habitacionestablecimiento,
      id_nacionalidad,
      id_profesion,
    ].forEach((c) => c.updateValueAndValidity({ emitEvent: false }));

    this.applyProcedenciaValidators();
  }

  private applyProcedenciaValidators(): void {
    const procCtrl = this.guestForm.controls.procedencia;
    procCtrl.clearValidators();

    if (this.activeTipoMovimiento() !== 'LLEGO') {
      procCtrl.updateValueAndValidity({ emitEvent: false });
      return;
    }

    if (this.isBoliviaSelected()) {
      procCtrl.setValidators([Validators.required]);
    } else {
      procCtrl.setValidators([Validators.maxLength(100), this.notBolivianDepartmentValidator()]);
    }
    procCtrl.updateValueAndValidity({ emitEvent: false });
  }

  private notBolivianDepartmentValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const val = normalizeText(String(control.value ?? ''));
      if (!val) return null;
      const deps = this.catalogos.departamentos().map((d) => normalizeText(d));
      return deps.includes(val) ? { bolivianDepartmentNotAllowed: true } : null;
    };
  }

  isBoliviaSelected(): boolean {
    const nacId = Number(this.guestForm.controls.id_nacionalidad.value);
    if (!nacId) return false;
    const nac = this.catalogos.nacionalidades().find((n) => n.id === nacId);
    return nac?.codificacion?.toUpperCase() === 'BOL';
  }

  getTipoTitulo(tipo: TipoMovimiento): string {
    if (tipo === 'LLEGO') return 'Ingreso';
    if (tipo === 'SALIO') return 'Salida';
    return 'Permanencia';
  }

  getHabitacionLabel(idHab: number | null | undefined): string {
    if (!idHab) return '—';
    const hab = this.habitaciones().find((h) => h.id === idHab);
    if (!hab) return `Pieza #${idHab}`;
    return hab.tipo_habitacion?.tipo_habitacion
      ? `Pieza ${hab.nro_pieza} (${hab.tipo_habitacion.tipo_habitacion})`
      : `Pieza ${hab.nro_pieza}`;
  }

  // --- Respaldo físico obligatorio ---
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.setRespaldoFile(file);
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) this.setRespaldoFile(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  private setRespaldoFile(file: File): void {
    if (!ALLOWED_RESPALDO_MIMES.includes(file.type)) {
      this.toast.error('Formato no permitido', 'Sube una fotografía (JPG, PNG, WEBP) o un PDF.');
      return;
    }
    if (file.size > this.maxRespaldoMb * 1024 * 1024) {
      this.toast.error('Archivo muy grande', `El tamaño máximo es ${this.maxRespaldoMb} MB.`);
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

  // --- Envío definitivo del borrador colaborativo ---
  submit(): void {
    const estId = this.headerForm.controls.id_establecimiento.value;
    const fecha = this.headerForm.controls.fecha.value;
    const borrador = this.borradorInfo()?.parte_diaria;

    if (!estId || !fecha) {
      this.toast.warning('Error de sesión', 'Recargue el formulario antes de enviar.');
      return;
    }

    if (!this.hasRespaldoReady()) {
      this.toast.warning(
        'Foto o PDF obligatorio',
        'Debes adjuntar la foto o PDF del formulario físico para realizar el envío.'
      );
      return;
    }

    if (!this.declaracionVeracidad()) {
      this.toast.warning(
        'Confirmación requerida',
        'Marca la casilla confirmando que la información registrada es verídica y real.'
      );
      return;
    }

    this.submitting.set(true);
    const file = this.selectedFile();

    const enviar$ = (version?: number) =>
      this.partesSrv.enviarBorrador(Number(estId), {
        fecha,
        ...(version !== undefined ? { version_esperada: version } : {}),
        autocompletar_permanecen: true,
        requerir_respaldo: true,
      });

    // Si aún no hay borrador en BD (ej. día Sin Movimiento directo), crearlo vía PATCH antes de subir respaldo
    const ensureBorrador$ = borrador
      ? this.partesSrv.obtenerBorrador(Number(estId), fecha)
      : this.partesSrv.actualizarBorrador(
          Number(estId),
          {
            sin_movimiento: this.headerForm.controls.sin_movimiento.value,
            observaciones: this.headerForm.controls.observaciones.value || null,
          },
          fecha
        );

    ensureBorrador$
      .pipe(
        switchMap((bRes) => {
          const pd = bRes.parte_diaria;
          if (!pd) {
            throw new Error('No se pudo inicializar el borrador en el servidor.');
          }
          if (file) {
            this.uploadingRespaldo.set(true);
            return this.partesSrv.subirRespaldo(pd.id, file).pipe(
              switchMap((updatedWithRespaldo) => {
                this.uploadingRespaldo.set(false);
                return enviar$(updatedWithRespaldo.version ?? pd.version);
              })
            );
          }
          return enviar$(pd.version);
        })
      )
      .subscribe({
        next: (sent) => this.onSentSuccess(sent),
        error: (err: HttpErrorResponse) => this.onSentError(err),
      });
  }

  private onSentSuccess(sent: ParteDiaria): void {
    this.submitting.set(false);
    this.uploadingRespaldo.set(false);
    this.toast.success(
      'Parte Diaria enviada',
      'Tu registro y el respaldo físico se sellaron correctamente.'
    );
    this.router.navigate(['/partes-diarias/resumen'], {
      queryParams: {
        establecimiento_id: sent.id_establecimiento,
        fecha: sent.fecha,
      },
    });
  }

  private onSentError(err: HttpErrorResponse): void {
    this.submitting.set(false);
    this.uploadingRespaldo.set(false);
    if (err.status === 409 && err.error?.error === 'VERSION_CONFLICT') {
      this.toast.warning(
        'Cambios de otro turno detectados',
        'Actualizamos la vista con los últimos movimientos. Revisa y vuelve a enviar.'
      );
      this.syncBorradorBackend();
      return;
    }
    this.toast.fromHttpError(err, 'No se pudo enviar la Parte Diaria');
  }

  retryUploadRespaldo(): void {
    const parte = this.createdPartePendingRespaldo() ?? this.existingParte();
    const file = this.selectedFile();
    if (!parte || !file) return;
    this.uploadingRespaldo.set(true);
    this.partesSrv.subirRespaldo(parte.id, file).subscribe({
      next: (res) => {
        this.uploadingRespaldo.set(false);
        this.onSentSuccess(res);
      },
      error: (err: HttpErrorResponse) => {
        this.uploadingRespaldo.set(false);
        this.toast.fromHttpError(err, 'No se pudo subir el respaldo');
      },
    });
  }

  saveQuickCatalog(): void {
    const mode = this.quickModal();
    if (!mode) return;

    if (mode === 'nacionalidad') {
      if (!this.quickNacNombre.trim() || this.quickNacCodigo.trim().length < 2) {
        this.toast.warning('Datos inválidos', 'Ingresa el país y código (2 a 4 letras).');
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
            this.onNacionalidadSelected(created.id);
            this.toast.success('Nacionalidad agregada', created.nacionalidad);
          },
          error: (err: HttpErrorResponse) => {
            this.quickSaving.set(false);
            this.toast.fromHttpError(err, 'No se pudo agregar la nacionalidad');
          },
        });
    } else {
      if (!this.quickProfNombre.trim()) {
        this.toast.warning('Dato requerido', 'Ingresa el nombre de la profesión.');
        return;
      }
      this.quickSaving.set(true);
      this.catalogos.createProfesion({ profesion: this.quickProfNombre }).subscribe({
        next: (created) => {
          this.quickSaving.set(false);
          this.quickProfNombre = '';
          this.quickModal.set(null);
          this.onProfesionSelected(created.id);
          this.toast.success('Profesión agregada', created.profesion);
        },
        error: (err: HttpErrorResponse) => {
          this.quickSaving.set(false);
          this.toast.fromHttpError(err, 'No se pudo agregar la profesión');
        },
      });
    }
  }
}

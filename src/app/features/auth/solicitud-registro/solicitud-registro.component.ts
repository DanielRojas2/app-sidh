import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { SolicitudesService } from '../../../core/services/solicitudes.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  celularBoValidator,
  filterCategoriasByTipo,
  getCategoriaLabel,
  getTipoEstablecimientoLabel,
  matchFieldsValidator,
  pisiPasswordValidator,
} from '../../../core/validators/sidh.validators';
import { SolicitudRegistroResponse } from '../../../core/models/sidh.models';
import { PasswordStrengthComponent } from '../../../shared/components/password-strength/password-strength.component';
import { MapPickerModalComponent } from '../../../shared/components/map-picker-modal/map-picker-modal.component';

@Component({
  selector: 'app-solicitud-registro',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, PasswordStrengthComponent, MapPickerModalComponent],
  templateUrl: './solicitud-registro.component.html',
  styleUrl: './solicitud-registro.component.scss',
})
export class SolicitudRegistroComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly catalogos = inject(CatalogosService);
  private readonly solicitudes = inject(SolicitudesService);
  private readonly toast = inject(ToastService);

  readonly step = signal<1 | 2 | 3 | 4>(1);
  readonly submitting = signal(false);
  readonly mapOpen = signal(false);
  readonly showPassword = signal(false);
  readonly submittedResult = signal<SolicitudRegistroResponse | null>(null);
  readonly selectedTipoId = signal<number | null>(null);
  readonly passwordPreview = signal('');

  readonly getCatLabel = getCategoriaLabel;
  readonly getTipoLabel = getTipoEstablecimientoLabel;

  readonly categoriasFiltradas = computed(() => {
    const tipoId = this.selectedTipoId();
    const tipo = this.catalogos.tiposEstablecimiento().find((t) => t.id === tipoId);
    return filterCategoriasByTipo(this.catalogos.categorias(), tipo);
  });

  // Paso 1: Establecimiento
  readonly establecimientoForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    id_tipoestablecimiento: [null as number | null, [Validators.required]],
    id_categoria: [null as number | null, [Validators.required]],
    direccion: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(250)]],
    contacto: ['', [Validators.required, Validators.minLength(7), Validators.maxLength(30)]],
    coordenadas: [''],
  });

  // Paso 2: Datos Personales del Gerente / Propietario
  readonly datosPersonalesForm = this.fb.nonNullable.group({
    nombres: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    ap_paterno: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    ap_materno: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    ci: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(20)]],
    celular: ['', [Validators.required, celularBoValidator()]],
  });

  // Paso 3: Cuenta de Acceso (Correo + Contraseña)
  readonly cuentaForm = this.fb.nonNullable.group(
    {
      correo: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, pisiPasswordValidator()]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: matchFieldsValidator('password', 'confirmPassword') }
  );

  ngOnInit(): void {
    this.catalogos.loadTiposEstablecimiento().subscribe({
      error: (err) =>
        this.toast.fromHttpError(err, 'No se pudieron cargar los tipos de establecimiento'),
    });
    this.catalogos.loadCategorias().subscribe({
      error: (err) => this.toast.fromHttpError(err, 'No se pudieron cargar las categorías'),
    });

    this.establecimientoForm.controls.id_tipoestablecimiento.valueChanges.subscribe((val) => {
      const id = val ? Number(val) : null;
      this.selectedTipoId.set(id);
      const currentCatId = this.establecimientoForm.controls.id_categoria.value;
      if (currentCatId) {
        const valid = this.categoriasFiltradas().some((c) => c.id === Number(currentCatId));
        if (!valid) {
          this.establecimientoForm.controls.id_categoria.setValue(null);
        }
      }
    });

    this.cuentaForm.controls.password.valueChanges.subscribe((pwd) => {
      this.passwordPreview.set(pwd ?? '');
    });
  }

  onMapCoordsSelected(coords: string): void {
    this.establecimientoForm.controls.coordenadas.setValue(coords);
    this.mapOpen.set(false);
    this.toast.success('Ubicación seleccionada', coords);
  }

  nextStep(): void {
    if (this.step() === 1) {
      if (this.establecimientoForm.invalid) {
        this.establecimientoForm.markAllAsTouched();
        this.toast.warning('Datos incompletos', 'Complete los campos obligatorios del establecimiento.');
        return;
      }
      this.step.set(2);
    } else if (this.step() === 2) {
      if (this.datosPersonalesForm.invalid) {
        this.datosPersonalesForm.markAllAsTouched();
        this.toast.warning('Datos incompletos', 'Complete los datos personales del gerente o propietario.');
        return;
      }
      this.step.set(3);
    } else if (this.step() === 3) {
      if (this.cuentaForm.invalid) {
        this.cuentaForm.markAllAsTouched();
        this.toast.warning('Datos de acceso incompletos', 'Verifique su correo y los requisitos de contraseña.');
        return;
      }
      this.step.set(4);
    }
  }

  prevStep(): void {
    const current = this.step();
    if (current > 1) {
      this.step.set((current - 1) as 1 | 2 | 3 | 4);
    }
  }

  getSelectedTipoNombre(): string {
    const id = Number(this.establecimientoForm.controls.id_tipoestablecimiento.value);
    const tipo = this.catalogos.tiposEstablecimiento().find((t) => t.id === id);
    return tipo ? getTipoEstablecimientoLabel(tipo) : '—';
  }

  getSelectedCategoriaNombre(): string {
    const id = Number(this.establecimientoForm.controls.id_categoria.value);
    const cat = this.catalogos.categorias().find((c) => c.id === id);
    return cat ? getCategoriaLabel(cat) : '—';
  }

  submit(): void {
    if (
      this.establecimientoForm.invalid ||
      this.datosPersonalesForm.invalid ||
      this.cuentaForm.invalid
    ) {
      this.toast.warning('Formulario incompleto', 'Verifique todos los pasos antes de enviar.');
      return;
    }

    const est = this.establecimientoForm.getRawValue();
    const per = this.datosPersonalesForm.getRawValue();
    const cta = this.cuentaForm.getRawValue();

    this.submitting.set(true);
    this.solicitudes
      .registrarSolicitud({
        gerente: {
          nombres: per.nombres,
          ap_paterno: per.ap_paterno,
          ap_materno: per.ap_materno,
          ci: per.ci,
          celular: per.celular,
          correo: cta.correo,
          password: cta.password,
        },
        establecimiento: {
          nombre: est.nombre,
          direccion: est.direccion,
          coordenadas: est.coordenadas || null,
          contacto: est.contacto,
          id_categoria: Number(est.id_categoria),
          id_tipoestablecimiento: Number(est.id_tipoestablecimiento),
        },
      })
      .subscribe({
        next: (res) => {
          this.submitting.set(false);
          this.submittedResult.set(res);
          this.toast.success('Solicitud registrada', res.mensaje);
        },
        error: (err: HttpErrorResponse) => {
          this.submitting.set(false);
          this.toast.fromHttpError(err, 'No se pudo registrar la solicitud');
        },
      });
  }
}

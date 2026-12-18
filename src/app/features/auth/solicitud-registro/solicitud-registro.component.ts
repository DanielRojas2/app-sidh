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

@Component({
  selector: 'app-solicitud-registro',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, PasswordStrengthComponent],
  templateUrl: './solicitud-registro.component.html',
  styleUrl: './solicitud-registro.component.scss',
})
export class SolicitudRegistroComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  readonly catalogos = inject(CatalogosService);
  private readonly solicitudes = inject(SolicitudesService);
  private readonly toast = inject(ToastService);

  readonly step = signal<1 | 2 | 3>(1);
  readonly loadingCatalogos = signal(true);
  readonly submitting = signal(false);
  readonly locating = signal(false);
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

  readonly establecimientoForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
    id_tipoestablecimiento: [null as number | null, [Validators.required]],
    id_categoria: [null as number | null, [Validators.required]],
    direccion: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(250)]],
    contacto: ['', [Validators.required, Validators.minLength(7), Validators.maxLength(30)]],
    coordenadas: [''],
  });

  readonly gerenteForm = this.fb.nonNullable.group(
    {
      nombres: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      ap_paterno: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      ap_materno: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      ci: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(20)]],
      celular: ['', [Validators.required, celularBoValidator()]],
      correo: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, pisiPasswordValidator()]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: matchFieldsValidator('password', 'confirmPassword') }
  );

  ngOnInit(): void {
    this.catalogos.loadTiposEstablecimiento().subscribe({
      next: () => this.checkCatalogosLoaded(),
      error: (err) => {
        this.loadingCatalogos.set(false);
        this.toast.fromHttpError(err, 'No se pudieron cargar los tipos de establecimiento');
      },
    });
    this.catalogos.loadCategorias().subscribe({
      next: () => this.checkCatalogosLoaded(),
      error: (err) => {
        this.loadingCatalogos.set(false);
        this.toast.fromHttpError(err, 'No se pudieron cargar las categorías');
      },
    });

    this.establecimientoForm.controls.id_tipoestablecimiento.valueChanges.subscribe((val) => {
      const id = val ? Number(val) : null;
      this.selectedTipoId.set(id);
      // Limpiar categoría si ya no corresponde al nuevo tipo
      const currentCatId = this.establecimientoForm.controls.id_categoria.value;
      if (currentCatId) {
        const valid = this.categoriasFiltradas().some((c) => c.id === Number(currentCatId));
        if (!valid) {
          this.establecimientoForm.controls.id_categoria.setValue(null);
        }
      }
    });

    this.gerenteForm.controls.password.valueChanges.subscribe((pwd) => {
      this.passwordPreview.set(pwd ?? '');
    });
  }

  private checkCatalogosLoaded(): void {
    if (
      this.catalogos.tiposEstablecimiento().length > 0 &&
      this.catalogos.categorias().length > 0
    ) {
      this.loadingCatalogos.set(false);
    }
  }

  captureGps(): void {
    if (!navigator.geolocation) {
      this.toast.warning('Geolocalización no disponible', 'Su navegador no soporta GPS.');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = `${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
        this.establecimientoForm.controls.coordenadas.setValue(coords);
        this.locating.set(false);
        this.toast.success('Ubicación capturada', coords);
      },
      () => {
        this.locating.set(false);
        this.toast.warning(
          'No se pudo obtener la ubicación',
          'Puede ingresar las coordenadas manualmente o dejar el campo vacío.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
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
      if (this.gerenteForm.invalid) {
        this.gerenteForm.markAllAsTouched();
        this.toast.warning('Datos incompletos', 'Revise los datos del gerente y los requisitos de contraseña.');
        return;
      }
      this.step.set(3);
    }
  }

  prevStep(): void {
    if (this.step() === 3) this.step.set(2);
    else if (this.step() === 2) this.step.set(1);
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
    if (this.establecimientoForm.invalid || this.gerenteForm.invalid) {
      this.toast.warning('Formulario incompleto', 'Verifique todos los pasos antes de enviar.');
      return;
    }

    const est = this.establecimientoForm.getRawValue();
    const ger = this.gerenteForm.getRawValue();

    this.submitting.set(true);
    this.solicitudes
      .registrarSolicitud({
        gerente: {
          nombres: ger.nombres,
          ap_paterno: ger.ap_paterno,
          ap_materno: ger.ap_materno,
          ci: ger.ci,
          celular: ger.celular,
          correo: ger.correo,
          password: ger.password,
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

import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';
import { AppShellComponent } from './shared/components/app-shell/app-shell.component';

export const routes: Routes = [
  // Rutas Públicas
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
    title: 'Iniciar Sesión — SIDH Oruro',
  },
  {
    path: 'solicitud-registro',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/solicitud-registro/solicitud-registro.component').then(
        (m) => m.SolicitudRegistroComponent
      ),
    title: 'Solicitud de Registro — SIDH Oruro',
  },

  // Rutas Protegidas dentro del AppShell responsivo
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      // ADMIN
      {
        path: 'admin',
        canActivate: [roleGuard(['ADMIN'])],
        children: [
          {
            path: 'dashboard',
            loadComponent: () =>
              import('./features/admin/dashboard/admin-dashboard.component').then(
                (m) => m.AdminDashboardComponent
              ),
            title: 'Administración — SIDH Oruro',
          },
          {
            path: 'solicitudes',
            loadComponent: () =>
              import('./features/admin/solicitudes/admin-solicitudes.component').then(
                (m) => m.AdminSolicitudesComponent
              ),
            title: 'Solicitudes — SIDH Oruro',
          },
          {
            path: 'establecimientos',
            loadComponent: () =>
              import('./features/admin/establecimientos/admin-establecimientos.component').then(
                (m) => m.AdminEstablecimientosComponent
              ),
            title: 'Establecimientos — SIDH Oruro',
          },
          {
            path: 'dependientes',
            loadComponent: () =>
              import('./features/admin/dependientes/admin-dependientes.component').then(
                (m) => m.AdminDependientesComponent
              ),
            title: 'Dependientes — SIDH Oruro',
          },
          { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
        ],
      },

      // GERENTE_PROPIETARIO
      {
        path: 'gerente',
        canActivate: [roleGuard(['GERENTE_PROPIETARIO'])],
        children: [
          {
            path: 'dashboard',
            loadComponent: () =>
              import('./features/gerente/dashboard/gerente-dashboard.component').then(
                (m) => m.GerenteDashboardComponent
              ),
            title: 'Panel Gerente — SIDH Oruro',
          },
          {
            path: 'establecimientos',
            loadComponent: () =>
              import('./features/gerente/establecimientos/gerente-establecimientos.component').then(
                (m) => m.GerenteEstablecimientosComponent
              ),
            title: 'Mis Establecimientos — SIDH Oruro',
          },
          {
            path: 'habitaciones',
            loadComponent: () =>
              import('./features/gerente/habitaciones/gerente-habitaciones.component').then(
                (m) => m.GerenteHabitacionesComponent
              ),
            title: 'Habitaciones y Piezas — SIDH Oruro',
          },
          {
            path: 'dependientes',
            loadComponent: () =>
              import('./features/gerente/dependientes/gerente-dependientes.component').then(
                (m) => m.GerenteDependientesComponent
              ),
            title: 'Dependientes — SIDH Oruro',
          },
          { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
        ],
      },

      // DEPENDIENTE
      {
        path: 'dependiente',
        canActivate: [roleGuard(['DEPENDIENTE'])],
        children: [
          {
            path: 'inicio',
            loadComponent: () =>
              import('./features/dependiente/inicio/dependiente-inicio.component').then(
                (m) => m.DependienteInicioComponent
              ),
            title: 'Inicio Recepción — SIDH Oruro',
          },
          { path: '', redirectTo: 'inicio', pathMatch: 'full' },
        ],
      },

      // PARTES DIARIAS (compartido con segregación por rol)
      {
        path: 'partes-diarias',
        children: [
          {
            path: '',
            loadComponent: () =>
              import('./features/partes-diarias/parte-diaria-list/parte-diaria-list.component').then(
                (m) => m.ParteDiariaListComponent
              ),
            title: 'Partes Diarias — SIDH Oruro',
          },
          {
            path: 'nueva',
            canActivate: [roleGuard(['GERENTE_PROPIETARIO', 'DEPENDIENTE'])],
            loadComponent: () =>
              import('./features/partes-diarias/parte-diaria-form/parte-diaria-form.component').then(
                (m) => m.ParteDiariaFormComponent
              ),
            title: 'Registrar Parte Diaria — SIDH Oruro',
          },
          {
            path: 'resumen',
            loadComponent: () =>
              import('./features/partes-diarias/resumen-diario/resumen-diario.component').then(
                (m) => m.ResumenDiarioComponent
              ),
            title: 'Resumen Diario — SIDH Oruro',
          },
        ],
      },

      // ESTADÍSTICAS HOTELERAS MENSUALES (Flujo 5)
      {
        path: 'estadisticas-hoteleras',
        loadComponent: () =>
          import('./features/estadisticas-hoteleras/estadisticas-hoteleras.component').then(
            (m) => m.EstadisticasHotelerasComponent
          ),
        title: 'Estadísticas Hoteleras — SIDH Oruro',
      },

      // Perfil (datos de cuenta + cambiar contraseña)
      {
        path: 'perfil',
        loadComponent: () =>
          import('./features/auth/perfil/perfil.component').then((m) => m.PerfilComponent),
        title: 'Mi Perfil — SIDH Oruro',
      },
      {
        path: 'perfil/cambiar-password',
        redirectTo: 'perfil',
        pathMatch: 'full',
      },

      { path: '', redirectTo: 'login', pathMatch: 'full' },
    ],
  },

  { path: '**', redirectTo: 'login' },
];

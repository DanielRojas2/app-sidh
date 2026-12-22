import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { PwaInstallService } from '../../../core/services/pwa-install.service';
import { Rol } from '../../../core/models/sidh.models';

export interface NavItem {
  label: string;
  shortLabel: string;
  route: string;
  icon: 'home' | 'inbox' | 'building' | 'bed' | 'users' | 'plus' | 'list' | 'report';
  roles: Rol[];
  mobilePrimary?: boolean;
}

const ALL_NAV_ITEMS: NavItem[] = [
  // ADMIN
  { label: 'Panel Principal', shortLabel: 'Inicio', route: '/admin/dashboard', icon: 'home', roles: ['ADMIN'], mobilePrimary: true },
  { label: 'Solicitudes', shortLabel: 'Solicitudes', route: '/admin/solicitudes', icon: 'inbox', roles: ['ADMIN'], mobilePrimary: true },
  { label: 'Establecimientos', shortLabel: 'Hoteles', route: '/admin/establecimientos', icon: 'building', roles: ['ADMIN'] },
  { label: 'Dependientes', shortLabel: 'Personal', route: '/admin/dependientes', icon: 'users', roles: ['ADMIN'] },
  { label: 'Partes Diarias', shortLabel: 'Partes', route: '/partes-diarias', icon: 'list', roles: ['ADMIN'], mobilePrimary: true },
  { label: 'Resumen Diario', shortLabel: 'Resumen', route: '/partes-diarias/resumen', icon: 'report', roles: ['ADMIN'], mobilePrimary: true },
  { label: 'Estadísticas Hoteleras', shortLabel: 'Estadíst.', route: '/estadisticas-hoteleras', icon: 'report', roles: ['ADMIN'] },

  // GERENTE_PROPIETARIO
  { label: 'Panel Principal', shortLabel: 'Inicio', route: '/gerente/dashboard', icon: 'home', roles: ['GERENTE_PROPIETARIO'], mobilePrimary: true },
  { label: 'Nueva Parte Diaria', shortLabel: 'Registrar', route: '/partes-diarias/nueva', icon: 'plus', roles: ['GERENTE_PROPIETARIO'], mobilePrimary: true },
  { label: 'Partes Diarias', shortLabel: 'Partes', route: '/partes-diarias', icon: 'list', roles: ['GERENTE_PROPIETARIO'], mobilePrimary: true },
  { label: 'Resumen Diario', shortLabel: 'Resumen', route: '/partes-diarias/resumen', icon: 'report', roles: ['GERENTE_PROPIETARIO'] },
  { label: 'Estadísticas Hoteleras', shortLabel: 'Mensual', route: '/estadisticas-hoteleras', icon: 'report', roles: ['GERENTE_PROPIETARIO'] },
  { label: 'Establecimientos', shortLabel: 'Hoteles', route: '/gerente/establecimientos', icon: 'building', roles: ['GERENTE_PROPIETARIO'] },
  { label: 'Habitaciones', shortLabel: 'Piezas', route: '/gerente/habitaciones', icon: 'bed', roles: ['GERENTE_PROPIETARIO'] },
  { label: 'Dependientes', shortLabel: 'Personal', route: '/gerente/dependientes', icon: 'users', roles: ['GERENTE_PROPIETARIO'], mobilePrimary: true },

  // DEPENDIENTE
  { label: 'Inicio', shortLabel: 'Inicio', route: '/dependiente/inicio', icon: 'home', roles: ['DEPENDIENTE'], mobilePrimary: true },
  { label: 'Registrar Parte', shortLabel: 'Registrar', route: '/partes-diarias/nueva', icon: 'plus', roles: ['DEPENDIENTE'], mobilePrimary: true },
  { label: 'Partes Diarias', shortLabel: 'Partes', route: '/partes-diarias', icon: 'list', roles: ['DEPENDIENTE'], mobilePrimary: true },
  { label: 'Estadísticas Hoteleras', shortLabel: 'Mensual', route: '/estadisticas-hoteleras', icon: 'report', roles: ['DEPENDIENTE'], mobilePrimary: true },
  { label: 'Resumen Diario', shortLabel: 'Resumen', route: '/partes-diarias/resumen', icon: 'report', roles: ['DEPENDIENTE'] },
];

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app-shell.component.html',
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent implements OnInit, OnDestroy {
  readonly auth = inject(AuthService);
  readonly pwa = inject(PwaInstallService);

  readonly drawerOpen = signal(false);
  readonly isOffline = signal(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  readonly navItems = computed(() => {
    const rol = this.auth.userRole();
    if (!rol) return [];
    return ALL_NAV_ITEMS.filter((item) => item.roles.includes(rol));
  });

  readonly mobileNavItems = computed(() =>
    this.navItems().filter((item) => item.mobilePrimary).slice(0, 4)
  );

  readonly roleLabel = computed(() => {
    switch (this.auth.userRole()) {
      case 'ADMIN':
        return 'Administrador';
      case 'GERENTE_PROPIETARIO':
        return 'Gerente / Propietario';
      case 'DEPENDIENTE':
        return 'Dependiente';
      default:
        return '';
    }
  });

  private readonly onOnline = () => this.isOffline.set(false);
  private readonly onOffline = () => this.isOffline.set(true);

  ngOnInit(): void {
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  logout(): void {
    this.closeDrawer();
    this.auth.logout(true).subscribe();
  }
}

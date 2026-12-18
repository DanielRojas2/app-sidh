import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { Rol } from '../models/sidh.models';
import { AuthService } from '../services/auth.service';

/**
 * OWASP A01 / ISO 27001: Control de acceso estricto por rol (segregación de funciones).
 */
export function roleGuard(allowedRoles: Rol[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    const checkRole = (rol: Rol | null | undefined) => {
      if (!rol) return router.createUrlTree(['/login']);
      if (allowedRoles.includes(rol)) return true;
      return router.createUrlTree([auth.getHomeRouteForRole(rol)]);
    };

    if (auth.isAuthenticated()) {
      return checkRole(auth.userRole());
    }

    return auth.bootstrapSession().pipe(map((user) => checkRole(user?.rol)));
  };
}

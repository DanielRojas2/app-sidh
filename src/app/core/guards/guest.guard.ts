import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return router.createUrlTree([auth.getHomeRouteForRole()]);
  }

  return auth.bootstrapSession().pipe(
    map((user) =>
      user ? router.createUrlTree([auth.getHomeRouteForRole(user.rol)]) : true
    )
  );
};

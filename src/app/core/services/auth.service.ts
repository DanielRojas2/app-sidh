import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ChangePasswordRequest,
  LoginRequest,
  Rol,
  TokenResponse,
  UsuarioMe,
} from '../models/sidh.models';

const REFRESH_STORAGE_KEY = 'sidh_rt';
const AUTH_CHANNEL_NAME = 'sidh_auth_sync';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly baseUrl = `${environment.apiUrl}/auth`;

  // OWASP A04 / ISO 27001: access_token únicamente en memoria
  private readonly _accessToken = signal<string | null>(null);
  private readonly _refreshToken = signal<string | null>(this.readRefreshFromSession());
  private readonly _user = signal<UsuarioMe | null>(null);
  private readonly _initialized = signal<boolean>(false);

  private refreshInFlight$: Observable<TokenResponse> | null = null;
  private channel: BroadcastChannel | null = null;

  readonly accessToken = this._accessToken.asReadonly();
  readonly refreshToken = this._refreshToken.asReadonly();
  readonly user = this._user.asReadonly();
  readonly initialized = this._initialized.asReadonly();

  readonly isAuthenticated = computed(() => !!this._user() && !!this._accessToken());
  readonly userRole = computed<Rol | null>(() => this._user()?.rol ?? null);

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      this.channel.onmessage = (event) => {
        if (event.data?.type === 'LOGOUT') {
          this.clearSession(false);
          this.router.navigate(['/login']);
        }
      };
    }
  }

  /**
   * Restaura sesión en memoria si existe un refresh_token válido en sessionStorage.
   */
  bootstrapSession(): Observable<UsuarioMe | null> {
    if (this._initialized() && this._user()) {
      return of(this._user());
    }
    const rt = this._refreshToken();
    if (!rt) {
      this._initialized.set(true);
      return of(null);
    }

    return this.refresh().pipe(
      switchMap(() => this.fetchMe()),
      catchError(() => {
        this.clearSession(false);
        return of(null);
      }),
      finalize(() => this._initialized.set(true))
    );
  }

  login(credentials: LoginRequest): Observable<UsuarioMe> {
    // Anti-BOPLA: payload estrictamente filtrado
    const payload: LoginRequest = {
      correo: credentials.correo.trim().toLowerCase(),
      password: credentials.password,
    };

    return this.http.post<TokenResponse>(`${this.baseUrl}/login`, payload).pipe(
      tap((tokens) => this.storeTokens(tokens)),
      switchMap(() => this.fetchMe()),
      tap(() => this._initialized.set(true))
    );
  }

  fetchMe(): Observable<UsuarioMe> {
    return this.http.get<UsuarioMe>(`${this.baseUrl}/me`).pipe(
      tap((me) => this._user.set(me))
    );
  }

  refresh(): Observable<TokenResponse> {
    const rt = this._refreshToken();
    if (!rt) {
      return throwError(() => new Error('No refresh token available'));
    }

    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = this.http
        .post<TokenResponse>(`${this.baseUrl}/refresh`, { refresh_token: rt })
        .pipe(
          tap((tokens) => this.storeTokens(tokens)),
          finalize(() => {
            this.refreshInFlight$ = null;
          }),
          shareReplay(1)
        );
    }

    return this.refreshInFlight$;
  }

  logout(redirectToLogin = true): Observable<void> {
    const rt = this._refreshToken();
    const hasAccess = !!this._accessToken();

    const request$ = hasAccess
      ? this.http
          .post<void>(`${this.baseUrl}/logout`, rt ? { refresh_token: rt } : {})
          .pipe(catchError(() => of(undefined)))
      : of(undefined);

    return request$.pipe(
      map(() => undefined),
      finalize(() => {
        this.clearSession(true);
        if (redirectToLogin) {
          this.router.navigate(['/login']);
        }
      })
    );
  }

  changePassword(data: ChangePasswordRequest): Observable<void> {
    const payload: ChangePasswordRequest = {
      password_actual: data.password_actual,
      password_nueva: data.password_nueva,
    };
    return this.http.post<void>(`${this.baseUrl}/change-password`, payload);
  }

  clearSession(broadcast = true): void {
    this._accessToken.set(null);
    this._refreshToken.set(null);
    this._user.set(null);
    this.purgeSessionStorage();

    if (broadcast && this.channel) {
      this.channel.postMessage({ type: 'LOGOUT' });
    }
  }

  getHomeRouteForRole(rol?: Rol | null): string {
    switch (rol ?? this._user()?.rol) {
      case 'ADMIN':
        return '/admin/dashboard';
      case 'GERENTE_PROPIETARIO':
        return '/gerente/dashboard';
      case 'DEPENDIENTE':
        return '/dependiente/inicio';
      default:
        return '/login';
    }
  }

  private storeTokens(tokens: TokenResponse): void {
    this._accessToken.set(tokens.access_token);
    this._refreshToken.set(tokens.refresh_token);
    try {
      sessionStorage.setItem(REFRESH_STORAGE_KEY, tokens.refresh_token);
    } catch {
      // sessionStorage no disponible (modo privado estricto)
    }
  }

  private readRefreshFromSession(): string | null {
    try {
      return sessionStorage.getItem(REFRESH_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  /**
   * ISO 27001 / PISI: purga refresh token y borradores efímeros de PII al cerrar sesión.
   */
  private purgeSessionStorage(): void {
    try {
      sessionStorage.removeItem(REFRESH_STORAGE_KEY);
      const keysToRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key?.startsWith('sidh_draft_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // noop
    }
  }
}

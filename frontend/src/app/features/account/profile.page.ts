import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthStore } from '../../core/auth/auth.store';
import { API_URL } from '../../core/http/api.config';
import { DataResponse, Permissions } from '../../core/models/api.models';
import { AppDatePipe } from '../../shared/pipes/app-date.pipe';
import { PhonePipe } from '../../shared/pipes/phone.pipe';
import { IconComponent } from '../../shared/ui/icon.component';
import { AvatarComponent, PageHeaderComponent } from '../../shared/ui/states.component';
import { actionMeta, sectionMeta } from '../../shared/utils/sections';

/** Lo que devuelve GET /auth/me (detalle de mi usuario + mis permisos efectivos). */
export interface MyAccount {
  id: string;
  code: string;
  email: string;
  name: string;
  phone: string | null;
  photo_url: string | null;
  profiles: { id: string; code: string; name: string }[];
  two_factor_enabled: boolean;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  permissions: Permissions;
}

/**
 * Mi perfil: panel con la información de la cuenta con la que entré
 * (se abre al picar mi usuario en el header). Muestra datos, perfiles,
 * permisos efectivos por sección y el estado de seguridad, con accesos
 * directos a cambiar contraseña y a la verificación en dos pasos.
 */
@Component({
  selector: 'app-profile-page',
  imports: [RouterLink, IconComponent, AvatarComponent, PageHeaderComponent, AppDatePipe, PhonePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header eyebrow="Mi cuenta" title="Mi perfil" subtitle="Tu información, tus perfiles y lo que puedes hacer en el sistema." />

    @if (me(); as u) {
      <div class="grid gap-6 xl:grid-cols-3">
        <!-- Tarjeta principal -->
        <section class="card relative overflow-hidden p-6 animate-fade-up xl:col-span-1">
          <div class="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand-400/15 blur-3xl"></div>
          <div class="relative flex flex-col items-center text-center">
            <app-avatar [src]="u.photo_url" [name]="u.name" [size]="112" class="ring-4 ring-brand-400/30 rounded-full" />
            <h2 class="mt-4 text-xl font-bold text-zinc-900 dark:text-white">{{ u.name }}</h2>
            <p class="text-sm text-zinc-500 dark:text-zinc-400">{{ u.email }}</p>
            <div class="mt-3 flex flex-wrap justify-center gap-2">
              <span class="code-chip">{{ u.code }}</span>
              @if (u.two_factor_enabled) {
                <span class="badge badge-green"><app-icon name="shield-check" [size]="12" /> 2FA activo</span>
              } @else {
                <span class="badge badge-brand"><app-icon name="shield-off" [size]="12" /> Sin 2FA</span>
              }
            </div>
          </div>

          <dl class="relative mt-6 space-y-3 text-sm">
            <div class="flex items-center justify-between gap-4 rounded-xl bg-zinc-50 px-4 py-3 dark:bg-white/[0.03]">
              <dt class="flex items-center gap-2 text-zinc-500"><app-icon name="phone" [size]="15" /> Teléfono</dt>
              <dd class="font-medium tabular-nums">{{ u.phone ? (u.phone | phone) : 'Sin registrar' }}</dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-xl bg-zinc-50 px-4 py-3 dark:bg-white/[0.03]">
              <dt class="flex items-center gap-2 text-zinc-500"><app-icon name="calendar" [size]="15" /> Miembro desde</dt>
              <dd class="font-medium tabular-nums">{{ u.created_at | appDate: 'date' }}</dd>
            </div>
            <div class="flex items-center justify-between gap-4 rounded-xl bg-zinc-50 px-4 py-3 dark:bg-white/[0.03]">
              <dt class="flex items-center gap-2 text-zinc-500"><app-icon name="clock" [size]="15" /> Último acceso</dt>
              <dd class="font-medium tabular-nums">{{ u.last_login_at ? (u.last_login_at | appDate) : '—' }}</dd>
            </div>
          </dl>
        </section>

        <div class="space-y-6 xl:col-span-2">
          <!-- Perfiles y permisos -->
          <section class="card p-6 animate-fade-up" style="animation-delay: 60ms">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="flex items-center gap-2 font-semibold"><app-icon name="shield-check" [size]="18" /> Mis perfiles</h3>
              <div class="flex flex-wrap gap-2">
                @for (p of u.profiles; track p.id) {
                  <span class="badge badge-gray"><app-icon name="tag" [size]="12" /> {{ p.name }}</span>
                } @empty {
                  <span class="text-sm text-zinc-400">Sin perfiles asignados</span>
                }
              </div>
            </div>

            <h4 class="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-zinc-500">Lo que puedo hacer</h4>
            @if (permissions().length) {
              <ul class="grid gap-3 sm:grid-cols-2">
                @for (s of permissions(); track s.key; let i = $index) {
                  <li class="tone-bar rounded-2xl border border-zinc-200 p-4 animate-fade-up dark:border-white/[0.07]"
                    [class]="meta(s.key).tone" [style.animation-delay.ms]="80 + i * 60">
                    <div class="flex items-center gap-3">
                      <span class="tone-tile h-10 w-10 shrink-0"><app-icon [name]="meta(s.key).icon" [size]="18" /></span>
                      <p class="font-semibold">{{ meta(s.key).label }}</p>
                    </div>
                    <div class="mt-3 flex flex-wrap gap-1.5">
                      @for (a of s.actions; track a) {
                        <span class="tone-chip" [class]="action(a).tone"><app-icon [name]="action(a).icon" [size]="12" /> {{ action(a).label }}</span>
                      }
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <p class="text-sm text-zinc-400">Tus perfiles no tienen secciones asignadas.</p>
            }
          </section>

          <!-- Seguridad -->
          <section class="card p-6 animate-fade-up" style="animation-delay: 120ms">
            <h3 class="flex items-center gap-2 font-semibold"><app-icon name="lock" [size]="18" /> Seguridad de la cuenta</h3>
            <div class="mt-4 grid gap-3 sm:grid-cols-2">
              <a routerLink="/cuenta/seguridad" class="group flex items-center gap-4 rounded-2xl border border-zinc-200 p-4 transition hover:border-brand-400 hover:bg-brand-50/50 dark:border-white/[0.07] dark:hover:bg-white/[0.03]">
                <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
                  [class]="u.two_factor_enabled ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300' : 'bg-brand-100 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300'">
                  <app-icon [name]="u.two_factor_enabled ? 'shield-check' : 'smartphone'" [size]="20" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="font-semibold">Verificación en dos pasos</p>
                  <p class="text-xs text-zinc-500">{{ u.two_factor_enabled ? 'Activa: se pide un código al entrar.' : 'Recomendado: actívala con tu celular.' }}</p>
                </div>
                <app-icon name="arrow-right" [size]="16" class="text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </a>
              <a routerLink="/cuenta/cambiar-contrasena" class="group flex items-center gap-4 rounded-2xl border border-zinc-200 p-4 transition hover:border-brand-400 hover:bg-brand-50/50 dark:border-white/[0.07] dark:hover:bg-white/[0.03]">
                <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
                  <app-icon name="key-round" [size]="20" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="font-semibold">Cambiar contraseña</p>
                  <p class="text-xs text-zinc-500">Al cambiarla se cierran tus demás sesiones.</p>
                </div>
                <app-icon name="arrow-right" [size]="16" class="text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </a>
            </div>
          </section>
        </div>
      </div>
    } @else {
      <div class="grid gap-6 xl:grid-cols-3">
        <div class="h-96 skeleton rounded-2xl"></div>
        <div class="h-96 skeleton rounded-2xl xl:col-span-2"></div>
      </div>
    }
  `,
})
export class ProfilePage {
  private readonly http = inject(HttpClient);
  private readonly store = inject(AuthStore);

  protected readonly me = toSignal(
    this.http.get<DataResponse<MyAccount>>(`${API_URL}/auth/me`).pipe(
      map((r) => {
        // Mantiene el header al día si mi nombre o foto cambiaron
        this.store.patchUser({ name: r.data.name, email: r.data.email, photo_url: r.data.photo_url });
        return r.data;
      }),
    ),
  );

  /** Permisos efectivos (unión de mis perfiles) como lista de secciones. */
  protected readonly permissions = computed(() =>
    Object.entries(this.me()?.permissions ?? {})
      .map(([key, actions]) => ({ key, actions: actions ?? [] }))
      .filter((s) => s.actions.length > 0),
  );
  protected readonly meta = sectionMeta;
  protected readonly action = actionMeta;
}

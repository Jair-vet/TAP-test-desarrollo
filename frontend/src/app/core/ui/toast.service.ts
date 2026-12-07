import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'warning' | 'info';

/** Datos extra opcionales para que la notificación diga QUÉ pasó y con QUÉ registro. */
export interface ToastOptions {
  /** Código del registro (PRD-000045, USR-000003…), se muestra como etiqueta. */
  code?: string;
  /** Miniatura (foto del producto o del usuario). */
  image?: string | null;
  /** Forma de la miniatura: redonda para personas, cuadrada para productos. */
  imageShape?: 'circle' | 'square';
  /** Botón de acción (p. ej. "Ver" abre el registro). */
  action?: { label: string; run: () => void };
  /** Milisegundos visible (por defecto 5 s; errores 7 s). */
  duration?: number;
}

export interface Toast extends Omit<ToastOptions, 'duration'> {
  id: number;
  kind: ToastKind;
  title: string;
  message?: string;
  duration: number;
  paused: boolean;
}

interface Timer {
  handle: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
}

/**
 * Notificaciones efímeras (se pintan en ToastStackComponent).
 *
 *   toast.success('Producto creado', 'Casco clase E', { code: 'PRD-000045', image: url, action: { label: 'Ver', run } })
 *
 * Se cierran solas; al pasar el mouse se pausan (para alcanzar a leer o usar
 * la acción). Máximo 4 visibles: las más viejas salen primero.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 0;
  private readonly timers = new Map<number, Timer>();
  readonly toasts = signal<Toast[]>([]);

  success(title: string, message?: string, options: ToastOptions = {}): void {
    this.push('success', title, message, options);
  }

  error(title: string, message?: string, options: ToastOptions = {}): void {
    this.push('error', title, message, { duration: 7000, ...options });
  }

  warning(title: string, message?: string, options: ToastOptions = {}): void {
    this.push('warning', title, message, options);
  }

  info(title: string, message?: string, options: ToastOptions = {}): void {
    this.push('info', title, message, options);
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer?.handle) clearTimeout(timer.handle);
    this.timers.delete(id);
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  /** Detiene la cuenta regresiva (mouse encima o foco con teclado). */
  pause(id: number): void {
    const timer = this.timers.get(id);
    if (!timer?.handle) return;
    clearTimeout(timer.handle);
    timer.handle = null;
    timer.remaining -= Date.now() - timer.startedAt;
    this.setPaused(id, true);
  }

  resume(id: number): void {
    const timer = this.timers.get(id);
    if (!timer || timer.handle) return;
    this.start(id, timer, Math.max(timer.remaining, 1200));
    this.setPaused(id, false);
  }

  private push(kind: ToastKind, title: string, message: string | undefined, options: ToastOptions): void {
    const id = ++this.seq;
    const { duration = 5000, ...rest } = options;
    const overflow = this.toasts().slice(0, -3);
    overflow.forEach((t) => this.dismiss(t.id));
    this.toasts.update((list) => [...list, { id, kind, title, message, duration, paused: false, ...rest }]);
    this.start(id, { handle: null, remaining: duration, startedAt: 0 }, duration);
  }

  private start(id: number, timer: Timer, ms: number): void {
    timer.remaining = ms;
    timer.startedAt = Date.now();
    timer.handle = setTimeout(() => this.dismiss(id), ms);
    this.timers.set(id, timer);
  }

  private setPaused(id: number, paused: boolean): void {
    this.toasts.update((list) => list.map((t) => (t.id === id ? { ...t, paused } : t)));
  }
}

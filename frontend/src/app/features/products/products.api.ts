import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_URL } from '../../core/http/api.config';
import { SILENT_LOADING, SKIP_ERROR_TOAST } from '../../core/http/http-context';
import { DataResponse, ListParams, Paginated } from '../../core/models/api.models';
import { toHttpParams } from '../../shared/utils/http-params';

export interface Product {
  id: string;
  code: string;
  name: string;
  brand: string;
  price: number;
  /** URL firmada de la foto (o null si no tiene). */
  photo_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductInput {
  name: string;
  brand: string;
  price: number | string;
  /** Foto nueva (opcional). */
  photo?: File | null;
  /** Quitar la foto actual al editar. */
  remove_photo?: boolean;
}

/**
 * Acceso a datos de productos (único lugar donde se conocen sus endpoints).
 * Si te piden cambiar una URL del API de productos: aquí.
 */
@Injectable({ providedIn: 'root' })
export class ProductsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_URL}/products`;

  list(params: ListParams): Observable<Paginated<Product>> {
    return this.http.get<Paginated<Product>>(this.base, {
      params: toHttpParams(params),
      context: new HttpContext().set(SILENT_LOADING, true),
    });
  }

  get(id: string): Observable<Product> {
    return this.http.get<DataResponse<Product>>(`${this.base}/${id}`).pipe(map((r) => r.data));
  }

  /** Alta: JSON, o multipart si lleva foto. */
  create(input: ProductInput): Observable<Product> {
    const body = input.photo ? this.toFormData(input) : this.toJson(input);
    return this.http
      .post<DataResponse<Product>>(this.base, body, { context: new HttpContext().set(SKIP_ERROR_TOAST, true) })
      .pipe(map((r) => r.data));
  }

  /** Edición: PUT JSON; con foto nueva, POST multipart + _method=PUT (PHP no procesa multipart en PUT). */
  update(id: string, input: ProductInput): Observable<Product> {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    if (input.photo) {
      const body = this.toFormData(input);
      body.append('_method', 'PUT');
      return this.http.post<DataResponse<Product>>(`${this.base}/${id}`, body, { context }).pipe(map((r) => r.data));
    }
    return this.http.put<DataResponse<Product>>(`${this.base}/${id}`, this.toJson(input), { context }).pipe(map((r) => r.data));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  private toJson(input: ProductInput): Record<string, unknown> {
    return { name: input.name, brand: input.brand, price: input.price, remove_photo: input.remove_photo ?? false };
  }

  private toFormData(input: ProductInput): FormData {
    const data = new FormData();
    data.append('name', input.name);
    data.append('brand', input.brand);
    data.append('price', String(input.price));
    if (input.photo) data.append('photo', input.photo);
    return data;
  }
}


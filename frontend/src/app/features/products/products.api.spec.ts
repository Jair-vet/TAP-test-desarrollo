import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProductsApi } from './products.api';

/** La API de productos manda JSON sin foto y multipart cuando hay foto. */
describe('ProductsApi', () => {
  let api: ProductsApi;
  let backend: HttpTestingController;
  const photo = new File([new Uint8Array(10)], 'casco.png', { type: 'image/png' });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ProductsApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('alta sin foto: JSON', () => {
    api.create({ name: 'Casco', brand: '3M', price: '120' }).subscribe();
    const req = backend.expectOne('/api/v1/products');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Casco', brand: '3M', price: '120', remove_photo: false });
    req.flush({ data: {} });
  });

  it('alta con foto: multipart', () => {
    api.create({ name: 'Casco', brand: '3M', price: '120', photo }).subscribe();
    const req = backend.expectOne('/api/v1/products');
    const body = req.request.body as FormData;
    expect(body instanceof FormData).toBeTrue();
    expect(body.get('photo')).toBe(photo);
    expect(body.get('price')).toBe('120');
    req.flush({ data: {} });
  });

  it('editar con foto nueva: POST multipart con _method=PUT', () => {
    api.update('p1', { name: 'Casco', brand: '3M', price: 120, photo }).subscribe();
    const req = backend.expectOne('/api/v1/products/p1');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('_method')).toBe('PUT');
    req.flush({ data: {} });
  });

  it('quitar la foto al editar: PUT JSON con remove_photo', () => {
    api.update('p1', { name: 'Casco', brand: '3M', price: 120, remove_photo: true }).subscribe();
    const req = backend.expectOne('/api/v1/products/p1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(jasmine.objectContaining({ remove_photo: true }));
    req.flush({ data: {} });
  });
});

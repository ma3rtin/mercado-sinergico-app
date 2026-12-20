import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PaqueteBaseService } from './paquete-base.service';
import { environment } from '@environments/environment';

describe('PaqueteBaseService', () => {
  let service: PaqueteBaseService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        PaqueteBaseService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(PaqueteBaseService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should call getPaquetes with includeArchived=true when requested', () => {
    service.getPaquetes(true).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/paquetes-base?includeArchived=true`);
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should call getPaquetes with default includeArchived=false', () => {
    service.getPaquetes().subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/paquetes-base`);
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should call archivarPaquete with correct endpoint and payload', () => {
    service.archivarPaquete(12, true).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/paquetes-base/12/archivar`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ archivado: true });
    req.flush({});
  });

  it('should call agregarProductos with correct endpoint and payload in body', () => {
    service.agregarProductos(5, [1, 2, 3]).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/paquetes-base/5/productos`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ productosId: [1, 2, 3] });
    req.flush({});
  });

  it('should call getPaqueteById with correct endpoint', () => {
    service.getPaqueteById(9).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/paquetes-base/9`);
    expect(req.request.method).toBe('GET');
    req.flush({ id_paquete_base: 9 });
  });

  it('should call getPaquetesPaginados with query params and parse X-Total-Count', () => {
    let resultado: { paquetes: any[]; total: number } | undefined;
    service
      .getPaquetesPaginados(2, 12, { search: '  café ', tipo: 'SINERGICO', orden: 'a-z' }, true)
      .subscribe((r) => (resultado = r));

    const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/paquetes-base`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('12');
    expect(req.request.params.get('search')).toBe('café');
    expect(req.request.params.get('tipo')).toBe('SINERGICO');
    expect(req.request.params.get('orden')).toBe('a-z');
    expect(req.request.params.get('includeArchived')).toBe('true');

    req.flush([{ id_paquete_base: 1 }], { headers: { 'X-Total-Count': '25' } });
    expect(resultado?.total).toBe(25);
    expect(resultado?.paquetes.length).toBe(1);
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PaquetesPublicosComponent } from './paquetes';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { CategoriaService } from '@app/services/producto/categoria.service';
import { MarcaService } from '@app/services/producto/marca.service';
import { ZonaService } from '@app/services/zona/zona.service';
import { UsuarioService } from '@app/services/usuario/usuario.service';
import { NgIconsModule } from '@ng-icons/core';
import { signal } from '@angular/core';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import { vi } from 'vitest';

describe('PaquetesPublicosComponent', () => {
  let component: PaquetesPublicosComponent;
  let fixture: ComponentFixture<PaquetesPublicosComponent>;
  let mockPaqueteService: any;
  let mockCategoriaService: { getCategorias: ReturnType<typeof vi.fn> };
  let mockMarcaService: { getMarcas: ReturnType<typeof vi.fn> };
  let mockZonaService: { getZonas: ReturnType<typeof vi.fn> };
  let mockUsuarioService: { perfilUsuario: ReturnType<typeof signal<any>> };
  let mockRouter: any;
  let queryParamsSubject: BehaviorSubject<any>;
  let mockRouteSnapshotParams: any;

  const paqueteMock = (id: number) => ({
    id_paquete_publicado: id,
    nombre: `Paquete ${id}`,
    cant_productos: 10,
    cant_productos_reservados: 3,
    fecha_fin: new Date(Date.now() + 86400000).toISOString(),
    paqueteBase: { id_paquete_base: id, nombre: `Base ${id}`, imagen_url: '' },
  });

  beforeEach(async () => {
    mockUsuarioService = { perfilUsuario: signal<any>(null) };
    mockRouter = { navigate: vi.fn() };
    queryParamsSubject = new BehaviorSubject<any>({});
    mockRouteSnapshotParams = {};

    mockPaqueteService = {
      getPaquetesPaginados: vi.fn().mockReturnValue(
        of({
          paquetes: [paqueteMock(1), paqueteMock(2)],
          total: 25,
        })
      ),
    };

    mockCategoriaService = {
      getCategorias: vi.fn(() => of([{ id_categoria: 1, nombre: 'Lácteos' }])),
    };
    mockMarcaService = {
      getMarcas: vi.fn(() => of([{ id_marca: 1, nombre: 'Arcor' }])),
    };
    mockZonaService = {
      getZonas: vi.fn(() =>
        of([
          { id_zona: 1, nombre: 'Zona Norte' },
          { id_zona: 2, nombre: 'Zona Sur' },
        ])
      ),
    };

    await TestBed.configureTestingModule({
      imports: [PaquetesPublicosComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: PaquetePublicadoService, useValue: mockPaqueteService },
        { provide: CategoriaService, useValue: mockCategoriaService },
        { provide: MarcaService, useValue: mockMarcaService },
        { provide: ZonaService, useValue: mockZonaService },
        { provide: UsuarioService, useValue: mockUsuarioService },
        { provide: Router, useValue: mockRouter },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: queryParamsSubject.asObservable(),
            snapshot: { queryParams: mockRouteSnapshotParams },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PaquetesPublicosComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('muestra el contador real y renderiza app-pagination cuando totalPaquetesCount > 12', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    expect(component.totalPaquetesCount()).toBe(25);
    expect(fixture.nativeElement.textContent).toContain('Mostrando 2 paquetes de 25');
    expect(fixture.nativeElement.querySelector('app-pagination nav')).toBeTruthy();
  });

  it('no duplica los fetches de catálogos al montar (pasa catálogos cargados a app-filtros)', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    expect(mockCategoriaService.getCategorias).toHaveBeenCalledTimes(1);
    expect(mockMarcaService.getMarcas).toHaveBeenCalledTimes(1);
    expect(mockZonaService.getZonas).toHaveBeenCalledTimes(1);
  });

  it('cancela respuestas viejas con switchMap', () => {
    const primera = new Subject<{ paquetes: any[]; total: number }>();
    const segunda = new Subject<{ paquetes: any[]; total: number }>();
    let llamadas = 0;
    mockPaqueteService.getPaquetesPaginados = vi.fn(() =>
      (++llamadas === 1 ? primera : segunda).asObservable()
    );

    component['isBrowser'] = true;
    fixture.detectChanges();
    queryParamsSubject.next({ page: '2' });

    segunda.next({ paquetes: [paqueteMock(2)], total: 2 });
    primera.next({ paquetes: [paqueteMock(1)], total: 2 });

    expect(component.paquetesOriginales().map((p) => p.id_paquete_publicado)).toEqual([2]);
  });

  it('limpia textoZonasFiltradas cuando se quita el parámetro zonas de la URL', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    queryParamsSubject.next({ zonas: 'zona-norte' });
    expect(component.textoZonasFiltradas()).toBe('Zona Norte');

    queryParamsSubject.next({});
    expect(component.textoZonasFiltradas()).toBe('');
  });

  it('corrige una página fuera de rango navegando a la última página válida', () => {
    mockPaqueteService.getPaquetesPaginados = vi.fn().mockReturnValue(
      of({ paquetes: [], total: 24 })
    );
    component['isBrowser'] = true;
    fixture.detectChanges();
    mockRouter.navigate.mockClear();

    queryParamsSubject.next({ page: '5', limit: '12' });

    expect(mockRouter.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ page: '2' }),
      })
    );
  });

  it('cambiar items por página navega una sola vez al recibir itemsPerPageChange + pageChange(1)', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();
    mockRouter.navigate.mockClear();

    component.onItemsPerPageChange(24);
    component.onPageChange(1);

    expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
    expect(mockRouter.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ limit: '24', page: '1' }),
      })
    );
  });

  it('si falla un catálogo requerido por la URL avisa y permite reintentar', () => {
    mockRouteSnapshotParams.categorias = 'lacteos';
    let intento = 0;
    mockCategoriaService.getCategorias = vi.fn(() => {
      intento++;
      return intento === 1
        ? throwError(() => new Error('caído'))
        : of([{ id_categoria: 1, nombre: 'Lácteos' }]);
    });

    component['isBrowser'] = true;
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('filtros de tu enlace');
    component.recargarPaquetes();
    expect(component.errorMessage()).toBe('');
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProductosComponent } from './productos';
import { ProductosService } from '@app/services/producto/producto.service';
import { CategoriaService } from '@app/services/producto/categoria.service';
import { MarcaService } from '@app/services/producto/marca.service';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { NgIconsModule } from '@ng-icons/core';
import { of, throwError, BehaviorSubject, Subject } from 'rxjs';
import { Router, ActivatedRoute } from '@angular/router';
import { vi } from 'vitest';

describe('ProductosComponent', () => {
  let component: ProductosComponent;
  let fixture: ComponentFixture<ProductosComponent>;
  let mockProductosService: any;
  let mockCategoriaService: { getCategorias: ReturnType<typeof vi.fn> };
  let mockRouter: any;
  let queryParamsSubject: BehaviorSubject<any>;
  let mockRouteSnapshotParams: any;

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn(),
    };

    queryParamsSubject = new BehaviorSubject<any>({});
    mockRouteSnapshotParams = {};

    mockProductosService = {
      getProductos: vi.fn().mockReturnValue(of([])),
      getProductosPaginados: vi.fn().mockReturnValue(of({ productos: [], total: 0 })),
    };

    mockCategoriaService = {
      getCategorias: vi.fn(() => of([{ id_categoria: 1, nombre: 'Lácteos' }])),
    };

    await TestBed.configureTestingModule({
      imports: [
        ProductosComponent,
        NgIconsModule.withIcons({}),
      ],
      providers: [
        { provide: ProductosService, useValue: mockProductosService },
        { provide: CategoriaService, useValue: mockCategoriaService },
        { provide: MarcaService, useValue: { getMarcas: () => of([{ id_marca: 1, nombre: 'Arcor' }]) } },
        {
          provide: PaquetePublicadoService,
          useValue: {
            getPaquetes: () => of([]),
            getPaqueteById: () => of({}),
          },
        },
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

    fixture = TestBed.createComponent(ProductosComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('debería inicializar el componente y cargar los catálogos en paralelo', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    expect(component.todasLasCategorias().length).toBe(1);
    expect(component.todasLasCategorias()[0].nombre).toBe('Lácteos');
    expect(component.todasLasMarcas()[0].nombre).toBe('Arcor');
  });

  it('debería procesar los queryParams y mapear slugs de filtros a sus IDs correspondientes', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    queryParamsSubject.next({
      page: '2',
      limit: '15',
      categorias: 'lacteos',
      marcas: 'arcor',
      zonas: 'zona-norte', // parámetro legado ignorado
      orden: 'precio-asc',
    });

    expect(component.paginaActual()).toBe(2);
    expect(component.itemsPorPagina()).toBe(15);
    expect(component.filtrosActuales()).toEqual({
      categorias: [1],
      marcas: [1],
      tiposPaquete: [],
      ordenamiento: 'precio-asc',
      rangoPrecio: { min: null, max: null },
      estados: [],
    });
  });

  it('debería navegar con nuevos queryParams al cambiar la página', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    component.onPageChange(3);

    expect(mockRouter.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({
        page: '3',
      }),
    }));
  });

  it('una respuesta vieja no pisa a la más nueva (switchMap cancela el request anterior)', () => {
    const primera = new Subject<{ productos: any[]; total: number }>();
    const segunda = new Subject<{ productos: any[]; total: number }>();
    let llamadas = 0;
    mockProductosService.getProductosPaginados = vi.fn(() =>
      (++llamadas === 1 ? primera : segunda).asObservable(),
    );

    component['isBrowser'] = true;
    fixture.detectChanges();
    queryParamsSubject.next({ page: '2' });

    segunda.next({ productos: [{ id_producto: 2 }], total: 1 });
    primera.next({ productos: [{ id_producto: 1 }], total: 1 });

    expect(component.productosOriginales()).toEqual([{ id_producto: 2 }]);
  });

  it('después de un error al cargar productos, un cambio de URL vuelve a intentar la carga', () => {
    let llamadas = 0;
    mockProductosService.getProductosPaginados = vi.fn(() => {
      llamadas++;
      return llamadas === 1
        ? throwError(() => new Error('falló'))
        : of({ productos: [{ id_producto: 9 }], total: 1 });
    });

    component['isBrowser'] = true;
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Error al cargar productos.');

    queryParamsSubject.next({ page: '2' });

    expect(component.errorMessage()).toBe('');
    expect(component.productosOriginales()).toEqual([{ id_producto: 9 }]);
  });

  it('una URL sin "orden" vuelve a "recientes"', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    queryParamsSubject.next({ orden: 'precio-asc' });
    expect(component.ordenSeleccionado()).toBe('precio-asc');

    queryParamsSubject.next({});
    expect(component.ordenSeleccionado()).toBe('recientes');
  });

  it('precioMin inválido no se manda al backend', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();

    queryParamsSubject.next({ precioMin: 'abc' });

    expect(component.filtrosActuales()?.rangoPrecio.min).toBeNull();
  });

  it('el eco del panel con los filtros de la URL no vuelve a la página 1', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();
    queryParamsSubject.next({ page: '2', categorias: 'lacteos' });
    mockRouter.navigate.mockClear();

    // app-filtros reemite, tras el debounce, el estado que recibió por valoresActuales.
    component.aplicarFiltros(structuredClone(component.filtrosActuales()!));

    expect(mockRouter.navigate).not.toHaveBeenCalled();
  });

  it('un cambio real de filtros desde el panel vuelve a la página 1', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();
    queryParamsSubject.next({ page: '2', categorias: 'lacteos' });
    mockRouter.navigate.mockClear();

    component.aplicarFiltros({ ...component.filtrosActuales()!, categorias: [] });

    expect(mockRouter.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({ page: '1', categorias: null }),
    }));
  });

  it('cambiar "items por página" navega una sola vez', () => {
    component['isBrowser'] = true;
    fixture.detectChanges();
    mockRouter.navigate.mockClear();

    // Replica lo que hace app-pagination: emite itemsPerPageChange y
    // enseguida pageChange(1), en ese orden.
    component.onItemsPerPageChange(24);
    component.onPageChange(1);

    expect(mockRouter.navigate).toHaveBeenCalledTimes(1);
    expect(mockRouter.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({ limit: '24', page: '1' }),
    }));
  });

  it('si falla un catálogo que la URL necesita, avisa y "reintentar" recupera el filtro', () => {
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
    expect(component.isLoading()).toBe(false);

    component.recargarProductos();

    expect(component.errorMessage()).toBe('');
    expect(component.todasLasCategorias()).toEqual([{ id_categoria: 1, nombre: 'Lácteos' }]);
  });
});

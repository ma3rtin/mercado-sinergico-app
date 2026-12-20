import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BuscadorComponent } from './buscador';
import { ProductosService } from '@app/services/producto/producto.service';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { Router } from '@angular/router';
import { NgIconsModule } from '@ng-icons/core';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Producto } from '@app/models/ProductosInterfaces/Producto';
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';
import { TipoPaquete } from '@app/models/Enums';
import { getProductSlugUrl, getPaqueteSlugUrl } from '@app/shared/utils/obfuscator';

describe('BuscadorComponent (server-side search)', () => {
  let component: BuscadorComponent;
  let fixture: ComponentFixture<BuscadorComponent>;
  let mockProductosService: any;
  let mockPaquetesService: any;
  let mockRouter: any;

  const crearProducto = (id: number, nombre = `Producto ${id}`): Producto => ({
    id_producto: id,
    nombre,
    precio: 1500,
    marca: { nombre: 'MarcaA' },
    categoria: { nombre: 'Ropa' },
    descripcion: `Descripción ${id}`,
    tipo: TipoPaquete.SINERGICO,
    imagenes: [],
    marca_id: 1,
    categoria_id: 1,
  });

  const crearPaquete = (id: number, nombre = `Paquete ${id}`): PaquetePublicado => ({
    id_paquete_publicado: id,
    paqueteBaseId: id + 10,
    cant_productos: 2,
    fecha_inicio: new Date(),
    fecha_fin: new Date(),
    estadoId: 1,
    zonaId: 1,
    paqueteBase: {
      id_paquete_base: id + 10,
      nombre,
      descripcion: 'Combo',
      imagen_url: '',
      categoria_id: 1,
      productos: [],
    },
  });

  const mockProductos: Producto[] = [crearProducto(1, 'Camiseta de Algodón')];
  const mockPaquetes: PaquetePublicado[] = [crearPaquete(1, 'Paquete de Ropa')];

  beforeEach(async () => {
    mockProductosService = {
      getProductos: vi.fn(),
      getProductosPaginados: vi
        .fn()
        .mockReturnValue(of({ productos: mockProductos, total: mockProductos.length })),
    };

    mockPaquetesService = {
      getPaquetes: vi.fn(),
      getPaquetesPaginados: vi
        .fn()
        .mockReturnValue(of({ paquetes: mockPaquetes, total: mockPaquetes.length })),
    };

    mockRouter = {
      navigate: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [BuscadorComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: ProductosService, useValue: mockProductosService },
        { provide: PaquetePublicadoService, useValue: mockPaquetesService },
        { provide: Router, useValue: mockRouter },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BuscadorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debe crearse correctamente', () => {
    expect(component).toBeTruthy();
  });

  it('busca en el backend paginado (sin descargar todo el catálogo) tras debounce de 300ms', async () => {
    vi.useFakeTimers();

    component.onSearchChange('Camiseta');
    expect(mockProductosService.getProductosPaginados).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();

    expect(mockProductosService.getProductos).not.toHaveBeenCalled();
    expect(mockPaquetesService.getPaquetes).not.toHaveBeenCalled();
    expect(mockProductosService.getProductosPaginados).toHaveBeenCalledWith(
      1,
      6,
      { name: 'Camiseta' },
      false
    );
    expect(mockPaquetesService.getPaquetesPaginados).toHaveBeenCalledWith(
      1,
      6,
      { search: 'Camiseta' },
      false
    );

    const res = component.resultados();
    expect(res.productos.length).toBe(1);
    expect(res.paquetes.length).toBe(1);
    expect(res.totalProductos).toBe(1);
    expect(res.totalPaquetes).toBe(1);
  });

  it('si no hay coincidencias, hayResultados debe ser false', async () => {
    vi.useFakeTimers();
    mockProductosService.getProductosPaginados.mockReturnValue(of({ productos: [], total: 0 }));
    mockPaquetesService.getPaquetesPaginados.mockReturnValue(of({ paquetes: [], total: 0 }));

    component.onSearchChange('Inexistente');
    await vi.advanceTimersByTimeAsync(300);
    fixture.detectChanges();

    expect(component.hayResultados()).toBe(false);
    expect(component.totalResultados()).toBe(0);
  });

  describe('Navegación', () => {
    it('verProducto() navega, cierra búsqueda, limpia y emite resultadoSeleccionado', () => {
      const producto = mockProductos[0];
      component.searchOpen.set(true);
      component.searchTerm.set('Camiseta');
      const emitSpy = vi.spyOn(component.resultadoSeleccionado, 'emit');

      component.verProducto(producto);

      expect(mockRouter.navigate).toHaveBeenCalledWith(['/producto', getProductSlugUrl(producto)]);
      expect(component.searchOpen()).toBe(false);
      expect(component.searchTerm()).toBe('');
      expect(emitSpy).toHaveBeenCalledTimes(1);
    });

    it('verPaquete() navega, cierra búsqueda, limpia y emite resultadoSeleccionado', () => {
      const paquete = mockPaquetes[0];
      component.searchOpen.set(true);
      component.searchTerm.set('Ropa');
      const emitSpy = vi.spyOn(component.resultadoSeleccionado, 'emit');

      component.verPaquete(paquete);

      expect(mockRouter.navigate).toHaveBeenCalledWith([
        '/paquete',
        getPaqueteSlugUrl(paquete),
        'productos',
      ]);
      expect(component.searchOpen()).toBe(false);
      expect(component.searchTerm()).toBe('');
      expect(emitSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Filtro por tipo y totales consistentes', () => {
    it('totalResultados y hayResultados respetan el filtro de tipo activo', async () => {
      vi.useFakeTimers();
      mockProductosService.getProductosPaginados.mockReturnValue(
        of({ productos: [], total: 0 })
      );
      mockPaquetesService.getPaquetesPaginados.mockReturnValue(
        of({ paquetes: mockPaquetes, total: 5 })
      );

      component.onSearchChange('Paquete');
      await vi.advanceTimersByTimeAsync(300);

      expect(component.hayResultados()).toBe(true);
      expect(component.totalResultados()).toBe(5);

      component.cambiarTipoBusqueda('productos');
      expect(component.hayResultados()).toBe(false);
      expect(component.totalResultados()).toBe(0);

      component.cambiarTipoBusqueda('paquetes');
      expect(component.hayResultados()).toBe(true);
      expect(component.totalResultados()).toBe(5);
    });
  });

  describe('Manejo de errores', () => {
    it('si falla getProductosPaginados, mantiene paquetes y apaga cargando', async () => {
      vi.useFakeTimers();
      mockProductosService.getProductosPaginados.mockReturnValue(
        throwError(() => new Error('fail'))
      );

      component.onSearchChange('algo');
      await vi.advanceTimersByTimeAsync(300);

      expect(component.resultados().productos).toEqual([]);
      expect(component.resultados().paquetes.length).toBe(1);
      expect(component.resultados().cargando).toBe(false);
    });

    it('si ambos servicios fallan, cargando queda en false', async () => {
      vi.useFakeTimers();
      mockProductosService.getProductosPaginados.mockReturnValue(
        throwError(() => new Error('fail'))
      );
      mockPaquetesService.getPaquetesPaginados.mockReturnValue(
        throwError(() => new Error('fail'))
      );

      component.onSearchChange('algo');
      await vi.advanceTimersByTimeAsync(300);

      expect(component.resultados().cargando).toBe(false);
      expect(component.resultados().productos).toEqual([]);
      expect(component.resultados().paquetes).toEqual([]);
    });
  });

  describe('Carga incremental server-side (scroll)', () => {
    it('pide página 2 al backend cuando hay más resultados y el usuario scrollea al final', async () => {
      vi.useFakeTimers();

      const pagina1 = Array.from({ length: 6 }, (_, i) => crearProducto(i + 1, `Delta ${i + 1}`));
      const pagina2 = Array.from({ length: 4 }, (_, i) => crearProducto(i + 7, `Delta ${i + 7}`));

      mockProductosService.getProductosPaginados
        .mockReturnValueOnce(of({ productos: pagina1, total: 10 }))
        .mockReturnValueOnce(of({ productos: pagina2, total: 10 }));
      mockPaquetesService.getPaquetesPaginados.mockReturnValue(
        of({ paquetes: [], total: 0 })
      );

      component.onSearchChange('Delta');
      await vi.advanceTimersByTimeAsync(300);

      expect(component.productosSlices().length).toBe(6);
      expect(component.totalResultados()).toBe(10);

      const mockEvent = {
        target: { scrollHeight: 1000, scrollTop: 860, clientHeight: 100 },
      } as unknown as Event;
      component.onScroll(mockEvent);

      expect(mockProductosService.getProductosPaginados).toHaveBeenNthCalledWith(
        2,
        2,
        6,
        { name: 'Delta' },
        false
      );
      expect(mockPaquetesService.getPaquetesPaginados).toHaveBeenCalledTimes(1);
      expect(component.productosSlices().length).toBe(10);
      expect(component.totalMostrados()).toBe(10);
    });
  });

  describe('distinctUntilChanged y limpiar búsqueda', () => {
    it('no repite la búsqueda para el mismo término consecutivo, pero sí vuelve a buscar luego de limpiar', async () => {
      vi.useFakeTimers();

      component.onSearchChange('Camiseta');
      await vi.advanceTimersByTimeAsync(300);
      expect(mockProductosService.getProductosPaginados).toHaveBeenCalledTimes(1);

      component.onSearchChange('Camiseta');
      await vi.advanceTimersByTimeAsync(300);
      expect(mockProductosService.getProductosPaginados).toHaveBeenCalledTimes(1);

      component.limpiarBusqueda();
      await vi.advanceTimersByTimeAsync(300);

      component.onSearchChange('Camiseta');
      await vi.advanceTimersByTimeAsync(300);
      expect(mockProductosService.getProductosPaginados).toHaveBeenCalledTimes(2);
    });

    it('término vacío limpia resultados sin llamar a los servicios', async () => {
      vi.useFakeTimers();

      component.onSearchChange('Camiseta');
      await vi.advanceTimersByTimeAsync(300);
      mockProductosService.getProductosPaginados.mockClear();
      mockPaquetesService.getPaquetesPaginados.mockClear();

      component.onSearchChange('   ');
      await vi.advanceTimersByTimeAsync(300);

      expect(mockProductosService.getProductosPaginados).not.toHaveBeenCalled();
      expect(mockPaquetesService.getPaquetesPaginados).not.toHaveBeenCalled();
      expect(component.resultados().productos).toEqual([]);
      expect(component.resultados().paquetes).toEqual([]);
    });
  });
});

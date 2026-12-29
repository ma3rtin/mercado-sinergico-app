import { TestBed } from '@angular/core/testing';
import { Router, ActivatedRoute } from '@angular/router';
import { NgIconsModule } from '@ng-icons/core';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { of, throwError } from 'rxjs';
import { EditarPaqueteBaseComponent } from './editar-paquete-base';
import { MarcaService } from '@app/services/producto/marca.service';
import { CategoriaService } from '@app/services/producto/categoria.service';
import { ProductosService } from '@app/services/producto/producto.service';
import { PaqueteBaseService } from '@app/services/paquete/paquete-base.service';
import { ToastService } from '@app/services/toast/toast.service';
import { TipoPaquete } from '@app/models/Enums';
import { PaqueteBase } from '@app/models/PaquetesInterfaces/PaqueteBase';
import { Producto } from '@app/models/ProductosInterfaces/Producto';
import Swal from 'sweetalert2';

vi.mock('sweetalert2', () => ({ default: { fire: vi.fn() } }));

const paquete: PaqueteBase = {
  id_paquete_base: 7,
  nombre: 'Paquete de prueba',
  descripcion: 'Descripción',
  imagen_url: 'https://example.test/img.webp',
  categoria_id: 1,
  marcaId: 2,
  tipo: TipoPaquete.SINERGICO,
};

describe('EditarPaqueteBaseComponent — carga inicial', () => {
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;

  const montar = (baseService: Partial<PaqueteBaseService>, idRuta = '7') => {
    TestBed.configureTestingModule({
      imports: [EditarPaqueteBaseComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { snapshot: { params: { id: idRuta } } } },
        { provide: MarcaService, useValue: { getMarcas: () => of([]) } },
        { provide: CategoriaService, useValue: { getCategorias: () => of([]) } },
        { provide: ProductosService, useValue: { getProductos: () => of([]) } },
        { provide: PaqueteBaseService, useValue: baseService },
        { provide: ToastService, useValue: toast },
      ],
    });

    const fixture = TestBed.createComponent(EditarPaqueteBaseComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    navigate = vi.fn();
  });

  it('carga el paquete y sus productos', () => {
    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([]),
    } as Partial<PaqueteBaseService>);

    expect(component.nombre()).toBe('Paquete de prueba');
    expect(component.isLoading()).toBe(false);
  });

  it('no deja el spinner girando si el paquete no existe', () => {
    const component = montar({
      getPaquetes: () => of([]),
      getProductosByPaqueteBase: () => of([]),
    } as Partial<PaqueteBaseService>);

    expect(component.isLoading()).toBe(false);
    expect(toast.error).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/admin/administrar-paquetes']);
  });

  it('no deja el spinner girando si falla la carga de paquetes', () => {
    const component = montar({
      getPaquetes: () => throwError(() => new Error('500')),
      getProductosByPaqueteBase: () => of([]),
    } as Partial<PaqueteBaseService>);

    expect(component.isLoading()).toBe(false);
    expect(toast.error).toHaveBeenCalled();
  });

  it('no deja el spinner girando si falla la carga de productos del paquete', () => {
    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => throwError(() => new Error('500')),
    } as Partial<PaqueteBaseService>);

    expect(component.isLoading()).toBe(false);
    expect(toast.error).toHaveBeenCalled();
  });

  it('filtra los productos incompatibles con el tipo del paquete y avisa por toast', () => {
    const compatibles: Producto = {
      id_producto: 10,
      nombre: 'Notebook Sinérgica',
      descripcion: 'd',
      precio: 100,
      marca_id: 1,
      categoria_id: 1,
      tipo: TipoPaquete.SINERGICO,
      imagenes: [],
    };
    const incompatibles: Producto = {
      id_producto: 11,
      nombre: 'Samsung Galaxy S23',
      descripcion: 'd',
      precio: 200,
      marca_id: 1,
      categoria_id: 1,
      tipo: TipoPaquete.ENERGICO,
      imagenes: [],
    };

    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([compatibles, incompatibles]),
    } as Partial<PaqueteBaseService>);

    expect(component.productosSeleccionados().map(p => p.id_producto)).toEqual([10]);
    expect(toast.warning).toHaveBeenCalledWith(
      'Este paquete tiene 1 producto(s) que no son compatibles con su tipo y se quitarán cuando guardes: Samsung Galaxy S23'
    );
  });

  it('no muestra warning si todos los productos son compatibles', () => {
    const compatibles: Producto = {
      id_producto: 10,
      nombre: 'Notebook Sinérgica',
      descripcion: 'd',
      precio: 100,
      marca_id: 1,
      categoria_id: 1,
      tipo: TipoPaquete.SINERGICO,
      imagenes: [],
    };

    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([compatibles]),
    } as Partial<PaqueteBaseService>);

    expect(component.productosSeleccionados().map(p => p.id_producto)).toEqual([10]);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('recupera los productos descartados al cargar si el tipo nuevo los hace compatibles', () => {
    const energico: Producto = {
      id_producto: 11,
      nombre: 'Samsung Galaxy S23',
      descripcion: 'd',
      precio: 200,
      marca_id: 1,
      categoria_id: 1,
      tipo: TipoPaquete.ENERGICO,
      imagenes: [],
    };

    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([energico]),
    } as Partial<PaqueteBaseService>);

    expect(component.productosSeleccionados()).toEqual([]);
    expect(component.productosQuitadosPorTipo().map(p => p.id_producto)).toEqual([11]);

    component.onTipoPaqueteChange(TipoPaquete.ENERGICO);

    expect(component.productosSeleccionados().map(p => p.id_producto)).toEqual([11]);
    expect(component.productosQuitadosPorTipo()).toEqual([]);
  });
});

describe('EditarPaqueteBaseComponent — guardar()', () => {
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };
  let navigate: ReturnType<typeof vi.fn>;

  const producto: Producto = {
    id_producto: 10,
    nombre: 'Notebook Sinérgica',
    descripcion: 'd',
    precio: 100,
    marca_id: 1,
    categoria_id: 1,
    tipo: TipoPaquete.SINERGICO,
    imagenes: [],
  };

  const montar = (baseService: Partial<PaqueteBaseService>, idRuta = '7') => {
    TestBed.configureTestingModule({
      imports: [EditarPaqueteBaseComponent, NgIconsModule.withIcons({})],
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { snapshot: { params: { id: idRuta } } } },
        { provide: MarcaService, useValue: { getMarcas: () => of([]) } },
        { provide: CategoriaService, useValue: { getCategorias: () => of([]) } },
        { provide: ProductosService, useValue: { getProductos: () => of([]) } },
        { provide: PaqueteBaseService, useValue: baseService },
        { provide: ToastService, useValue: toast },
      ],
    });

    const fixture = TestBed.createComponent(EditarPaqueteBaseComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  const incompatible: Producto = {
    id_producto: 11,
    nombre: 'Samsung Galaxy S23',
    descripcion: 'd',
    precio: 200,
    marca_id: 1,
    categoria_id: 1,
    tipo: TipoPaquete.ENERGICO,
    imagenes: [],
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
    navigate = vi.fn();
    vi.mocked(Swal.fire).mockReset();
  });

  it('no guarda nada si se cancela la confirmación de quitar productos incompatibles', async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
    const agregarProductos = vi.fn(() => of({} as PaqueteBase));
    const updatePaquete = vi.fn(() => of({} as PaqueteBase));

    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([incompatible]),
      agregarProductos,
      updatePaquete,
    } as Partial<PaqueteBaseService>);

    component.guardar();
    await new Promise(r => setTimeout(r, 0));

    expect(agregarProductos).not.toHaveBeenCalled();
    expect(updatePaquete).not.toHaveBeenCalled();
    expect(component.guardando()).toBe(false);
  });

  it('escapa etiquetas HTML en los nombres de productos incompatibles mostrados en la confirmación', async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: false } as never);
    const incompatibleXss: Producto = {
      ...incompatible,
      nombre: '<img src=x onerror=alert(1)>',
    };

    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([incompatibleXss]),
    } as Partial<PaqueteBaseService>);

    component.guardar();
    await new Promise(r => setTimeout(r, 0));

    const call = vi.mocked(Swal.fire).mock.calls[0][0] as { html?: string };
    expect(call.html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(call.html).not.toContain('<img');
  });

  it('guarda sin los incompatibles si se confirma', async () => {
    vi.mocked(Swal.fire).mockResolvedValue({ isConfirmed: true } as never);
    const updatePaquete = vi.fn(() => of({} as PaqueteBase));

    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([producto, incompatible]),
      updatePaquete,
    } as Partial<PaqueteBaseService>);

    component.guardar();
    await new Promise(r => setTimeout(r, 0));

    expect(updatePaquete).toHaveBeenCalledWith(
      expect.objectContaining({
        id_paquete_base: 7,
        tipo: TipoPaquete.SINERGICO,
        productos: [10],
      })
    );
    expect(navigate).toHaveBeenCalledWith(['/admin/administrar-paquetes']);
  });

  it('envía datos y productos en una sola llamada atómica (permite cambiar de tipo y agregar productos del tipo nuevo)', () => {
    const updatePaquete = vi.fn(() => of({} as PaqueteBase));
    const agregarProductos = vi.fn(() => of({} as PaqueteBase));
    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([]),
      agregarProductos,
      updatePaquete,
    } as Partial<PaqueteBaseService>);

    component.onTipoPaqueteChange(TipoPaquete.ENERGICO);
    component.productosSeleccionados.set([incompatible]);

    component.guardar();

    expect(agregarProductos).not.toHaveBeenCalled();
    expect(updatePaquete).toHaveBeenCalledWith(
      expect.objectContaining({
        id_paquete_base: 7,
        tipo: TipoPaquete.ENERGICO,
        productos: [11],
      })
    );
    expect(toast.success).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/admin/administrar-paquetes']);
  });

  it('muestra error y restablece el estado guardando si falla la actualización', () => {
    const component = montar({
      getPaquetes: () => of([paquete]),
      getProductosByPaqueteBase: () => of([]),
      updatePaquete: () => throwError(() => new Error('500')),
    } as Partial<PaqueteBaseService>);
    component.productosSeleccionados.set([producto]);

    component.guardar();

    expect(toast.error).toHaveBeenCalledWith(
      'No pudimos guardar los cambios del paquete. Verificá los datos y la compatibilidad de los productos.'
    );
    expect(component.guardando()).toBe(false);
  });
});

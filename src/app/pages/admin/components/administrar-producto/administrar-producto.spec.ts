import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { provideIcons } from '@ng-icons/core';
import Swal from 'sweetalert2';
import { AdministrarProductosComponent } from './administrar-producto';
import { ProductosService } from '@app/services/producto/producto.service';
import { ToastService } from '@app/services/toast/toast.service';
import { Producto } from '@app/models/ProductosInterfaces/Producto';

describe('AdministrarProductosComponent', () => {
  let component: AdministrarProductosComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdministrarProductosComponent],
      providers: [
        {
          provide: ProductosService,
          useValue: { getProductos: vi.fn().mockReturnValue(of([])) },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn() },
        },
        { provide: Router, useValue: { navigate: vi.fn() } },
        provideIcons({}),
      ],
    });

    component = TestBed.createComponent(AdministrarProductosComponent).componentInstance;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('usa titleText y escapa campos de usuario y URL de imagen al abrir viewProducto', () => {
    const fireSpy = vi
      .spyOn(Swal, 'fire')
      .mockResolvedValue({ isConfirmed: true } as any);

    const productoMalicioso: Producto = {
      id_producto: 1,
      nombre: '<img src=x onerror="alert(1)">',
      descripcion: '<script>alert("desc")</script>',
      precio: 1500,
      marca_id: 1,
      categoria_id: 1,
      marca: { id_marca: 1, nombre: '<b>MarcaX</b>' },
      categoria: { id_categoria: 1, nombre: '<i>CatY</i>' },
      imagen_url: 'javascript:alert(1)',
    };

    component.viewProducto(productoMalicioso);

    expect(fireSpy).toHaveBeenCalledTimes(1);
    const call = fireSpy.mock.calls[0][0] as {
      title?: string;
      titleText?: string;
      html?: string;
    };

    expect(call.title).toBeUndefined();
    expect(call.titleText).toBe('<img src=x onerror="alert(1)">');
    expect(call.html).toContain('src="/assets/images/placeholder-product.png"');
    expect(call.html).not.toContain('javascript:');
    expect(call.html).toContain('alt="&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"');
    expect(call.html).toContain('&lt;script&gt;alert(&quot;desc&quot;)&lt;/script&gt;');
    expect(call.html).toContain('&lt;b&gt;MarcaX&lt;/b&gt;');
    expect(call.html).toContain('&lt;i&gt;CatY&lt;/i&gt;');
    expect(call.html).not.toContain('<script>');
  });
});

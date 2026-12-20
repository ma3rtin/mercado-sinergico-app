import { Component, DestroyRef, inject, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs/operators';
import Swal from 'sweetalert2';

// Models
import { Producto } from '@app/models/ProductosInterfaces/Producto';

// Services
import { ProductosService } from '@app/services/producto/producto.service';

// Components
import { ButtonComponent } from '@app/shared/botones/buttonComponent';
import { ToastService } from '@app/services/toast/toast.service';
import { IconComponent } from '@app/shared/icono/icono';
import { BackButtonComponent } from '@app/shared/back-button/back-button';
import { PaginationComponent } from '@app/shared/paginacion/paginacion';
import { TipoBadgeComponent } from '@app/tipo-badge/tipo-badge';
import { LoaderComponent } from '@app/shared/loader/loader';
import { InfoTooltipComponent } from '@app/shared/info-tooltip/info-tooltip';
import { LoadingOverlay } from '@app/shared/loading-overlay/loading-overlay';

type SortOrderAdmin =
  | 'nombre-asc'
  | 'nombre-desc'
  | 'precio-asc'
  | 'precio-desc'
  | 'marca-asc'
  | 'marca-desc'
  | 'stock-asc'
  | 'stock-desc';

const ORDEN_API_MAP: Record<SortOrderAdmin, string> = {
  'nombre-asc': 'a-z',
  'nombre-desc': 'z-a',
  'precio-asc': 'precio-asc',
  'precio-desc': 'precio-desc',
  'marca-asc': 'marca-asc',
  'marca-desc': 'marca-desc',
  'stock-asc': 'stock-asc',
  'stock-desc': 'stock-desc',
};

@Component({
  selector: 'app-administrar-productos',
  standalone: true,
  imports: [
    CommonModule,
    ButtonComponent,
    IconComponent,
    BackButtonComponent,
    PaginationComponent,
    TipoBadgeComponent,
    LoaderComponent,
    InfoTooltipComponent,
    LoadingOverlay,
  ],
  templateUrl: './administrar-producto.html',
})
export class AdministrarProductosComponent implements OnInit {
  @ViewChild('guiaSimbolosTemplate') guiaSimbolosTemplate!: TemplateRef<any>;

  private productosService = inject(ProductosService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  private readonly recargar$ = new Subject<void>();
  private readonly busqueda$ = new Subject<string>();

  productos = signal<Producto[]>([]);
  totalProductos = signal(0);
  searchTerm = signal('');
  sortOrder = signal<SortOrderAdmin>('nombre-asc');
  isLoading = signal(true);
  currentPage = signal(1);
  itemsPerPage = signal(10);
  isDuplicating = signal<number | null>(null);
  isArchiving = signal<number | null>(null);
  mostrarArchivados = signal(false);
  overlayTitulo = signal('Procesando...');
  overlayMensajes = signal<string[]>([]);

  ngOnInit(): void {
    this.recargar$
      .pipe(
        switchMap(() => {
          this.isLoading.set(true);
          return this.productosService
            .getProductosPaginados(
              this.currentPage(),
              this.itemsPerPage(),
              {
                name: this.searchTerm().trim() || undefined,
                ordenamiento: ORDEN_API_MAP[this.sortOrder()],
                ordenEstricto: true,
              },
              this.mostrarArchivados()
            )
            .pipe(
              map((res) => ({ ok: true as const, res })),
              catchError((error) => {
                console.error('Error cargando productos:', error);
                return of({ ok: false as const });
              })
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        this.isLoading.set(false);
        if (!result.ok) {
          this.toast.error('Error al cargar los productos');
          return;
        }
        const { productos, total } = result.res;
        const maxPage = Math.max(1, Math.ceil(total / this.itemsPerPage()));
        if (total > 0 && this.currentPage() > maxPage) {
          this.currentPage.set(maxPage);
          this.loadProductos();
          return;
        }
        this.productos.set(productos);
        this.totalProductos.set(total);
      });

    this.busqueda$
      .pipe(
        debounceTime(300),
        map((term) => term.trim()),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.currentPage.set(1);
        this.loadProductos();
      });

    this.loadProductos();
  }

  onSearchInput(term: string): void {
    this.searchTerm.set(term);
    this.busqueda$.next(term);
  }

  onSortChange(order: SortOrderAdmin): void {
    this.sortOrder.set(order);
    this.currentPage.set(1);
    this.loadProductos();
  }

  toggleMostrarArchivados(): void {
    this.mostrarArchivados.update((v) => !v);
    this.currentPage.set(1);
    this.loadProductos();
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
    this.loadProductos();
  }

  onItemsPerPageChange(limit: number): void {
    this.itemsPerPage.set(limit);
  }

  private loadProductos(): void {
    this.recargar$.next();
  }

  navigateToCreate(): void {
    this.router.navigate(['admin/crear-producto']);
  }

  editProducto(producto: Producto): void {
    this.router.navigate(['admin/editar-producto/', producto.id_producto]);
  }

  gestionarVariantes(producto: Producto): void {
    if (!producto.id_producto) {
      this.toast.error('Producto inválido');
      return;
    }

    if (!producto.plantillaId && !producto.plantilla) {
      this.toast.warning('Este producto no tiene una plantilla de variantes asignada');
      return;
    }

    this.router.navigate(['/admin/gestionar-variantes', producto.id_producto]);
  }

  viewProducto(producto: Producto): void {
    Swal.fire({
      title: producto.nombre,
      html: `
      <div class="text-left space-y-2">
        <img src="${this.getImagenUrl(producto)}"
        alt="${producto.nombre}"
        class="w-full h-48 object-cover rounded-lg mb-4"
        onerror="this.src='/assets/images/placeholder-product.png'">
        <p><strong>Descripción:</strong> ${producto.descripcion || 'Sin descripción'}</p>
        <p><strong>Precio:</strong> $${producto.precio.toFixed(2)}</p>
        <p><strong>Marca:</strong> ${this.getMarcaNombre(producto)}</p>
        <p><strong>Categoría:</strong> ${this.getCategoriaNombre(producto)}</p>
        <p><strong>Stock:</strong> ${producto.stock !== null && producto.stock !== undefined ? producto.stock + ' unidades' : 'Sin stock definido'}</p>
        <p><strong>Tipo:</strong> ${producto.tipo || 'Por definir'}</p>
        ${producto.plantillaId || producto.plantilla ? '<p><strong>Tiene variantes:</strong> Sí (' + (producto.cantidadVariantes || 0) + ')</p>' : ''}
        ${producto.altura ? `<p><strong>Dimensiones:</strong> ${producto.altura}cm x ${producto.ancho}cm x ${producto.profundidad}cm</p>` : ''}
        ${producto.peso ? `<p><strong>Peso:</strong> ${producto.peso}kg</p>` : ''}
      </div>
    `,
      width: '600px',
      confirmButtonText: 'Cerrar',
      confirmButtonColor: '#2E608C',
    });
  }

  duplicateProducto(producto: Producto): void {
    if (this.isDuplicating() !== null || this.isArchiving() !== null) return;

    Swal.fire({
      title: '¿Duplicar producto?',
      text: `Se creará una copia de "${producto.nombre}".`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Duplicar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
    }).then((result) => {
      if (result.isConfirmed) {
        this.isDuplicating.set(producto.id_producto!);
        this.overlayTitulo.set('Duplicando producto...');
        this.overlayMensajes.set(['Copiando producto...', 'Guardando copia...']);
        this.productosService
          .duplicateProduct(producto.id_producto!)
          .subscribe({
            next: () => {
              this.toast.success('Producto duplicado correctamente');
              this.loadProductos();
            },
            error: (error) => {
              console.error('Error duplicando producto:', error);
              this.toast.error(error.error?.message || 'No se pudo duplicar el producto');
            },
          })
          .add(() => this.isDuplicating.set(null));
      }
    });
  }

  archivarProducto(producto: Producto): void {
    if (this.isDuplicating() !== null || this.isArchiving() !== null) return;

    const nuevoEstado = !producto.archivado;
    const accion = nuevoEstado ? 'archivar' : 'desarchivar';

    Swal.fire({
      title: `¿${nuevoEstado ? 'Archivar' : 'Desarchivar'} producto?`,
      text: `Se cambiará el estado de "${producto.nombre}".`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: nuevoEstado ? 'Archivar' : 'Desarchivar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#2E608C',
      cancelButtonColor: '#9ca3af',
    }).then((result) => {
      if (result.isConfirmed) {
        this.isArchiving.set(producto.id_producto!);
        this.overlayTitulo.set(`${nuevoEstado ? 'Archivando' : 'Desarchivando'} producto...`);
        this.overlayMensajes.set(['Actualizando estado...']);
        this.productosService
          .archivarProducto(producto.id_producto!, nuevoEstado)
          .subscribe({
            next: () => {
              this.toast.success(
                `Producto ${nuevoEstado ? 'archivado' : 'desarchivado'} correctamente`
              );
              this.loadProductos();
            },
            error: (error) => {
              console.error(`Error al ${accion} producto:`, error);
              this.toast.error(error.error?.message || `No se pudo ${accion} el producto`);
            },
          })
          .add(() => this.isArchiving.set(null));
      }
    });
  }

  formatPrice(price: number): string {
    return `$${price.toFixed(2)}`;
  }

  // ============================================
  // HELPERS PARA MANEJAR MARCA Y CATEGORÍA
  // ============================================

  public getMarcaNombre(producto: Producto): string {
    if (!producto.marca) return 'N/A';

    if (typeof producto.marca === 'string') {
      return producto.marca;
    }

    if (typeof producto.marca === 'object' && producto.marca.nombre) {
      return producto.marca.nombre;
    }

    return 'N/A';
  }

  private getCategoriaNombre(producto: Producto): string {
    if (!producto.categoria) return 'N/A';

    if (typeof producto.categoria === 'string') {
      return producto.categoria;
    }

    if (typeof producto.categoria === 'object' && producto.categoria.nombre) {
      return producto.categoria.nombre;
    }

    return 'N/A';
  }

  public getImagenUrl(producto: Producto): string {
    return producto.imagen_url || producto.imagen || '/assets/images/placeholder-product.png';
  }

  mostrarGuiaSimbolos(): void {
    const container = document.createElement('div');
    const view = this.guiaSimbolosTemplate.createEmbeddedView(null);
    view.rootNodes.forEach((node) => container.appendChild(node));

    Swal.fire({
      title: 'Guía de Símbolos',
      html: container,
      showConfirmButton: true,
      confirmButtonText: 'ENTENDIDO',
      buttonsStyling: false,
      customClass: {
        popup: 'rounded-[32px] p-6 border-none shadow-2xl mx-4',
        title:
          'font-display font-black text-xl text-text-primary uppercase tracking-tight text-left mb-0',
        confirmButton:
          'w-full py-5 mt-6 bg-brand-primary text-white font-black uppercase text-xs tracking-[0.2em] rounded-[24px] hover:bg-brand-primary-dark transition-all active:scale-95 shadow-xl shadow-brand-primary/20',
      },
    }).then(() => {
      view.destroy();
    });
  }
}

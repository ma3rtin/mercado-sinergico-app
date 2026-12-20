import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  signal,
  computed,
  input,
  output,
  PLATFORM_ID,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { getProductSlugUrl, getPaqueteSlugUrl } from '@app/shared/utils/obfuscator';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import {
  debounceTime,
  distinctUntilChanged,
  switchMap,
  catchError,
  finalize,
  map,
} from 'rxjs/operators';

// Services
import { ProductosService } from '@app/services/producto/producto.service';
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';

// Models
import { Producto } from '@app/models/ProductosInterfaces/Producto';
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';
import { IconComponent } from '@app/shared/icono/icono';

// Tipos
type TipoBusqueda = 'todo' | 'productos' | 'paquetes';

interface ResultadoBusqueda {
  productos: Producto[];
  paquetes: PaquetePublicado[];
  totalProductos: number;
  totalPaquetes: number;
  cargando: boolean;
  cargandoMas: boolean;
  error: string | null;
}

const PAGE_SIZE = 6;

/**
 * 🔍 Componente de búsqueda para el header (búsqueda server-side paginada)
 */
@Component({
  selector: 'app-buscador-header',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './buscador.html',
})
export class BuscadorComponent {
  // 🔧 Servicios
  private productosService = inject(ProductosService);
  private paquetesService = inject(PaquetePublicadoService);
  private router = inject(Router);
  private platformId = inject(PLATFORM_ID);
  private destroyRef = inject(DestroyRef);

  // 📌 ViewChild
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('searchContainer') searchContainer?: ElementRef<HTMLDivElement>;

  // 🎯 Inputs
  variant = input<'desktop' | 'mobile'>('desktop');

  // 📤 Outputs
  resultadoSeleccionado = output<void>();

  // 🔍 Estado de búsqueda
  searchOpen = signal(false);
  searchTerm = signal('');
  tipoBusqueda = signal<TipoBusqueda>('todo');

  limiteMostrado = signal<number>(PAGE_SIZE);
  private paginaProductos = signal<number>(1);
  private paginaPaquetes = signal<number>(1);
  private cargarMasSub?: Subscription;

  resultados = signal<ResultadoBusqueda>({
    productos: [],
    paquetes: [],
    totalProductos: 0,
    totalPaquetes: 0,
    cargando: false,
    cargandoMas: false,
    error: null,
  });

  // 📊 Computed
  mostrarProductos = computed(() => {
    const tipo = this.tipoBusqueda();
    return tipo === 'todo' || tipo === 'productos';
  });

  mostrarPaquetes = computed(() => {
    const tipo = this.tipoBusqueda();
    return tipo === 'todo' || tipo === 'paquetes';
  });

  hayResultados = computed(() => {
    const res = this.resultados();
    const hayProductos = this.mostrarProductos() && res.productos.length > 0;
    const hayPaquetes = this.mostrarPaquetes() && res.paquetes.length > 0;
    return hayProductos || hayPaquetes;
  });

  totalResultados = computed(() => {
    const res = this.resultados();
    return (
      (this.mostrarProductos() ? res.totalProductos : 0) +
      (this.mostrarPaquetes() ? res.totalPaquetes : 0)
    );
  });

  productosSlices = computed(() => this.resultados().productos);

  paquetesSlices = computed(() => this.resultados().paquetes);

  totalMostrados = computed(() => {
    const res = this.resultados();
    return (
      (this.mostrarProductos() ? res.productos.length : 0) +
      (this.mostrarPaquetes() ? res.paquetes.length : 0)
    );
  });

  esMobile = computed(() => this.variant() === 'mobile');

  // 🔍 Subject para búsqueda reactiva
  private searchSubject = new Subject<string>();

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.setupSearch();
    }
    this.destroyRef.onDestroy(() => this.cargarMasSub?.unsubscribe());
  }

  // 🔧 Configuración de búsqueda server-side con debounce
  private setupSearch(): void {
    this.searchSubject
      .pipe(
        debounceTime(300),
        map((term) => term.trim()),
        distinctUntilChanged(),
        switchMap((term) => {
          this.cargarMasSub?.unsubscribe();

          if (!term) {
            this.paginaProductos.set(1);
            this.paginaPaquetes.set(1);
            this.limiteMostrado.set(PAGE_SIZE);
            this.resultados.set({
              productos: [],
              paquetes: [],
              totalProductos: 0,
              totalPaquetes: 0,
              cargando: false,
              cargandoMas: false,
              error: null,
            });
            return of(null);
          }

          this.resultados.update((prev) => ({
            ...prev,
            cargando: true,
            cargandoMas: false,
            error: null,
          }));

          return forkJoin({
            productos: this.productosService
              .getProductosPaginados(1, PAGE_SIZE, { name: term }, false)
              .pipe(
                catchError((err) => {
                  console.error('❌ Error buscando productos:', err);
                  return of({ productos: [] as Producto[], total: 0 });
                })
              ),
            paquetes: this.paquetesService
              .getPaquetesPaginados(1, PAGE_SIZE, { search: term }, false)
              .pipe(
                catchError((err) => {
                  console.error('❌ Error buscando paquetes:', err);
                  return of({ paquetes: [] as PaquetePublicado[], total: 0 });
                })
              ),
          }).pipe(
            finalize(() => {
              this.resultados.update((prev) => ({
                ...prev,
                cargando: false,
              }));
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((data) => {
        if (!data) return;

        this.paginaProductos.set(1);
        this.paginaPaquetes.set(1);
        this.limiteMostrado.set(PAGE_SIZE);
        this.resultados.set({
          productos: data.productos.productos,
          paquetes: data.paquetes.paquetes,
          totalProductos: data.productos.total,
          totalPaquetes: data.paquetes.total,
          cargando: false,
          cargandoMas: false,
          error: null,
        });
      });
  }

  // 🔍 Métodos de búsqueda
  onSearchChange(term: string): void {
    this.searchTerm.set(term);
    this.searchSubject.next(term);

    if (!this.searchOpen()) {
      this.searchOpen.set(true);
    }
  }

  onSearchFocus(): void {
    this.searchOpen.set(true);
  }

  onInputClick(event: Event): void {
    event.stopPropagation();
    this.searchOpen.set(true);
  }

  openSearch(): void {
    this.searchOpen.set(true);
    setTimeout(() => this.searchInput?.nativeElement?.focus(), 100);
  }

  closeSearch(): void {
    this.searchOpen.set(false);
  }

  limpiarBusqueda(): void {
    this.cargarMasSub?.unsubscribe();
    this.searchTerm.set('');
    this.paginaProductos.set(1);
    this.paginaPaquetes.set(1);
    this.limiteMostrado.set(PAGE_SIZE);
    this.resultados.set({
      productos: [],
      paquetes: [],
      totalProductos: 0,
      totalPaquetes: 0,
      cargando: false,
      cargandoMas: false,
      error: null,
    });
    this.searchSubject.next('');
  }

  limpiarFiltrosYBusqueda(): void {
    this.tipoBusqueda.set('todo');
    this.limpiarBusqueda();
  }

  // 🎯 Cambiar filtro
  cambiarTipoBusqueda(tipo: TipoBusqueda, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.tipoBusqueda.set(tipo);
  }

  // 📍 Navegación
  verProducto(producto: Producto): void {
    if (producto.id_producto) {
      this.closeSearch();
      this.limpiarBusqueda();
      this.resultadoSeleccionado.emit();
      const slugUrl = getProductSlugUrl(producto);
      this.router.navigate(['/producto', slugUrl]);
    }
  }

  verPaquete(paquete: PaquetePublicado): void {
    if (paquete.id_paquete_publicado) {
      this.closeSearch();
      this.limpiarBusqueda();
      this.resultadoSeleccionado.emit();
      const slugUrl = getPaqueteSlugUrl(paquete);
      this.router.navigate(['/paquete', slugUrl, 'productos']);
    }
  }

  onScroll(event: Event): void {
    const container = event.target as HTMLElement;
    // Si el usuario llega a menos de 50px del final del scroll vertical del contenedor
    if (container.scrollHeight - container.scrollTop - container.clientHeight < 50) {
      this.cargarMasResultados();
    }
  }

  cargarMasResultados(): void {
    const term = this.searchTerm().trim();
    const res = this.resultados();
    if (!term || res.cargando || res.cargandoMas) return;

    const necesitaMasProductos =
      this.mostrarProductos() && res.productos.length < res.totalProductos;
    const necesitaMasPaquetes =
      this.mostrarPaquetes() && res.paquetes.length < res.totalPaquetes;

    if (!necesitaMasProductos && !necesitaMasPaquetes) return;

    const nextProdPage = this.paginaProductos() + 1;
    const nextPaqPage = this.paginaPaquetes() + 1;

    this.resultados.update((prev) => ({ ...prev, cargandoMas: true }));

    const productos$ = necesitaMasProductos
      ? this.productosService
          .getProductosPaginados(nextProdPage, PAGE_SIZE, { name: term }, false)
          .pipe(
            catchError((err) => {
              console.error('❌ Error cargando más productos:', err);
              return of(null);
            })
          )
      : of(null);

    const paquetes$ = necesitaMasPaquetes
      ? this.paquetesService
          .getPaquetesPaginados(nextPaqPage, PAGE_SIZE, { search: term }, false)
          .pipe(
            catchError((err) => {
              console.error('❌ Error cargando más paquetes:', err);
              return of(null);
            })
          )
      : of(null);

    this.cargarMasSub?.unsubscribe();
    this.cargarMasSub = forkJoin({ productos: productos$, paquetes: paquetes$ })
      .pipe(
        finalize(() => {
          this.resultados.update((prev) => ({ ...prev, cargandoMas: false }));
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(({ productos, paquetes }) => {
        if (this.searchTerm().trim() !== term) return;

        if (productos) {
          this.paginaProductos.set(nextProdPage);
        }
        if (paquetes) {
          this.paginaPaquetes.set(nextPaqPage);
        }

        this.limiteMostrado.update((lim) => lim + PAGE_SIZE);
        this.resultados.update((prev) => {
          const productosExistentes = new Set(prev.productos.map((p) => p.id_producto));
          const nuevosProductos = (productos?.productos ?? []).filter(
            (p) => !productosExistentes.has(p.id_producto)
          );

          const paquetesExistentes = new Set(prev.paquetes.map((p) => p.id_paquete_publicado));
          const nuevosPaquetes = (paquetes?.paquetes ?? []).filter(
            (p) => !paquetesExistentes.has(p.id_paquete_publicado)
          );

          return {
            ...prev,
            productos: [...prev.productos, ...nuevosProductos],
            paquetes: [...prev.paquetes, ...nuevosPaquetes],
            totalProductos: productos ? productos.total : prev.totalProductos,
            totalPaquetes: paquetes ? paquetes.total : prev.totalPaquetes,
          };
        });
      });
  }

  // 🎨 Helpers
  obtenerNombreMarca(producto: Producto): string {
    const rawMarca = producto.marca;
    if (!rawMarca) return 'Sin marca';
    return typeof rawMarca === 'string' ? rawMarca : rawMarca.nombre;
  }

  obtenerImagenProducto(producto: Producto): string {
    return producto.imagen_url || '/assets/images/placeholder-product.png';
  }

  obtenerImagenPaquete(paquete: PaquetePublicado): string {
    return (
      paquete.imagen_url ||
      paquete.paqueteBase?.imagen_url ||
      '/assets/images/placeholder-product.png'
    );
  }

  formatearPrecio(precio?: number | null): string {
    if (!precio) return 'Consultar';
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      minimumFractionDigits: 0,
    }).format(precio);
  }

  truncarTexto(texto: string, maxLength: number): string {
    if (texto.length <= maxLength) return texto;
    return texto.substring(0, maxLength) + '...';
  }

  // 🎧 Host Listeners
  @HostListener('document:click', ['$event'])
  onClickOutside(event: Event): void {
    const target = event.target as HTMLElement;
    const searchContainer = this.searchContainer?.nativeElement;

    if (
      this.searchOpen() &&
      searchContainer &&
      !searchContainer.contains(target)
    ) {
      this.searchOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEsc(): void {
    if (this.searchOpen()) {
      this.closeSearch();
    }
  }
}

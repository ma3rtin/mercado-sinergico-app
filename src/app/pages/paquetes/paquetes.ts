import {
  Component,
  OnInit,
  Inject,
  PLATFORM_ID,
  DestroyRef,
  signal,
  computed,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { getPaqueteSlugUrl, slugify } from '@app/shared/utils/obfuscator';
import { parseEnteroPositivo } from '@app/shared/utils/numeros';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map, forkJoin, catchError, of, switchMap, merge, Subject } from 'rxjs';

// Interfaces
import { PaquetePublicado } from '@app/models/PaquetesInterfaces/PaquetePublicado';
import { ConfigFiltros, FiltrosAplicados, OpcionFiltro } from '@app/shared/filtros/filtros';
import { TipoPaquete } from '@app/models/Enums';
import { Zona } from '@app/models/ZonasInterfaces/Zona';

// Services
import { PaquetePublicadoService } from '@app/services/paquete/paquete-publicado.service';
import { CategoriaService } from '@app/services/producto/categoria.service';
import { MarcaService } from '@app/services/producto/marca.service';
import { ZonaService } from '@app/services/zona/zona.service';
import { UsuarioService } from '@app/services/usuario/usuario.service';

// Components
import { PaqueteCard } from '@app/shared/paquete-card/paquete-card';
import { FiltrosComponent } from '@app/shared/filtros/filtros';
import { IconComponent } from '@app/shared/icono/icono';
import { CatalogoWrapperComponent } from '@app/shared/catalogo-wrapper/catalogo-wrapper';
import { PaginationComponent } from '@app/shared/paginacion/paginacion';

import { DelayedSkeleton } from '@app/shared/skeleton/delayed-skeleton';
import { ErrorState } from '@app/shared/error-state/error-state';

@Component({
  selector: 'app-paquetes-publicos',
  standalone: true,
  imports: [
    CommonModule,
    PaqueteCard,
    FiltrosComponent,
    IconComponent,
    PaginationComponent,
    CatalogoWrapperComponent,
    DelayedSkeleton,
    ErrorState,
  ],
  templateUrl: './paquetes.html',
})
export class PaquetesPublicosComponent implements OnInit {
  private isBrowser: boolean;
  private readonly recargar$ = new Subject<void>();
  private ultimosQueryParams: any = {};
  private primeraCarga = true;
  private catalogosListos = false;

  // 📦 Signals
  paquetesOriginales = signal<PaquetePublicado[]>([]);
  isLoading = signal<boolean>(true);
  errorMessage = signal<string>('');
  todasLasZonas = signal<Zona[]>([]);
  todasLasCategorias = signal<any[]>([]);
  todasLasMarcas = signal<any[]>([]);
  totalPaquetesCount = signal<number>(0);
  filtrosActuales = signal<FiltrosAplicados | null>(null);

  zonasSeleccionadasActivas = computed<(string | number)[]>(
    () => this.filtrosActuales()?.zonas ?? []
  );

  // 📊 Computed: Zonas seleccionadas formateadas
  textoZonasFiltradas = computed(() => {
    const activas = this.zonasSeleccionadasActivas();
    if (activas.length === 0) return '';

    const todas = this.todasLasZonas();
    const nombres = activas
      .map((id) => todas.find((z) => z.id_zona == id)?.nombre)
      .filter((nombre): nombre is string => !!nombre);

    if (nombres.length === 0) return '';
    if (nombres.length === 1) return nombres[0];
    if (nombres.length === 2) return `${nombres[0]} y ${nombres[1]}`;
    return nombres.join(', ');
  });

  // 📄 SIGNALS DE PAGINACIÓN
  paginaActual = signal<number>(1);
  itemsPorPagina = signal<number>(12);

  // 📊 COMPUTED: Paquetes paginados (paginados en backend)
  paquetesPaginados = computed(() => this.paquetesOriginales());

  // 📊 COMPUTED: Total de items para la paginación
  totalItemsPaginacion = computed(() => this.totalPaquetesCount());

  // 🎯 Catálogos ya cargados por esta página para app-filtros (evita doble fetch)
  opcionesCategorias = computed<OpcionFiltro[]>(() =>
    this.todasLasCategorias().map((cat) => ({
      id: cat.id_categoria,
      nombre: cat.nombre,
      valor: cat.id_categoria,
    }))
  );

  opcionesMarcas = computed<OpcionFiltro[]>(() =>
    this.todasLasMarcas().map((marca) => ({
      id: marca.id_marca,
      nombre: marca.nombre,
      valor: marca.id_marca,
    }))
  );

  opcionesZonas = computed<OpcionFiltro[]>(() =>
    this.todasLasZonas().map((zona) => ({
      id: zona.id_zona,
      nombre: zona.nombre,
      valor: zona.id_zona,
    }))
  );

  // 🎯 CONFIGURACIÓN DE FILTROS PARA PAQUETES
  configFiltrosPaquetes = computed<ConfigFiltros>(() => ({
    // 🎨 Filtros a mostrar (solo para paquetes)
    mostrarCategoria: true,
    mostrarMarca: true,
    mostrarZona: true,
    mostrarTipoPaquete: true,
    mostrarRangoPrecio: false,
    mostrarOrdenamiento: false, // Ahora está arriba a la derecha
    mostrarEstados: true,

    // 📋 Opciones de Tipo de Paquete
    opcionesTipoPaquete: [
      {
        id: 1,
        nombre: 'Sinérgico',
        icon: 'zap',
        valor: TipoPaquete.SINERGICO,
      },
      {
        id: 2,
        nombre: 'Enérgico',
        icon: 'trendingUp',
        valor: TipoPaquete.ENERGICO,
      },
    ],

    opcionesOrdenamiento: [
      {
        id: 1,
        nombre: 'Más recientes',
        icon: 'calendar',
        valor: 'recientes',
      },
      {
        id: 2,
        nombre: 'A-Z',
        icon: 'arrowDown',
        valor: 'a-z',
      },
      {
        id: 3,
        nombre: 'Z-A',
        icon: 'arrowUp',
        valor: 'z-a',
      },
      {
        id: 4,
        nombre: 'Más participantes',
        icon: 'users',
        valor: 'mas-participantes',
      },
    ],

    opcionesEstados: [
      {
        id: 1,
        nombre: 'Por cerrar pronto',
        icon: 'clock',
        valor: 'por-cerrar',
      },
      {
        id: 2,
        nombre: 'Recién abiertos',
        icon: 'calendar',
        valor: 'recien-abiertos',
      },
      {
        id: 3,
        nombre: 'Más populares',
        icon: 'star',
        valor: 'populares',
      },
    ],

    // 🎯 Textos personalizados
    tituloCategoria: 'Categorías',
    tituloMarca: 'Marcas',
    tituloZona: 'Zonas',
    tituloTipoPaquete: 'Tipo de Paquete',
    tituloOrdenamiento: 'Ordenar por',
    tituloEstados: 'Estado del paquete',
  }));

  // 📊 Computed: Estadísticas
  totalPaquetes = computed(() => this.totalPaquetesCount());
  paquetesMostrados = computed(() => this.paquetesOriginales().length);

  valoresFiltrosIniciales = computed<Partial<FiltrosAplicados>>(() => {
    const perfil = this.usuarioService.perfilUsuario();
    const zonas = perfil?.direccion?.localidad?.zonas || [];
    if (zonas.length > 0 && zonas[0].id_zona) {
      return {
        zonas: [zonas[0].id_zona],
      };
    }
    return {};
  });

  ordenSeleccionado = signal<string>('recientes');

  constructor(
    private paquetePublicadoService: PaquetePublicadoService,
    private categoriaService: CategoriaService,
    private marcaService: MarcaService,
    private zonaService: ZonaService,
    private usuarioService: UsuarioService,
    private router: Router,
    private route: ActivatedRoute,
    private destroyRef: DestroyRef,
    @Inject(PLATFORM_ID) platformId: Object
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  ngOnInit(): void {
    if (this.isBrowser) {
      this.inicializarPagina();
    }
  }

  private inicializarPagina(): void {
    this.isLoading.set(true);
    this.errorMessage.set('');

    forkJoin({
      categorias: this.categoriaService.getCategorias().pipe(
        map((r) => ({ ok: true as const, r })),
        catchError(() => of({ ok: false as const, r: [] as any[] }))
      ),
      marcas: this.marcaService.getMarcas().pipe(
        map((r) => ({ ok: true as const, r })),
        catchError(() => of({ ok: false as const, r: [] as any[] }))
      ),
      zonas: this.zonaService.getZonas().pipe(
        map((r) => ({ ok: true as const, r })),
        catchError(() => of({ ok: false as const, r: [] as any[] }))
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.todasLasCategorias.set(res.categorias.r);
          this.todasLasMarcas.set(res.marcas.r);
          this.todasLasZonas.set(res.zonas.r);

          const params = this.route.snapshot.queryParams;
          const faltaUnCatalogoQueLaUrlNecesita =
            (!res.categorias.ok && !!params['categorias']) ||
            (!res.marcas.ok && !!params['marcas']) ||
            (!res.zonas.ok && !!params['zonas']);

          if (faltaUnCatalogoQueLaUrlNecesita) {
            this.errorMessage.set(
              'No pudimos cargar los filtros de tu enlace. Reintentá para no perderlos.'
            );
            this.isLoading.set(false);
            return;
          }

          this.catalogosListos = true;
          this.suscribirseAPaquetes();
        },
        error: (err) => {
          console.error('❌ Error inicializando catálogos de paquetes:', err);
          this.errorMessage.set('Error al inicializar la sección.');
          this.isLoading.set(false);
        },
      });
  }

  private suscribirseAPaquetes(): void {
    merge(
      this.route.queryParams,
      this.recargar$.pipe(map(() => this.ultimosQueryParams))
    )
      .pipe(
        switchMap((params) => {
          this.ultimosQueryParams = params;
          this.procesarQueryParams(params);
          this.isLoading.set(true);
          this.errorMessage.set('');

          return this.paquetePublicadoService
            .getPaquetesPaginados(
              this.paginaActual(),
              this.itemsPorPagina(),
              this.filtrosActuales(),
              false
            )
            .pipe(
              map((res) => ({ ok: true as const, res })),
              catchError((err) => {
                console.error('❌ Error cargando paquetes paginados:', err);
                return of({ ok: false as const, err });
              })
            );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        if (result.ok) {
          this.paquetesOriginales.set(result.res.paquetes);
          this.totalPaquetesCount.set(result.res.total);
          this.isLoading.set(false);
          this.corregirPaginaFueraDeRango(result.res.total);
        } else {
          this.isLoading.set(false);
          this.errorMessage.set('Error al cargar paquetes.');
          this.paquetesOriginales.set([]);
          this.totalPaquetesCount.set(0);
        }
      });
  }

  private procesarQueryParams(params: any): void {
    const page = parseEnteroPositivo(params['page']) ?? 1;
    const limitParseado = parseEnteroPositivo(params['limit']) ?? 12;
    const limit = limitParseado > 100 ? 12 : limitParseado;

    this.paginaActual.set(page);
    this.itemsPorPagina.set(limit);

    const filtros: FiltrosAplicados = {
      categorias: [],
      marcas: [],
      zonas: [],
      tiposPaquete: [],
      ordenamiento: params['orden'] || 'recientes',
      rangoPrecio: { min: null, max: null },
      estados: [],
    };

    if (params['categorias']) {
      const slugs = params['categorias'].split(',');
      slugs.forEach((slug: string) => {
        const cat = this.todasLasCategorias().find((c) => slugify(c.nombre) === slug);
        if (cat) filtros.categorias.push(cat.id_categoria);
      });
    }

    if (params['marcas']) {
      const slugs = params['marcas'].split(',');
      slugs.forEach((slug: string) => {
        const m = this.todasLasMarcas().find((marca) => slugify(marca.nombre) === slug);
        if (m) filtros.marcas.push(m.id_marca);
      });
    }

    if (params['zonas']) {
      const slugs = params['zonas'].split(',');
      slugs.forEach((slug: string) => {
        const z = this.todasLasZonas().find((zona) => slugify(zona.nombre) === slug);
        if (z) filtros.zonas.push(z.id_zona);
      });
    }

    if (params['tiposPaquete']) {
      filtros.tiposPaquete = params['tiposPaquete'].split(',');
    }

    if (params['estados']) {
      filtros.estados = params['estados'].split(',');
    }

    // La zona del perfil sólo se aplica en la primera entrada sin zonas en la URL.
    if (this.primeraCarga && filtros.zonas.length === 0) {
      const zonaPerfil = this.valoresFiltrosIniciales().zonas;
      if (zonaPerfil?.length) filtros.zonas = zonaPerfil;
    }
    this.primeraCarga = false;

    this.filtrosActuales.set(filtros);
    this.ordenSeleccionado.set(params['orden'] || 'recientes');
  }

  private corregirPaginaFueraDeRango(total: number): void {
    if (total === 0) return;
    const totalPaginas = Math.ceil(total / this.itemsPorPagina());
    if (this.paginaActual() > totalPaginas) {
      this.actualizarUrl(totalPaginas);
    }
  }

  private actualizarUrl(page: number): void {
    const queryParams: any = {
      page: page.toString(),
      limit: this.itemsPorPagina().toString(),
      categorias: null,
      marcas: null,
      zonas: null,
      tiposPaquete: null,
      estados: null,
      orden: null,
    };

    const filtros = this.filtrosActuales();
    if (filtros) {
      if (filtros.categorias && filtros.categorias.length > 0) {
        const slugs = filtros.categorias
          .map((id) => this.todasLasCategorias().find((c) => c.id_categoria === id))
          .map((c) => (c ? slugify(c.nombre) : ''))
          .filter((s) => s !== '');
        if (slugs.length > 0) queryParams.categorias = slugs.join(',');
      }

      if (filtros.marcas && filtros.marcas.length > 0) {
        const slugs = filtros.marcas
          .map((id) => this.todasLasMarcas().find((m) => m.id_marca === id))
          .map((m) => (m ? slugify(m.nombre) : ''))
          .filter((s) => s !== '');
        if (slugs.length > 0) queryParams.marcas = slugs.join(',');
      }

      if (filtros.zonas && filtros.zonas.length > 0) {
        const slugs = filtros.zonas
          .map((id) => this.todasLasZonas().find((z) => z.id_zona === id))
          .map((z) => (z ? slugify(z.nombre) : ''))
          .filter((s) => s !== '');
        if (slugs.length > 0) queryParams.zonas = slugs.join(',');
      }

      if (filtros.tiposPaquete && filtros.tiposPaquete.length > 0) {
        queryParams.tiposPaquete = filtros.tiposPaquete.join(',');
      }

      if (filtros.estados && filtros.estados.length > 0) {
        queryParams.estados = filtros.estados.join(',');
      }
    }

    if (this.ordenSeleccionado()) {
      queryParams.orden = this.ordenSeleccionado();
    }

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  // 🎯 APLICAR FILTROS
  aplicarFiltros(filtros: FiltrosAplicados): void {
    if (this.mismosFiltros(filtros, this.filtrosActuales())) return;
    this.filtrosActuales.set(filtros);
    this.actualizarUrl(1);
  }

  private mismosFiltros(a: FiltrosAplicados, b: FiltrosAplicados | null): boolean {
    if (!b) return false;
    const ids = (x: (string | number)[]) => [...x].map(String).sort().join(',');
    return (
      ids(a.categorias) === ids(b.categorias) &&
      ids(a.marcas) === ids(b.marcas) &&
      ids(a.zonas) === ids(b.zonas) &&
      ids(a.tiposPaquete) === ids(b.tiposPaquete) &&
      ids(a.estados) === ids(b.estados)
    );
  }

  // Al cambiar el orden desde el select
  cambiarOrden(event: Event): void {
    const orden = (event.target as HTMLSelectElement).value;
    this.ordenSeleccionado.set(orden);
    this.actualizarUrl(1);
  }

  limpiarFiltros(): void {
    this.filtrosActuales.set({
      categorias: [],
      marcas: [],
      zonas: [],
      tiposPaquete: [],
      ordenamiento: 'recientes',
      rangoPrecio: { min: null, max: null },
      estados: [],
    });
    this.ordenSeleccionado.set('recientes');
    this.actualizarUrl(1);
  }

  // 🔄 Recargar paquetes
  recargarPaquetes(): void {
    if (!this.catalogosListos) {
      this.inicializarPagina();
      return;
    }
    this.recargar$.next();
  }

  // 📄 MÉTODOS DE PAGINACIÓN
  onPageChange(page: number): void {
    this.actualizarUrl(page);
  }

  onItemsPerPageChange(itemsPerPage: number): void {
    this.itemsPorPagina.set(itemsPerPage);
  }

  // 🧭 Navegar al detalle del paquete
  navegarAPaqueteDetalle(idPaquete: number): void {
    const paquete = this.paquetesOriginales().find(
      (p) => p.id_paquete_publicado === idPaquete
    );
    if (paquete) {
      const slugUrl = getPaqueteSlugUrl(paquete);
      this.router.navigate(['/paquete', slugUrl, 'productos']);
    } else {
      this.router.navigate(['/paquete', idPaquete, 'productos']);
    }
  }

  // 🖼️ Imagen fallback
  onImageError(event: Event): void {
    const target = event.target as HTMLImageElement;
    if (target && !target.src.includes('placeholder')) {
      target.src = '/assets/images/placeholder-product.png';
    }
  }
}

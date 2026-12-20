// paginacion.ts
import {
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';

export type PageItem =
  | { kind: 'page'; page: number; key: string }
  | { kind: 'ellipsis'; key: 'ellipsis-left' | 'ellipsis-right' };

@Component({
  selector: 'app-pagination',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './paginacion.html',
})
export class PaginationComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly viewportWidth = signal<number>(
    this.isBrowser ? window.innerWidth : 1280
  );

  // 🎯 INPUTS (Signal inputs)
  totalItems = input.required<number>();
  itemsPerPage = input<number>(12);
  currentPage = input<number>(1);
  maxSize = input<number>(7);

  // 📝 Labels personalizables
  previousLabel = input<string>('Anterior');
  nextLabel = input<string>('Siguiente');

  // 🎨 Opciones de visualización
  showItemsPerPage = input<boolean>(false);
  itemsPerPageOptions = input<number[]>([12, 24, 36, 48]);

  // 🔧 Configuración
  responsive = input<boolean>(true);
  autoHide = input<boolean>(true);
  scrollOnChange = input<boolean>(true);

  // 📤 OUTPUTS
  pageChange = output<number>();
  itemsPerPageChange = output<number>();

  constructor() {
    if (this.isBrowser) {
      const onResize = () => this.viewportWidth.set(window.innerWidth);
      window.addEventListener('resize', onResize, { passive: true });
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('resize', onResize);
      });
    }
  }

  // 📊 COMPUTED PROPERTIES
  totalPages = computed(() => {
    const total = this.totalItems();
    const perPage = this.itemsPerPage();
    if (total <= 0 || perPage <= 0) return 1;
    return Math.ceil(total / perPage);
  });

  showPageControls = computed(() => {
    if (!this.autoHide()) return true;
    return this.totalPages() > 1;
  });

  effectiveItemsPerPageOptions = computed(() => {
    const opts = this.itemsPerPageOptions().filter((n) => Number.isFinite(n) && n > 0);
    const current = this.itemsPerPage();
    const set = new Set<number>(opts);
    if (Number.isFinite(current) && current > 0) {
      set.add(current);
    }
    return Array.from(set).sort((a, b) => a - b);
  });

  showPerPageSelector = computed(() => {
    if (!this.showItemsPerPage()) return false;
    const opts = this.effectiveItemsPerPageOptions();
    if (opts.length <= 1) return false;
    return this.totalItems() > Math.min(...opts);
  });

  shouldShow = computed(() => {
    return this.showPageControls() || this.showPerPageSelector();
  });

  showingFrom = computed(() => {
    const page = this.currentPage();
    const perPage = this.itemsPerPage();
    const total = this.totalItems();

    if (total === 0) return 0;
    return (page - 1) * perPage + 1;
  });

  showingTo = computed(() => {
    const page = this.currentPage();
    const perPage = this.itemsPerPage();
    const total = this.totalItems();
    const to = page * perPage;
    return Math.min(to, total);
  });

  // 📊 COMPUTED: Números de página a mostrar (sin centinela mágico)
  getPageNumbers = computed<PageItem[]>(() => {
    const current = this.currentPage();
    const total = this.totalPages();
    const maxSize = this.getMaxSizeResponsive();

    if (total <= maxSize) {
      return Array.from({ length: total }, (_, i) => ({
        kind: 'page' as const,
        page: i + 1,
        key: `page-${i + 1}`,
      }));
    }

    const pages: PageItem[] = [];
    const half = Math.floor(maxSize / 2);

    let start = Math.max(1, current - half);
    let end = Math.min(total, current + half);

    // Ajustar si estamos cerca del inicio
    if (current <= half) {
      end = Math.min(maxSize, total);
    }

    // Ajustar si estamos cerca del final
    if (current >= total - half) {
      start = Math.max(1, total - maxSize + 1);
    }

    // Agregar primera página y elipsis izquierda si es necesario
    if (start > 1) {
      pages.push({ kind: 'page', page: 1, key: 'page-1' });
      if (start > 2) {
        pages.push({ kind: 'ellipsis', key: 'ellipsis-left' });
      }
    }

    // Agregar páginas del rango
    for (let i = start; i <= end; i++) {
      pages.push({ kind: 'page', page: i, key: `page-${i}` });
    }

    // Agregar elipsis derecha y última página si es necesario
    if (end < total) {
      if (end < total - 1) {
        pages.push({ kind: 'ellipsis', key: 'ellipsis-right' });
      }
      pages.push({ kind: 'page', page: total, key: `page-${total}` });
    }

    return pages;
  });

  // 🎯 MÉTODOS
  onPageChanged(page: number): void {
    const total = this.totalPages();

    // Validar que la página esté en rango
    if (page < 1 || page > total || page === this.currentPage()) {
      return;
    }

    this.pageChange.emit(page);
    if (this.scrollOnChange()) {
      this.scrollToTop();
    }
  }

  onItemsPerPageChanged(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const newItemsPerPage = parseInt(select.value, 10);
    if (isNaN(newItemsPerPage) || newItemsPerPage <= 0 || newItemsPerPage === this.itemsPerPage()) {
      return;
    }
    this.itemsPerPageChange.emit(newItemsPerPage);
    this.pageChange.emit(1); // Volver a la primera página
  }

  private scrollToTop(): void {
    if (!this.isBrowser || typeof window.scrollTo !== 'function') return;
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  // 🎨 Helper para estilos responsive (reactivo al viewportWidth)
  getMaxSizeResponsive(): number {
    if (!this.responsive()) return this.maxSize();

    const width = this.viewportWidth();

    // Mobile: mostrar menos números
    if (width < 640) {
      return 3;
    }
    // Tablet: mostrar cantidad media
    if (width < 1024) {
      return 5;
    }
    // Desktop: mostrar todos
    return this.maxSize();
  }

  // 🎨 Helper para botones de números
  getNumberButtonClass(isActive: boolean): string {
    const base =
      'min-w-[2.25rem] h-9 flex items-center justify-center text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 px-2 rounded-md cursor-pointer border-2';

    if (isActive) {
      return `${base} border-primary text-gray-900 font-semibold bg-white cursor-default`;
    }

    return `${base} border-transparent text-gray-500 hover:text-primary font-medium bg-transparent`;
  }

  // 🎨 Helper para botones Anterior/Siguiente
  getNavButtonClass(): string {
    return 'flex items-center justify-center text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 px-2 py-1 rounded-md text-gray-500 hover:text-primary cursor-pointer bg-transparent border border-transparent';
  }
}

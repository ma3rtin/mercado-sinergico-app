import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { escapeHtml } from './html';

export const CODIGO_PERFIL_INCOMPLETO = 'PERFIL_INCOMPLETO';

export function esErrorPerfilIncompleto(err: unknown): boolean {
  return (err as { error?: { code?: string } } | null)?.error?.code === CODIGO_PERFIL_INCOMPLETO;
}

function formatearListaCampos(campos: string[]): string {
  if (campos.length === 1) return campos[0];
  if (campos.length === 2) return `${campos[0]} y ${campos[1]}`;
  return `${campos.slice(0, -1).join(', ')} y ${campos[campos.length - 1]}`;
}

function esRutaRetornoSegura(url: string | undefined): url is string {
  return Boolean(
    url &&
      url.startsWith('/') &&
      !url.startsWith('//') &&
      url !== '/perfil' &&
      !url.startsWith('/perfil?')
  );
}

export function mostrarAvisoPerfilIncompleto(
  router: Router,
  camposFaltantes?: string[]
): Promise<void> {
  const textoCampos =
    camposFaltantes && camposFaltantes.length > 0
      ? `Para continuar con tu pedido, primero completá en tu perfil: <strong>${escapeHtml(formatearListaCampos(camposFaltantes))}</strong>.`
      : 'Para poder sumarte a un paquete y realizar pedidos, primero completá los campos obligatorios en tu perfil (teléfono, fecha de nacimiento y dirección de entrega).';

  return Swal.fire({
    title: '¡Faltan datos obligatorios!',
    html: `<p class="text-gray-600 mb-4">${textoCampos}</p>`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Completar perfil',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: 'var(--brand-secondary)',
    cancelButtonColor: 'var(--error)',
    customClass: {
      confirmButton: 'px-5 py-2.5 rounded-xl text-white font-bold transition-all shadow-md',
      cancelButton: 'px-5 py-2.5 rounded-xl text-white font-bold transition-all shadow-md',
    },
  }).then((result) => {
    if (result.isConfirmed) {
      const urlActual = router.url;
      if (esRutaRetornoSegura(urlActual)) {
        router.navigate(['/perfil'], { queryParams: { returnUrl: urlActual } });
      } else {
        router.navigate(['/perfil']);
      }
    }
  });
}

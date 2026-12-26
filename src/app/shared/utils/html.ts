/**
 * Escapa caracteres especiales de HTML para insertar texto dinámico de forma segura
 * dentro de templates HTML (por ejemplo `Swal.fire({ html })`, que no escapa
 * automáticamente a diferencia de `text` o `titleText`).
 */
export function escapeHtml(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) {
    return '';
  }

  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Permite únicamente URLs http(s) o rutas relativas simples (`/ruta`) para
 * atributos `src` en fragmentos HTML; ante cualquier otro esquema (como
 * `javascript:` o `data:`) devuelve el fallback.
 */
export function sanitizarUrlImagen(
  url: string | null | undefined,
  fallback = '/assets/images/placeholder-product.png'
): string {
  if (!url) return fallback;

  const limpia = url.trim();
  if (!limpia) return fallback;

  if (limpia.startsWith('/') && !limpia.startsWith('//')) {
    return limpia;
  }

  try {
    const parsed = new URL(limpia);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return limpia;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

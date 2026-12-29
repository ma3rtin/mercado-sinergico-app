import { escapeHtml, sanitizarUrlImagen } from './html';

describe('html utils', () => {
  describe('escapeHtml', () => {
    it('escapa etiquetas HTML para que se muestren literalmente', () => {
      const payload = '<img src=x onerror="alert(\'xss\')">&<script>alert(1)</script>';

      expect(escapeHtml(payload)).toBe(
        '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;&lt;script&gt;alert(1)&lt;/script&gt;'
      );
    });

    it('escapa cada uno de los cinco caracteres especiales de HTML', () => {
      expect(escapeHtml('&')).toBe('&amp;');
      expect(escapeHtml('<')).toBe('&lt;');
      expect(escapeHtml('>')).toBe('&gt;');
      expect(escapeHtml('"')).toBe('&quot;');
      expect(escapeHtml("'")).toBe('&#39;');
    });

    it('mantiene intacto texto normal y caracteres con tilde o eñe', () => {
      expect(escapeHtml('Paquete Energético Niño #1 - 50% OFF')).toBe(
        'Paquete Energético Niño #1 - 50% OFF'
      );
    });

    it('maneja null, undefined, string vacío y números sin fallar', () => {
      expect(escapeHtml(null)).toBe('');
      expect(escapeHtml(undefined)).toBe('');
      expect(escapeHtml('')).toBe('');
      expect(escapeHtml(123)).toBe('123');
    });
  });

  describe('sanitizarUrlImagen', () => {
    const fallback = '/assets/images/placeholder-product.png';

    it('acepta URLs https, http y rutas relativas simples', () => {
      expect(sanitizarUrlImagen('https://res.cloudinary.com/demo/img.webp', fallback)).toBe(
        'https://res.cloudinary.com/demo/img.webp'
      );
      expect(sanitizarUrlImagen('http://localhost:3000/img.png', fallback)).toBe(
        'http://localhost:3000/img.png'
      );
      expect(sanitizarUrlImagen('/assets/images/foto.png', fallback)).toBe(
        '/assets/images/foto.png'
      );
    });

    it('rechaza esquemas peligrosos o URLs inválidas y devuelve el fallback', () => {
      expect(sanitizarUrlImagen('javascript:alert(1)', fallback)).toBe(fallback);
      expect(sanitizarUrlImagen('data:text/html,<script>alert(1)</script>', fallback)).toBe(
        fallback
      );
      expect(sanitizarUrlImagen('//evil.example/img.png', fallback)).toBe(fallback);
      expect(sanitizarUrlImagen('   ', fallback)).toBe(fallback);
      expect(sanitizarUrlImagen(null, fallback)).toBe(fallback);
    });
  });
});

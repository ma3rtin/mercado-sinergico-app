import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import {
  CODIGO_PERFIL_INCOMPLETO,
  esErrorPerfilIncompleto,
  mostrarAvisoPerfilIncompleto,
} from './perfil-incompleto-alert';

describe('perfil-incompleto-alert', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('esErrorPerfilIncompleto detecta el código PERFIL_INCOMPLETO en err.error.code', () => {
    expect(esErrorPerfilIncompleto({ error: { code: CODIGO_PERFIL_INCOMPLETO } })).toBe(true);
    expect(esErrorPerfilIncompleto({ error: { code: 'OTRO_ERROR' } })).toBe(false);
    expect(esErrorPerfilIncompleto({ error: { message: 'Error genérico' } })).toBe(false);
    expect(esErrorPerfilIncompleto(null)).toBe(false);
  });

  it('mostrarAvisoPerfilIncompleto navega a /perfil con returnUrl cuando el usuario confirma', async () => {
    const router = { navigate: vi.fn(), url: '/mis-pedidos' } as unknown as Router;
    const fireSpy = vi
      .spyOn(Swal, 'fire')
      .mockResolvedValue({ isConfirmed: true } as any);

    await mostrarAvisoPerfilIncompleto(router, ['teléfono', 'dirección de entrega']);

    expect(fireSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: '¡Faltan datos obligatorios!',
        confirmButtonText: 'Completar perfil',
        html: expect.stringContaining('teléfono y dirección de entrega'),
      })
    );
    expect(router.navigate).toHaveBeenCalledWith(['/perfil'], {
      queryParams: { returnUrl: '/mis-pedidos' },
    });
  });

  it('mostrarAvisoPerfilIncompleto navega sin returnUrl si router.url no es seguro o es /perfil', async () => {
    const router = { navigate: vi.fn(), url: '/perfil' } as unknown as Router;
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as any);

    await mostrarAvisoPerfilIncompleto(router);

    expect(router.navigate).toHaveBeenCalledWith(['/perfil']);
  });

  it('mostrarAvisoPerfilIncompleto no navega si el usuario cancela', async () => {
    const router = { navigate: vi.fn(), url: '/paquete/14' } as unknown as Router;
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false } as any);

    await mostrarAvisoPerfilIncompleto(router);

    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('mostrarAvisoPerfilIncompleto escapa etiquetas HTML en los campos faltantes', async () => {
    const router = { navigate: vi.fn(), url: '/mis-pedidos' } as unknown as Router;
    const fireSpy = vi
      .spyOn(Swal, 'fire')
      .mockResolvedValue({ isConfirmed: false } as any);

    await mostrarAvisoPerfilIncompleto(router, ['<script>alert(1)</script>']);

    const call = fireSpy.mock.calls[0][0] as { html?: string };
    expect(call.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(call.html).not.toContain('<script>');
  });
});

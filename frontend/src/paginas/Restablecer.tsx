import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'
import { CLAVE_SESION, restablecer } from '../api/auth'
import { Exito, Tarjeta } from '../componentes/Base'
import { Campo, Formulario, Pagina } from '../componentes/Formulario'

export default function Restablecer() {
  const token = useLocation().hash.slice(1)
  const consultas = useQueryClient()
  const cambio = useMutation({
    mutationFn: (clave: string) => restablecer(token, clave),
    // Si había una sesión abierta de esta cuenta, el servidor ya la cerró
    onSuccess: () => consultas.invalidateQueries({ queryKey: CLAVE_SESION }),
  })

  return (
    <Pagina titulo="Elegir una clave nueva">
      {cambio.isSuccess ? (
        <Exito>
          {cambio.data.mensaje}.{' '}
          <Link to="/entrar" className="font-bold underline">
            Iniciar sesión
          </Link>
        </Exito>
      ) : (
        <>
          {token ? (
            <Tarjeta className="[&_button[type=submit]]:w-full">
            <Formulario
              boton="Cambiar clave"
              enviando={cambio.isPending}
              error={cambio.error}
              alEnviar={(datos) => cambio.mutate(String(datos.get('clave')))}
            >
              <Campo
                etiqueta="Clave nueva (8 caracteres o más)"
                name="clave"
                type="password"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
              />
            </Formulario>
            </Tarjeta>
          ) : (
            <p>A este enlace le falta el código.</p>
          )}
          <p className="mt-4">
            <Link to="/recuperar" className="inline-flex min-h-11 items-center text-cancha underline underline-offset-4">
              Pedir un enlace nuevo
            </Link>
          </p>
        </>
      )}
    </Pagina>
  )
}

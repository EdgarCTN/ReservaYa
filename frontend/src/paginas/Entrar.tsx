import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { CLAVE_SESION, entrar } from '../api/auth'
import { Tarjeta } from '../componentes/Base'
import { Campo, Formulario, Pagina } from '../componentes/Formulario'

export default function Entrar() {
  const consultas = useQueryClient()
  const acceso = useMutation({
    mutationFn: entrar,
    onSuccess: async (usuario) => {
      // Cancela una consulta de sesión en curso para que no pise el resultado
      await consultas.cancelQueries({ queryKey: CLAVE_SESION })
      consultas.setQueryData(CLAVE_SESION, usuario)
    },
  })

  return (
    <Pagina titulo="Iniciar sesión">
      <Tarjeta className="[&_button[type=submit]]:w-full">
      <Formulario
        boton="Iniciar sesión"
        enviando={acceso.isPending}
        error={acceso.error}
        alEnviar={(datos) =>
          acceso.mutate({ correo: String(datos.get('correo')), clave: String(datos.get('clave')) })
        }
      >
        <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" />
        <Campo etiqueta="Clave" name="clave" type="password" autoComplete="current-password" />
      </Formulario>
      </Tarjeta>
      <p className="mt-4">
        <Link to="/recuperar" className="inline-flex min-h-11 items-center text-cancha underline underline-offset-4">
          Olvidé mi clave
        </Link>
      </p>
    </Pagina>
  )
}

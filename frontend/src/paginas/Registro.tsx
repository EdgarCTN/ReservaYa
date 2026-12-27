import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CLAVE_SESION, registrar } from '../api/auth'
import { Tarjeta } from '../componentes/Base'
import { Campo, Formulario, Pagina } from '../componentes/Formulario'

export default function Registro() {
  const consultas = useQueryClient()
  const alta = useMutation({
    mutationFn: registrar,
    onSuccess: async (usuario) => {
      await consultas.cancelQueries({ queryKey: CLAVE_SESION })
      consultas.setQueryData(CLAVE_SESION, usuario)
    },
  })

  return (
    <Pagina titulo="Crear cuenta">
      <Tarjeta className="[&_button[type=submit]]:w-full">
      <Formulario
        boton="Crear cuenta"
        enviando={alta.isPending}
        error={alta.error}
        alEnviar={(datos) =>
          alta.mutate({
            nombre: String(datos.get('nombre')),
            correo: String(datos.get('correo')),
            clave: String(datos.get('clave')),
            quiere_publicar: datos.has('quiere_publicar'),
          })
        }
      >
        <Campo etiqueta="Nombre" name="nombre" minLength={2} maxLength={120} autoComplete="name" />
        <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" />
        <Campo
          etiqueta="Clave (8 caracteres o más)"
          name="clave"
          type="password"
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
        />
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" name="quiere_publicar" className="size-5 accent-cancha" />
          Quiero publicar mis espacios
        </label>
      </Formulario>
      </Tarjeta>
    </Pagina>
  )
}

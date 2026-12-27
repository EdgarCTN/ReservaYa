import { useMutation } from '@tanstack/react-query'
import { recuperar } from '../api/auth'
import { Exito, Tarjeta } from '../componentes/Base'
import { Campo, Formulario, Pagina } from '../componentes/Formulario'

export default function Recuperar() {
  const pedido = useMutation({ mutationFn: recuperar })

  return (
    <Pagina titulo="Recuperar clave">
      {pedido.isSuccess ? (
        <Exito>
          {pedido.data.mensaje}. Vence en 30 minutos.
          Revisa también la carpeta de spam.
        </Exito>
      ) : (
        <Tarjeta className="[&_button[type=submit]]:w-full">
        <Formulario
          boton="Enviar enlace"
          enviando={pedido.isPending}
          error={pedido.error}
          alEnviar={(datos) => pedido.mutate(String(datos.get('correo')))}
        >
          <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" />
        </Formulario>
        </Tarjeta>
      )}
    </Pagina>
  )
}

import { useMutation } from '@tanstack/react-query'
import { recuperar } from '../api/auth'
import { Campo, Formulario, Pagina } from '../componentes/Formulario'

export default function Recuperar() {
  const pedido = useMutation({ mutationFn: recuperar })

  return (
    <Pagina titulo="Recuperar clave">
      {pedido.isSuccess ? (
        <p role="status">
          {pedido.data.mensaje}. Vence en 30 minutos.
          Revisa también la carpeta de spam.
        </p>
      ) : (
        <Formulario
          boton="Enviar enlace"
          enviando={pedido.isPending}
          error={pedido.error}
          alEnviar={(datos) => pedido.mutate(String(datos.get('correo')))}
        >
          <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" />
        </Formulario>
      )}
    </Pagina>
  )
}

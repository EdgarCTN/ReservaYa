import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { crearBloqueo, listarBloqueos, quitarBloqueo } from '../../api/espacios'
import { desdeLima, enLima } from '../../horaLima'
import { Campo, Formulario } from '../Formulario'
import { AvisoError, Entrada, Tarjeta } from '../Base'
import { ESTILO_BOTON_PELIGRO } from '../estilos'

export default function Bloqueos({ id }: { id: number }) {
  const consultas = useQueryClient()
  const clave = ['bloqueos', id]
  const bloqueos = useQuery({ queryKey: clave, queryFn: () => listarBloqueos(id) })
  const refrescar = () => consultas.invalidateQueries({ queryKey: clave })
  const alta = useMutation({
    mutationFn: (datos: FormData) =>
      crearBloqueo(id, {
        inicio: desdeLima(String(datos.get('inicio'))),
        fin: desdeLima(String(datos.get('fin'))),
        motivo: String(datos.get('motivo')),
      }),
    onSuccess: refrescar,
  })
  const baja = useMutation({
    mutationFn: (bloqueo: number) => quitarBloqueo(id, bloqueo),
    onSuccess: refrescar,
  })

  return (
    <Tarjeta className="space-y-3">
      <h2 className="text-xl font-bold">Bloqueos</h2>
      <p>Fechas en hora de Lima en las que no se podrá reservar.</p>
      {bloqueos.isError && <AvisoError>{bloqueos.error.message}</AvisoError>}
      <ul className="divide-y divide-borde">
        {bloqueos.data?.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="break-words">
              {enLima(b.inicio)} a {enLima(b.fin)}
              {b.motivo && `: ${b.motivo}`}
            </span>
            <button type="button" className={ESTILO_BOTON_PELIGRO} onClick={() => baja.mutate(b.id)}>
              Quitar bloqueo
            </button>
          </li>
        ))}
      </ul>
      {baja.error && <AvisoError>{baja.error.message}</AvisoError>}
      <Formulario boton="Bloquear" enviando={alta.isPending} error={alta.error}
        alEnviar={(datos) => alta.mutate(datos)}>
        <Campo etiqueta="Inicio del bloqueo" name="inicio" type="datetime-local" />
        <Campo etiqueta="Fin del bloqueo" name="fin" type="datetime-local" />
        <Entrada etiqueta="Motivo (opcional)" name="motivo" maxLength={200} />
      </Formulario>
    </Tarjeta>
  )
}

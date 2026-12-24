import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { crearBloqueo, listarBloqueos, quitarBloqueo } from '../../api/espacios'
import { desdeLima, enLima } from '../../horaLima'
import { Campo, Formulario } from '../Formulario'
import { CONTROL } from './estilos'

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
    <section className="space-y-3">
      <h2 className="text-xl font-bold">Bloqueos</h2>
      <p>Fechas en hora de Lima en las que no se podrá reservar.</p>
      {bloqueos.isError && <p role="alert" className="text-aviso">{bloqueos.error.message}</p>}
      <ul className="space-y-2">
        {bloqueos.data?.map((b) => (
          <li key={b.id}>
            {enLima(b.inicio)} a {enLima(b.fin)}
            {b.motivo && `: ${b.motivo}`}{' '}
            <button type="button" className="underline" onClick={() => baja.mutate(b.id)}>
              Quitar bloqueo
            </button>
          </li>
        ))}
      </ul>
      {baja.error && <p role="alert" className="text-aviso">{baja.error.message}</p>}
      <Formulario boton="Bloquear" enviando={alta.isPending} error={alta.error}
        alEnviar={(datos) => alta.mutate(datos)}>
        <Campo etiqueta="Inicio del bloqueo" name="inicio" type="datetime-local" />
        <Campo etiqueta="Fin del bloqueo" name="fin" type="datetime-local" />
        <label className="block">
          Motivo (opcional)
          <input name="motivo" className={CONTROL} maxLength={200} />
        </label>
      </Formulario>
    </section>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { misEspacios } from '../../api/espacios'
import * as api from '../../api/reservas'
import { CONTROL } from '../../componentes/espacio/estilos'
import { Campo, Formulario, Pagina } from '../../componentes/Formulario'
import Confirmar from '../../componentes/reserva/Confirmar'
import { enLima, hoyEnLima, textoHora } from '../../horaLima'

const CLAVE = 'reservas-recibidas'

function DatosPago() {
  const consultas = useQueryClient()
  const datos = useQuery({ queryKey: ['datos-pago'], queryFn: api.verDatosPago })
  const guardado = useMutation({
    mutationFn: api.guardarDatosPago,
    onSuccess: (nuevo) => consultas.setQueryData(['datos-pago'], nuevo),
  })
  if (!datos.data) return null

  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">Datos de pago</h2>
      <p>Los ven los clientes que tienen una reserva por pagar.</p>
      <Formulario boton="Guardar datos de pago" enviando={guardado.isPending}
        error={guardado.error} alEnviar={(f) => guardado.mutate(String(f.get('datos_pago')))}>
        <Campo etiqueta="Número de Yape o cuenta" name="datos_pago" maxLength={300}
          defaultValue={datos.data.datos_pago} />
      </Formulario>
      {guardado.isSuccess && <p role="status">Guardado</p>}
    </section>
  )
}

function Presencial() {
  const consultas = useQueryClient()
  const espacios = useQuery({ queryKey: ['mis-espacios'], queryFn: misEspacios })
  const alta = useMutation({
    mutationFn: api.reservarPresencial,
    onSuccess: () => consultas.invalidateQueries({ queryKey: [CLAVE] }),
  })
  const publicados = espacios.data?.filter((e) => e.estado === 'aprobado') ?? []

  function selectorHora(nombre: string, etiqueta: string, primera: number) {
    return (
      <label className="block">
        <span className="mb-1 block font-bold">{etiqueta}</span>
        <select name={nombre} className={CONTROL}>
          {Array.from({ length: 24 }, (_, i) => i + primera).map((h) => (
            <option key={h} value={h}>{textoHora(h)}</option>
          ))}
        </select>
      </label>
    )
  }

  return (
    <details>
      <summary className="cursor-pointer text-xl font-bold">Registrar reserva presencial</summary>
      {publicados.length === 0 ? (
        <p className="mt-3">Necesitas un espacio publicado.</p>
      ) : (
        <div className="mt-3 space-y-3">
          <Formulario boton="Registrar" enviando={alta.isPending} error={alta.error}
            alEnviar={(f) =>
              alta.mutate({
                espacio_id: Number(f.get('espacio_id')),
                nombre_contacto: String(f.get('nombre_contacto')),
                fecha: String(f.get('fecha')),
                hora_inicio: Number(f.get('hora_inicio')),
                hora_fin: Number(f.get('hora_fin')),
              })
            }>
            <label className="block">
              <span className="mb-1 block font-bold">Espacio</span>
              <select name="espacio_id" className={CONTROL}>
                {publicados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </label>
            <Campo etiqueta="Nombre de quien reserva" name="nombre_contacto" minLength={2}
              maxLength={120} />
            <Campo etiqueta="Fecha" name="fecha" type="date" defaultValue={hoyEnLima()}
              min={hoyEnLima()} />
            {selectorHora('hora_inicio', 'Desde', 0)}
            {selectorHora('hora_fin', 'Hasta', 1)}
          </Formulario>
          {alta.isSuccess && <p role="status">Reserva registrada: S/ {alta.data.precio_total}</p>}
        </div>
      )}
    </details>
  )
}

function Fila({ reserva }: { reserva: api.ReservaDueno }) {
  const consultas = useQueryClient()
  const refrescar = () => consultas.invalidateQueries({ queryKey: [CLAVE] })
  const accion = useMutation({
    mutationFn: (cual: 'aprobar' | 'cancelar') => api.revisar(reserva.id, cual),
    onSettled: refrescar,
  })
  const rechazo = useMutation({
    mutationFn: (motivo: string) => api.rechazar(reserva.id, motivo),
    onSettled: refrescar,
  })
  const enRevision = reserva.estado === 'en_revision'

  return (
    <li className="space-y-2 py-4">
      <p className="font-bold">{reserva.espacio}: {reserva.cliente}</p>
      <p>{enLima(reserva.inicio)} a {enLima(reserva.fin)}</p>
      <p>
        S/ {reserva.precio_total}. {api.NOMBRE_RESERVA[reserva.estado]}
        {reserva.presencial && ' (presencial)'}
      </p>
      {Number(reserva.monto_reembolso) > 0 && (
        <p className="text-aviso">Debes devolver S/ {reserva.monto_reembolso}.</p>
      )}
      {reserva.tiene_comprobante && (
        <>
          <p>{reserva.metodo}, operación {reserva.numero_operacion}</p>
          <a href={api.rutaComprobante(reserva.id)} target="_blank" rel="noreferrer">
            <img src={api.rutaComprobante(reserva.id)} loading="lazy"
              alt={`Comprobante de ${reserva.cliente}`} className="max-h-64 rounded-md" />
          </a>
        </>
      )}
      <Link to={`/reclamos?reserva=${reserva.id}`} className="block underline">
        Reportar un problema
      </Link>
      {accion.error && <p role="alert" className="text-aviso">{accion.error.message}</p>}
      {enRevision && (
        <>
          <button type="button" className="rounded-md bg-cancha px-4 py-2 font-bold text-white"
            disabled={accion.isPending} onClick={() => accion.mutate('aprobar')}>
            Aprobar pago
          </button>
          <Formulario boton="Rechazar" enviando={rechazo.isPending} error={rechazo.error}
            alEnviar={(f) => rechazo.mutate(String(f.get(`motivo-${reserva.id}`)))}>
            <Campo etiqueta="Motivo del rechazo" name={`motivo-${reserva.id}`} minLength={3}
              maxLength={200} />
          </Formulario>
        </>
      )}
      {reserva.reembolso_si_cancela != null && (
        <div>
          <Confirmar accion="Cancelar reserva"
            aviso="Si el cliente ya pagó, tendrás que devolverle todo."
            enviando={accion.isPending} error={null}
            alConfirmar={() => accion.mutate('cancelar')} />
        </div>
      )}
    </li>
  )
}

export default function ReservasRecibidas() {
  const [estado, setEstado] = useState('')
  const reservas = useQuery({
    queryKey: [CLAVE, estado],
    queryFn: () => api.reservasRecibidas(estado),
    refetchInterval: 60_000,
  })

  return (
    <Pagina titulo="Reservas recibidas">
      <div className="space-y-8">
        <DatosPago />
        <Presencial />
        <section>
          <label className="block">
            <span className="mb-1 block font-bold">Mostrar</span>
            <select className={CONTROL} value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todas</option>
              {Object.entries(api.NOMBRE_RESERVA).map(([valor, nombre]) => (
                <option key={valor} value={valor}>{nombre}</option>
              ))}
            </select>
          </label>
          {reservas.isPending && <p className="mt-3">Cargando</p>}
          {reservas.isError && (
            <p role="alert" className="mt-3 text-aviso">{reservas.error.message}</p>
          )}
          {reservas.data?.length === 0 && <p className="mt-3">No hay reservas.</p>}
          <ul className="divide-y divide-tinta/20">
            {reservas.data?.map((r) => <Fila key={r.id} reserva={r} />)}
          </ul>
        </section>
      </div>
    </Pagina>
  )
}

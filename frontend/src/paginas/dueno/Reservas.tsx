import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { misEspacios } from '../../api/espacios'
import * as api from '../../api/reservas'
import { AvisoError, Cargando, EstadoVacio, Etiqueta, Exito, Selector, Tarjeta } from '../../componentes/Base'
import {
  ESTILO_BOTON,
  ESTILO_BOTON_SECUNDARIO,
  ESTILO_TARJETA,
} from '../../componentes/estilos'
import { Campo, Formulario, Pagina } from '../../componentes/Formulario'
import Confirmar from '../../componentes/reserva/Confirmar'
import { enLima, hoyEnLima, textoHora } from '../../horaLima'

const CLAVE = 'reservas-recibidas'
const TONOS = {
  pendiente_pago: 'pendiente',
  en_revision: 'pendiente',
  confirmada: 'bien',
  rechazada: 'mal',
  cancelada: 'neutro',
  vencida: 'neutro',
} as const satisfies Record<api.EstadoReserva, string>

function DatosPago() {
  const consultas = useQueryClient()
  const datos = useQuery({ queryKey: ['datos-pago'], queryFn: api.verDatosPago })
  const guardado = useMutation({
    mutationFn: api.guardarDatosPago,
    onSuccess: (nuevo) => consultas.setQueryData(['datos-pago'], nuevo),
  })
  if (!datos.data) return null

  return (
    <Tarjeta className="space-y-3">
      <h2 className="text-xl font-bold">Datos de pago</h2>
      <p>Los ven los clientes que tienen una reserva por pagar.</p>
      <Formulario boton="Guardar datos de pago" enviando={guardado.isPending}
        error={guardado.error} alEnviar={(f) => guardado.mutate(String(f.get('datos_pago')))}>
        <Campo etiqueta="Número de Yape o cuenta" name="datos_pago" maxLength={300}
          defaultValue={datos.data.datos_pago} />
      </Formulario>
      {guardado.isSuccess && <Exito>Guardado</Exito>}
    </Tarjeta>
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
      <Selector etiqueta={etiqueta} name={nombre}>
        {Array.from({ length: 24 }, (_, i) => i + primera).map((h) => (
          <option key={h} value={h}>{textoHora(h)}</option>
        ))}
      </Selector>
    )
  }

  return (
    <details className={`${ESTILO_TARJETA} p-5`}>
      <summary className="min-h-11 py-2 text-lg font-bold">Registrar reserva presencial</summary>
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
            <Selector etiqueta="Espacio" name="espacio_id">
              {publicados.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </Selector>
            <Campo etiqueta="Nombre de quien reserva" name="nombre_contacto" minLength={2}
              maxLength={120} />
            <Campo etiqueta="Fecha" name="fecha" type="date" defaultValue={hoyEnLima()}
              min={hoyEnLima()} />
            {selectorHora('hora_inicio', 'Desde', 0)}
            {selectorHora('hora_fin', 'Hasta', 1)}
          </Formulario>
          {alta.isSuccess && <Exito>Reserva registrada: S/ {alta.data.precio_total}</Exito>}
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
    <li className={`${ESTILO_TARJETA} space-y-3 p-4 sm:p-5 ${enRevision ? 'border-l-4 border-l-ambar' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-lg font-bold break-words">{reserva.espacio}: {reserva.cliente}</p>
        <Etiqueta tono={TONOS[reserva.estado]}>{api.NOMBRE_RESERVA[reserva.estado]}</Etiqueta>
      </div>
      <div>
        <p>{enLima(reserva.inicio)} a {enLima(reserva.fin)}</p>
        <p className="font-bold">
          S/ {reserva.precio_total}
          {reserva.presencial && ' (presencial)'}
        </p>
      </div>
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
      {accion.error && <AvisoError>{accion.error.message}</AvisoError>}
      {enRevision && (
        <div className="space-y-4 border-t border-borde pt-3">
          <button type="button" className={ESTILO_BOTON}
            disabled={accion.isPending} onClick={() => accion.mutate('aprobar')}>
            Aprobar pago
          </button>
          <Formulario boton="Rechazar" estiloBoton={ESTILO_BOTON_SECUNDARIO}
            enviando={rechazo.isPending} error={rechazo.error}
            alEnviar={(f) => rechazo.mutate(String(f.get(`motivo-${reserva.id}`)))}>
            <Campo etiqueta="Motivo del rechazo" name={`motivo-${reserva.id}`} minLength={3}
              maxLength={200} />
          </Formulario>
        </div>
      )}
      <Link to={`/reclamos?reserva=${reserva.id}`}
        className="inline-flex min-h-11 items-center text-cancha underline underline-offset-4">
        Reportar un problema
      </Link>
      {reserva.reembolso_si_cancela != null && (
        <div className="border-t border-borde pt-3">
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
    <Pagina titulo="Reservas recibidas" ancho="amplio">
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_22rem]">
        <section className="space-y-4">
          <Selector etiqueta="Mostrar" name="estado" value={estado}
            onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(api.NOMBRE_RESERVA).map(([valor, nombre]) => (
              <option key={valor} value={valor}>{nombre}</option>
            ))}
          </Selector>
          {reservas.isPending && <Cargando />}
          {reservas.isError && <AvisoError>{reservas.error.message}</AvisoError>}
          {reservas.data?.length === 0 && <EstadoVacio titulo="No hay reservas." />}
          <ul className="space-y-4">
            {/* Los pagos por revisar van primero */}
            {[...(reservas.data ?? [])]
              .sort((a, b) => Number(b.estado === 'en_revision') - Number(a.estado === 'en_revision'))
              .map((r) => <Fila key={r.id} reserva={r} />)}
          </ul>
        </section>
        <div className="space-y-4">
          <DatosPago />
          <Presencial />
        </div>
      </div>
    </Pagina>
  )
}

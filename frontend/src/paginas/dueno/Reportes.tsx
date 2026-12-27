import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { verReporte, type Cifras } from '../../api/panel'
import { CONTROL } from '../../componentes/espacio/estilos'
import FiltroEspacio from '../../componentes/espacio/FiltroEspacio'
import { Pagina } from '../../componentes/Formulario'
import { hoyEnLima, sumarDias } from '../../horaLima'

function mesActual() {
  const primero = `${hoyEnLima().slice(0, 8)}01`
  // Sumar 31 días siempre cae en el mes siguiente; se retrocede hasta su víspera
  const siguiente = `${sumarDias(primero, 31).slice(0, 8)}01`
  return { desde: primero, hasta: sumarDias(siguiente, -1) }
}

export default function Reportes() {
  const [rango, setRango] = useState(mesActual)
  const [espacio, setEspacio] = useState('')
  const reporte = useQuery({
    queryKey: ['reporte', rango, espacio],
    queryFn: () => verReporte(rango.desde, rango.hasta, espacio),
    enabled: !!rango.desde && !!rango.hasta,
  })

  const fila = (nombre: string, c: Cifras) => (
    <tr key={nombre} className="border-t border-tinta/20">
      <th scope="row" className="py-2 pr-3 text-left font-bold">{nombre}</th>
      <td className="pr-3">{c.reservas}</td>
      <td className="pr-3">{c.horas_reservadas} de {c.horas_disponibles}</td>
      <td className="pr-3">{c.ocupacion}%</td>
      <td className="whitespace-nowrap">S/ {c.ingresos}</td>
    </tr>
  )

  return (
    <Pagina titulo="Reportes">
      <div className="grid grid-cols-2 gap-3">
        {(['desde', 'hasta'] as const).map((campo) => (
          <label key={campo} className="block">
            <span className="mb-1 block font-bold first-letter:uppercase">{campo}</span>
            <input type="date" className={CONTROL} value={rango[campo]}
              onChange={(e) => setRango({ ...rango, [campo]: e.target.value })} />
          </label>
        ))}
      </div>
      <div className="mt-3">
        <FiltroEspacio valor={espacio} alCambiar={setEspacio} />
      </div>
      {reporte.isError && <p role="alert" className="mt-4 text-aviso">{reporte.error.message}</p>}
      {reporte.data && (
        <>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left">
                  <th className="pr-3">Espacio</th>
                  <th className="pr-3">Reservas</th>
                  <th className="pr-3">Horas</th>
                  <th className="pr-3">Ocupación</th>
                  <th>Ingresos</th>
                </tr>
              </thead>
              <tbody>
                {reporte.data.espacios.map((e) => fila(e.espacio, e))}
                {fila('Total', reporte.data.total)}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-sm">
            Ingresos de reservas confirmadas más lo no devuelto de las canceladas. La ocupación
            usa tu horario actual.
          </p>
        </>
      )}
    </Pagina>
  )
}

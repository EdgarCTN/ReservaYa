import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { consultarSalud } from '../api/salud'
import { ESTILO_BOTON } from '../componentes/Formulario'

export default function Inicio() {
  const salud = useQuery({ queryKey: ['salud'], queryFn: consultarSalud, retry: 1 })

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-4xl font-bold leading-tight sm:text-5xl">
        Alquila canchas, salas, estudios y locales por horas
      </h1>
      <p className="mt-4 text-lg">Busca por distrito, fecha y hora, y reserva en línea.</p>
      <Link to="/buscar" className={`${ESTILO_BOTON} mt-6 inline-block`}>
        Buscar espacios
      </Link>
      <p role="status" className="mt-10 border-t border-tinta/20 pt-4">
        {salud.isPending && 'Comprobando la conexión con el servidor'}
        {salud.isSuccess && 'Servidor conectado'}
        {salud.isError && (
          <span className="text-aviso">
            No hay conexión con el servidor. Revisa que el backend esté encendido y recarga.
          </span>
        )}
      </p>
    </main>
  )
}

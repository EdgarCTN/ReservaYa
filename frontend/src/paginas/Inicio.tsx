import { useQuery } from '@tanstack/react-query'
import { consultarSalud } from '../api/salud'

export default function Inicio() {
  const salud = useQuery({ queryKey: ['salud'], queryFn: consultarSalud, retry: 1 })

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="text-lg font-bold text-cancha">ReservaYa</p>
      <h1 className="mt-10 text-4xl font-bold leading-tight sm:text-5xl">
        Alquila canchas, salas, estudios y locales por horas
      </h1>
      <p className="mt-4 text-lg">
        Estamos construyendo la plataforma. Pronto podrás buscar por distrito, fecha y hora.
      </p>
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

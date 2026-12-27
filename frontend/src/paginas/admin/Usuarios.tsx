import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import { useSesion } from '../../api/auth'
import { CONTROL } from '../../componentes/espacio/estilos'
import Confirmar from '../../componentes/reserva/Confirmar'

function Fila({ usuario }: { usuario: api.UsuarioAdmin }) {
  const yo = useSesion().data
  const consultas = useQueryClient()
  const refrescar = () => consultas.invalidateQueries({ queryKey: ['admin-usuarios'] })
  const aprobacion = useMutation({
    mutationFn: (aprobado: boolean) => api.aprobarDueno(usuario.id, aprobado),
    onSuccess: refrescar,
  })
  const estado = useMutation({
    mutationFn: (activo: boolean) => api.activarUsuario(usuario.id, activo),
    onSuccess: refrescar,
  })
  const esDueno = usuario.rol === 'dueno'
  const error = aprobacion.error ?? estado.error

  return (
    <li className="space-y-1 py-3">
      <p className="font-bold">{usuario.nombre}</p>
      <p className="break-words">
        {usuario.correo}. {usuario.rol === 'dueno' ? 'Dueño' : usuario.rol}
        {esDueno && (usuario.dueno_aprobado ? ', aprobado' : ', sin aprobar')}
        {!usuario.activo && ', desactivado'}
      </p>
      <div className="flex flex-wrap gap-4">
        {esDueno && (
          <button type="button" className="underline" disabled={aprobacion.isPending}
            onClick={() => aprobacion.mutate(!usuario.dueno_aprobado)}>
            {usuario.dueno_aprobado ? 'Quitar aprobación' : 'Aprobar dueño'}
          </button>
        )}
        {usuario.id !== yo?.id &&
          (usuario.activo ? (
            <Confirmar accion="Desactivar cuenta"
              aviso="Se cerrará su sesión y sus espacios dejarán de mostrarse."
              enviando={estado.isPending} error={null}
              alConfirmar={() => estado.mutate(false)} />
          ) : (
            <button type="button" className="underline" onClick={() => estado.mutate(true)}>
              Reactivar cuenta
            </button>
          ))}
      </div>
      {error && <p role="alert" className="text-aviso">{error.message}</p>}
    </li>
  )
}

export default function Usuarios() {
  const [buscado, setBuscado] = useState('')
  const [porAprobar, setPorAprobar] = useState(false)
  const filtros = new URLSearchParams({ por_aprobar: String(porAprobar) })
  if (buscado) filtros.set('q', buscado)
  const lista = useQuery({
    queryKey: ['admin-usuarios', filtros.toString()],
    queryFn: () => api.usuarios(filtros.toString()),
  })

  return (
    <>
      <label className="block">
        <span className="mb-1 block font-bold">Buscar por nombre o correo</span>
        <input type="search" className={CONTROL} value={buscado}
          onChange={(e) => setBuscado(e.target.value)} />
      </label>
      <label className="mt-2 flex gap-2">
        <input type="checkbox" checked={porAprobar}
          onChange={(e) => setPorAprobar(e.target.checked)} />
        Solo dueños por aprobar
      </label>
      {lista.isError && <p role="alert" className="text-aviso">{lista.error.message}</p>}
      {lista.data?.length === 0 && <p className="mt-3">No hay usuarios con ese filtro.</p>}
      <ul className="divide-y divide-tinta/20">
        {lista.data?.map((u) => <Fila key={u.id} usuario={u} />)}
      </ul>
    </>
  )
}

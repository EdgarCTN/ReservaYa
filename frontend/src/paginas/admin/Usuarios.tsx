import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import * as api from '../../api/admin'
import { useSesion } from '../../api/auth'
import { AvisoError, Entrada, EstadoVacio, Etiqueta } from '../../componentes/Base'
import { ESTILO_BOTON, ESTILO_BOTON_SECUNDARIO, ESTILO_TARJETA } from '../../componentes/estilos'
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
    <li className={`${ESTILO_TARJETA} space-y-3 p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold break-words">{usuario.nombre}</p>
          <p className="break-words text-suave">
            {usuario.correo}. {esDueno ? 'Dueño' : usuario.rol}
          </p>
        </div>
        <div className="flex gap-2">
          {esDueno && (
            <Etiqueta tono={usuario.dueno_aprobado ? 'bien' : 'pendiente'}>
              {usuario.dueno_aprobado ? 'aprobado' : 'sin aprobar'}
            </Etiqueta>
          )}
          {!usuario.activo && <Etiqueta tono="mal">desactivado</Etiqueta>}
        </div>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {esDueno && (
          <button type="button"
            className={usuario.dueno_aprobado ? ESTILO_BOTON_SECUNDARIO : ESTILO_BOTON}
            disabled={aprobacion.isPending}
            onClick={() => aprobacion.mutate(!usuario.dueno_aprobado)}>
            {usuario.dueno_aprobado ? 'Quitar aprobación' : 'Aprobar dueño'}
          </button>
        )}
        {usuario.id !== yo?.id && (
          <div className="ml-auto">
            {usuario.activo ? (
              <Confirmar accion="Desactivar cuenta"
                aviso="Se cerrará su sesión y sus espacios dejarán de mostrarse."
                enviando={estado.isPending} error={null}
                alConfirmar={() => estado.mutate(false)} />
            ) : (
              <button type="button" className={ESTILO_BOTON_SECUNDARIO}
                onClick={() => estado.mutate(true)}>
                Reactivar cuenta
              </button>
            )}
          </div>
        )}
      </div>
      {error && <AvisoError>{error.message}</AvisoError>}
    </li>
  )
}

const pendiente = (u: api.UsuarioAdmin) => Number(u.rol === 'dueno' && !u.dueno_aprobado)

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
      <Entrada etiqueta="Buscar por nombre o correo" name="q" type="search" value={buscado}
        onChange={(e) => setBuscado(e.target.value)} />
      <label className="my-2 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 accent-cancha" checked={porAprobar}
          onChange={(e) => setPorAprobar(e.target.checked)} />
        Solo dueños por aprobar
      </label>
      {lista.isError && <AvisoError>{lista.error.message}</AvisoError>}
      {lista.data?.length === 0 && <EstadoVacio titulo="No hay usuarios con ese filtro." />}
      <ul className="space-y-3">
        {/* Primero los dueños que esperan aprobación */}
        {[...(lista.data ?? [])]
          .sort((a, b) => pendiente(b) - pendiente(a))
          .map((u) => <Fila key={u.id} usuario={u} />)}
      </ul>
    </>
  )
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router'
import * as api from '../../api/espacios'
import Bloqueos from '../../componentes/espacio/Bloqueos'
import FormularioEspacio from '../../componentes/espacio/FormularioEspacio'
import Fotos from '../../componentes/espacio/Fotos'
import Tramos from '../../componentes/espacio/Tramos'
import { Pagina } from '../../componentes/Formulario'

export default function EditarEspacio() {
  const { id } = useParams()
  // La clave reinicia el formulario al pasar de crear a editar
  return <Editor key={id ?? 'nuevo'} id={id ? Number(id) : undefined} />
}

function Editor({ id }: { id?: number }) {
  const consultas = useQueryClient()
  const navegar = useNavigate()
  const categorias = useQuery({ queryKey: ['categorias'], queryFn: api.listarCategorias })
  const mios = useQuery({ queryKey: ['mis-espacios'], queryFn: api.misEspacios, enabled: !!id })
  // La ficha de un espacio publicado es pública: solo se edita si está en mi lista
  const esMio = !!mios.data?.some((e) => e.id === id)
  const espacio = useQuery({
    queryKey: ['espacio', id],
    queryFn: () => api.verEspacio(id!),
    enabled: esMio,
  })
  const guardado = useMutation({
    mutationFn: (datos: api.EspacioDatos) => api.guardarEspacio(datos, id),
    onSuccess: async (nuevo) => {
      consultas.setQueryData(['espacio', nuevo.id], nuevo)
      consultas.removeQueries({ queryKey: ['mis-espacios'], type: 'inactive' })
      if (id) await consultas.invalidateQueries({ queryKey: ['mis-espacios'] })
      else await navegar(`/mis-espacios/${nuevo.id}`)
    },
  })
  const error = categorias.error ?? mios.error ?? espacio.error
  const titulo = id ? 'Editar espacio' : 'Publicar un espacio'

  if (error) return <Pagina titulo={titulo}><p role="alert">{error.message}</p></Pagina>
  if (id && mios.data && !esMio) {
    return <Pagina titulo={titulo}><p>Ese espacio no está en tu lista.</p></Pagina>
  }
  if (!categorias.data || (id && !espacio.data)) {
    return <Pagina titulo={titulo}><p>Cargando</p></Pagina>
  }

  return (
    <Pagina titulo={titulo}>
      <div className="space-y-10">
        {espacio.data && <p>Estado: {api.NOMBRE_ESTADO[espacio.data.estado]}</p>}
        {espacio.data?.motivo_rechazo && (
          <p className="text-aviso">
            Motivo del rechazo: {espacio.data.motivo_rechazo}. Corrígelo y guarda para que se
            revise de nuevo.
          </p>
        )}
        <FormularioEspacio
          categorias={categorias.data}
          espacio={espacio.data}
          enviando={guardado.isPending}
          error={guardado.error}
          alGuardar={(datos) => guardado.mutate(datos)}
        />
        {id && guardado.isSuccess && <p role="status">Datos guardados</p>}
        {espacio.data && (
          <>
            <Fotos espacio={espacio.data} />
            <Tramos espacio={espacio.data} tipo="horarios" />
            <Tramos espacio={espacio.data} tipo="franjas" />
            <Bloqueos id={espacio.data.id} />
          </>
        )}
      </div>
    </Pagina>
  )
}

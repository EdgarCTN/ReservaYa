import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useSesion } from '../../api/auth'
import { misEspacios, NOMBRE_ESTADO } from '../../api/espacios'
import { Pagina } from '../../componentes/Formulario'
import { ESTILO_BOTON } from '../../componentes/estilos'

export default function MisEspacios() {
  const aprobado = useSesion().data?.dueno_aprobado
  const espacios = useQuery({ queryKey: ['mis-espacios'], queryFn: misEspacios })

  return (
    <Pagina titulo="Mis espacios">
      {aprobado ? (
        <Link to="nuevo" className={`${ESTILO_BOTON} inline-block`}>
          Publicar un espacio
        </Link>
      ) : (
        <p>Podrás publicar cuando un administrador apruebe tu cuenta de dueño.</p>
      )}
      {espacios.isPending && <p className="mt-6">Cargando</p>}
      {espacios.isError && (
        <p role="alert" className="mt-6 text-aviso">{espacios.error.message}</p>
      )}
      {espacios.data?.length === 0 && <p className="mt-6">Todavía no tienes espacios.</p>}
      <ul className="mt-6 divide-y divide-tinta/20">
        {espacios.data?.map((e) => (
          <li key={e.id} className="py-3">
            <Link to={String(e.id)} className="font-bold underline">{e.nombre}</Link>
            <p>
              {e.distrito}, S/ {e.precio_hora} por hora. {NOMBRE_ESTADO[e.estado]}
            </p>
          </li>
        ))}
      </ul>
    </Pagina>
  )
}

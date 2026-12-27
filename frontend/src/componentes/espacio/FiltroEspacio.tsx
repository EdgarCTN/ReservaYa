import { useQuery } from '@tanstack/react-query'
import { misEspacios } from '../../api/espacios'
import { CONTROL } from './estilos'

export default function FiltroEspacio(props: { valor: string; alCambiar: (v: string) => void }) {
  const espacios = useQuery({ queryKey: ['mis-espacios'], queryFn: misEspacios })
  return (
    <label className="block">
      <span className="mb-1 block font-bold">Espacio</span>
      <select className={CONTROL} value={props.valor}
        onChange={(e) => props.alCambiar(e.target.value)}>
        <option value="">Todos</option>
        {espacios.data?.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
      </select>
    </label>
  )
}

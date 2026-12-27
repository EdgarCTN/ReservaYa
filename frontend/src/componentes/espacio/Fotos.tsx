import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AvisoError, Tarjeta } from '../Base'
import { ESTILO_BOTON_PELIGRO } from '../estilos'
import { quitarFoto, subirFoto, type Espacio } from '../../api/espacios'

export default function Fotos({ espacio }: { espacio: Espacio }) {
  const consultas = useQueryClient()
  const refrescar = () => consultas.invalidateQueries({ queryKey: ['espacio', espacio.id] })
  const subida = useMutation({
    mutationFn: (archivo: File) => subirFoto(espacio.id, archivo),
    onSuccess: refrescar,
  })
  const borrado = useMutation({
    mutationFn: (foto: number) => quitarFoto(espacio.id, foto),
    onSuccess: refrescar,
  })
  const error = subida.error ?? borrado.error

  return (
    <Tarjeta className="space-y-3">
      <h2 className="text-xl font-bold">Fotos</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {espacio.fotos.map((foto, i) => (
          <li key={foto.id}>
            <img src={foto.url} alt={`Foto ${i + 1} de ${espacio.nombre}`}
              className="aspect-video w-full rounded-control object-cover" />
            <button type="button" className={`${ESTILO_BOTON_PELIGRO} mt-2 w-full`} disabled={borrado.isPending}
              onClick={() => borrado.mutate(foto.id)}>
              Quitar foto {i + 1}
            </button>
          </li>
        ))}
      </ul>
      <label className="block">
        <span className="mb-1 block font-bold">Agregar foto (JPG, PNG o WebP, hasta 5 MB y 8 fotos)</span>
        <input
          type="file"
          className="min-h-11 w-full file:mr-3 file:min-h-11 file:rounded-control file:border-0 file:bg-cancha-suave file:px-4 file:font-bold"
          accept="image/jpeg,image/png,image/webp"
          disabled={subida.isPending}
          onChange={(e) => {
            const archivo = e.target.files?.[0]
            if (archivo) subida.mutate(archivo)
            // Permite volver a elegir el mismo archivo después de un error
            e.target.value = ''
          }}
        />
      </label>
      {subida.isPending && <p role="status">Subiendo foto</p>}
      {error && <AvisoError>{error.message}</AvisoError>}
    </Tarjeta>
  )
}

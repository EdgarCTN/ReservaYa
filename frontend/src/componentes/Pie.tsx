import { CONTENEDOR } from './estilos'

// Sin enlaces: repetirían nombres que ya están en la cabecera
export default function Pie() {
  return (
    <footer className="mt-12 border-t border-borde">
      <div className={`${CONTENEDOR} py-6 text-sm text-suave`}>
        <p>Alquiler de espacios por horas en Perú. Las horas se muestran en hora de Lima.</p>
      </div>
    </footer>
  )
}

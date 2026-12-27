import { Link, Navigate, Route, Routes } from 'react-router'
import Diseno from './componentes/Diseno'
import { Pagina } from './componentes/Formulario'
import { RutaProtegida, SoloVisitantes } from './componentes/Rutas'
import Admin from './paginas/admin/Admin'
import Categorias from './paginas/admin/Categorias'
import AdminEspacios from './paginas/admin/Espacios'
import AdminReclamos from './paginas/admin/Reclamos'
import Usuarios from './paginas/admin/Usuarios'
import Buscar from './paginas/Buscar'
import Cuenta from './paginas/Cuenta'
import EditarEspacio from './paginas/dueno/EditarEspacio'
import Calendario from './paginas/dueno/Calendario'
import MisEspacios from './paginas/dueno/MisEspacios'
import Reportes from './paginas/dueno/Reportes'
import ReservasRecibidas from './paginas/dueno/Reservas'
import Entrar from './paginas/Entrar'
import FichaEspacio from './paginas/FichaEspacio'
import Inicio from './paginas/Inicio'
import Reclamos from './paginas/Reclamos'
import MisReservas from './paginas/MisReservas'
import Recuperar from './paginas/Recuperar'
import Registro from './paginas/Registro'
import Restablecer from './paginas/Restablecer'

export default function App() {
  return (
    <Routes>
      <Route element={<Diseno />}>
        <Route index element={<Inicio />} />
        <Route path="buscar" element={<Buscar />} />
        <Route path="espacios/:id" element={<FichaEspacio />} />
        <Route element={<RutaProtegida roles={['cliente']} />}>
          <Route path="mis-reservas" element={<MisReservas />} />
        </Route>
        <Route element={<RutaProtegida roles={['admin']} />}>
          <Route path="admin" element={<Admin />}>
            <Route index element={<Navigate to="usuarios" replace />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="espacios" element={<AdminEspacios />} />
            <Route path="categorias" element={<Categorias />} />
            <Route path="reclamos" element={<AdminReclamos />} />
          </Route>
        </Route>
        <Route element={<SoloVisitantes />}>
          <Route path="entrar" element={<Entrar />} />
          <Route path="registro" element={<Registro />} />
        </Route>
        <Route path="recuperar" element={<Recuperar />} />
        <Route path="restablecer" element={<Restablecer />} />
        <Route element={<RutaProtegida />}>
          <Route path="cuenta" element={<Cuenta />} />
          <Route path="reclamos" element={<Reclamos />} />
        </Route>
        <Route element={<RutaProtegida roles={['dueno']} />}>
          <Route path="mis-espacios" element={<MisEspacios />} />
          <Route path="mis-espacios/nuevo" element={<EditarEspacio />} />
          <Route path="mis-espacios/:id" element={<EditarEspacio />} />
          <Route path="reservas-recibidas" element={<ReservasRecibidas />} />
          <Route path="calendario" element={<Calendario />} />
          <Route path="reportes" element={<Reportes />} />
        </Route>
        <Route
          path="*"
          element={
            <Pagina titulo="Esta página no existe">
              <Link to="/" className="underline">
                Volver al inicio
              </Link>
            </Pagina>
          }
        />
      </Route>
    </Routes>
  )
}

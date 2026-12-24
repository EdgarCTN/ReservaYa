import { Link, Route, Routes } from 'react-router'
import Diseno from './componentes/Diseno'
import { Pagina } from './componentes/Formulario'
import { RutaProtegida, SoloVisitantes } from './componentes/Rutas'
import Cuenta from './paginas/Cuenta'
import Entrar from './paginas/Entrar'
import Inicio from './paginas/Inicio'
import Recuperar from './paginas/Recuperar'
import Registro from './paginas/Registro'
import Restablecer from './paginas/Restablecer'

export default function App() {
  return (
    <Routes>
      <Route element={<Diseno />}>
        <Route index element={<Inicio />} />
        <Route element={<SoloVisitantes />}>
          <Route path="entrar" element={<Entrar />} />
          <Route path="registro" element={<Registro />} />
        </Route>
        <Route path="recuperar" element={<Recuperar />} />
        <Route path="restablecer" element={<Restablecer />} />
        <Route element={<RutaProtegida />}>
          <Route path="cuenta" element={<Cuenta />} />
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

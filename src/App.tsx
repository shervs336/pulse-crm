import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Ask from './pages/Ask'
import DealDetail from './pages/DealDetail'
import Forecast from './pages/Forecast'
import Leads from './pages/Leads'
import Pipeline from './pages/Pipeline'
import Tasks from './pages/Tasks'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Forecast />} />
          <Route path="pipeline" element={<Pipeline />} />
          <Route path="deals/:id" element={<DealDetail />} />
          <Route path="leads" element={<Leads />} />
          <Route path="ask" element={<Ask />} />
          <Route path="tasks" element={<Tasks />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

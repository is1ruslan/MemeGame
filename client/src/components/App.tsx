import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import GameField from './GameField'

function RedirectToRoom() {
  const roomId = (Number(new Date())).toString(16)
  return <Navigate to={`/${roomId}`} replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/:id" element={<GameField />} />
        <Route path="*" element={<RedirectToRoom />} />
      </Routes>
    </BrowserRouter>
  )
}

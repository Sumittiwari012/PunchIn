import { Routes, Route } from "react-router-dom";
import Admin from "./Pages/Admin";
import './App.css'

function App() {
  

  return (
    <>
      <Routes>
     
      <Route path="/ho" element={<Admin />} />
    </Routes>
    </>
  )
}

export default App

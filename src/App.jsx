import { Routes, Route } from "react-router-dom";
import Admin from "./Pages/Admin";
import EmployeeIndividualSection from "./Pages/EmployeeIndividualSection";
import './App.css'

function App() {
  

  return (
    <>
      <Routes>
     
      <Route path="/ho" element={<Admin />} />
      <Route path="/employee" element={<EmployeeIndividualSection />} />
    </Routes>
    </>
  )
}

export default App

import { useState } from 'react';
import './App.css';
import Card from './components/Card.jsx';

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <div className="container py-3">
      <h1 className="app-title">Przykładowa aplikacja</h1>
      <Card title="Licznik">
        <p>Kliknięto {count} razy.</p>
        <button className="btn btn-primary" onClick={() => setCount((c) => c + 1)}>
          Kliknij
        </button>
      </Card>
    </div>
  );
}

import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary';
import Dashboard from './pages/Dashboard';
import { I18nProvider } from './i18n';

function App() {
  return (
    <I18nProvider>
      <ErrorBoundary level="page">
        <Router>
          <Routes>
            <Route path="/" element={<Dashboard />} />
          </Routes>
        </Router>
      </ErrorBoundary>
    </I18nProvider>
  );
}

export default App;

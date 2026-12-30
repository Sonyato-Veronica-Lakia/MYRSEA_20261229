//최상위 앱을 BrowserRouter로 감싸 AppRouter를 렌더링합니다.

import { BrowserRouter } from 'react-router-dom';
import AppRouter from './routes/AppRouter.jsx';

function App() {
  return (
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  );
}

export default App;

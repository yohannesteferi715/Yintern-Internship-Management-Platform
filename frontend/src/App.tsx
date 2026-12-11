import { AuthProvider } from "./features/auth/context/AuthContext";
import { AppRouter } from "./routes/AppRouter";

export function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}

export default App;

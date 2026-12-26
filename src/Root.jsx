import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { OfferProvider } from './context/OfferContext';
import { WishlistProvider } from './context/WishlistContext';
import ErrorBoundary from './components/ErrorBoundary';
import App from './App';

/** Every provider the app needs. Loaded only after the Supabase config check passes. */
export default function Root() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <OfferProvider>
            <CartProvider>
              <WishlistProvider>
                <App />
              </WishlistProvider>
            </CartProvider>
          </OfferProvider>
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      getSession: async () => ({ data: { session: null } }),
    },
    from: () => ({
      select() { return this; }, eq() { return this; }, order() { return this; },
      then(cb) { return Promise.resolve({ data: [], error: null }).then(cb); },
    }),
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {},
  },
}));

vi.mock('./hooks/useProducts', () => ({
  useProducts: () => ({ products: [], loading: false, error: '' }),
  useProduct: () => ({ product: null, loading: false, error: '' }),
}));

import App from './App';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <CartProvider>
          <WishlistProvider>
            <App />
          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('routes', () => {
  it('renders the About page', async () => {
    renderAt('/about');
    expect(await screen.findByRole('heading', { name: /Dress better/i })).toBeInTheDocument();
  });

  it('renders the Contact page', async () => {
    renderAt('/contact');
    expect(await screen.findByText("Let's talk.")).toBeInTheDocument();
  });

  it('renders Collections with an empty state when there is no catalog', async () => {
    renderAt('/collections');
    expect(await screen.findByText('No collections yet.')).toBeInTheDocument();
  });

  it('renders Favorites with an empty state', async () => {
    renderAt('/favorites');
    expect(await screen.findByText(/Nothing saved yet/i)).toBeInTheDocument();
  });

  it('shows a branded not found page for unknown paths', async () => {
    renderAt('/does-not-exist');
    expect(await screen.findByText('404')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to D.A Store' })).toHaveAttribute('href', '/');
  });
});

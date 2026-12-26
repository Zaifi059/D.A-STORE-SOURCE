import { lazy, Suspense } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import CartDrawer from './components/CartDrawer';
import WhatsAppActionButton from './components/WhatsAppActionButton';
import ProtectedRoute from './components/ProtectedRoute';
import ProductGrid from './components/ProductGrid';
import PageLoader from './components/PageLoader';
import CollectionsPage from './pages/CollectionsPage';
import AdminShell from './components/admin/AdminShell';
import OfferBanner from './components/OfferBanner';
import SupportBar from './components/SupportBar';
import StorefrontHome from './components/StorefrontHome';

// Route-level code splitting: these pages load only when visited.
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const CustomizePage = lazy(() => import('./pages/CustomizePage'));
const CustomRequests = lazy(() => import('./components/CustomRequests'));
const CartPage = lazy(() => import('./pages/CartPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const FavoritesPage = lazy(() => import('./pages/FavoritesPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrderPaymentPage = lazy(() => import('./pages/OrderPaymentPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const AboutPage = lazy(() => import('./pages/AboutPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const PosPage = lazy(() => import('./pages/PosPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'));
const OperationsPage = lazy(() => import('./pages/OperationsPage'));
const PurchasingPage = lazy(() => import('./pages/PurchasingPage'));
const ReportsPage = lazy(() => import('./pages/AdminUtilityPages').then((m) => ({ default: m.ReportsPage })));
const IntegrationsPage = lazy(() => import('./pages/AdminUtilityPages').then((m) => ({ default: m.IntegrationsPage })));
const SettingsPage = lazy(() => import('./pages/AdminUtilityPages').then((m) => ({ default: m.SettingsPage })));
const MarketplacePage = lazy(() => import('./pages/AdminUtilityPages').then((m) => ({ default: m.MarketplacePage })));
const MobileAppPage = lazy(() => import('./pages/AdminUtilityPages').then((m) => ({ default: m.MobileAppPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="showroom-bg flex min-h-screen flex-col text-soft">
      <SupportBar />
      <Navbar />
      <OfferBanner />
      <main key={pathname} className={`page-enter w-full flex-1 pb-16 ${pathname === '/' ? 'max-w-none px-0 pt-4' : 'mx-auto max-w-7xl px-4 pt-8 sm:px-6'}`}>
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <WhatsAppActionButton />
    </div>
  );
}

function Home() {
  return <StorefrontHome />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<><Link to="/customize" className="mb-4 inline-block rounded-full border border-amber-400/50 px-5 py-2 font-semibold text-amber-200">Customizable</Link><ProductGrid title="Shop" /></>} />
        <Route path="customize" element={<CustomizePage />} />
        <Route path="new-arrivals" element={<ProductGrid title="New Arrivals" sortBy="newest" newOnly />} />
        <Route path="collections" element={<CollectionsPage />} />
        <Route path="favorites" element={<FavoritesPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route element={<ProtectedRoute />}><Route path="account" element={<AccountPage />} /></Route>
        <Route path="about" element={<AboutPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="install" element={<MobileAppPage />} />
        <Route path="product/:id" element={<ProductDetail />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="pay/:token" element={<OrderPaymentPage />} />
        <Route path="checkout" element={<CheckoutPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AdminShell />}>
          <Route path="/dashboard" element={<Suspense fallback={<PageLoader admin />}><DashboardPage /></Suspense>} />
          <Route path="/pos" element={<Suspense fallback={<PageLoader admin />}><PosPage /></Suspense>} />
          <Route path="/admin/customizations" element={<div className="p-5"><Suspense fallback={<PageLoader admin />}><CustomRequests admin /></Suspense></div>} />
          <Route path="/admin" element={<Suspense fallback={<PageLoader admin />}><AdminPage /></Suspense>} />
          <Route path="/payments" element={<Suspense fallback={<PageLoader admin />}><PaymentsPage /></Suspense>} />
          <Route path="/operations/:section" element={<Suspense fallback={<PageLoader admin />}><OperationsPage /></Suspense>} />
          <Route path="/operations/purchasing" element={<Suspense fallback={<PageLoader admin />}><PurchasingPage /></Suspense>} />
          <Route path="/tools/reports" element={<Suspense fallback={<PageLoader admin />}><ReportsPage /></Suspense>} />
          <Route path="/tools/integrations" element={<Suspense fallback={<PageLoader admin />}><IntegrationsPage /></Suspense>} />
          <Route path="/tools/settings" element={<Suspense fallback={<PageLoader admin />}><SettingsPage /></Suspense>} />
          <Route path="/tools/marketplaces" element={<Suspense fallback={<PageLoader admin />}><MarketplacePage /></Suspense>} />
          <Route path="/tools/mobile" element={<Suspense fallback={<PageLoader admin />}><MobileAppPage /></Suspense>} />
        </Route>
      </Route>

      <Route path="*" element={<Suspense fallback={<PageLoader />}><NotFoundPage /></Suspense>} />
    </Routes>
  );
}

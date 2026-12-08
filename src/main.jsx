import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import './index.css';
import { StoreProvider } from './hooks/useStore.jsx';
import StoreLayout from './components/store/StoreLayout.jsx';
import Home from './pages/store/Home.jsx';
import Catalog from './pages/store/Catalog.jsx';
import Product from './pages/store/Product.jsx';
import Cart from './pages/store/Cart.jsx';
import Checkout from './pages/store/Checkout.jsx';
import { OrderSuccess, Favorites, MyOrders, InfoPage, Contact, NotFound } from './pages/store/OtherPages.jsx';
import { Spinner } from './components/ui.jsx';

// O painel é carregado só quando alguém abre /admin (a loja fica mais leve)
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <Routes>
          <Route path="/admin/*" element={
            <Suspense fallback={<div className="grid min-h-dvh place-items-center text-muted"><Spinner className="size-8" /></div>}><AdminApp /></Suspense>
          } />
          <Route element={<StoreLayout />}>
            <Route index element={<Home />} />
            <Route path="loja" element={<Catalog mode="all" />} />
            <Route path="categoria/:slug" element={<Catalog mode="category" />} />
            <Route path="busca" element={<Catalog mode="search" />} />
            <Route path="produto/:slug" element={<Product />} />
            <Route path="carrinho" element={<Cart />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="pedido/:number" element={<OrderSuccess />} />
            <Route path="favoritos" element={<Favorites />} />
            <Route path="meus-pedidos" element={<MyOrders />} />
            <Route path="sobre" element={<InfoPage page="about" />} />
            <Route path="trocas" element={<InfoPage page="exchanges" />} />
            <Route path="entregas" element={<InfoPage page="shipping" />} />
            <Route path="privacidade" element={<InfoPage page="privacy" />} />
            <Route path="contato" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>
);

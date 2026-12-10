
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import Layout from './components/Layout';
import NumPad from './components/NumPad';

// Auth pages
import Login from './pages/Login';
import Setup from './pages/Setup';

// Main pages
import Dashboard from './pages/Dashboard';

// POS
import FloorPlan from './pages/pos/FloorPlan';
import ZReport from './pages/pos/ZReport';
import OrderTaking from './pages/pos/OrderTaking';
import Billing from './pages/pos/Billing';
import Payment from './pages/pos/Payment';

// Kitchen
import KitchenScreen from './pages/kitchen/KitchenScreen';
import KitchenConsumption from './pages/kitchen/KitchenConsumption';
import KitchenStockCount from './pages/kitchen/KitchenStockCount';

// Bar
import BarScreen from './pages/bar/BarScreen';
import BarConsumption from './pages/bar/BarConsumption';
import BarStockCount from './pages/bar/BarStockCount';
import BarCategories from './pages/bar/management/BarCategories';
import BarProducts from './pages/bar/management/BarProducts';
import BarStockIn from './pages/bar/management/BarStockIn';
import BarStockOut from './pages/bar/management/BarStockOut';

// Stock
import StoreInventory from './pages/stock/StoreInventory';
import GRN from './pages/stock/GRN';
import SIV from './pages/stock/SIV';

// Lodge
import FrontDesk from './pages/lodge/FrontDesk';
import CheckIn from './pages/lodge/CheckIn';
import CheckOut from './pages/lodge/CheckOut';
import RoomBill from './pages/lodge/RoomBill';
import GuestHistory from './pages/lodge/GuestHistory';

// Setup
import Ingredients from './pages/setup/Ingredients';
import MenuItems from './pages/setup/MenuItems';
import RoomTypes from './pages/setup/RoomTypes';
import Tables from './pages/setup/Tables';
import Users from './pages/setup/Users';
import Suppliers from './pages/setup/Suppliers';
import Categories from './pages/setup/Categories';
import CloudSync from './pages/setup/CloudSync';
import Settings from './pages/setup/Settings';

// Accounting
import AccountPayables from './pages/accounting/AccountPayables';
import PaymentVouchers from './pages/accounting/PaymentVouchers';
import CashReceipts from './pages/accounting/CashReceipts';
import CashBook from './pages/accounting/CashBook';
import CashReport from './pages/accounting/CashReport';

// Reports
import SalesReport from './pages/reports/SalesReport';
import ProfitReport from './pages/reports/ProfitReport';
import RoomRevenue from './pages/reports/RoomRevenue';
import StockReport from './pages/reports/StockReport';

const isElectronMode = (process.env.REACT_APP_API_URL || '').includes('localhost');

function AppRoutes() {
  const { user, defaultLanding } = useAuth();

  const [setupChecked, setSetupChecked] = React.useState(!isElectronMode);
  const [isConfigured, setIsConfigured] = React.useState(true);
  const [hasUsers, setHasUsers] = React.useState(true);

  React.useEffect(() => {
    if (!isElectronMode) return;

    fetch('/api/sync/status')
      .then(r => r.json())
      .then(async data => {
        setIsConfigured(!!data.isConfigured);

        if (!localStorage.getItem('token')) {
          try {
            const acct = await fetch('/api/auth/account-status').then(r => r.json());
            setHasUsers(acct.hasUsers);
          } catch (_) {}
        }
      })
      .catch(() => {})
      .finally(() => setSetupChecked(true));
  }, []);

  if (!setupChecked) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Starting...
      </div>
    );
  }

  // Show Setup if not configured or if no users exist.
  if (!isConfigured || (!hasUsers && !localStorage.getItem('token'))) {
    return (
      <Routes>
        <Route
          path="/setup"
          element={
            <Setup
              startAtCreateAdmin={!hasUsers}
              onComplete={() => {
                setIsConfigured(true);
                setHasUsers(true);
              }}
            />
          }
        />
        <Route path="*" element={<Navigate to="/setup" />} />
      </Routes>
    );
  }

  // Authentication
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" />} />
      </Routes>
    );
  }

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to={defaultLanding()} />} />
        <Route path="/dashboard" element={<Dashboard />} />

        {/* POS */}
        <Route path="/pos" element={<FloorPlan />} />
        <Route path="/pos/z-report" element={<ZReport />} />
        <Route path="/pos/order/:tableId" element={<OrderTaking />} />
        <Route path="/pos/billing/:orderId" element={<Billing />} />
        <Route path="/pos/payment/:orderId" element={<Payment />} />

        {/* Kitchen */}
        <Route path="/kitchen" element={<KitchenScreen />} />
        <Route path="/kitchen/consumption" element={<KitchenConsumption />} />
        <Route path="/kitchen/stock-count" element={<KitchenStockCount />} />

        {/* Bar */}
        <Route path="/bar" element={<BarScreen />} />
        <Route path="/bar/consumption" element={<BarConsumption />} />
        <Route path="/bar/stock-count" element={<BarStockCount />} />
        <Route path="/bar/management/categories" element={<BarCategories />} />
        <Route path="/bar/management/products" element={<BarProducts />} />
        <Route path="/bar/management/stock-in" element={<BarStockIn />} />
        <Route path="/bar/management/stock-out" element={<BarStockOut />} />

        {/* Stock */}
        <Route path="/stock/store" element={<StoreInventory />} />
        <Route path="/stock/grn" element={<GRN />} />
        <Route path="/stock/siv" element={<SIV />} />

        {/* Lodge */}
        <Route path="/lodge" element={<FrontDesk />} />
        <Route path="/lodge/check-in" element={<CheckIn />} />
        <Route path="/lodge/check-out/:bookingId" element={<CheckOut />} />
        <Route path="/lodge/bill/:bookingId" element={<RoomBill />} />
        <Route path="/lodge/guest-history" element={<GuestHistory />} />

        {/* Setup */}
        <Route path="/setup/ingredients" element={<Ingredients />} />
        <Route path="/setup/menu-items" element={<MenuItems />} />
        <Route path="/setup/room-types" element={<RoomTypes />} />
        <Route path="/setup/tables" element={<Tables />} />
        <Route path="/setup/users" element={<Users />} />
        <Route path="/setup/cloud-sync" element={<CloudSync />} />
        <Route path="/setup/suppliers" element={<Suppliers />} />
        <Route path="/setup/categories" element={<Categories />} />
        <Route path="/setup/settings" element={<Settings />} />

        {/* Accounting */}
        <Route path="/accounting/payables" element={<AccountPayables />} />
        <Route path="/accounting/vouchers" element={<PaymentVouchers />} />
        <Route path="/accounting/receipts" element={<CashReceipts />} />
        <Route path="/accounting/cash-book" element={<CashBook />} />
        <Route path="/accounting/cash-report" element={<CashReport />} />

        {/* Reports */}
        <Route path="/reports/sales" element={<SalesReport />} />
        <Route path="/reports/profit" element={<ProfitReport />} />
        <Route path="/reports/rooms" element={<RoomRevenue />} />
        <Route path="/reports/stock" element={<StockReport />} />

        <Route path="*" element={<Navigate to={defaultLanding()} />} />
      </Routes>
    </Layout>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <Router
          future={{
            v7_startTransition: true,
            v7_relativeSplatPath: true,
          }}
        >
          <AppRoutes />
          <NumPad />
        </Router>
      </AuthProvider>
    </LanguageProvider>
  );
}

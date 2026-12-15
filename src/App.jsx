import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Spinner from './components/ui/Spinner';
import { allNavItems, canSee } from './lib/nav';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Customers = lazy(() => import('./pages/Customers'));
const CustomerDetail = lazy(() => import('./pages/CustomerDetail'));
const CallLog = lazy(() => import('./pages/CallLog'));
const Services = lazy(() => import('./pages/Services'));
const Team = lazy(() => import('./pages/Team'));
const Permissions = lazy(() => import('./pages/Permissions'));
const ScheduleManagement = lazy(() => import('./pages/ScheduleManagement'));
const TasksManagement = lazy(() => import('./pages/TasksManagement'));
const SupportQueries = lazy(() => import('./pages/SupportQueries'));
const SupportForm = lazy(() => import('./pages/SupportForm'));
const MyTasks = lazy(() => import('./pages/MyTasks'));
const DailyTasks = lazy(() => import('./pages/DailyTasks'));
const ChecklistTemplates = lazy(() => import('./pages/ChecklistTemplates'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Payroll = lazy(() => import('./pages/Payroll'));
const Sales = lazy(() => import('./pages/Sales'));
const B2B = lazy(() => import('./pages/B2B'));
const GstFiling = lazy(() => import('./pages/GstFiling'));
const GstReturns = lazy(() => import('./pages/GstReturns'));
const Reminders = lazy(() => import('./pages/Reminders'));
const Compliance = lazy(() => import('./pages/Compliance'));
const Collection = lazy(() => import('./pages/Collection'));
const Expenses = lazy(() => import('./pages/Expenses'));
const Banks = lazy(() => import('./pages/Banks'));
const Invoices = lazy(() => import('./pages/Invoices'));
const PaymentQR = lazy(() => import('./pages/PaymentQR'));
const Incentives = lazy(() => import('./pages/Incentives'));
const Sop = lazy(() => import('./pages/Sop'));
const Reports = lazy(() => import('./pages/Reports'));
const FirmSettings = lazy(() => import('./pages/FirmSettings'));
const WhatsAppSettings = lazy(() => import('./pages/WhatsAppSettings'));
const ComingSoon = lazy(() => import('./pages/ComingSoon'));

// `item` is a nav entry — its perm / superAdmin rule guards the route too.
function Protected({ children, item }) {
  const auth = useAuth();
  if (auth.loading) return <Spinner className="h-full" />;
  if (!auth.user) return <Navigate to="/login" replace />;
  if (item && !canSee(item, auth)) return <Navigate to="/" replace />;
  return children;
}

const navItem = (to) => allNavItems.find((i) => i.to === to);

export default function App() {
  const { user } = useAuth();

  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/support" element={<SupportForm />} />
        <Route element={<Protected><Layout /></Protected>}>
          <Route index element={<Dashboard />} />
          <Route path="customers" element={<Protected item={navItem('/customers')}><Customers /></Protected>} />
          <Route path="customers/:id" element={<Protected item={navItem('/customers')}><CustomerDetail /></Protected>} />
          <Route path="call-log" element={<Protected item={navItem('/call-log')}><CallLog /></Protected>} />
          <Route path="services" element={<Protected item={navItem('/services')}><Services /></Protected>} />
          <Route path="schedule" element={<Protected item={navItem('/schedule')}><ScheduleManagement /></Protected>} />
          <Route path="tasks" element={<Protected item={navItem('/tasks')}><TasksManagement /></Protected>} />
          <Route path="support-queries" element={<Protected item={navItem('/support-queries')}><SupportQueries /></Protected>} />
          <Route path="my-tasks" element={<MyTasks />} />
          <Route path="daily-tasks" element={<Protected item={navItem('/daily-tasks')}><DailyTasks /></Protected>} />
          <Route path="checklist-templates" element={<Protected item={navItem('/checklist-templates')}><ChecklistTemplates /></Protected>} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="payroll" element={<Protected item={navItem('/payroll')}><Payroll /></Protected>} />
          <Route path="sales" element={<Protected item={navItem('/sales')}><Sales /></Protected>} />
          <Route path="b2b" element={<Protected item={navItem('/b2b')}><B2B /></Protected>} />
          <Route path="team" element={<Protected item={navItem('/team')}><Team /></Protected>} />
          <Route path="settings/permissions" element={<Protected item={navItem('/settings/permissions')}><Permissions /></Protected>} />
          <Route path="reports" element={<Protected item={navItem('/reports')}><Reports /></Protected>} />
          <Route path="gst-filing" element={<Protected item={navItem('/gst-filing')}><GstFiling /></Protected>} />
          <Route path="gst-returns" element={<Protected item={navItem('/gst-returns')}><GstReturns /></Protected>} />
          <Route path="reminders" element={<Protected item={navItem('/reminders')}><Reminders /></Protected>} />
          <Route path="compliance" element={<Protected item={navItem('/compliance')}><Compliance /></Protected>} />
          <Route path="collection" element={<Protected item={navItem('/collection')}><Collection /></Protected>} />
          <Route path="expenses" element={<Protected item={navItem('/expenses')}><Expenses /></Protected>} />
          <Route path="banks" element={<Protected item={navItem('/banks')}><Banks /></Protected>} />
          <Route path="invoices" element={<Protected item={navItem('/invoices')}><Invoices /></Protected>} />
          <Route path="payment-qr" element={<Protected item={navItem('/payment-qr')}><PaymentQR /></Protected>} />
          <Route path="incentives" element={<Incentives />} />
          <Route path="sop" element={<Protected item={navItem('/sop')}><Sop key="sop" kind="SOP" mode="manage" /></Protected>} />
          <Route path="my-sop" element={<Sop key="my-sop" kind="SOP" mode="mine" />} />
          <Route path="rules" element={<Protected item={navItem('/rules')}><Sop key="rules" kind="Rule" mode="manage" /></Protected>} />
          <Route path="my-rules" element={<Sop key="my-rules" kind="Rule" mode="mine" />} />
          <Route path="settings/firm" element={<Protected item={navItem('/settings/firm')}><FirmSettings /></Protected>} />
          <Route path="settings/whatsapp" element={<Protected item={navItem('/settings/whatsapp')}><WhatsAppSettings /></Protected>} />
          {allNavItems
            .filter((i) => !i.ready)
            .map((i) => (
              <Route key={i.to} path={i.to.slice(1)} element={<Protected item={i}><ComingSoon item={i} /></Protected>} />
            ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

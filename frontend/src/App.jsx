import { lazy, Suspense, useEffect } from 'react';
import { Outlet, Route, Routes, useLocation } from 'react-router-dom';
import ChooseCampus from './components/ChooseCampus';
import ErrorBoundary from './components/ErrorBoundary';
import ExploreStrip from './components/ExploreStrip';
import Footer from './components/Footer';
import MobileBottomNav from './components/MobileBottomNav';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { ListSkeleton } from './components/ui';
import { useAuth } from './context/AuthContext';
import Home from './pages/Home';
import Browse from './pages/Browse';

/**
 * Implementation file for App.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const page = (load) => lazy(load);
const About = page(() => import('./pages/About'));
const AdminApp = page(() => import('./pages/admin/AdminApp'));
const CreateListing = page(() => import('./pages/CreateListing'));
const Dashboard = page(() => import('./pages/Dashboard'));
const Download = page(() => import('./pages/Download'));
const Earnings = page(() => import('./pages/Earnings'));
const ExamplePost = page(() => import('./pages/ExamplePost'));
const Exchanges = page(() => import('./pages/Exchanges'));
const ForgotPassword = page(() => import('./pages/ForgotPassword'));
const ListingDetail = page(() => import('./pages/ListingDetail'));
const Login = page(() => import('./pages/Login'));
const NotFound = page(() => import('./pages/NotFound'));
const Notifications = page(() => import('./pages/Notifications'));
const PaymentReturn = page(() => import('./pages/PaymentReturn'));
const policy = (name) => page(() => import('./pages/Policies').then((all) => ({ default: all[name] })));
const Contact = policy('Contact');
const Delivery = policy('Delivery');
const Pricing = policy('Pricing');
const Refunds = policy('Refunds');
const Terms = policy('Terms');
const PrivacyPolicy = page(() => import('./pages/PrivacyPolicy'));
const Profile = page(() => import('./pages/Profile'));
const ProfileSetup = page(() => import('./pages/ProfileSetup'));
const PublicProfile = page(() => import('./pages/PublicProfile'));
const QuickPicks = page(() => import('./pages/QuickPicks'));
const Register = page(() => import('./pages/Register'));
const Saved = page(() => import('./pages/Saved'));
const SearchUsers = page(() => import('./pages/SearchUsers'));
const Support = page(() => import('./pages/Support'));

const TITLES = [
  ['/admin-kkr', 'Admin'], ['/examples', 'Example post'], ['/browse', 'Browse'], ['/quick', 'Quick Picks'], ['/listings', 'Post'], ['/new', 'New post'], ['/dashboard', 'Dashboard'],
  ['/exchanges', 'Matches'], ['/saved', 'Saved posts'], ['/earnings', 'Earnings'], ['/notifications', 'Notifications'],
  ['/profile', 'Settings'], ['/users', 'Student profile'], ['/search', 'Search'], ['/support', 'Help & support'],
  ['/login', 'Sign in'], ['/register', 'Join'], ['/forgot-password', 'Reset password'], ['/about', 'About'],
  ['/terms', 'Terms and conditions'], ['/refunds', 'Refunds and cancellations'], ['/pricing', 'Services and prices'], ['/delivery', 'Delivery'],
  ['/contact', 'Contact us'], ['/payment', 'Payment'], ['/privacy', 'Privacy'], ['/download', 'Get the app'],
];

/** Each new page starts at the top, with its own name in the browser tab. */
function usePageChange(pathname) {
  useEffect(() => {
    window.scrollTo(0, 0);
    const title = TITLES.find(([path]) => pathname.startsWith(path))?.[1];
    document.title = title ? `${title} · SkillBridge` : 'SkillBridge: campus freelancing and skill exchange';
  }, [pathname]);
}

const Loading = <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6"><ListSkeleton /></div>;
const member = (element) => <ProtectedRoute>{element}</ProtectedRoute>;

/** Pages a student may open before choosing a campus. */
const OPEN_PAGES = ['/support', '/about', '/privacy', '/download', '/terms', '/refunds', '/pricing', '/delivery', '/contact'];

function SiteLayout() {
  const { pathname } = useLocation();
  const { user, college } = useAuth();
  const chooseFirst = user && college?.must_choose_campus && !OPEN_PAGES.includes(pathname);
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[80] focus:rounded-lg focus:bg-sun focus:px-4 focus:py-2 focus:font-bold focus:text-ink">
        Skip to content
      </a>
      <Navbar />
      <ExploreStrip />
      <main id="main" className={`w-full flex-1 ${pathname === '/' ? '' : 'mx-auto max-w-7xl px-4 py-8 sm:px-6'}`}>
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={Loading}>
            {chooseFirst ? <ChooseCampus /> : <Outlet />}
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}

export default function App() {
  const { pathname } = useLocation();
  usePageChange(pathname);

  return (
    <Routes>
      <Route
        path="/admin-kkr/*"
        element={member(
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={Loading}>
              <AdminApp />
            </Suspense>
          </ErrorBoundary>
        )}
      />
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/browse" element={<Browse />} />
        <Route path="/download" element={<Download />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/about" element={<About />} />
        <Route path="/support" element={<Support />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/refunds" element={<Refunds />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/delivery" element={<Delivery />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/payment/return" element={<PaymentReturn />} />
        <Route path="/examples/:id" element={<ExamplePost />} />
        <Route path="/listings/:id" element={member(<ListingDetail />)} />
        <Route path="/users/:id" element={member(<PublicProfile />)} />
        <Route path="/search" element={<SearchUsers />} />
        <Route path="/profile/setup" element={member(<ProfileSetup />)} />
        <Route path="/quick" element={member(<QuickPicks />)} />
        <Route path="/new" element={member(<CreateListing />)} />
        <Route path="/exchanges" element={member(<Exchanges />)} />
        <Route path="/dashboard" element={member(<Dashboard />)} />
        <Route path="/saved" element={member(<Saved />)} />
        <Route path="/earnings" element={member(<Earnings />)} />
        <Route path="/notifications" element={member(<Notifications />)} />
        <Route path="/profile" element={member(<Profile />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

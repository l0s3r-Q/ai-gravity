import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AdminLayout from './components/admin/AdminLayout.jsx';

import Home from './pages/Home.jsx';
import Community from './pages/Community.jsx';
import Network from './pages/Network.jsx';
import Events from './pages/Events.jsx';
import EventDetail from './pages/EventDetail.jsx';
import Services from './pages/Services.jsx';
import Membership from './pages/Membership.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Me from './pages/Me.jsx';
import UserProfile from './pages/UserProfile.jsx';
import TicketPage from './pages/TicketPage.jsx';
import NotFound from './pages/NotFound.jsx';

import AdminOverview from './pages/admin/AdminOverview.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import AdminOrders from './pages/admin/AdminOrders.jsx';
import AdminContent from './pages/admin/AdminContent.jsx';
import AdminEvents from './pages/admin/AdminEvents.jsx';
import AdminPoints from './pages/admin/AdminPoints.jsx';
import AdminServices from './pages/admin/AdminServices.jsx';
import AdminMarketing from './pages/admin/AdminMarketing.jsx';
import AdminSettings from './pages/admin/AdminSettings.jsx';

function ScrollManager() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) return;
    window.scrollTo(0, 0);
  }, [location.pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <Routes>
        {/* auth pages use their own split-screen shell */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* public + member site */}
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="/community" element={<Community />} />
          <Route path="/network" element={<Network />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/:id" element={<EventDetail />} />
          <Route path="/services" element={<Services />} />
          <Route path="/membership" element={<Membership />} />
          <Route path="/u/:id" element={<UserProfile />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/me" element={<Me />} />
            <Route path="/tickets/:id" element={<TicketPage />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* admin console */}
        <Route element={<ProtectedRoute adminOnly />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="orders" element={<AdminOrders />} />
            <Route path="content" element={<AdminContent />} />
            <Route path="events" element={<AdminEvents />} />
            <Route path="points" element={<AdminPoints />} />
            <Route path="services" element={<AdminServices />} />
            <Route path="marketing" element={<AdminMarketing />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

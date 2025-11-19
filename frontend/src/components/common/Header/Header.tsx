import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useWebSocket } from '@/context/WebSocketContext';
import { Wifi, WifiOff, LogOut, User, Shield, GraduationCap } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { NotificationBell } from '@/components/common/NotificationBell';

export const Header: React.FC = () => {
  const { user, isAdmin, isInstructor, logout } = useAuth();
  const { isConnected } = useWebSocket();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const getRoleIcon = () => {
    if (isAdmin) return <Shield className="h-4 w-4" />;
    if (isInstructor) return <GraduationCap className="h-4 w-4" />;
    return <User className="h-4 w-4" />;
  };

  return (
    <header className="bg-unr-blue text-white shadow-lg sticky top-0 z-40">
      <div className="container mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4">
            <Link to="/" className="text-xl font-bold hover:text-blue-200 transition-colors">
              Nevada Cyber Range
            </Link>
          </div>

          <div className="flex items-center space-x-6">
            {/* Connection Status */}
            <div className="flex items-center space-x-2">
              {isConnected ? (
                <Wifi className="h-4 w-4 text-green-400" />
              ) : (
                <WifiOff className="h-4 w-4 text-red-400" />
              )}
              <span className="text-sm">
                {isConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>

            {/* Theme Toggle */}
            <ThemeToggle />

            {/* Notifications */}
            <NotificationBell />

            {/* User Info */}
            {user && (
              <div className="flex items-center space-x-2">
                {getRoleIcon()}
                <span className="text-sm font-medium">{user.name || user.username}</span>
                <span className="text-xs text-gray-300">({user.role})</span>
              </div>
            )}

            {/* Logout */}
            <button
              onClick={handleLogout}
              className="flex items-center space-x-2 hover:text-blue-200 transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span className="text-sm">Logout</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
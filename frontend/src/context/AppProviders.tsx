import React from 'react';
import { AuthProvider } from './AuthContext';
import { WebSocketProvider } from './WebSocketContext';
import { NotificationProvider } from './NotificationContext';

interface AppProvidersProps {
  children: React.ReactNode;
}

export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => {
  return (
    <AuthProvider>
      <NotificationProvider>
        <WebSocketProvider>{children}</WebSocketProvider>
      </NotificationProvider>
    </AuthProvider>
  );
};
import React from 'react';
import { VMStatus } from '@/types/vm';

interface StatusBadgeProps {
  status: VMStatus;
  size?: 'sm' | 'md' | 'lg';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-3 py-1 text-sm',
    lg: 'px-4 py-1.5 text-base',
  };

  const statusClasses = {
    running: 'bg-green-100 text-green-800 border-green-200',
    stopped: 'bg-gray-100 text-gray-800 border-gray-200',
    starting: 'bg-blue-100 text-blue-800 border-blue-200',
    stopping: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    error: 'bg-red-100 text-red-800 border-red-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium ${sizeClasses[size]} ${statusClasses[status]}`}
    >
      <span className="relative flex h-2 w-2 mr-1.5">
        {(status === 'running' || status === 'starting') && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75" />
        )}
        <span className="relative inline-flex rounded-full h-2 w-2 bg-current" />
      </span>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
};
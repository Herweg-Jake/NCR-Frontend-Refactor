import React from 'react';
import { VM } from '@/types/vm';
import { VMCard } from '../VMCard/VMCard';
import { EmptyState } from '@/components/common/EmptyState/EmptyState';
import { LoadingSpinner } from '@/components/common/LoadingSpinner/LoadingSpinner';
import { Server } from 'lucide-react';

interface VMListProps {
  vms: VM[];
  isLoading?: boolean;
  onVMConsoleOpen?: (vm: VM) => void;
  emptyMessage?: string;
}

export const VMList: React.FC<VMListProps> = ({
  vms,
  isLoading = false,
  onVMConsoleOpen,
  emptyMessage = 'No virtual machines available',
}) => {
  if (isLoading) {
    return <LoadingSpinner text="Loading virtual machines..." />;
  }

  // Defensive check: ensure vms is an array
  const vmArray = Array.isArray(vms) ? vms : [];

  if (vmArray.length === 0) {
    return (
      <EmptyState
        icon={<Server className="h-12 w-12 text-gray-400" />}
        title={emptyMessage}
        description="Virtual machines will appear here once they are assigned"
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {vmArray.map((vm) => (
        <VMCard
          key={vm.id}
          vm={vm}
          onConsoleOpen={onVMConsoleOpen ? () => onVMConsoleOpen(vm) : undefined}
        />
      ))}
    </div>
  );
};
import React from 'react';
import { VM } from '@/types/vm';
import { Card, CardContent } from '@/components/common/Card/Card';
import { StatusBadge } from '@/components/common/StatusBadge/StatusBadge';
import { VMControls } from '../VMControls/VMControls';
import { Cpu, HardDrive, Activity, Server } from 'lucide-react';

interface VMCardProps {
  vm: VM;
  onConsoleOpen?: () => void;
  showControls?: boolean;
  isLoading?: boolean;
}

export const VMCard: React.FC<VMCardProps> = ({
  vm,
  onConsoleOpen,
  showControls = true,
  isLoading = false,
}) => {
  const formatBytes = (bytes: number): string => {
    if (!bytes) return '0 B';
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${Math.round(bytes / Math.pow(1024, i) * 100) / 100} ${sizes[i]}`;
  };

  const formatUptime = (seconds: number): string => {
    if (!seconds) return '0s';
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardContent className="p-4">
        {/* Header */}
        <div className="flex justify-between items-start mb-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{vm.name}</h3>
            <p className="text-sm text-gray-500">VMID: {vm.vmid}</p>
          </div>
          <StatusBadge status={vm.status} />
        </div>

        {/* VM Info */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="flex items-center space-x-2">
            <Server className="h-4 w-4 text-gray-400" />
            <span className="text-sm text-gray-600">
              Cores: <span className="font-medium">{vm.cpu_cores || 'N/A'}</span>
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <Activity className="h-4 w-4 text-gray-400" />
            <span className="text-sm text-gray-600">
              RAM: <span className="font-medium">{vm.memory_gb || 'N/A'}GB</span>
            </span>
          </div>
        </div>

        {/* Resource Usage (only when running) */}
        {vm.status === 'running' && (
          <div className="space-y-2 mb-4">
            {/* CPU Usage */}
            {vm.cpu !== undefined && (
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="flex items-center space-x-1">
                    <Cpu className="h-3 w-3" />
                    <span>CPU</span>
                  </span>
                  <span>{Math.round(vm.cpu * 100)}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-unr-blue h-2 rounded-full"
                    style={{ width: `${Math.min(vm.cpu * 100, 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Memory Usage */}
            {vm.memory !== undefined && vm.maxmem && (
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="flex items-center space-x-1">
                    <HardDrive className="h-3 w-3" />
                    <span>Memory</span>
                  </span>
                  <span>
                    {formatBytes(vm.memory)} / {formatBytes(vm.maxmem)}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-green-600 h-2 rounded-full"
                    style={{ width: `${(vm.memory / vm.maxmem) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {/* Uptime */}
            {vm.uptime !== undefined && (
              <div className="text-sm text-gray-600">
                Uptime: <span className="font-medium">{formatUptime(vm.uptime)}</span>
              </div>
            )}
          </div>
        )}

        {/* Controls */}
        {showControls && (
          <VMControls
            vm={vm}
            onConsoleOpen={onConsoleOpen}
            isLoading={isLoading}
          />
        )}
      </CardContent>
    </Card>
  );
};
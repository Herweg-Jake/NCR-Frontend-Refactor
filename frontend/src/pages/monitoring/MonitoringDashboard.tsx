import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { monitoringService } from '@/services/api/monitoring';
import { Card } from '@/components/common/Card';
import { Tabs } from '@/components/common/Tabs';
import {
  Activity,
  AlertTriangle,
  Cpu,
  HardDrive,
  MemoryStick,
  Server,
  Users,
  TrendingUp,
  Bell,
} from 'lucide-react';

export const MonitoringDashboard: React.FC = () => {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
          System Monitoring
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Monitor system health, resources, and alerts
        </p>
      </div>

      <Tabs
        tabs={[
          {
            id: 'overview',
            label: 'Overview',
            icon: <Activity className="h-4 w-4" />,
            content: <OverviewTab />,
          },
          {
            id: 'metrics',
            label: 'Metrics',
            icon: <TrendingUp className="h-4 w-4" />,
            content: <MetricsTab />,
          },
          {
            id: 'alerts',
            label: 'Alerts',
            icon: <Bell className="h-4 w-4" />,
            content: <AlertsTab />,
          },
        ]}
      />
    </div>
  );
};

// ============================================================================
// Overview Tab
// ============================================================================

const OverviewTab: React.FC = () => {
  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: () => monitoringService.getHealth(),
    refetchInterval: 30000,
  });

  const { data: systemMetrics } = useQuery({
    queryKey: ['system-metrics'],
    queryFn: () => monitoringService.getSystemMetrics(),
    refetchInterval: 10000,
  });

  const { data: vmMetrics } = useQuery({
    queryKey: ['vm-metrics'],
    queryFn: () => monitoringService.getVMMetrics(),
    refetchInterval: 15000,
  });

  const { data: userMetrics } = useQuery({
    queryKey: ['user-metrics'],
    queryFn: () => monitoringService.getUserMetrics(),
    refetchInterval: 30000,
  });

  return (
    <div className="space-y-6">
      {/* Health Status */}
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
              System Health
            </h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Overall system status
            </p>
          </div>
          {health && (
            <div className="text-right">
              <div
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg ${
                  health.status === 'healthy'
                    ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300'
                    : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'
                }`}
              >
                <Activity className="h-5 w-5" />
                <span className="font-semibold capitalize">{health.status}</span>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                Last checked: {new Date(health.timestamp).toLocaleTimeString()}
              </p>
            </div>
          )}
        </div>

        {health && (
          <div className="grid grid-cols-3 gap-4 mt-6">
            <HealthCheckItem
              label="Database"
              status={health.checks.database}
            />
            <HealthCheckItem
              label="Redis"
              status={health.checks.redis}
            />
            <HealthCheckItem
              label="Disk Space"
              status={health.checks.disk_space}
            />
          </div>
        )}
      </Card>

      {/* System Resources */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* CPU */}
        {systemMetrics && (
          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
                <Cpu className="h-6 w-6 text-blue-600 dark:text-blue-300" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">CPU Usage</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {systemMetrics.cpu.percent.toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`h-2 rounded-full ${
                  systemMetrics.cpu.percent > 80
                    ? 'bg-red-600'
                    : systemMetrics.cpu.percent > 60
                    ? 'bg-yellow-600'
                    : 'bg-green-600'
                }`}
                style={{ width: `${systemMetrics.cpu.percent}%` }}
              />
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
              {systemMetrics.cpu.count} cores
            </p>
          </Card>
        )}

        {/* Memory */}
        {systemMetrics && (
          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-purple-100 dark:bg-purple-900 rounded-lg">
                <MemoryStick className="h-6 w-6 text-purple-600 dark:text-purple-300" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Memory Usage</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {systemMetrics.memory.percent.toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`h-2 rounded-full ${
                  systemMetrics.memory.percent > 80
                    ? 'bg-red-600'
                    : systemMetrics.memory.percent > 60
                    ? 'bg-yellow-600'
                    : 'bg-green-600'
                }`}
                style={{ width: `${systemMetrics.memory.percent}%` }}
              />
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
              {(systemMetrics.memory.used / (1024 ** 3)).toFixed(1)} GB / {(systemMetrics.memory.total / (1024 ** 3)).toFixed(1)} GB
            </p>
          </Card>
        )}

        {/* Disk */}
        {systemMetrics && (
          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
                <HardDrive className="h-6 w-6 text-green-600 dark:text-green-300" />
              </div>
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-400">Disk Usage</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">
                  {systemMetrics.disk.percent.toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className={`h-2 rounded-full ${
                  systemMetrics.disk.percent > 80
                    ? 'bg-red-600'
                    : systemMetrics.disk.percent > 60
                    ? 'bg-yellow-600'
                    : 'bg-green-600'
                }`}
                style={{ width: `${systemMetrics.disk.percent}%` }}
              />
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
              {(systemMetrics.disk.free / (1024 ** 3)).toFixed(1)} GB free
            </p>
          </Card>
        )}
      </div>

      {/* VMs and Users */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* VM Metrics */}
        {vmMetrics && (
          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <Server className="h-8 w-8 text-blue-600" />
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Virtual Machines
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  VM status overview
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="text-center">
                <p className="text-3xl font-bold text-gray-900 dark:text-white">
                  {vmMetrics.total_vms}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Total</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-green-600">
                  {vmMetrics.running_vms}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Running</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-gray-600">
                  {vmMetrics.stopped_vms}
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Stopped</p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
              <p className="text-sm text-gray-600 dark:text-gray-400">Uptime</p>
              <p className="text-2xl font-bold text-blue-600">
                {vmMetrics.uptime_percent.toFixed(1)}%
              </p>
            </div>
          </Card>
        )}

        {/* User Metrics */}
        {userMetrics && (
          <Card className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <Users className="h-8 w-8 text-purple-600" />
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  Users
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  User statistics
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600 dark:text-gray-400">Total Users</span>
                <span className="text-lg font-semibold text-gray-900 dark:text-white">
                  {userMetrics.total_users}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-600 dark:text-gray-400">Active (24h)</span>
                <span className="text-lg font-semibold text-green-600">
                  {userMetrics.active_last_24h}
                </span>
              </div>

              <div className="pt-3 border-t border-gray-200 dark:border-gray-700">
                <p className="text-xs text-gray-600 dark:text-gray-400 mb-2">By Role</p>
                {Object.entries(userMetrics.users_by_role).map(([role, count]) => (
                  <div key={role} className="flex justify-between items-center text-sm mb-1">
                    <span className="text-gray-600 dark:text-gray-400 capitalize">{role}</span>
                    <span className="font-medium text-gray-900 dark:text-white">{count as number}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// Metrics Tab
// ============================================================================

const MetricsTab: React.FC = () => {
  return (
    <div className="text-center py-12">
      <TrendingUp className="h-16 w-16 mx-auto mb-4 text-gray-400" />
      <p className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
        Historical Metrics
      </p>
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Charts and historical data visualization will be available here
      </p>
    </div>
  );
};

// ============================================================================
// Alerts Tab
// ============================================================================

const AlertsTab: React.FC = () => {
  const { data: alerts, isLoading } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => monitoringService.getAlerts(),
    refetchInterval: 30000,
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!alerts || alerts.length === 0) {
    return (
      <div className="text-center py-12">
        <Bell className="h-16 w-16 mx-auto mb-4 text-gray-400" />
        <p className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
          No Active Alerts
        </p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          All systems are operating normally
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {alerts.map((alert) => (
        <Card key={alert.id} className="p-6">
          <div className="flex items-start gap-4">
            <div
              className={`p-2 rounded-lg ${
                alert.severity === 'critical'
                  ? 'bg-red-100 dark:bg-red-900'
                  : alert.severity === 'warning'
                  ? 'bg-yellow-100 dark:bg-yellow-900'
                  : 'bg-blue-100 dark:bg-blue-900'
              }`}
            >
              <AlertTriangle
                className={`h-6 w-6 ${
                  alert.severity === 'critical'
                    ? 'text-red-600 dark:text-red-300'
                    : alert.severity === 'warning'
                    ? 'text-yellow-600 dark:text-yellow-300'
                    : 'text-blue-600 dark:text-blue-300'
                }`}
              />
            </div>

            <div className="flex-1">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                    {alert.message}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {new Date(alert.triggered_date).toLocaleString()}
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    alert.severity === 'critical'
                      ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'
                      : alert.severity === 'warning'
                      ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300'
                      : 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300'
                  }`}
                >
                  {alert.severity}
                </span>
              </div>

              {alert.entity_type && (
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                  {alert.entity_type} #{alert.entity_id}
                </p>
              )}

              <div className="flex gap-2">
                {!alert.is_acknowledged && (
                  <button
                    onClick={async () => {
                      await monitoringService.acknowledgeAlert(alert.id);
                    }}
                    className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                  >
                    Acknowledge
                  </button>
                )}
                {alert.status !== 'resolved' && (
                  <button
                    onClick={async () => {
                      await monitoringService.resolveAlert(alert.id);
                    }}
                    className="px-3 py-1 text-sm bg-green-600 text-white rounded hover:bg-green-700"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};

// ============================================================================
// Helper Components
// ============================================================================

interface HealthCheckItemProps {
  label: string;
  status: boolean;
}

const HealthCheckItem: React.FC<HealthCheckItemProps> = ({ label, status }) => (
  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
    <span className="text-sm font-medium text-gray-900 dark:text-white">{label}</span>
    <span
      className={`px-2 py-1 rounded text-xs font-medium ${
        status
          ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300'
          : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300'
      }`}
    >
      {status ? 'OK' : 'Error'}
    </span>
  </div>
);

export default MonitoringDashboard;

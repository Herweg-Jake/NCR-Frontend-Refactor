import { apiClient } from './client';

// ============================================================================
// Monitoring Types
// ============================================================================

export interface SystemMetrics {
  cpu: {
    percent: number;
    count: number;
    unit: string;
  };
  memory: {
    total: number;
    used: number;
    available: number;
    percent: number;
    unit: string;
  };
  disk: {
    total: number;
    used: number;
    free: number;
    percent: number;
    unit: string;
  };
  timestamp: string;
}

export interface VMMetrics {
  total_vms: number;
  running_vms: number;
  stopped_vms: number;
  status_breakdown: Record<string, number>;
  uptime_percent: number;
  timestamp: string;
}

export interface UserMetrics {
  total_users: number;
  users_by_role: Record<string, number>;
  active_last_24h: number;
  timestamp: string;
}

export interface MetricHistoryPoint {
  timestamp: string;
  metric_name: string;
  value: number | null;
  unit: string | null;
  metadata: any;
}

export interface Alert {
  id: number;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  entity_type: string | null;
  entity_id: number | null;
  triggered_date: string;
  status: string;
  is_acknowledged: boolean;
  resolved_date: string | null;
}

export interface AlertRule {
  id: number;
  name: string;
  description: string | null;
  metric_type: string;
  metric_name: string | null;
  condition: string;
  threshold: number | null;
  severity: string;
  notification_channels: string[];
  cooldown_minutes: number;
}

export interface AlertRuleCreate {
  name: string;
  description?: string;
  metric_type: string;
  metric_name?: string;
  condition: string;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  notification_channels?: string[];
  notification_config?: any;
  cooldown_minutes?: number;
}

export interface HealthCheck {
  status: 'healthy' | 'degraded';
  checks: {
    database: boolean;
    redis: boolean;
    disk_space: boolean;
  };
  timestamp: string;
}

// ============================================================================
// Monitoring Service
// ============================================================================

class MonitoringService {
  /**
   * Get system health check
   */
  async getHealth(): Promise<HealthCheck> {
    return apiClient.get<HealthCheck>('/monitoring/health');
  }

  /**
   * Get current system metrics (CPU, RAM, disk)
   */
  async getSystemMetrics(): Promise<SystemMetrics> {
    return apiClient.get<SystemMetrics>('/monitoring/metrics/system');
  }

  /**
   * Get VM status metrics
   */
  async getVMMetrics(courseId?: number): Promise<VMMetrics> {
    return apiClient.get<VMMetrics>(
      '/monitoring/metrics/vms',
      courseId ? { course_id: courseId } : undefined
    );
  }

  /**
   * Get user activity metrics
   */
  async getUserMetrics(): Promise<UserMetrics> {
    return apiClient.get<UserMetrics>('/monitoring/metrics/users');
  }

  /**
   * Get historical metrics
   */
  async getMetricsHistory(
    metricType: string,
    metricName?: string,
    hours: number = 24
  ): Promise<MetricHistoryPoint[]> {
    const response = await apiClient.get<{ metrics: MetricHistoryPoint[] }>(
      '/monitoring/metrics/history',
      { metric_type: metricType, metric_name: metricName, hours }
    );
    return response.metrics;
  }

  /**
   * Get active alerts
   */
  async getAlerts(status?: string, severity?: string, limit: number = 50): Promise<Alert[]> {
    const response = await apiClient.get<{ alerts: Alert[] }>(
      '/monitoring/alerts',
      { status, severity, limit }
    );
    return response.alerts;
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId: number): Promise<{ message: string }> {
    return apiClient.post(`/monitoring/alerts/${alertId}/acknowledge`);
  }

  /**
   * Resolve an alert
   */
  async resolveAlert(alertId: number): Promise<{ message: string }> {
    return apiClient.post(`/monitoring/alerts/${alertId}/resolve`);
  }

  /**
   * Get alert rules
   */
  async getAlertRules(): Promise<AlertRule[]> {
    const response = await apiClient.get<{ rules: AlertRule[] }>('/monitoring/alerts/rules');
    return response.rules;
  }

  /**
   * Create alert rule
   */
  async createAlertRule(rule: AlertRuleCreate): Promise<{ id: number; message: string }> {
    return apiClient.post('/monitoring/alerts/rules', rule);
  }
}

export const monitoringService = new MonitoringService();

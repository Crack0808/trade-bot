/**
 * Notification Service - Trading alerts and audit logging
 * 
 * Sends notifications via Telegram and logs all trading events
 * 
 * Requirements: 11.1, 11.2, 11.3
 */

import type {
  NotificationPayload,
  NotificationChannel,
  NotificationEventType,
} from '../types/index.js';

// Audit log type (not exported from types, define locally)
interface AuditLog {
  id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  detail: Record<string, unknown>;
  createdAt: Date;
}

export interface NotificationServiceConfig {
  // Telegram bot token
  telegramBotToken?: string;
  // Default notification channels
  defaultChannels: NotificationChannel[];
  // Rate limiting
  maxNotificationsPerMinute: number;
  // Audit log retention days
  auditRetentionDays: number;
}

const DEFAULT_CONFIG: NotificationServiceConfig = {
  defaultChannels: ['telegram'],
  maxNotificationsPerMinute: 30,
  auditRetentionDays: 90,
};

interface UserNotificationSettings {
  userId: string;
  channels: NotificationChannel[];
  telegramChatId?: string;
  email?: string;
  enabledEvents: NotificationEventType[];
}

/**
 * Notification Service - Handles alerts and audit logging
 */
export class NotificationService {
  private config: NotificationServiceConfig;
  private userSettings: Map<string, UserNotificationSettings> = new Map();
  private auditLogs: AuditLog[] = [];
  private notificationTimestamps: number[] = [];

  constructor(config: Partial<NotificationServiceConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Configure notification settings for a user
   */
  configureUser(settings: UserNotificationSettings): void {
    this.userSettings.set(settings.userId, settings);
  }

  /**
   * Send a notification
   */
  async notify(payload: NotificationPayload): Promise<boolean> {
    // Rate limiting
    if (!this.checkRateLimit()) {
      console.warn('[NOTIFICATION] Rate limit exceeded, notification dropped');
      return false;
    }

    const settings = this.userSettings.get(payload.userId);
    if (!settings) {
      // Use default channels
      return this.sendToChannels(payload, this.config.defaultChannels);
    }

    // Check if event type is enabled
    if (!settings.enabledEvents.includes(payload.eventType)) {
      return false;
    }

    return this.sendToChannels(payload, settings.channels, settings);
  }

  /**
   * Send notification to specified channels
   */
  private async sendToChannels(
    payload: NotificationPayload,
    channels: NotificationChannel[],
    settings?: UserNotificationSettings
  ): Promise<boolean> {
    const results = await Promise.all(
      channels.map(channel => this.sendToChannel(payload, channel, settings))
    );
    return results.some(r => r);
  }

  /**
   * Send to a specific channel
   */
  private async sendToChannel(
    payload: NotificationPayload,
    channel: NotificationChannel,
    settings?: UserNotificationSettings
  ): Promise<boolean> {
    try {
      switch (channel) {
        case 'telegram':
          return this.sendTelegram(payload, settings?.telegramChatId);
        case 'email':
          return this.sendEmail(payload, settings?.email);
        case 'webhook':
          return this.sendWebhook(payload);
        default:
          return false;
      }
    } catch (error) {
      console.error(`[NOTIFICATION] Failed to send to ${channel}:`, error);
      return false;
    }
  }

  /**
   * Send Telegram notification
   */
  private async sendTelegram(payload: NotificationPayload, chatId?: string): Promise<boolean> {
    if (!this.config.telegramBotToken || !chatId) {
      return false;
    }

    const message = this.formatMessage(payload);
    const url = `https://api.telegram.org/bot${this.config.telegramBotToken}/sendMessage`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: 'HTML',
        }),
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Send email notification (placeholder)
   */
  private async sendEmail(_payload: NotificationPayload, _email?: string): Promise<boolean> {
    // In production, integrate with email service (SendGrid, SES, etc.)
    console.log('[NOTIFICATION] Email sending not implemented');
    return false;
  }

  /**
   * Send webhook notification (placeholder)
   */
  private async sendWebhook(_payload: NotificationPayload): Promise<boolean> {
    // In production, send to configured webhook URL
    console.log('[NOTIFICATION] Webhook sending not implemented');
    return false;
  }

  /**
   * Format notification message
   */
  private formatMessage(payload: NotificationPayload): string {
    const emoji = this.getEmoji(payload.eventType);
    const timestamp = new Date(payload.timestamp).toISOString();
    const priority = payload.priority === 'urgent' ? '🚨 ' : payload.priority === 'high' ? '⚡ ' : '';

    let message = `${priority}${emoji} <b>${payload.title}</b>\n`;
    message += `📅 ${timestamp}\n\n`;
    message += payload.message;

    if (payload.data) {
      message += '\n\n<pre>' + JSON.stringify(payload.data, null, 2) + '</pre>';
    }

    return message;
  }

  /**
   * Get emoji for event type
   */
  private getEmoji(type: NotificationEventType): string {
    const emojis: Record<NotificationEventType, string> = {
      position_opened: '🟢',
      position_closed: '🔴',
      stop_loss_triggered: '🛑',
      take_profit_triggered: '💰',
      risk_control_activated: '⚠️',
      execution_failed: '❌',
      strategy_started: '▶️',
      strategy_stopped: '⏹️',
      strategy_paused: '⏸️',
      daily_summary: '📊',
      kill_switch_activated: '🚨',
    };
    return emojis[type] || '📢';
  }

  /**
   * Check rate limit
   */
  private checkRateLimit(): boolean {
    const now = Date.now();
    const oneMinuteAgo = now - 60 * 1000;
    
    // Clean old timestamps
    this.notificationTimestamps = this.notificationTimestamps.filter(t => t > oneMinuteAgo);
    
    if (this.notificationTimestamps.length >= this.config.maxNotificationsPerMinute) {
      return false;
    }

    this.notificationTimestamps.push(now);
    return true;
  }

  /**
   * Log an audit event
   */
  logAudit(log: Omit<AuditLog, 'id' | 'createdAt'>): void {
    const auditLog: AuditLog = {
      ...log,
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
    };

    this.auditLogs.push(auditLog);

    // Clean old logs
    this.cleanOldAuditLogs();
  }

  /**
   * Get audit logs
   */
  getAuditLogs(filters?: {
    userId?: string;
    action?: string;
    startTime?: Date;
    endTime?: Date;
    limit?: number;
  }): AuditLog[] {
    let logs = [...this.auditLogs];

    if (filters?.userId) {
      logs = logs.filter(l => l.actorId === filters.userId);
    }

    if (filters?.action) {
      logs = logs.filter(l => l.action === filters.action);
    }

    if (filters?.startTime) {
      logs = logs.filter(l => l.createdAt >= filters.startTime!);
    }

    if (filters?.endTime) {
      logs = logs.filter(l => l.createdAt <= filters.endTime!);
    }

    // Sort by newest first
    logs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    if (filters?.limit) {
      logs = logs.slice(0, filters.limit);
    }

    return logs;
  }

  /**
   * Clean old audit logs
   */
  private cleanOldAuditLogs(): void {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - this.config.auditRetentionDays);

    this.auditLogs = this.auditLogs.filter(l => l.createdAt >= cutoff);
  }

  /**
   * Log strategy signal
   */
  logSignal(
    userId: string,
    strategyId: string,
    signal: {
      type: 'ENTRY' | 'EXIT';
      side: 'BUY' | 'SELL';
      price: number;
      reason: string;
      indicators: Record<string, number | null>;
    }
  ): void {
    this.logAudit({
      actorId: userId,
      action: 'strategy_signal',
      targetType: 'strategy',
      targetId: strategyId,
      detail: signal,
    });
  }

  /**
   * Log order event
   */
  logOrder(
    userId: string,
    orderId: string,
    action: 'submitted' | 'filled' | 'failed' | 'cancelled',
    detail: Record<string, unknown>
  ): void {
    this.logAudit({
      actorId: userId,
      action: `order_${action}`,
      targetType: 'order',
      targetId: orderId,
      detail,
    });
  }

  /**
   * Log parameter change
   */
  logParameterChange(
    userId: string,
    targetType: 'strategy' | 'risk_rule',
    targetId: string,
    oldValue: unknown,
    newValue: unknown
  ): void {
    this.logAudit({
      actorId: userId,
      action: 'parameter_change',
      targetType,
      targetId,
      detail: { oldValue, newValue },
    });
  }

  /**
   * Get notification statistics
   */
  getStats(): NotificationStats {
    return {
      totalAuditLogs: this.auditLogs.length,
      notificationsLastMinute: this.notificationTimestamps.length,
      configuredUsers: this.userSettings.size,
    };
  }
}

export interface NotificationStats {
  totalAuditLogs: number;
  notificationsLastMinute: number;
  configuredUsers: number;
}

// Singleton instance
let notificationServiceInstance: NotificationService | null = null;

export function getNotificationService(config?: Partial<NotificationServiceConfig>): NotificationService {
  if (!notificationServiceInstance) {
    notificationServiceInstance = new NotificationService(config);
  }
  return notificationServiceInstance;
}

export function resetNotificationService(): void {
  notificationServiceInstance = null;
}

/**
 * Notification Types for DEX Quant Trading Bot
 */

export type NotificationChannel = 'telegram' | 'email' | 'webhook';

export type NotificationEventType = 
  | 'position_opened'
  | 'position_closed'
  | 'stop_loss_triggered'
  | 'take_profit_triggered'
  | 'risk_control_activated'
  | 'execution_failed'
  | 'strategy_started'
  | 'strategy_stopped'
  | 'strategy_paused'
  | 'daily_summary'
  | 'kill_switch_activated';

export interface NotificationConfig {
  userId: string;
  channel: NotificationChannel;
  enabled: boolean;
  // Channel-specific config
  telegramChatId?: string;
  email?: string;
  webhookUrl?: string;
  // Event filters
  enabledEvents: NotificationEventType[];
}

export interface NotificationPayload {
  eventType: NotificationEventType;
  userId: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  timestamp: number;
  priority: 'low' | 'normal' | 'high' | 'urgent';
}

export interface NotificationResult {
  success: boolean;
  channel: NotificationChannel;
  messageId?: string;
  error?: string;
  timestamp: number;
}

// Telegram-specific types
export interface TelegramMessage {
  chatId: string;
  text: string;
  parseMode?: 'HTML' | 'Markdown' | 'MarkdownV2';
  disableNotification?: boolean;
}

// Email-specific types
export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

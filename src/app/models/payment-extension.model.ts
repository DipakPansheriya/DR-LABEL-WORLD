import { Timestamp } from 'firebase/firestore';
import { roundAmount } from '../pipe/amount.pipe';

export interface PaymentExtensionRecord {
  invoiceId?: string;
  originalDueDate: any;
  previousDueDate: any;
  revisedDueDate: any;
  additionalDays: number;
  extensionDate: any;
  createdBy?: string;
  note?: string;
}

export type InvoicePaymentStatus = 'Pending' | 'Partial' | 'Done' | 'Overdue';

export function toJsDate(value: any): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (typeof value.toDate === 'function') return value.toDate();
  if (value.seconds) return new Date(value.seconds * 1000);
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export function addDaysToDate(baseDate: any, days: number): Date {
  const date = toJsDate(baseDate) || new Date();
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + (Number(days) || 0));
  return result;
}

export function computeInvoicePaymentStatus(
  invoice: any,
  totalReceived: number = 0
): {
  status: InvoicePaymentStatus;
  daysDiff: number;
  received: number;
  outstanding: number;
} {
  const grandTotal = roundAmount(Number(invoice?.grandTotal) || 0);
  const received = roundAmount(Math.max(0, Number(totalReceived) || 0));
  const outstanding = roundAmount(Math.max(0, grandTotal - received));

  // Full payment received -> always Done, even if due date has passed
  if (grandTotal > 0 && outstanding <= 0) {
    return { status: 'Done', daysDiff: 0, received, outstanding: 0 };
  }

  const due = toJsDate(invoice?.currentDueDate || invoice?.originalDueDate);
  let diffDays = 0;
  if (due) {
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
    diffDays = Math.round((dueMidnight - todayMidnight) / (1000 * 60 * 60 * 24));

    // Outstanding payment and current date is strictly after latest revised due date
    if (diffDays < 0) {
      return {
        status: 'Overdue',
        daysDiff: Math.abs(diffDays),
        received,
        outstanding,
      };
    }
  }

  // Partially paid and not yet overdue
  if (received > 0 && outstanding > 0) {
    return { status: 'Partial', daysDiff: diffDays, received, outstanding };
  }

  // No payment received and not yet overdue
  return { status: 'Pending', daysDiff: diffDays, received: 0, outstanding };
}

import { addDaysToDate, computeInvoicePaymentStatus } from './payment-extension.model';

describe('payment-extension.model', () => {
  it('calculates due date correctly (20-12-2026 + 20 days = 09-01-2027) and chains extensions (+3 -> 12-01-2027, +4 -> 16-01-2027)', () => {
    const invoiceDate = new Date(2026, 11, 20); // 20-12-2026
    const originalDue = addDaysToDate(invoiceDate, 20);
    expect(originalDue.getFullYear()).toBe(2027);
    expect(originalDue.getMonth()).toBe(0);
    expect(originalDue.getDate()).toBe(9);

    const ext1 = addDaysToDate(originalDue, 3);
    expect(ext1.getFullYear()).toBe(2027);
    expect(ext1.getMonth()).toBe(0);
    expect(ext1.getDate()).toBe(12);

    const ext2 = addDaysToDate(ext1, 4);
    expect(ext2.getFullYear()).toBe(2027);
    expect(ext2.getMonth()).toBe(0);
    expect(ext2.getDate()).toBe(16);
  });

  it('computes Pending, Partial, Done, and Overdue statuses accurately', () => {
    const futureDue = addDaysToDate(new Date(), 5);
    const pastDue = addDaysToDate(new Date(), -2);

    expect(computeInvoicePaymentStatus({ grandTotal: 1000, currentDueDate: futureDue }, 0).status).toBe('Pending');
    expect(computeInvoicePaymentStatus({ grandTotal: 1000, currentDueDate: futureDue }, 400).status).toBe('Partial');
    expect(computeInvoicePaymentStatus({ grandTotal: 1000, currentDueDate: futureDue }, 1000).status).toBe('Done');
    expect(computeInvoicePaymentStatus({ grandTotal: 1000, currentDueDate: pastDue }, 0).status).toBe('Overdue');
    expect(computeInvoicePaymentStatus({ grandTotal: 1000, currentDueDate: pastDue }, 400).status).toBe('Overdue');
    // Fully paid invoice never becomes Overdue
    expect(computeInvoicePaymentStatus({ grandTotal: 1000, currentDueDate: pastDue }, 1000).status).toBe('Done');
  });
});

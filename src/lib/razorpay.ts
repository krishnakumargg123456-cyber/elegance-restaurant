import { apiRequest } from './api';
import type { OnlineOrderRecord } from '../types/elegance';

export interface PaymentCreateResponse {
  mode: 'razorpay_checkout' | 'hmac_simulated';
  orderId: string;
  orderNumber: string;
  amountPaise: number;
  currency: string;
  provider: string;
  keyId: string;
  merchantId: string;
  gatewayOrderId: string;
  razorpayOrderId?: string;
  isSandbox: boolean;
  prefill?: {
    name: string;
    email?: string;
    contact?: string;
  };
  sandboxChallenge?: {
    gatewayPaymentId: string;
    signature: string;
  };
}

export interface RazorpaySuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailurePayload {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
    step?: string;
    metadata?: {
      order_id?: string;
      payment_id?: string;
    };
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (resp: RazorpayFailurePayload) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => {
        razorpayScriptPromise = null;
        reject(new Error('Unable to load Razorpay Checkout script. Check your internet connection.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve();
      else {
        razorpayScriptPromise = null;
        reject(new Error('Razorpay SDK loaded but failed to initialize.'));
      }
    };
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Unable to reach Razorpay Checkout CDN.'));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

export async function openRazorpayModal(opts: {
  payment: PaymentCreateResponse;
  preferredMethod?: string;
  onSuccess: (resp: RazorpaySuccessPayload) => Promise<void> | void;
  onFailure: (reason: string) => void;
  onDismiss: () => void;
}): Promise<void> {
  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout is unavailable in this browser.');
  }

  let settled = false;
  const rzpMethodMap: Record<string, string | undefined> = {
    UPI: 'upi',
    CARD: 'card',
    NET_BANKING: 'netbanking',
    WALLET: 'wallet',
  };
  const preferred = opts.preferredMethod ? rzpMethodMap[opts.preferredMethod] : undefined;

  const rzp = new window.Razorpay({
    key: opts.payment.keyId,
    amount: opts.payment.amountPaise,
    currency: opts.payment.currency || 'INR',
    name: 'ÉLÉGANCE RESTAURANT',
    description: `Order #${opts.payment.orderNumber}`,
    order_id: opts.payment.razorpayOrderId || opts.payment.gatewayOrderId,
    prefill: {
      name: opts.payment.prefill?.name || '',
      email: opts.payment.prefill?.email || '',
      contact: opts.payment.prefill?.contact || '',
      ...(preferred ? { method: preferred } : {}),
    },
    notes: {
      orderNumber: opts.payment.orderNumber,
      orderId: opts.payment.orderId,
    },
    theme: {
      color: '#B4532A',
    },
    modal: {
      confirm_close: true,
      ondismiss: () => {
        if (!settled) {
          settled = true;
          opts.onDismiss();
        }
      },
    },
    handler: async (response: RazorpaySuccessPayload) => {
      settled = true;
      await opts.onSuccess(response);
    },
  });

  rzp.on('payment.failed', (failure: RazorpayFailurePayload) => {
    if (settled) return;
    settled = true;
    const msg =
      failure?.error?.description ||
      failure?.error?.reason ||
      'Payment could not be completed. Please try again.';
    opts.onFailure(msg);
  });

  rzp.open();
}

export async function verifyGatewayPaymentOnServer(params: {
  orderId: string;
  gatewayOrderId: string;
  gatewayPaymentId: string;
  signature: string;
}): Promise<{ verified: boolean; order: OnlineOrderRecord }> {
  return apiRequest<{ verified: boolean; order: OnlineOrderRecord }>('/api/payment/verify', {
    method: 'POST',
    body: {
      orderId: params.orderId,
      gatewayOrderId: params.gatewayOrderId,
      gatewayPaymentId: params.gatewayPaymentId,
      signature: params.signature,
    },
  });
}

export async function recordGatewayPaymentFailure(params: {
  orderId: string;
  reason: string;
  gatewayOrderId?: string;
}): Promise<void> {
  await apiRequest('/api/payment/fail', {
    method: 'POST',
    body: params,
  }).catch(() => {});
}

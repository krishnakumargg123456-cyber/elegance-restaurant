export const MERCHANT_INFO = {
  brandName: 'ÉLÉGANCE RESTAURANT',
  createdBy: 'Krishna Kumar',
  upiPayeeName: 'Krishna Kumar',
  upiId: 'kumark04906@oksbi',
  upiQrImageUrl: '/assets/krishna-upi-qr.jpg',
  contactEmail: 'kumark04906@gmail.com',
  contactPhoneDisplay: '+91 96935 33817',
  contactPhoneRaw: '+919693533817',
  whatsappDigits: '919693533817',
} as const;

export function buildMerchantUpiUri(opts: {
  amountPaise: number;
  transactionRef: string;
  note?: string;
}): string {
  const amountRupees = Math.max(1, opts.amountPaise / 100).toFixed(2);
  const params = new URLSearchParams({
    pa: MERCHANT_INFO.upiId,
    pn: MERCHANT_INFO.upiPayeeName,
    tr: opts.transactionRef,
    tn: opts.note || `ÉLÉGANCE Order ${opts.transactionRef}`,
    am: amountRupees,
    cu: 'INR',
  });
  return `upi://pay?${params.toString()}`;
}

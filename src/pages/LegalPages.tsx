import { ArrowLeft, Shield } from 'lucide-react';
import { motion } from 'motion/react';
import { SanjuLogo } from '../components/SanjuLogo';

export function LegalPages({
  docType,
  onNavigate,
}: {
  docType: 'privacy' | 'terms' | 'customer-terms';
  onNavigate: (path: string) => void;
}) {
  const titles = {
    privacy: 'Privacy Policy & DPDP Act 2023 Notice',
    terms: 'Platform Terms of Service',
    'customer-terms': 'Restaurant & Diner Ordering Terms',
  };

  return (
    <div className="min-h-screen bg-[#F6EFE4] text-[#2B1710]">
      <header className="sticky top-0 z-30 border-b border-[#2B1710]/10 bg-[#F6EFE4]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <SanjuLogo size={32} variant="cream" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FAF5ED] border border-[#2B1710]/15 text-xs font-semibold text-[#2B1710] hover:border-[#B4532A] hover:text-[#B4532A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-12 space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-3"
        >
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-[#B4532A]">
            <Shield className="w-4 h-4" />
            Legal & Compliance
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl text-[#2B1710] tracking-tight">
            {titles[docType]}
          </h1>
          <p className="text-xs text-[#6B4E42]">
            Effective Date: November 2026 · Jurisdiction: India (DPDP Act 2023 Compliant)
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="soft-card rounded-3xl bg-[#FAF5ED] border border-[#2B1710]/10 p-6 sm:p-8 space-y-6 text-sm text-[#44261B] leading-relaxed"
        >
          <section className="space-y-2">
            <h2 className="text-base font-extrabold text-[#2B1710]">1. Data Collected & Purpose</h2>
            <p>
              SANJU collects only the data necessary to operate table QR ordering, kitchen fulfillment, loyalty rewards,
              GST invoicing, and restaurant operations. Guest menu browsing does not create an identity record. Mobile
              number, email, and name are collected only when you confirm an order or register a restaurant account.
            </p>
          </section>
          <section className="space-y-2 border-t border-[#2B1710]/10 pt-5">
            <h2 className="text-base font-extrabold text-[#2B1710]">2. Sub-Processors & Payment Security</h2>
            <p>
              Identity verification is processed via Clerk (when configured) and SANJU authentication APIs. Digital
              payments settle directly to the participating restaurant’s Razorpay or Cashfree merchant account. SANJU
              never stores raw card numbers or CVV data.
            </p>
          </section>
          <section className="space-y-2 border-t border-[#2B1710]/10 pt-5">
            <h2 className="text-base font-extrabold text-[#2B1710]">3. Account Deletion & Statutory Retention</h2>
            <p>
              Diners may request immediate account deletion and personal data anonymization from their account controls.
              Completed GST tax invoices, FSSAI audit trails, and payment settlement ledgers are retained strictly as
              required under Indian tax law without personally identifiable contact details.
            </p>
          </section>
          <section className="space-y-2 border-t border-[#2B1710]/10 pt-5">
            <h2 className="text-base font-extrabold text-[#2B1710]">4. Grievance Officer &amp; Contact</h2>
            <p>
              For data access, correction, or support inquiries under the Digital Personal Data Protection Act 2023,
              contact: <span className="font-semibold text-[#B4532A]">kumark04906@gmail.com</span> · Phone:{' '}
              <span className="font-semibold text-[#B4532A]">+91 96935 33817</span>. Website Created by{' '}
              <strong className="text-[#2B1710]">Krishna Kumar</strong>.
            </p>
          </section>
        </motion.div>
      </main>
    </div>
  );
}

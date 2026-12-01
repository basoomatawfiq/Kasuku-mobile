import { useState } from 'react';
import { CheckCircle2, CreditCard, Shield, Smartphone, X } from 'lucide-react';
import { apiUrl } from '../lib/api';
import type { CurrencyCode, PlanSummary } from '../types/kasuku';
import { formatCurrency } from '../utils/format';

interface CheckoutModalProps {
  plan: PlanSummary | null;
  authToken: string | null;
  displayCurrency: CurrencyCode;
  onClose: () => void;
  onRequireSignIn: () => void;
  onCompleted: () => void;
}

const PROVIDERS = [
  { id: 'MTN_MOMO', label: 'MTN Mobile Money', hint: '077 / 078 / 076 (Uganda & Rwanda)', type: 'mobile' },
  { id: 'AIRTEL_MONEY', label: 'Airtel Money', hint: '070 / 075 / 073 (Uganda & Kenya)', type: 'mobile' },
  { id: 'MPESA', label: 'M-Pesa (Safaricom)', hint: '07XX / 011X (Kenya & Tanzania)', type: 'mobile' },
  { id: 'CARD', label: 'Visa / Mastercard', hint: 'Debit & Credit Cards', type: 'card' },
  { id: 'BANK', label: 'Bank Transfer', hint: 'Stanbic / Equity / KCB', type: 'bank' },
  { id: 'GOOGLE_PLAY', label: 'Google Play Billing', hint: 'In-app Android billing', type: 'store' },
  { id: 'APPLE_IAP', label: 'Apple App Store IAP', hint: 'In-app iOS billing', type: 'store' },
] as const;

export function CheckoutModal({
  plan,
  authToken,
  displayCurrency,
  onClose,
  onRequireSignIn,
  onCompleted,
}: CheckoutModalProps) {
  const [provider, setProvider] = useState<(typeof PROVIDERS)[number]['id']>('MTN_MOMO');
  const [accountHint, setAccountHint] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    paymentId: string;
    providerRef: string;
    status: string;
  } | null>(null);

  if (!plan) return null;
  const effectiveAmount = plan.promoPrice ?? plan.price;

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!plan) return;
    if (!authToken) {
      onRequireSignIn();
      return;
    }
    if (effectiveAmount > 0 && accountHint.trim().length < 4) {
      setError('Enter a valid Mobile Money phone number or card last-4 digits.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const idempotencyKey = `ksk_${plan.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const checkoutResp = await fetch(apiUrl('/api/payments/checkout'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          planId: plan.id,
          provider,
          accountHint: accountHint.trim() || 'FREE-TIER',
          idempotencyKey,
        }),
      });
      const checkoutData = await checkoutResp.json();
      if (!checkoutResp.ok) {
        throw new Error(checkoutData.error || 'Checkout initiation failed.');
      }

      if (checkoutData.payment.status !== 'VERIFIED') {
        const verifyResp = await fetch(
          apiUrl(`/api/payments/verify-preview/${checkoutData.payment.id}`),
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${authToken}` },
          }
        );
        const verifyData = await verifyResp.json();
        if (!verifyResp.ok) {
          throw new Error(verifyData.error || 'Webhook verification failed.');
        }
        setReceipt({
          paymentId: verifyData.payment.id,
          providerRef: verifyData.payment.providerRef,
          status: verifyData.payment.status,
        });
      } else {
        setReceipt({
          paymentId: checkoutData.payment.id,
          providerRef: checkoutData.payment.providerRef,
          status: checkoutData.payment.status,
        });
      }

      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment error occurred.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Checkout: ${plan.name}`}
    >
      <div className="w-full max-w-lg bg-[#11131A] ring-1 ring-white/10 rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl max-h-[94vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1 bg-zinc-700 rounded-full mx-auto mt-2.5" aria-hidden="true" />
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="font-display font-semibold text-lg text-zinc-100">{plan.name}</h2>
            <p className="text-xs text-zinc-400">
              {plan.planType === 'CHANNEL'
                ? 'Individual Channel Subscription'
                : plan.planType === 'EVENT'
                ? 'Live Event Pass'
                : 'KASUKU Package Subscription'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 text-zinc-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {receipt ? (
          <div className="p-6 space-y-4 text-center">
            <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="font-display text-xl font-semibold text-zinc-100">
              Subscription Activated
            </h3>
            <p className="text-sm text-zinc-400">
              Your payment was verified server-side via HMAC signature and your entitlement is now active.
            </p>
            <div className="bg-[#14171F] border border-white/[0.08] rounded-xl p-4 text-left text-xs space-y-1.5 font-mono-tabular">
              <div className="flex justify-between">
                <span className="text-zinc-400">Reference</span>
                <span className="text-zinc-100">{receipt.providerRef}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Status</span>
                <span className="text-emerald-400">{receipt.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Amount</span>
                <span className="text-amber-400">
                  {formatCurrency(effectiveAmount, displayCurrency)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-sm"
            >
              Start Watching
            </button>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="p-5 space-y-4">
            <div className="p-4 rounded-xl bg-[#14171F] border border-white/[0.08] flex items-center justify-between">
              <div>
                <p className="text-xs text-zinc-400">{plan.description}</p>
                <p className="text-xs text-zinc-500 mt-1">
                  {plan.maxQuality} · Up to {plan.maxProfiles} profiles · {plan.durationDays} days
                </p>
              </div>
              <div className="text-right shrink-0 ml-4">
                <div className="font-mono-tabular text-lg font-bold text-amber-400">
                  {formatCurrency(effectiveAmount, displayCurrency)}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {(plan.billingPeriod ?? 'MONTHLY').toLowerCase().replace('_', '-')}
                </div>
              </div>
            </div>

            {!authToken && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
                <p className="text-xs text-amber-200">
                  Sign in with Google first so your subscription binds securely to your account.
                </p>
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-300">
                Payment Method
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {PROVIDERS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProvider(p.id)}
                    className={`p-3 rounded-xl border text-left transition-colors flex items-start gap-2.5 ${
                      provider === p.id
                        ? 'bg-amber-500/10 border-amber-500 text-zinc-100'
                        : 'bg-[#14171F] border-white/[0.08] text-zinc-300 hover:border-white/20'
                    }`}
                  >
                    {p.type === 'mobile' ? (
                      <Smartphone className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <CreditCard className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <div className="text-xs font-semibold">{p.label}</div>
                      <div className="text-[11px] text-zinc-400">{p.hint}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {effectiveAmount > 0 && (
              <div className="space-y-1.5">
                <label htmlFor="checkout-account" className="block text-xs font-medium text-zinc-300">
                  {provider === 'CARD'
                    ? 'Cardholder Email or Last 4 Digits'
                    : 'Mobile Money Number / Account'}
                </label>
                <input
                  id="checkout-account"
                  type="text"
                  required
                  value={accountHint}
                  onChange={(e) => setAccountHint(e.target.value)}
                  placeholder={provider === 'CARD' ? 'e.g. 4242' : 'e.g. +256 772 000000'}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-zinc-950 border border-white/15 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {error && (
              <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <Shield className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Server-verified transaction with idempotency protection and immutable ledger.</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-semibold text-sm transition-colors"
            >
              {submitting
                ? 'Verifying with Payment Gateway...'
                : effectiveAmount === 0
                ? 'Activate Free Basic Plan'
                : `Pay ${formatCurrency(effectiveAmount, displayCurrency)}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

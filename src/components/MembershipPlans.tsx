import { Check, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MEMBERSHIP_PLANS } from '../data/programs';
import { getCurrentIdToken } from '../lib/firebase';
import type { BillingCycle, PlanId, SubscriptionRecord } from '../types/fitness';

interface MembershipPlansProps {
  currentSubscription: SubscriptionRecord | null;
  isAuthenticated: boolean;
  onSubscriptionUpdated: (sub: SubscriptionRecord) => void;
  onSaveSubscriptionToFirestore: (input: Partial<SubscriptionRecord>) => Promise<SubscriptionRecord>;
  onRequireSignIn: () => void;
}

interface ServerPlansStatus {
  maxPriceUsd: number;
  stripeConfigured: boolean;
  payoutConfigured: boolean;
  payoutLabel: string | null;
}

export function MembershipPlans({
  currentSubscription,
  isAuthenticated,
  onSubscriptionUpdated,
  onSaveSubscriptionToFirestore,
  onRequireSignIn,
}: MembershipPlansProps) {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [serverStatus, setServerStatus] = useState<ServerPlansStatus>({
    maxPriceUsd: 10,
    stripeConfigured: false,
    payoutConfigured: false,
    payoutLabel: null,
  });
  const [processingPlan, setProcessingPlan] = useState<PlanId | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activePlanId: PlanId = currentSubscription?.status === 'active' ? currentSubscription.planId : 'free';

  useEffect(() => {
    fetch('/api/plans')
      .then((res) => res.json())
      .then((data: ServerPlansStatus) => {
        setServerStatus({
          maxPriceUsd: data.maxPriceUsd ?? 10,
          stripeConfigured: Boolean(data.stripeConfigured),
          payoutConfigured: Boolean(data.payoutConfigured),
          payoutLabel: data.payoutLabel ?? null,
        });
      })
      .catch(() => {
        // Keep defaults if offline
      });
  }, []);

  const handleSelectPlan = async (planId: PlanId) => {
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }

    setProcessingPlan(planId);
    setStatusMessage(null);

    try {
      const token = await getCurrentIdToken();
      if (!token) {
        onRequireSignIn();
        return;
      }

      const resp = await fetch('/api/checkout/create-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId,
          passType: billingCycle,
        }),
      });

      const payload = (await resp.json()) as {
        mode?: 'instant' | 'sandbox' | 'stripe';
        checkoutUrl?: string;
        planId?: PlanId;
        billingCycle?: BillingCycle;
        amountUsd?: number;
        receiptId?: string;
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(payload.error || 'Could not process plan change.');
      }

      if (payload.mode === 'stripe' && payload.checkoutUrl) {
        window.location.assign(payload.checkoutUrl);
        return;
      }

      const saved = await onSaveSubscriptionToFirestore({
        planId: payload.planId ?? planId,
        billingCycle: payload.billingCycle ?? billingCycle,
        amountUsd: payload.amountUsd ?? 0,
        status: 'active',
        checkoutMode: 'sandbox',
        receiptId: payload.receiptId ?? `rcpt_${Date.now()}`,
      });
      onSubscriptionUpdated(saved);

      setStatusMessage({
        type: 'success',
        text:
          planId === 'free'
            ? 'Switched to Starter ($0) plan.'
            : `Activated ${planId === 'pro' ? 'Pro' : 'Plus'} ($${saved.amountUsd.toFixed(2)} USD) in preview test mode.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update membership.',
      });
    } finally {
      setProcessingPlan(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-slate-900">
            Training Membership Plans
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Transparent pricing capped at $9.99 USD/month. Upgrade, switch pass type, or downgrade anytime.
          </p>
        </div>

        {/* Billing Cadence Selector */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              billingCycle === 'monthly'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Monthly ($0–$9.99)
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              billingCycle === 'annual'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            14-Day Sprint Pass ($0–$6)
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-4 rounded-xl border text-sm ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* 3-Tier Plan Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {MEMBERSHIP_PLANS.map((plan) => {
          const price = billingCycle === 'monthly' ? plan.monthlyUsd : plan.trialPassUsd;
          const isCurrent = activePlanId === plan.id;
          const isPro = plan.id === 'pro';

          return (
            <div
              key={plan.id}
              className={`rounded-2xl p-6 flex flex-col justify-between border ${
                isPro
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              <div>
                <p className={`text-xs font-medium ${isPro ? 'text-emerald-300' : 'text-slate-500'}`}>
                  {plan.audience}
                </p>
                <div className="flex items-baseline justify-between gap-4 mt-2">
                  <h3 className="font-display text-2xl font-semibold">
                    {plan.name}
                  </h3>
                  <p className="font-mono text-2xl font-semibold tabular-nums">
                    ${price.toFixed(2)}
                    <span className={`text-xs font-sans font-normal ${isPro ? 'text-slate-400' : 'text-slate-500'}`}>
                      {billingCycle === 'monthly' ? '/mo' : '/14d'}
                    </span>
                  </p>
                </div>

                <p className={`text-sm mt-3 leading-relaxed ${isPro ? 'text-slate-300' : 'text-slate-600'}`}>
                  {plan.summary}
                </p>

                {/* Concrete Limits */}
                <dl className={`mt-6 pt-5 border-t space-y-3 text-xs ${isPro ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div>
                    <dt className={isPro ? 'text-slate-400' : 'text-slate-500'}>Programs</dt>
                    <dd className="font-medium mt-0.5">{plan.limits.programsLabel}</dd>
                  </div>
                  <div>
                    <dt className={isPro ? 'text-slate-400' : 'text-slate-500'}>Custom Builder</dt>
                    <dd className="font-medium mt-0.5">{plan.limits.customRoutinesLabel}</dd>
                  </div>
                  <div>
                    <dt className={isPro ? 'text-slate-400' : 'text-slate-500'}>Archive</dt>
                    <dd className="font-medium mt-0.5">{plan.limits.historyWindowLabel}</dd>
                  </div>
                  <div>
                    <dt className={isPro ? 'text-slate-400' : 'text-slate-500'}>Analytics</dt>
                    <dd className="font-medium mt-0.5">{plan.limits.analyticsLabel}</dd>
                  </div>
                </dl>

                <ul className="mt-6 space-y-2.5 text-sm">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isPro ? 'text-emerald-400' : 'text-emerald-600'}`} />
                      <span className={isPro ? 'text-slate-200' : 'text-slate-700'}>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent || processingPlan !== null}
                onClick={() => void handleSelectPlan(plan.id)}
                className={`mt-8 w-full min-h-[44px] px-4 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
                  isCurrent
                    ? isPro
                      ? 'bg-slate-800 text-emerald-300 cursor-default'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                    : isPro
                    ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {processingPlan === plan.id
                  ? 'Processing...'
                  : isCurrent
                  ? 'Current Active Plan'
                  : price === 0
                  ? 'Switch to Starter'
                  : `Activate ${plan.name} — $${price.toFixed(2)}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Transparent Billing & Payout Routing Status */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {serverStatus.stripeConfigured
                ? 'Live Stripe Checkout Enabled'
                : 'Preview Billing Sandbox Active (No Real Charges)'}
            </p>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {serverStatus.stripeConfigured
                ? `Payments up to $${serverStatus.maxPriceUsd.toFixed(2)} USD settle directly through Stripe Checkout${
                    serverStatus.payoutLabel ? ` to payout account ${serverStatus.payoutLabel}` : ''
                  }.`
                : 'Connect STRIPE_SECRET_KEY in environment secrets and link your payout account in your Stripe Dashboard to accept live card payments up to $10.00 USD.'}
            </p>
          </div>
        </div>

        {currentSubscription && (
          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-slate-500">Latest receipt</p>
            <p className="font-mono text-xs text-slate-800 tabular-nums mt-0.5">
              {currentSubscription.receiptId} · ${currentSubscription.amountUsd.toFixed(2)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

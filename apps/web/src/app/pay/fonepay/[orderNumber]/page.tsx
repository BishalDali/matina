'use client';

import React, { useEffect, useState, useCallback, use } from 'react';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import { Search, Smartphone, QrCode, X } from 'lucide-react';
import { formatNPR } from '@matina/shared';
import { apiFetch } from '@/lib/api';
import {
  CheckoutByFonepayLockup,
  FonepayNetworkIcon,
} from '@/components/FonepayBadge';

interface InitiateRes {
  alreadyPaid?: boolean;
  orderNumber: string;
  amountNpr: number;
  prn: string;
  qrString: string;
  qrMessage: string;
  websocketId: string;
}

interface BankOption {
  bankName: string;
  bankCode: string;
  bankIcon: string;
  packageName: string;
  intentScheme: string;
}

export default function FonepayPaymentPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = use(params);
  const router = useRouter();

  const [session, setSession] = useState<InitiateRes | null>(null);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [bankSearch, setBankSearch] = useState('');
  const [viewMode, setViewMode] = useState<'qr' | 'bank'>('qr');
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [appNotFoundOpen, setAppNotFoundOpen] = useState(false);
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});

  // Detect mobile viewport by default
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setViewMode('bank');
    }
  }, []);

  const verifyPayment = useCallback(async () => {
    setChecking(true);
    setError('');
    try {
      const res = await apiFetch<{
        paid: boolean;
        paymentStatus: string;
        message?: string;
      }>('/payments/fonepay/verify', {
        method: 'POST',
        body: JSON.stringify({ orderNumber }),
      });
      if (res.paid) {
        router.replace(`/order-confirmation/${orderNumber}`);
      } else {
        setError(res.message || 'Payment not completed yet. Please complete payment and check again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setChecking(false);
    }
  }, [orderNumber, router]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<InitiateRes>('/payments/fonepay/initiate', {
        method: 'POST',
        body: JSON.stringify({ orderNumber }),
      }),
      apiFetch<{ banks: BankOption[] }>('/payments/fonepay/banks').catch(() => ({ banks: [] })),
    ])
      .then(([initData, bankData]) => {
        if (!active) return;
        if (initData.alreadyPaid) {
          router.replace(`/order-confirmation/${orderNumber}`);
          return;
        }
        setSession(initData);
        setBanks(bankData.banks || []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to initiate Fonepay');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orderNumber, router]);

  // Real-time WebSocket listener for QR Verification & Payment Success
  useEffect(() => {
    if (!session?.websocketId) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(session.websocketId);
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const rawStatus =
            typeof msg.transactionStatus === 'string'
              ? JSON.parse(msg.transactionStatus)
              : msg.transactionStatus;
          if (rawStatus?.paymentSuccess === true) {
            verifyPayment();
          }
        } catch {
          // ignore malformed ws frame
        }
      };
    } catch {
      // ignore ws init failure; user can still click Check Status
    }
    return () => {
      ws?.close();
    };
  }, [session?.websocketId, verifyPayment]);

  const handleOpenBankApp = (bank: BankOption) => {
    if (!session?.qrMessage) return;
    const schemeBase = bank.intentScheme.endsWith('?')
      ? bank.intentScheme
      : bank.intentScheme.includes('?')
      ? `${bank.intentScheme}&`
      : `${bank.intentScheme}/?`;
    const deepLink = `${schemeBase}qrPayload=${encodeURIComponent(session.qrMessage)}`;

    const start = Date.now();
    window.location.href = deepLink;

    // Fallback check if mobile app is not installed
    setTimeout(() => {
      if (document.visibilityState === 'visible' && Date.now() - start < 2500) {
        setAppNotFoundOpen(true);
      }
    }, 1800);
  };

  const filteredBanks = banks.filter((b) =>
    b.bankName.toLowerCase().includes(bankSearch.toLowerCase())
  );

  if (loading) {
    return (
      <div className="py-24 text-center text-sm">
        Connecting securely to Checkout by Fonepay...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <div className="border border-cream bg-white p-6 shadow-sm sm:p-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cream pb-4">
          <div className="flex items-center gap-3">
            <FonepayNetworkIcon className="h-9 w-9" />
            <CheckoutByFonepayLockup />
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-charcoal/60">
              Order {orderNumber}
            </p>
            {session && (
              <p className="text-lg font-bold text-[#0A0D12]">
                {formatNPR(session.amountNpr)}
              </p>
            )}
          </div>
        </div>

        {/* Mode Switcher (Desktop QR vs Mobile Bank Intent) */}
        <div className="mt-5 grid grid-cols-2 border border-cream bg-stone/30 p-1">
          <button
            type="button"
            onClick={() => setViewMode('qr')}
            className={`flex items-center justify-center gap-2 py-2 text-xs font-semibold uppercase tracking-wider ${
              viewMode === 'qr' ? 'bg-white text-[#0A0D12] shadow-sm' : 'text-charcoal/60'
            }`}
          >
            <QrCode className="h-4 w-4" /> Scan QR Code
          </button>
          <button
            type="button"
            onClick={() => setViewMode('bank')}
            className={`flex items-center justify-center gap-2 py-2 text-xs font-semibold uppercase tracking-wider ${
              viewMode === 'bank' ? 'bg-white text-[#0A0D12] shadow-sm' : 'text-charcoal/60'
            }`}
          >
            <Smartphone className="h-4 w-4" /> Mobile Banking / Wallet
          </button>
        </div>

        {session && viewMode === 'qr' && (
          <div className="mt-6 flex flex-col items-center text-center">
            <p className="text-sm text-charcoal/80">
              Use your <strong>Mobile Banking or Wallets App</strong> to scan
            </p>

            <div className="mt-4">
              <CheckoutByFonepayLockup />
            </div>

            <div className="relative mt-4 inline-block border border-cream bg-white p-4 shadow-sm">
              <QRCodeSVG
                value={session.qrString}
                size={220}
                level="H"
                fgColor="#0A0D12"
                bgColor="#FFFFFF"
              />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="rounded bg-white p-1 shadow">
                  <FonepayNetworkIcon className="h-7 w-7" />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={checking}
              onClick={verifyPayment}
              className="mt-6 w-full max-w-xs rounded bg-[#CE2027] py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-[#b01b21] disabled:opacity-50"
            >
              {checking ? 'Verifying...' : 'Check Status'}
            </button>

            <div className="mt-6 w-full max-w-md border-t border-cream pt-5 text-left text-xs text-charcoal/75">
              <p className="font-semibold text-[#0A0D12]">How to pay using this QR code:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Open your mobile banking app or digital wallet.</li>
                <li>Log in, or simply tap the scan button (login not always required).</li>
                <li>Scan the QR code above.</li>
                <li>Verify the payment details and tap Confirm to complete your payment.</li>
              </ul>
            </div>
          </div>
        )}

        {session && viewMode === 'bank' && (
          <div className="mt-6 space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                type="search"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Search bank or wallet..."
                className="w-full border border-cream bg-ivory py-2 pl-9 pr-3 text-sm focus:border-[#CE2027] focus:outline-none"
              />
            </div>

            {filteredBanks.length === 0 ? (
              <p className="py-8 text-center text-xs text-charcoal/60">
                No mobile banking apps available right now. You can use the Scan QR Code tab instead.
              </p>
            ) : (
              <div className="max-h-80 divide-y divide-cream overflow-y-auto border border-cream">
                {filteredBanks.map((bank) => (
                  <button
                    key={bank.bankCode}
                    type="button"
                    onClick={() => handleOpenBankApp(bank)}
                    className="flex w-full items-center gap-3.5 px-4 py-3 text-left hover:bg-stone/40"
                  >
                    {bank.bankIcon && !failedIcons[bank.bankCode] ? (
                      <img
                        src={bank.bankIcon}
                        alt={bank.bankName}
                        className="h-8 w-8 shrink-0 object-contain"
                        onError={() =>
                          setFailedIcons((prev) => ({ ...prev, [bank.bankCode]: true }))
                        }
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-stone text-xs font-semibold text-charcoal">
                        {bank.bankName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <span className="text-sm font-medium text-[#0A0D12]">
                      {bank.bankName}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={checking}
              onClick={verifyPayment}
              className="w-full rounded bg-[#CE2027] py-3 text-xs font-semibold uppercase tracking-widest text-white hover:bg-[#b01b21] disabled:opacity-50"
            >
              {checking ? 'Verifying...' : 'Check Status'}
            </button>
          </div>
        )}

        {error && (
          <div className="mt-5 border border-red-700/30 bg-red-50 p-3 text-center text-xs text-red-900">
            {error}
          </div>
        )}
      </div>

      {/* App Not Found Modal (per Fonepay Guideline p.11) */}
      {appNotFoundOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 text-center shadow-xl">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAppNotFoundOpen(false)}
                className="rounded-full bg-[#CE2027] p-1 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="mt-1 text-base font-semibold text-[#0A0D12]">
              Mobile banking App not found
            </h3>
            <p className="mt-2 text-xs text-charcoal/70">
              The selected mobile banking service or digital wallet is currently unavailable on this device. Please choose another BFI option or scan the QR code.
            </p>
            <button
              type="button"
              onClick={() => setAppNotFoundOpen(false)}
              className="mt-5 border border-gray-300 px-5 py-2 text-xs font-medium text-charcoal hover:bg-gray-50"
            >
              Try Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

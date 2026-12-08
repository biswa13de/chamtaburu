import { TriangleAlert } from 'lucide-react';
import { currentSite } from '../../content/site';

/** "918918550242" → "+91 89185 50242"; other numbers as "+<digits>". */
function displayNumber(digits: string): string {
  return digits.length === 12 && digits.startsWith('91')
    ? `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
    : `+${digits}`;
}

/**
 * Site-wide warning above the header (src/Layout.tsx): guests with bookings
 * have been getting messages from people posing as us and asking for money.
 * Names the property's own WhatsApp number and email from the content files,
 * so each site shows its own. Remove it from Layout.tsx when it's no longer
 * needed.
 */
export function FraudAlert() {
  const { whatsapp, email } = currentSite;
  return (
    <aside aria-label="Fraud alert" className="text-ink border-b border-amber-300 bg-amber-50">
      <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-2.5 text-sm leading-snug sm:px-6 lg:px-8">
        <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-amber-700" />
        <p>
          <strong className="font-semibold">Fraud alert:</strong> Dear guests, your bookings with us
          are secure. Please don't make any payment asked for by anyone else. Trust only messages
          from our official WhatsApp{' '}
          <a
            href={`https://wa.me/${whatsapp}`}
            target="_blank"
            rel="noreferrer noopener"
            className="font-semibold whitespace-nowrap underline underline-offset-2"
          >
            {displayNumber(whatsapp)}
          </a>{' '}
          and email{' '}
          <a href={`mailto:${email}`} className="font-semibold underline underline-offset-2">
            {email}
          </a>
          .
        </p>
      </div>
    </aside>
  );
}
